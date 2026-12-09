import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  SHARD_CATEGORIES,
  isExternalAssetPath,
  resolveAssetUrl,
} from '../src/data/index.ts';
import type { CatalogShardFile, CatalogShardManifest, CompactCardTuple } from '../src/data/index.ts';

const UA = 'OpenCardNavalArchive/0.4 (https://ship.maashiro.cloud; open-source maritime & naval archive)';
const ROOT = process.cwd();
const PUBLIC_CARDS_DIR = path.join(ROOT, 'public', 'assets', 'cards');
const EXT_OUT_DIR = path.join(PUBLIC_CARDS_DIR, 'ext');
const CATALOG_DIR = path.join(ROOT, 'public', 'catalog');
const SHARDS_DIR = path.join(CATALOG_DIR, 'shards');
const MANIFEST_PATH = path.join(CATALOG_DIR, 'manifest.json');

const TARGET_W = 672;
const TARGET_H = 352;
const HIGH_RARITY_MAX_BYTES = 46 * 1024; // UR / SSR: museum quality <= 46 KB
const SR_RARITY_MAX_BYTES = 28 * 1024;   // SR: crisp <= 28 KB
const STD_RARITY_MAX_BYTES = 22 * 1024;  // R / N: compact <= 22 KB (~15 KB avg -> fits ~30k+ cards in 600MB)
const DEFAULT_BUDGET_MB = 600;

function parseArg(name: string, fallback: number): number {
  const idx = process.argv.indexOf(name);
  if (idx >= 0 && process.argv[idx + 1]) {
    const n = Number(process.argv[idx + 1]);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return fallback;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// Global coordinated pacer so concurrent workers never stampede Wikimedia CDN 429 limits
class AdaptivePacer {
  private nextAllowedAt = 0;
  private gapMs: number;
  private okStreak = 0;
  public count429 = 0;

  constructor(initialGapMs = 320) {
    this.gapMs = initialGapMs;
  }

  async waitTurn(): Promise<void> {
    const now = Date.now();
    const waitUntil = Math.max(now, this.nextAllowedAt);
    this.nextAllowedAt = waitUntil + this.gapMs;
    const delay = waitUntil - now;
    if (delay > 0) await sleep(delay);
  }

  onSuccess(): void {
    this.okStreak += 1;
    if (this.okStreak >= 20 && this.gapMs > 120) {
      this.gapMs = Math.max(120, Math.round(this.gapMs * 0.88));
      this.okStreak = 0;
    }
  }

  onRateLimited(retryAfterSec: number): void {
    this.count429 += 1;
    this.okStreak = 0;
    this.gapMs = Math.min(1800, Math.round(this.gapMs * 1.45) + 120);
    const pauseMs = Math.max(3000, (retryAfterSec + 1) * 1000);
    this.nextAllowedAt = Math.max(this.nextAllowedAt, Date.now() + pauseMs);
  }

  getGapMs(): number {
    return this.gapMs;
  }
}

async function computeDirectoryBytes(dir: string): Promise<{ bytes: number; count: number }> {
  let bytes = 0;
  let count = 0;
  async function walk(cur: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        await walk(full);
      } else if (ent.name.endsWith('.webp')) {
        const st = await fs.stat(full);
        bytes += st.size;
        count += 1;
      }
    }
  }
  await walk(dir);
  return { bytes, count };
}

async function compressBufferToCardWebp(
  inputBuf: Buffer,
  isFigure: boolean,
  rarity: number,
): Promise<Buffer> {
  const maxBytes =
    rarity >= 3 ? HIGH_RARITY_MAX_BYTES : rarity === 2 ? SR_RARITY_MAX_BYTES : STD_RARITY_MAX_BYTES;
  const meta = await sharp(inputBuf).metadata();
  const srcW = meta.width || TARGET_W;
  const srcH = meta.height || TARGET_H;
  const isPortrait = srcH / Math.max(1, srcW) > 0.92;

  let rawData: Buffer;
  let rawInfo: sharp.OutputInfo;

  if (isPortrait || isFigure) {
    const bg = await sharp(inputBuf)
      .resize(TARGET_W, TARGET_H, { fit: 'cover', position: 'attention' })
      .blur(16)
      .modulate({ brightness: 0.72, saturation: 0.85 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const fg = await sharp(inputBuf)
      .resize(TARGET_W - 24, TARGET_H - 12, { fit: 'inside', withoutEnlargement: false })
      .toBuffer();
    const comp = await sharp(bg.data, {
      raw: { width: bg.info.width, height: bg.info.height, channels: bg.info.channels },
    })
      .composite([{ input: fg, gravity: 'center' }])
      .raw()
      .toBuffer({ resolveWithObject: true });
    rawData = comp.data;
    rawInfo = comp.info;
  } else {
    const res = await sharp(inputBuf)
      .resize(TARGET_W, TARGET_H, { fit: 'cover', position: 'attention' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    rawData = res.data;
    rawInfo = res.info;
  }

  const rawOpts = {
    raw: { width: rawInfo.width, height: rawInfo.height, channels: rawInfo.channels },
  };
  const ladder = rarity >= 3 ? [78, 60, 44, 30] : rarity === 2 ? [66, 48, 34, 22] : [58, 42, 30, 20];

  for (const q of ladder) {
    const out = await sharp(rawData, rawOpts).webp({ quality: q, effort: 3 }).toBuffer();
    if (out.length <= maxBytes) {
      if (out.length < 2200 && q === ladder[0]) {
        const hi = await sharp(rawData, rawOpts).webp({ quality: 96 }).toBuffer();
        if (hi.length <= 50 * 1024) return hi;
      }
      return out;
    }
  }

  for (const blur of [0.8, 1.4]) {
    const out = await sharp(rawData, rawOpts).blur(blur).webp({ quality: 22, effort: 4 }).toBuffer();
    if (out.length <= 50 * 1024) return out;
  }
  return sharp(rawData, rawOpts).blur(1.8).webp({ quality: 16, effort: 4 }).toBuffer();
}

async function fetchImageBuffer(imgRef: string, pacer: AdaptivePacer): Promise<Buffer | null> {
  const primaryUrl = resolveAssetUrl(imgRef);
  const fallbackUrl = imgRef.startsWith('wm:') ? resolveAssetUrl(`wmo:${imgRef.slice(3)}`) : null;
  const urls = fallbackUrl ? [primaryUrl, fallbackUrl] : [primaryUrl];

  for (const url of urls) {
    for (let attempt = 0; attempt < 3; attempt++) {
      await pacer.waitTurn();
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': UA, Accept: 'image/*' },
          signal: AbortSignal.timeout(25000),
        });
        if (res.status === 429) {
          const ra = Number(res.headers.get('retry-after') || '6');
          pacer.onRateLimited(ra);
          continue;
        }
        if (res.status >= 500) {
          await sleep(1500 * (attempt + 1));
          continue;
        }
        if (res.status === 404) {
          // Try fallback original URL if 500px thumb doesn't exist (small source image)
          break;
        }
        if (!res.ok) return null;
        const ct = res.headers.get('content-type') || '';
        if (!ct.startsWith('image/')) return null;
        const arr = await res.arrayBuffer();
        if (arr.byteLength < 1024) return null;
        pacer.onSuccess();
        return Buffer.from(arr);
      } catch {
        await sleep(1200 * (attempt + 1));
      }
    }
  }
  return null;
}

interface CandidateRef {
  shardIdx: number;
  cardIdx: number;
  tuple: CompactCardTuple;
  rarity: number;
  fame: number;
}

async function saveShardsAndManifest(
  shards: Array<{ file: string; data: CatalogShardFile; dirty: boolean }>,
  manifest: CatalogShardManifest,
  budgetMB: number,
): Promise<void> {
  let localCount = 0;
  let remoteCount = 0;
  for (const sh of shards) {
    for (const t of sh.data.cards) {
      if (t[11].startsWith('assets/cards/')) localCount += 1;
      else if (t[11]) remoteCount += 1;
    }
    if (sh.dirty) {
      await fs.writeFile(path.join(SHARDS_DIR, sh.file), JSON.stringify(sh.data), 'utf-8');
      sh.dirty = false;
    }
  }
  manifest.localWebpBudgetMB = budgetMB;
  manifest.localWebpCount = localCount;
  manifest.remoteCdnCount = remoteCount;
  manifest.generatedAt = new Date().toISOString();
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
}

async function main(): Promise<void> {
  const budgetMB = parseArg('--budget-mb', DEFAULT_BUDGET_MB);
  const maxNew = parseArg('--max-new', Infinity);
  const minRarity = parseArg('--min-rarity', 0);
  const concurrency = Math.max(1, Math.min(8, parseArg('--concurrency', 3)));
  const gapMs = parseArg('--gap-ms', 320);
  const budgetBytes = budgetMB * 1024 * 1024;

  console.log(`=== OpenCard Rarity-First Local WebP Cache Manager (Adaptive Pacer) ===`);
  console.log(`Budget: ${budgetMB} MB | Min rarity: ${minRarity} | Max new: ${Number.isFinite(maxNew) ? maxNew : 'unlimited'} | Concurrency: ${concurrency} | Base gap: ${gapMs}ms`);

  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf-8')) as CatalogShardManifest;
  const loadedShards: Array<{ file: string; data: CatalogShardFile; dirty: boolean }> = [];

  for (const meta of manifest.shards) {
    const fileName = path.basename(meta.file);
    const data = JSON.parse(await fs.readFile(path.join(SHARDS_DIR, fileName), 'utf-8')) as CatalogShardFile;
    loadedShards.push({ file: fileName, data, dirty: false });
  }

  const disk = await computeDirectoryBytes(PUBLIC_CARDS_DIR);
  let currentBytes = disk.bytes;
  console.log(`Current local WebP usage: ${(currentBytes / (1024 * 1024)).toFixed(2)} MB across ${disk.count} files.`);

  if (currentBytes >= budgetBytes) {
    console.log(`Local WebP usage already at/above ${budgetMB} MB budget. Nothing to download.`);
    return;
  }

  const candidates: CandidateRef[] = [];
  for (let sIdx = 0; sIdx < loadedShards.length; sIdx++) {
    const cards = loadedShards[sIdx].data.cards;
    for (let cIdx = 0; cIdx < cards.length; cIdx++) {
      const t = cards[cIdx];
      if (!t[11] || !isExternalAssetPath(t[11])) continue;
      if (t[6] < minRarity) continue;
      candidates.push({
        shardIdx: sIdx,
        cardIdx: cIdx,
        tuple: t,
        rarity: t[6],
        fame: t[9]?.[5] ?? 50,
      });
    }
  }
  candidates.sort((a, b) => b.rarity - a.rarity || b.fame - a.fame);

  const byRarity = [0, 0, 0, 0, 0];
  for (const c of candidates) byRarity[c.rarity] += 1;
  console.log(`Remote CDN candidates (>= tier ${minRarity}): ${candidates.length} (UR=${byRarity[4]}, SSR=${byRarity[3]}, SR=${byRarity[2]}, R=${byRarity[1]}, N=${byRarity[0]})`);

  const pacer = new AdaptivePacer(gapMs);
  let cursor = 0;
  let downloaded = 0;
  let reused = 0;
  let failed = 0;
  let processed = 0;
  let saving = false;
  const startedAt = Date.now();

  const worker = async (): Promise<void> => {
    while (cursor < candidates.length) {
      if (currentBytes >= budgetBytes || downloaded >= maxNew) return;
      const item = candidates[cursor++];
      const t = item.tuple;
      const hash = crypto.createHash('md5').update(t[0]).digest('hex');
      const bucket = hash.slice(0, 2);
      const safeName = t[0].replace(/[^a-z0-9_]/gi, '_').slice(0, 56);
      const relPath = `assets/cards/ext/${bucket}/${safeName}.webp`;
      const absPath = path.join(EXT_OUT_DIR, bucket, `${safeName}.webp`);

      try {
        const st = await fs.stat(absPath);
        if (st.size >= 2000 && st.size <= 55 * 1024) {
          t[11] = relPath;
          loadedShards[item.shardIdx].dirty = true;
          reused += 1;
          processed += 1;
          continue;
        }
      } catch {
        // Need to fetch & compress
      }

      const rawBuf = await fetchImageBuffer(t[11], pacer);
      if (!rawBuf) {
        failed += 1;
        processed += 1;
        continue;
      }

      try {
        const isFigure = SHARD_CATEGORIES[t[1]] === 'figure';
        const webpBuf = await compressBufferToCardWebp(rawBuf, isFigure, item.rarity);
        if (webpBuf.length < 2048 || webpBuf.length > 55 * 1024) {
          failed += 1;
          processed += 1;
          continue;
        }
        if (currentBytes + webpBuf.length > budgetBytes) {
          return;
        }
        await fs.mkdir(path.dirname(absPath), { recursive: true });
        await fs.writeFile(absPath, webpBuf);
        currentBytes += webpBuf.length;
        t[11] = relPath;
        loadedShards[item.shardIdx].dirty = true;
        downloaded += 1;
      } catch {
        failed += 1;
      }

      processed += 1;
      if (processed % 50 === 0 && !saving) {
        saving = true;
        const mb = (currentBytes / (1024 * 1024)).toFixed(2);
        const sec = Math.max(1, (Date.now() - startedAt) / 1000);
        const rate = downloaded / sec;
        const remain = Math.max(0, candidates.length - processed);
        const etaMin = rate > 0.05 ? ((remain / rate) / 60).toFixed(1) : '?';
        console.log(`  [${processed}/${candidates.length}] saved=${downloaded}, reused=${reused}, fail=${failed}, 429s=${pacer.count429}, gap=${pacer.getGapMs()}ms, disk=${mb}/${budgetMB} MB (${rate.toFixed(2)} img/s, ETA ~${etaMin}m, tier=${item.rarity})`);
        await saveShardsAndManifest(loadedShards, manifest, budgetMB);
        saving = false;
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  await saveShardsAndManifest(loadedShards, manifest, budgetMB);

  const finalMb = (currentBytes / (1024 * 1024)).toFixed(2);
  const avgKb = downloaded > 0 ? ((currentBytes - disk.bytes) / 1024 / downloaded).toFixed(1) : '0';
  console.log(`\n=== LOCAL WEBP CACHE COMPLETE ===`);
  console.log(`Downloaded: ${downloaded} (avg ${avgKb} KB) | Reused: ${reused} | Failed (kept remote CDN): ${failed} | 429s: ${pacer.count429}`);
  console.log(`Total local WebP footprint: ${finalMb} MB / ${budgetMB} MB budget`);
  console.log(`Shard image split: localWebp=${manifest.localWebpCount}, remoteCdn=${manifest.remoteCdnCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
