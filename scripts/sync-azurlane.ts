import fs from 'node:fs/promises';
import path from 'node:path';
import type { FactionId, NavalCard, RarityTier } from '../src/data/types.ts';
import {
  buildHistoryShipLinkIndex,
  compressPortraitToCardWebp,
  matchHistoryShipId,
} from './lib/portrait-webp.ts';

const UA = 'OpenCardNavalArchive/0.4 (https://ship.maashiro.cloud; non-commercial fan encyclopedia)';
const ROOT = process.cwd();
const OUT_JSON = path.join(ROOT, 'content', 'game-azurlane', 'ships', 'azurlane-catalog.json');
const OUT_IMG_DIR = path.join(ROOT, 'public', 'assets', 'cards', 'azurlane', 'ship');
const SHIPS_API = 'https://raw.githubusercontent.com/AzurAPI/azurapi-js-setup/master/ships.json';
const CONCURRENCY = 12;

interface AzurApiShip {
  id: string;
  wikiUrl?: string;
  names?: { en?: string; cn?: string; jp?: string; code?: string };
  class?: string;
  nationality?: string;
  hullType?: string;
  rarity?: string;
  thumbnail?: string;
  stats?: {
    level120?: Record<string, string>;
    level100?: Record<string, string>;
    baseStats?: Record<string, string>;
  };
  skills?: Array<{ names?: { cn?: string; en?: string }; description?: string }>;
  skins?: Array<{ name?: string; image?: string }>;
}

function mapNation(nat: string | undefined): { faction: FactionId; cnLabel: string; isSpecial: boolean } {
  switch (nat) {
    case 'Eagle Union':
      return { faction: 'us', cnLabel: '白鹰', isSpecial: false };
    case 'Royal Navy':
      return { faction: 'uk', cnLabel: '皇家', isSpecial: false };
    case 'Sakura Empire':
      return { faction: 'jp', cnLabel: '重樱', isSpecial: false };
    case 'Iron Blood':
      return { faction: 'de', cnLabel: '铁血', isSpecial: false };
    case 'Dragon Empery':
      return { faction: 'cn', cnLabel: '东煌', isSpecial: false };
    case 'Northern Parliament':
      return { faction: 'ru', cnLabel: '北方联合', isSpecial: false };
    case 'Iris Libre':
      return { faction: 'fr', cnLabel: '自由鸢尾', isSpecial: false };
    case 'Vichya Dominion':
      return { faction: 'fr', cnLabel: '维希教廷', isSpecial: false };
    case 'Sardegna Empire':
      return { faction: 'it', cnLabel: '撒丁帝国', isSpecial: false };
    case 'META':
      return { faction: 'intl', cnLabel: '余烬 META', isSpecial: true };
    case 'Tempesta':
      return { faction: 'intl', cnLabel: '飓风', isSpecial: true };
    case 'Universal':
      return { faction: 'intl', cnLabel: '通用布里', isSpecial: true };
    default:
      return { faction: 'intl', cnLabel: nat || '联动阵营', isSpecial: true };
  }
}

function mapRarity(r: string | undefined): RarityTier {
  switch (r) {
    case 'Ultra Rare':
    case 'Decisive':
      return 4;
    case 'Super Rare':
    case 'Priority':
      return 3;
    case 'Elite':
      return 2;
    case 'Rare':
      return 1;
    default:
      return 0;
  }
}

function mapHull(hull: string | undefined): { label: string; sil: string; traits: string[] } {
  const h = (hull || '').toLowerCase();
  if (h.includes('aircraft carrier') || h.includes('light carrier')) {
    return { label: h.includes('light') ? '轻型航母 (CVL)' : '航空母舰 (CV)', sil: 'ship_cv_ww2', traits: ['al:trait:airstrike', 'al:trait:vanguard_shield'] };
  }
  if (h.includes('battleship') || h.includes('battlecruiser') || h.includes('aviation battleship')) {
    return { label: h.includes('battlecruiser') ? '战列巡洋舰 (BC)' : '战列舰 (BB)', sil: 'ship_bb_ww2', traits: ['al:trait:barrage', 'al:trait:fleet_buff'] };
  }
  if (h.includes('large cruiser') || h.includes('heavy cruiser')) {
    return { label: h.includes('large') ? '超级巡洋舰 (CB)' : '重巡洋舰 (CA)', sil: 'ship_ca_ww2', traits: ['al:trait:barrage', 'al:trait:vanguard_shield'] };
  }
  if (h.includes('light cruiser')) {
    return { label: '轻巡洋舰 (CL)', sil: 'ship_ca_ww2', traits: ['al:trait:vanguard_shield', 'al:trait:torp_burst'] };
  }
  if (h.includes('destroyer')) {
    return { label: '驱逐舰 (DD)', sil: 'ship_dd_ww2', traits: ['al:trait:torp_burst', 'al:trait:barrage'] };
  }
  if (h.includes('submarine')) {
    return { label: '潜艇 (SS)', sil: 'ship_sub_ww2', traits: ['al:trait:sub_wolfpack', 'al:trait:torp_burst'] };
  }
  if (h.includes('sailing')) {
    return { label: '风帆舰 (IX)', sil: 'ship_galleon', traits: ['al:trait:barrage', 'al:trait:fleet_buff'] };
  }
  return { label: hull || '特型支援舰', sil: 'ship_dd_ww2', traits: ['al:trait:vanguard_shield', 'al:trait:barrage'] };
}

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42);
}

function numStat(s: Record<string, string> | undefined, key: string, fallback = 60): number {
  const raw = s?.[key];
  if (!raw) return fallback;
  const n = parseFloat(String(raw).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v: number, lo = 18, hi = 99): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchBuf(url: string): Promise<Buffer | null> {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000) });
      if (res.status === 429 || res.status >= 500) {
        await sleep(1200 * (i + 1));
        continue;
      }
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      if (ab.byteLength < 1000) return null;
      return Buffer.from(ab);
    } catch {
      await sleep(800 * (i + 1));
    }
  }
  return null;
}

async function main(): Promise<void> {
  console.log('=== Syncing Azur Lane (game-azurlane) Full Character Module ===');
  await fs.mkdir(path.dirname(OUT_JSON), { recursive: true });
  await fs.mkdir(OUT_IMG_DIR, { recursive: true });

  const histIndex = await buildHistoryShipLinkIndex(ROOT);
  const res = await fetch(SHIPS_API, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Failed to fetch AzurAPI ships.json: ${res.status}`);
  const rawShips = (await res.json()) as AzurApiShip[];
  console.log(`Fetched ${rawShips.length} Azur Lane ships from AzurAPI.`);

  const usedIds = new Set<string>();
  const usedNameFaction = new Set<string>();
  interface WorkItem {
    ship: AzurApiShip;
    slug: string;
    cardId: string;
    imgUrl: string;
    fallbackUrl: string;
  }

  const work: WorkItem[] = [];
  for (const s of rawShips) {
    const en = (s.names?.en || s.names?.code || s.id || '').trim();
    if (!en) continue;
    const nfKey = `${en.toLowerCase()}|${s.nationality || ''}`;
    if (usedNameFaction.has(nfKey)) continue;
    usedNameFaction.add(nfKey);
    let baseSlug = slugify(en) || `al_${slugify(s.id)}`;
    if (usedIds.has(baseSlug)) {
      baseSlug = `${baseSlug}_${slugify(s.id)}`;
    }
    if (usedIds.has(baseSlug)) continue;
    usedIds.add(baseSlug);

    const imgUrl = s.skins?.[0]?.image || s.thumbnail || '';
    const fallbackUrl = s.thumbnail || '';
    if (!imgUrl && !fallbackUrl) continue;
    work.push({
      ship: s,
      slug: baseSlug,
      cardId: `al:ship:${baseSlug}`,
      imgUrl,
      fallbackUrl,
    });
  }

  const cards: Array<NavalCard | null> = new Array(work.length).fill(null);
  let cursor = 0;
  let okCount = 0;
  let reusedCount = 0;
  let failCount = 0;
  let linkedCount = 0;

  const worker = async (): Promise<void> => {
    while (cursor < work.length) {
      const idx = cursor++;
      const item = work[idx];
      const s = item.ship;
      const outPath = path.join(OUT_IMG_DIR, `${item.slug}.webp`);
      const relPath = `assets/cards/azurlane/ship/${item.slug}.webp`;

      let hasImg = false;
      try {
        const st = await fs.stat(outPath);
        if (st.size >= 2000 && st.size <= 55 * 1024) {
          hasImg = true;
          reusedCount += 1;
        }
      } catch {
        // Download
      }

      if (!hasImg) {
        const buf =
          (item.imgUrl ? await fetchBuf(item.imgUrl) : null) ||
          (item.fallbackUrl && item.fallbackUrl !== item.imgUrl ? await fetchBuf(item.fallbackUrl) : null);
        if (buf) {
          try {
            const webp = await compressPortraitToCardWebp(buf, {
              bgR: 18,
              bgG: 36,
              bgB: 68,
              maxBytes: 34 * 1024,
            });
            if (webp.length >= 2048 && webp.length <= 55 * 1024) {
              await fs.writeFile(outPath, webp);
              hasImg = true;
              okCount += 1;
            }
          } catch {
            // Skip bad image
          }
        }
      }

      if (!hasImg) {
        failCount += 1;
        continue;
      }

      const nat = mapNation(s.nationality);
      const rarity = mapRarity(s.rarity);
      const hull = mapHull(s.hullType);
      const nameEn = (s.names?.en || s.names?.code || item.slug).trim();
      const nameCn = (s.names?.cn || nameEn).trim();
      const st = s.stats?.level120 || s.stats?.level100 || s.stats?.baseStats;

      const fp = numStat(st, 'firepower', 150);
      const avi = numStat(st, 'aviation', 0);
      const trp = numStat(st, 'torpedo', 100);
      const hp = numStat(st, 'health', 2500);
      const spd = numStat(st, 'speed', 30);
      const eva = numStat(st, 'evasion', 80);
      const aa = numStat(st, 'antiair', 200);
      const luck = numStat(st, 'luck', 50);

      const attackStat = clamp(Math.max(fp / 4.4, avi / 4.6, trp / 5.2) + rarity * 4);
      const defenseStat = clamp(hp / 95 + rarity * 3);
      const mobilityStat = clamp(spd * 1.9 + eva / 5);
      const stealthStat = clamp(trp / 6.2 + eva / 4.5);
      const techStat = clamp(aa / 4.5 + avi / 8 + rarity * 4);
      const fameStat = clamp(48 + rarity * 11 + Math.min(10, luck / 10));

      const skills = (s.skills || [])
        .map((sk) => sk.names?.cn || sk.names?.en)
        .filter((x): x is string => Boolean(x))
        .slice(0, 3);

      const traits = [...hull.traits];
      if (s.rarity === 'Priority' || s.rarity === 'Decisive') traits[1] = 'al:trait:pr_research';
      else if (s.nationality === 'META') traits[1] = 'al:trait:meta_sync';
      else if (nameEn === 'Enterprise' && nat.faction === 'us') traits[0] = 'al:trait:lucky_e';

      const linkedCardId = !nat.isSpecial ? matchHistoryShipId(histIndex, nameEn, nameCn) : undefined;
      if (linkedCardId) linkedCount += 1;

      const synergyTags = [`al:faction:${nat.faction}`, `era:ww2`, `faction:${nat.faction}`];
      if (nat.isSpecial) synergyTags.push('al:special');

      const accentColors = ['#94a3b8', '#38bdf8', '#a855f7', '#f59e0b', '#ec4899'];

      cards[idx] = {
        id: item.cardId,
        moduleId: 'game-azurlane',
        category: 'ship',
        name: nameCn,
        nameEn,
        subtitle: `${nat.cnLabel} · ${hull.label}`,
        era: s.rarity === 'Priority' || s.rarity === 'Decisive' ? 'blueprint' : 'ww2',
        faction: nat.faction,
        rarity,
        yearStart: 2017,
        yearEnd: null,
        radar: [attackStat, defenseStat, mobilityStat, stealthStat, techStat, fameStat],
        traitIds: traits,
        synergyTags,
        snapshots: [
          {
            year: 2017,
            title: `${nat.cnLabel}港区 · 初始立绘`,
            quote: skills.length > 0 ? `专属技能：${skills.join(' / ')}` : `${nat.cnLabel}阵营${hull.label}角色档案。`,
            weight: 1,
          },
        ],
        summary: `${nat.cnLabel}${s.class ? `${s.class}级` : ''}${hull.label}${skills.length > 0 ? `，代表技能：${skills.join('、')}` : ''}。`,
        media: {
          origin: 'game_render',
          imagePath: relPath,
          silhouetteId: hull.sil,
          accentColor: accentColors[rarity],
          credit: {
            license: 'GAME_FAN_NONCOMMERCIAL',
            author: 'Manjuu / Yongshi / AzurAPI Community',
            sourceTitle: `Azur Lane Character Art — ${nameEn}`,
            sourceUrl: s.wikiUrl || 'https://azurlane.koumakan.jp/',
          },
        },
        ...(linkedCardId ? { linkedCardId } : {}),
        detail: {
          shipType: hull.label,
          shipClassName: `${nat.cnLabel} · ${s.class || hull.label}`,
          mainArmament: skills.length > 0 ? `技能：${skills.join(' / ')}` : '碧蓝航线舰装武备',
          fate: 'active',
        },
      };

      const done = okCount + reusedCount + failCount;
      if (done % 100 === 0) {
        console.log(`  progress: ${done}/${work.length} (ok=${okCount}, reused=${reusedCount}, fail=${failCount})`);
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const finalCards = cards.filter((c): c is NavalCard => c !== null);
  finalCards.sort((a, b) => b.rarity - a.rarity || a.nameEn.localeCompare(b.nameEn));
  await fs.writeFile(OUT_JSON, JSON.stringify(finalCards, null, 2) + '\n', 'utf-8');

  console.log(`\n=== AZUR LANE SYNC COMPLETE ===`);
  console.log(`Total cards: ${finalCards.length} (downloaded=${okCount}, reused=${reusedCount}, failed=${failCount})`);
  console.log(`Cross-linked to history-core: ${linkedCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
