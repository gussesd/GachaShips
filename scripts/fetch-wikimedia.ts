import fs from 'node:fs/promises';
import path from 'node:path';
import type { MediaCredit, NavalCard, VisualOrigin } from '../src/data/types.ts';

interface WikiSourceEntry {
  wikiPage?: string;
  commonsFile?: string;
  origin: VisualOrigin;
}

const USER_AGENT = 'OpenCardNavalArchive/0.1 (https://github.com/opencard; open-source educational naval archive)';
const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, 'content', 'history-core');
const RAW_DIR = path.join(ROOT, 'raw-assets', 'history');
const SOURCES_PATH = path.join(ROOT, 'scripts', 'wikimedia-sources.json');
const CREDIT_PATH = path.join(CONTENT_DIR, 'assets-credit.json');

const ALLOWED_LICENSE_PATTERNS: Array<{ match: RegExp; normalized: MediaCredit['license'] }> = [
  { match: /\bCC0\b|public\s*domain\s*dedication/i, normalized: 'CC0' },
  { match: /\bPD\b|public\s*domain|no\s*known\s*copyright/i, normalized: 'PD' },
  { match: /CC[- ]BY[- ]SA/i, normalized: 'CC-BY-SA' },
  { match: /CC[- ]BY/i, normalized: 'CC-BY' },
];

function normalizeLicense(raw: string): MediaCredit['license'] | null {
  for (const rule of ALLOWED_LICENSE_PATTERNS) {
    if (rule.match.test(raw)) return rule.normalized;
  }
  return null;
}

function stripHtml(html: string | undefined): string {
  if (!html) return 'Public Archive Contributor';
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Public Archive Contributor';
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithRetry(url: string, retries = 3): Promise<Response | null> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get('retry-after') || '0');
        await sleep(Math.max(1200 * (attempt + 1), retryAfter * 1000));
        continue;
      }
      return res;
    } catch {
      await sleep(900 * (attempt + 1));
    }
  }
  return null;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const res = await fetchWithRetry(url);
  if (!res || !res.ok) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function resolveCommonsFileFromWikiPage(wikiPage: string): Promise<string | null> {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiPage)}`;
  const summary = await fetchJson<{
    originalimage?: { source: string };
    thumbnail?: { source: string };
  }>(url);
  const src = summary?.originalimage?.source || summary?.thumbnail?.source;
  if (!src) return null;

  // Reject local non-Commons Wikipedia files (often fair use)
  if (/\/wikipedia\/en\//i.test(src)) return null;

  const decoded = decodeURIComponent(src.split('?')[0]);
  // Handle Wikimedia thumbnail URLs: /commons/thumb/a/ab/<Filename>/<width>px-<Filename>
  const thumbMatch = decoded.match(/\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/([^/]+)\/\d+px-/i);
  const directMatch = decoded.match(/\/[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)$/i);
  const filename = thumbMatch?.[1] || directMatch?.[1];
  if (!filename) return null;
  if (/\.svg$/i.test(filename) || /^Flag_of_/i.test(filename)) return null;
  if (!/\.(?:jpg|jpeg|png|webp|tif|tiff)$/i.test(filename)) return null;
  return `File:${filename}`;
}

interface ImageInfoResult {
  imageUrl: string;
  credit: MediaCredit;
}

async function queryCommonsImageInfo(commonsFile: string): Promise<ImageInfoResult | null> {
  const api = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(commonsFile)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1200&format=json`;
  const data = await fetchJson<{
    query?: {
      pages?: Record<
        string,
        {
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            descriptionurl?: string;
            extmetadata?: {
              LicenseShortName?: { value?: string };
              Artist?: { value?: string };
              ObjectName?: { value?: string };
            };
          }>;
        }
      >;
    };
  }>(api);

  const pages = data?.query?.pages;
  if (!pages) return null;
  const page = Object.values(pages)[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;

  const rawLicense = info.extmetadata?.LicenseShortName?.value || '';
  const license = normalizeLicense(rawLicense);
  if (!license) return null;

  const imageUrl = info.thumburl || info.url;
  if (!imageUrl || /\.svg(\?|$)/i.test(imageUrl)) return null;

  return {
    imageUrl,
    credit: {
      license,
      author: stripHtml(info.extmetadata?.Artist?.value),
      sourceTitle: stripHtml(info.extmetadata?.ObjectName?.value || commonsFile.replace(/^File:/, '')),
      sourceUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(commonsFile)}`,
    },
  };
}

async function listJsonFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listJsonFiles(full)));
    } else if (entry.name.endsWith('.json')) {
      files.push(full);
    }
  }
  return files;
}

async function findExistingRaw(targetDir: string, slug: string): Promise<string | null> {
  for (const ext of ['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff']) {
    const p = path.join(targetDir, `${slug}.${ext}`);
    try {
      await fs.access(p);
      return p;
    } catch {
      // continue
    }
  }
  return null;
}

function normalizeCommonsTitleFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  const m = decodeURIComponent(url).match(/\/wiki\/(File:.+)$/i);
  return m ? m[1].replace(/_/g, ' ') : null;
}

async function main(): Promise<void> {
  const forceAll = process.argv.includes('--force');
  const onlyIdsArg = process.argv.find((a) => a.startsWith('--only='));
  const onlyIds = onlyIdsArg ? new Set(onlyIdsArg.slice(7).split(',').filter(Boolean)) : null;

  const sources = JSON.parse(await fs.readFile(SOURCES_PATH, 'utf-8')) as Record<string, WikiSourceEntry>;
  const cardFiles = [
    ...(await listJsonFiles(path.join(CONTENT_DIR, 'ships'))),
    ...(await listJsonFiles(path.join(CONTENT_DIR, 'equipment'))),
    ...(await listJsonFiles(path.join(CONTENT_DIR, 'figures'))),
    ...(await listJsonFiles(path.join(CONTENT_DIR, 'battles'))),
  ];

  const creditItems: Record<string, MediaCredit & { rawFile: string; webpPath: string }> = {};
  let downloaded = 0;
  let reused = 0;
  let skipped = 0;

  for (const filePath of cardFiles) {
    const cards = JSON.parse(await fs.readFile(filePath, 'utf-8')) as NavalCard[];
    let changed = false;

    for (const card of cards) {
      const [, category, slug] = card.id.split(':');
      const targetDir = path.join(RAW_DIR, category);
      await fs.mkdir(targetDir, { recursive: true });
      const existingRaw = await findExistingRaw(targetDir, slug);

      const source = sources[card.id];
      const shouldRun = Boolean(source) && (!onlyIds || onlyIds.has(card.id));

      // Reuse already-downloaded raw image if sourceFile hasn't changed and not --force
      if (shouldRun && source && existingRaw && card.media.imagePath && card.media.credit && !forceAll) {
        const currentFile = normalizeCommonsTitleFromUrl(card.media.credit.sourceUrl);
        const wantedFile = source.commonsFile ? source.commonsFile.replace(/_/g, ' ') : null;
        const matchesWanted = !wantedFile || (currentFile !== null && currentFile.toLowerCase() === wantedFile.toLowerCase());
        if (matchesWanted && !onlyIds) {
          creditItems[card.id] = {
            ...card.media.credit,
            rawFile: path.relative(ROOT, existingRaw).replace(/\\/g, '/'),
            webpPath: card.media.imagePath,
          };
          reused++;
          continue;
        }
      }

      if (!shouldRun || !source) {
        if (existingRaw && card.media.imagePath && card.media.credit) {
          creditItems[card.id] = {
            ...card.media.credit,
            rawFile: path.relative(ROOT, existingRaw).replace(/\\/g, '/'),
            webpPath: card.media.imagePath,
          };
        }
        continue;
      }

      const commonsFile =
        source.commonsFile ||
        (source.wikiPage ? await resolveCommonsFileFromWikiPage(source.wikiPage) : null);

      if (!commonsFile) {
        console.log(`[skip] ${card.id}: no suitable Wikipedia/Commons image found`);
        skipped++;
        await sleep(150);
        continue;
      }

      const info = await queryCommonsImageInfo(commonsFile);
      if (!info) {
        console.log(`[skip] ${card.id}: license not in PD/CC whitelist or missing (${commonsFile})`);
        skipped++;
        await sleep(150);
        continue;
      }

      const urlExtMatch = info.imageUrl.split('?')[0].match(/\.(jpg|jpeg|png|webp|tif|tiff)$/i);
      const ext = (urlExtMatch ? urlExtMatch[1].toLowerCase() : 'jpg').replace('jpeg', 'jpg');
      const rawFilePath = path.join(targetDir, `${slug}.${ext}`);

      try {
        const res = await fetchWithRetry(info.imageUrl, 3);
        if (!res || !res.ok) {
          console.log(`[skip] ${card.id}: HTTP ${res?.status ?? 'ERR'} on ${info.imageUrl}`);
          skipped++;
          await sleep(250);
          continue;
        }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1024) {
          skipped++;
          continue;
        }
        // Remove old raw file if extension changed (e.g. .png -> .jpg) so compress-assets doesn't duplicate
        if (existingRaw && path.resolve(existingRaw) !== path.resolve(rawFilePath)) {
          await fs.unlink(existingRaw).catch(() => {});
        }
        await fs.writeFile(rawFilePath, buf);
        const webpPath = `assets/cards/history/${category}/${slug}.webp`;
        card.media.origin = source.origin;
        card.media.imagePath = webpPath;
        card.media.credit = info.credit;
        creditItems[card.id] = {
          ...info.credit,
          rawFile: path.relative(ROOT, rawFilePath).replace(/\\/g, '/'),
          webpPath,
        };
        changed = true;
        downloaded++;
        console.log(`[ok]   ${card.id} -> ${webpPath} (${info.credit.license})`);
      } catch (err) {
        console.log(`[skip] ${card.id}: download error (${(err as Error).message})`);
        skipped++;
      }

      await sleep(320);
    }

    if (changed) {
      await fs.writeFile(filePath, `${JSON.stringify(cards, null, 2)}\n`, 'utf-8');
    }
  }

  await fs.writeFile(
    CREDIT_PATH,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), count: Object.keys(creditItems).length, items: creditItems }, null, 2)}\n`,
    'utf-8',
  );

  console.log(`\nDone: downloaded=${downloaded}, reused=${reused}, skipped=${skipped}, totalCredits=${Object.keys(creditItems).length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
