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
const OUT_JSON = path.join(ROOT, 'content', 'game-kancolle', 'ships', 'kancolle-catalog.json');
const OUT_IMG_DIR = path.join(ROOT, 'public', 'assets', 'cards', 'kancolle', 'ship');
const KC_DATA_URL = 'https://raw.githubusercontent.com/kcwiki/kancolle-data/master/wiki/ship.json';
const KC_WIKI_API = 'https://en.kancollewiki.net/w/api.php';
const CONCURRENCY = 8;

interface KcEntry {
  _api_id?: number;
  _name?: string;
  _full_name?: string;
  _japanese_name?: string;
  _class?: string;
  _type?: number;
  _rarity?: number;
  _remodel_from?: string | false;
  _remodel_to?: string | false;
  _firepower_max?: number;
  _torpedo_max?: number;
  _aa_max?: number;
  _armor_max?: number;
  _hp?: number;
  _speed?: number;
  _luck_max?: number;
  _asw_max?: number;
  _artist?: string;
  _voice_actor?: string;
  _wikipedia?: string;
}

const US_CLASSES = /iowa|south dakota|colorado|north carolina|lexington|yorktown|essex|casablanca|gambier|fletcher|john c\. butler|brooklyn|cleveland|northampton|atlanta|new orleans|gato|balao|scamp|wahoo|salmon|bogue|independence|langley|ranger|washington|massachusetts|maryland|nevada|tuscaloosa|honolulu|helena|houston|samuel|johnston|heywood/i;
const UK_CLASSES = /queen elizabeth|nelson|king george|ark royal|victorious|illustrious|town|county|j-class|jervis|janus|sheffield|warspite|rodney|valiant|perth|de ruyter/i;
const DE_CLASSES = /bismarck|admiral hipper|graf zeppelin|type 1934|z1|z3|type ix|u-511|prinz eugen/i;
const IT_CLASSES = /vittorio veneto|zara|condottieri|maestrale|soldati|aquila|marconi|guglielmo|luigi|scirocco|libeccio|grecale|roma|italia|littorio|garibaldi|abruzzi|conte di cavour/i;
const RU_CLASSES = /gangut|tashkent|kirov|hibiki|verniy/i;
const FR_CLASSES = /richelieu|commandant teste|jean bart|mogador/i;
const EURO_CLASSES = /gotland|de ruyter|perth|glorious/i;

function inferKcFaction(ship: KcEntry): FactionId {
  const txt = `${ship._class || ''} ${ship._name || ''} ${ship._full_name || ''} ${ship._wikipedia || ''}`;
  if (/\bPerth\b/i.test(txt)) return 'uk';
  if (/\bDe Ruyter\b/i.test(txt)) return 'nl';
  if (/\bGotland\b/i.test(txt)) return 'nordic';
  if (US_CLASSES.test(txt)) return 'us';
  if (UK_CLASSES.test(txt)) return 'uk';
  if (DE_CLASSES.test(txt)) return 'de';
  if (IT_CLASSES.test(txt)) return 'it';
  if (RU_CLASSES.test(txt)) return 'ru';
  if (FR_CLASSES.test(txt)) return 'fr';
  if (EURO_CLASSES.test(txt)) return 'nordic';
  return 'jp';
}

function mapKcType(typeCode: number | undefined): { label: string; sil: string; traits: string[]; lightHull: boolean } {
  switch (typeCode) {
    case 1:
      return { label: '海防舰 (DE)', sil: 'ship_dd_ww2', traits: ['kc:trait:opening_asw', 'kc:trait:aaci'], lightHull: true };
    case 2:
      return { label: '驱逐舰 (DD)', sil: 'ship_dd_ww2', traits: ['kc:trait:cutin', 'kc:trait:opening_asw'], lightHull: true };
    case 3:
    case 4:
      return { label: typeCode === 4 ? '重雷装巡洋舰 (CLT)' : '轻巡洋舰 (CL)', sil: 'ship_ca_ww2', traits: ['kc:trait:opening_torp', 'kc:trait:cutin'], lightHull: true };
    case 5:
    case 6:
      return { label: typeCode === 6 ? '航空巡洋舰 (CAV)' : '重巡洋舰 (CA)', sil: 'ship_ca_ww2', traits: ['kc:trait:cutin', 'kc:trait:kai_ni'], lightHull: false };
    case 7:
      return { label: '轻型航母 (CVL)', sil: 'ship_cv_ww2', traits: ['kc:trait:carrier_cutin', 'kc:trait:opening_asw'], lightHull: false };
    case 8:
    case 9:
    case 10:
      return { label: typeCode === 10 ? '航空战舰 (BBV)' : '战列舰 (BB)', sil: 'ship_bb_ww2', traits: ['kc:trait:special_touch', 'kc:trait:combined_fleet'], lightHull: false };
    case 11:
    case 18:
      return { label: typeCode === 18 ? '装甲航母 (CVB)' : '正规航母 (CV)', sil: 'ship_cv_ww2', traits: ['kc:trait:carrier_cutin', 'kc:trait:combined_fleet'], lightHull: false };
    case 13:
    case 14:
      return { label: '潜水艇 (SS)', sil: 'ship_sub_ww2', traits: ['kc:trait:opening_torp', 'kc:trait:cutin'], lightHull: true };
    case 16:
      return { label: '水上机母舰 (AV)', sil: 'ship_cv_ww2', traits: ['kc:trait:opening_torp', 'kc:trait:aaci'], lightHull: false };
    default:
      return { label: '辅助/特型舰', sil: 'ship_dd_ww2', traits: ['kc:trait:aaci', 'kc:trait:kai_ni'], lightHull: false };
  }
}

function mapKcRarity(r: number | undefined): RarityTier {
  const n = r || 3;
  if (n >= 8) return 4;
  if (n >= 7) return 3;
  if (n >= 5) return 2;
  if (n >= 4) return 1;
  return 0;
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
        await sleep(1400 * (i + 1));
        continue;
      }
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      if (ab.byteLength < 1000) return null;
      return Buffer.from(ab);
    } catch {
      await sleep(900 * (i + 1));
    }
  }
  return null;
}

async function resolveKcImageUrls(names: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const BATCH = 45;
  for (let i = 0; i < names.length; i += BATCH) {
    const chunk = names.slice(i, i + BATCH);
    const titles = chunk.map((n) => `File:Ship_Full_${n.replace(/ /g, '_')}.png`).join('|');
    const url = `${KC_WIKI_API}?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url&format=json`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000) });
      if (res.ok) {
        const data = (await res.json()) as {
          query?: {
            normalized?: Array<{ from: string; to: string }>;
            pages?: Record<string, { title?: string; imageinfo?: Array<{ url?: string }> }>;
          };
        };
        const urlByNorm = new Map<string, string>();
        for (const p of Object.values(data.query?.pages || {})) {
          const u = p.imageinfo?.[0]?.url;
          if (u && p.title) urlByNorm.set(p.title, u);
        }
        const back = new Map<string, string>();
        for (const n of data.query?.normalized || []) back.set(n.to, n.from);
        for (const [normTitle, imgUrl] of urlByNorm.entries()) {
          const orig = back.get(normTitle) || normTitle;
          const m = orig.match(/^File:Ship_Full_(.+)\.png$/i) || normTitle.match(/^File:Ship Full (.+)\.png$/i);
          if (m) {
            result.set(m[1].replace(/_/g, ' ').toLowerCase(), imgUrl);
          }
        }
      }
    } catch {
      // Continue
    }
    await sleep(120);
  }
  return result;
}

async function main(): Promise<void> {
  console.log('=== Syncing KanColle (game-kancolle) Full Character Module ===');
  await fs.mkdir(path.dirname(OUT_JSON), { recursive: true });
  await fs.mkdir(OUT_IMG_DIR, { recursive: true });

  const histIndex = await buildHistoryShipLinkIndex(ROOT);
  const res = await fetch(KC_DATA_URL, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Failed to fetch KCWiki ship.json: ${res.status}`);
  const allEntries = (await res.json()) as Record<string, KcEntry>;

  // Filter to unique base ship characters (not Kai/Kai Ni duplicates), while tracking max remodel rarity
  const baseShips: Array<{ key: string; entry: KcEntry; peakRarity: number }> = [];
  for (const [key, entry] of Object.entries(allEntries)) {
    if (!entry || !entry._name || !entry._api_id) continue;
    if (entry._remodel_from) continue; // Keep one canonical card per ship girl
    // Walk remodel chain to check peak rarity & Kai Ni availability
    let peak = entry._rarity || 3;
    let cur: KcEntry | undefined = entry;
    const guard = new Set<string>();
    while (cur && typeof cur._remodel_to === 'string' && !guard.has(cur._remodel_to)) {
      guard.add(cur._remodel_to);
      cur = allEntries[cur._remodel_to];
      if (cur?._rarity && cur._rarity > peak) peak = cur._rarity;
    }
    baseShips.push({ key, entry, peakRarity: peak });
  }
  console.log(`Found ${baseShips.length} unique KanColle ship girls.`);

  // Resolve full CG URLs from en.kancollewiki.net in 45-item batches
  const imgMap = await resolveKcImageUrls(baseShips.map((b) => b.entry._name!));
  console.log(`Resolved ${imgMap.size} KanColle Ship_Full CG URLs.`);

  const usedSlugs = new Set<string>();
  const cards: Array<NavalCard | null> = new Array(baseShips.length).fill(null);
  let cursor = 0;
  let okCount = 0;
  let reusedCount = 0;
  let failCount = 0;
  let linkedCount = 0;

  const worker = async (): Promise<void> => {
    while (cursor < baseShips.length) {
      const idx = cursor++;
      const { entry, peakRarity } = baseShips[idx];
      const nameEn = (entry._name || '').trim();
      const imgUrl = imgMap.get(nameEn.toLowerCase());
      if (!imgUrl) {
        failCount += 1;
        continue;
      }

      let slug = slugify(nameEn) || `kc_${entry._api_id}`;
      if (usedSlugs.has(slug)) slug = `${slug}_${entry._api_id}`;
      usedSlugs.add(slug);

      const outPath = path.join(OUT_IMG_DIR, `${slug}.webp`);
      const relPath = `assets/cards/kancolle/ship/${slug}.webp`;

      let hasImg = false;
      try {
        const st = await fs.stat(outPath);
        if (st.size >= 2000 && st.size <= 55 * 1024) {
          hasImg = true;
          reusedCount += 1;
        }
      } catch {
        // Need download
      }

      if (!hasImg) {
        const buf = await fetchBuf(imgUrl);
        if (buf) {
          try {
            const webp = await compressPortraitToCardWebp(buf, {
              bgR: 28,
              bgG: 20,
              bgB: 52,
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

      const faction = inferKcFaction(entry);
      const rarity = mapKcRarity(peakRarity);
      const tInfo = mapKcType(entry._type);
      const nameDisp = (entry._japanese_name || nameEn).trim();

      const fp = entry._firepower_max || 50;
      const trp = entry._torpedo_max || 0;
      const aa = entry._aa_max || 40;
      const arm = entry._armor_max || 45;
      const hp = entry._hp || 35;
      const luck = entry._luck_max || 30;
      const asw = entry._asw_max || 0;

      const attackStat = clamp(Math.max(fp * 0.72, trp * 0.78) + rarity * 4);
      const defenseStat = clamp(arm * 0.72 + hp * 0.25 + rarity * 3);
      const mobilityStat = clamp((entry._speed || 10) * 6.5 + (tInfo.lightHull ? 16 : 0));
      const stealthStat = clamp(trp * 0.55 + asw * 0.35 + (tInfo.lightHull ? 22 : 12));
      const techStat = clamp(aa * 0.75 + rarity * 5 + 15);
      const fameStat = clamp(50 + rarity * 11 + Math.min(10, luck / 8));

      const linkedCardId = matchHistoryShipId(histIndex, nameEn, nameDisp);
      if (linkedCardId) linkedCount += 1;

      const synergyTags = [`kc:faction:${faction}`, 'era:ww2', `faction:${faction}`];
      if (faction !== 'jp') synergyTags.push('kc:overseas');
      if (faction === 'de' || faction === 'it') synergyTags.push('kc:euro_axis');
      if (tInfo.lightHull) synergyTags.push('kc:light_hull');

      const accentColors = ['#94a3b8', '#38bdf8', '#a855f7', '#f59e0b', '#ef4444'];
      const artistLine = entry._artist ? `画师：${entry._artist}` : '';
      const cvLine = entry._voice_actor ? `CV：${entry._voice_actor}` : '';
      const creditMeta = [artistLine, cvLine].filter(Boolean).join(' · ');

      cards[idx] = {
        id: `kc:ship:${slug}`,
        moduleId: 'game-kancolle',
        category: 'ship',
        name: nameDisp,
        nameEn,
        subtitle: `舰C · ${tInfo.label}`,
        era: 'ww2',
        faction,
        rarity,
        yearStart: 2013,
        yearEnd: null,
        radar: [attackStat, defenseStat, mobilityStat, stealthStat, techStat, fameStat],
        traitIds: tInfo.traits,
        synergyTags,
        snapshots: [
          {
            year: 2013,
            title: `镇守府实装 · ${entry._class || '舰娘'}级`,
            quote: creditMeta || `${nameDisp}（${nameEn}），镇守府${tInfo.label}。`,
            weight: 1,
          },
        ],
        summary: `《舰队Collection》${entry._class ? `${entry._class}级` : ''}${tInfo.label}${creditMeta ? `（${creditMeta}）` : ''}。`,
        media: {
          origin: 'game_render',
          imagePath: relPath,
          silhouetteId: tInfo.sil,
          accentColor: accentColors[rarity],
          credit: {
            license: 'GAME_FAN_NONCOMMERCIAL',
            author: entry._artist || 'C2 Architecture / DMM / KCWiki',
            sourceTitle: `KanColle Character CG — ${nameEn}`,
            sourceUrl: `https://en.kancollewiki.net/${encodeURIComponent(nameEn.replace(/ /g, '_'))}`,
          },
        },
        ...(linkedCardId ? { linkedCardId } : {}),
        detail: {
          shipType: tInfo.label,
          shipClassName: `${entry._class || nameEn} 级`,
          mainArmament: creditMeta || '镇守府标准舰装',
          fate: 'active',
        },
      };

      const done = okCount + reusedCount + failCount;
      if (done % 60 === 0) {
        console.log(`  progress: ${done}/${baseShips.length} (ok=${okCount}, reused=${reusedCount}, fail=${failCount})`);
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const finalCards = cards.filter((c): c is NavalCard => c !== null);
  finalCards.sort((a, b) => b.rarity - a.rarity || a.nameEn.localeCompare(b.nameEn));
  await fs.writeFile(OUT_JSON, JSON.stringify(finalCards, null, 2) + '\n', 'utf-8');

  console.log(`\n=== KANCOLLE SYNC COMPLETE ===`);
  console.log(`Total cards: ${finalCards.length} (downloaded=${okCount}, reused=${reusedCount}, failed=${failCount})`);
  console.log(`Cross-linked to history-core: ${linkedCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
