import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  SHARD_CATEGORIES,
  SHARD_ERAS,
  SHARD_FACTIONS,
  SILHOUETTE_CATALOG,
} from '../src/data/index.ts';
import type {
  CardCategory,
  CatalogShardFile,
  CatalogShardManifest,
  CompactCardTuple,
  FactionId,
  NavalCard,
  NavalEra,
  RadarStats,
  RarityTier,
} from '../src/data/index.ts';

const UA = 'OpenCardNavalArchive/0.4 (https://ship.maashiro.cloud; open-source maritime & naval archive)';
const ROOT = process.cwd();
const CONTENT_HIST_DIR = path.join(ROOT, 'content', 'history-core');
const CATALOG_DIR = path.join(ROOT, 'public', 'catalog');
const SHARDS_DIR = path.join(CATALOG_DIR, 'shards');
const CHECKPOINT_DIR = path.join(ROOT, 'raw-assets', 'harvest-cache');

const SHARD_SIZE = 2500;
const HYDRATE_CONCURRENCY = 5;
const HYDRATE_BATCH = 50;

const BAD_FILE_REGEX =
  /\.(?:svg|pdf|tif|tiff|gif|djvu|ogv|webm|ogg|mp3|wav|flac|mid|xcf|stl|glb)$|(?:^|[_ -])(flag[_ ]of|coat[_ ]of[_ ]arms|map[_ ]of|locator|location[_ ]map|emblem|insignia|crest|seal[_ ]of|badge|patch|roundel|signature|autograph|grave|tomb|headstone|plaque|memorial[_ ]plaque|monument[_ ]plaque|diagram|schema|commons-logo|wiki[_ -]?logo|icon|symbol|banner|stamp[_ ]of|postage[_ ]stamp)/i;

const SIL_IDX_MAP = new Map<string, number>(
  SILHOUETTE_CATALOG.map((s, idx) => [s.id, idx]),
);
const CAT_IDX_MAP = new Map<CardCategory, number>(
  SHARD_CATEGORIES.map((c, idx) => [c, idx]),
);
const ERA_IDX_MAP = new Map<NavalEra, number>(
  SHARD_ERAS.map((e, idx) => [e, idx]),
);
const FAC_IDX_MAP = new Map<FactionId, number>(
  SHARD_FACTIONS.map((f, idx) => [f, idx]),
);

const COUNTRY_QID_TO_FACTION: Record<string, FactionId> = {
  // US
  Q30: 'us',
  Q11220: 'us',
  Q11224: 'us', // USCG
  // UK & Commonwealth
  Q145: 'uk',
  Q174193: 'uk',
  Q161885: 'uk',
  Q179876: 'uk',
  Q16: 'uk',
  Q408: 'uk',
  Q664: 'uk',
  Q172771: 'uk',
  Q381144: 'uk', // Royal Canadian Navy
  Q745232: 'uk', // Royal Australian Navy
  // Japan
  Q17: 'jp',
  Q188712: 'jp',
  Q219712: 'jp',
  Q730607: 'jp',
  // Germany
  Q183: 'de',
  Q7318: 'de',
  Q43287: 'de',
  Q41304: 'de',
  Q16957: 'de',
  Q150644: 'de',
  Q158268: 'de',
  Q56010: 'de',
  // Russia / USSR
  Q159: 'ru',
  Q15180: 'ru',
  Q34266: 'ru',
  Q209839: 'ru',
  Q336581: 'ru',
  Q211567: 'ru',
  // France
  Q142: 'fr',
  Q70972: 'fr',
  Q71084: 'fr',
  Q217406: 'fr',
  // Italy
  Q38: 'it',
  Q172579: 'it',
  Q4948: 'it',
  Q610237: 'it',
  Q610236: 'it',
  // Netherlands
  Q55: 'nl',
  Q170072: 'nl',
  Q461487: 'nl',
  // Spain
  Q29: 'es',
  Q80702: 'es',
  Q640872: 'es',
  // China / Korea / Pan-Asia
  Q148: 'cn',
  Q8733: 'cn',
  Q9903: 'cn',
  Q13426199: 'cn',
  Q865: 'cn',
  Q57983: 'cn',
  Q884: 'kr',
  Q28179: 'kr',
  Q423: 'kr',
  Q668: 'pan_asia',
  Q252: 'pan_asia',
  Q869: 'pan_asia',
  Q833: 'pan_asia',
  Q928: 'pan_asia',
  Q881: 'pan_asia',
  Q334: 'pan_asia',
  Q843: 'pan_asia',
  // Europe / Nordic
  Q34: 'nordic',
  Q20: 'nordic',
  Q35: 'nordic',
  Q33: 'nordic',
  Q189: 'nordic',
  Q36: 'nordic',
  Q41: 'nordic',
  Q43: 'nordic',
  Q28513: 'nordic',
  Q45: 'nordic',
  Q31: 'nordic',
  Q27: 'nordic',
  Q212: 'nordic',
  Q224: 'nordic',
  Q218: 'nordic',
  Q219: 'nordic',
  Q40: 'nordic',
  Q39: 'nordic',
  // Ancient Mediterranean
  Q12560: 'med_ancient',
  Q1747689: 'med_ancient',
  Q12544: 'med_ancient',
  Q11772: 'med_ancient',
  // Pan-America
  Q155: 'pan_america',
  Q414: 'pan_america',
  Q298: 'pan_america',
  Q96: 'pan_america',
  Q419: 'pan_america',
  Q739: 'pan_america',
  Q717: 'pan_america',
  Q77: 'pan_america',
};

interface HarvestSeed {
  qid: string;
  category: CardCategory;
  typeHint: string;
  sitelinks: number;
  commonsFile?: string;
}

interface SliceDef {
  id: string;
  category: CardCategory;
  typeHint: string;
  where: string;
  limit: number;
  allowNoP18?: boolean;
}

// 22 fast, 100% Wikidata-verified SPARQL slices covering all naval warships, submarines,
// sailing ships, ocean liners, icebreakers, merchant vessels, equipment, admirals, and battles.
const SLICES: SliceDef[] = [
  // --- CAPITAL WARSHIPS & LINE SHIPS ---
  {
    id: 'ship_capital_v2',
    category: 'ship',
    typeHint: '战列舰',
    where: '{ ?item wdt:P31 wd:Q182531 } UNION { ?item wdt:P31 wd:Q214190 } UNION { ?item wdt:P31 wd:Q847109 } UNION { ?item wdt:P31 wd:Q1051067 } UNION { ?item wdt:P31 wd:Q1410980 } UNION { ?item wdt:P31 wd:Q137823 } UNION { ?item wdt:P31 wd:Q207452 } UNION { ?item wdt:P31 wd:Q892367 } UNION { ?item wdt:P31 wd:Q892368 } UNION { ?item wdt:P31 wd:Q892492 } UNION { ?item wdt:P31 wd:Q892562 }',
    limit: 3000,
  },
  // --- CARRIERS & AMPHIBIOUS ---
  {
    id: 'ship_carriers_v2',
    category: 'ship',
    typeHint: '航空母舰',
    where: '{ ?item wdt:P31 wd:Q17205 } UNION { ?item wdt:P31 wd:Q253555 } UNION { ?item wdt:P31 wd:Q1185562 } UNION { ?item wdt:P31 wd:Q525365 } UNION { ?item wdt:P31 wd:Q11229656 } UNION { ?item wdt:P31 wd:Q474733 } UNION { ?item wdt:P31 wd:Q431622 } UNION { ?item wdt:P31 wd:Q4748200 } UNION { ?item wdt:P31 wd:Q3679597 }',
    limit: 3000,
  },
  // --- CRUISERS ---
  {
    id: 'ship_cruisers_v2',
    category: 'ship',
    typeHint: '巡洋舰',
    where: '{ ?item wdt:P31 wd:Q104843 } UNION { ?item wdt:P31 wd:Q898771 } UNION { ?item wdt:P31 wd:Q778129 } UNION { ?item wdt:P31 wd:Q847478 } UNION { ?item wdt:P31 wd:Q830335 } UNION { ?item wdt:P31 wd:Q1361980 }',
    limit: 3000,
  },
  // --- DESTROYERS & ESCORTS ---
  {
    id: 'ship_destroyers_v2',
    category: 'ship',
    typeHint: '驱逐舰',
    where: '{ ?item wdt:P31 wd:Q174736 } UNION { ?item wdt:P31 wd:Q1499623 } UNION { ?item wdt:P31 wd:Q2607934 } UNION { ?item wdt:P31 wd:Q11632531 } UNION { ?item wdt:P31 wd:Q1549739 } UNION { ?item wdt:P31 wd:Q2599160 }',
    limit: 5000,
  },
  // --- SUBMARINES & U-BOATS ---
  {
    id: 'ship_submarines_v2',
    category: 'ship',
    typeHint: '潜艇',
    where: '{ ?item wdt:P31 wd:Q2811 } UNION { ?item wdt:P31 wd:Q4818021 } UNION { ?item wdt:P31 wd:Q428661 } UNION { ?item wdt:P31 wd:Q757587 } UNION { ?item wdt:P31 wd:Q683570 } UNION { ?item wdt:P31 wd:Q757554 } UNION { ?item wdt:P31 wd:Q4367183 } UNION { ?item wdt:P31 wd:Q6134867 }',
    limit: 5000,
  },
  // --- FRIGATES, CORVETTES & SLOOPS ---
  {
    id: 'ship_frigates_v2',
    category: 'ship',
    typeHint: '护卫舰',
    where: '{ ?item wdt:P31 wd:Q161705 } UNION { ?item wdt:P31 wd:Q170013 } UNION { ?item wdt:P31 wd:Q928235 } UNION { ?item wdt:P31 wd:Q892554 } UNION { ?item wdt:P31 wd:Q892278 } UNION { ?item wdt:P31 wd:Q19292144 } UNION { ?item wdt:P31 wd:Q7439100 } UNION { ?item wdt:P31 wd:Q112149492 }',
    limit: 4500,
  },
  // --- NAVAL AUXILIARY, GUNBOATS & WARSHIPS ---
  {
    id: 'ship_naval_aux_v2',
    category: 'ship',
    typeHint: '海军舰艇',
    where: '{ ?item wdt:P31 wd:Q177597 } UNION { ?item wdt:P31 wd:Q2031121 } UNION { ?item wdt:P31 wd:Q214196 } UNION { ?item wdt:P31 wd:Q162986 } UNION { ?item wdt:P31 wd:Q15888 } UNION { ?item wdt:P31 wd:Q671079 } UNION { ?item wdt:P31 wd:Q3308902 } UNION { ?item wdt:P31 wd:Q5975567 }',
    limit: 4000,
  },
  // --- HISTORIC SAILING SHIPS & YACHTS ---
  {
    id: 'ship_sailing_v2',
    category: 'ship',
    typeHint: '历史帆船',
    where: '{ ?item wdt:P31 wd:Q170483 } UNION { ?item wdt:P31 wd:Q204577 } UNION { ?item wdt:P31 wd:Q216057 } UNION { ?item wdt:P31 wd:Q1581130 } UNION { ?item wdt:P31 wd:Q2447856 } UNION { ?item wdt:P31 wd:Q3112873 } UNION { ?item wdt:P31 wd:Q1075310 } UNION { ?item wdt:P31 wd:Q1753652 } UNION { ?item wdt:P31 wd:Q2601071 }',
    limit: 4000,
  },
  // --- OCEAN LINERS, CRUISE SHIPS & FERRIES ---
  {
    id: 'ship_liners_v2',
    category: 'ship',
    typeHint: '远洋邮轮',
    where: '{ ?item wdt:P31 wd:Q697196 } UNION { ?item wdt:P31 wd:Q39804 } UNION { ?item wdt:P31 wd:Q25653 } UNION { ?item wdt:P31 wd:Q18916020 } UNION { ?item wdt:P31 wd:Q2072352 } UNION { ?item wdt:P31 wd:Q1760328 } UNION { ?item wdt:P31 wd:Q3784092 } UNION { ?item wdt:P31 wd:Q15262 } UNION { ?item wdt:P31 wd:Q1922243 } UNION { ?item wdt:P31 wd:Q2055880 }',
    limit: 5000,
  },
  // --- MERCHANT, CONTAINER, BULK & CARGO ---
  {
    id: 'ship_cargo_v2',
    category: 'ship',
    typeHint: '远洋商船/蒸汽船',
    where: '{ ?item wdt:P31 wd:Q15276 } UNION { ?item wdt:P31 wd:Q17210 } UNION { ?item wdt:P31 wd:Q1752434 } UNION { ?item wdt:P31 wd:Q105999 } UNION { ?item wdt:P31 wd:Q12859788 } UNION { ?item wdt:P31 wd:Q1917626 } UNION { ?item wdt:P31 wd:Q402092 } UNION { ?item wdt:P31 wd:Q593485 }',
    limit: 6500,
  },
  // --- TANKERS, RORO, ICEBREAKERS & SPECIAL VESSELS ---
  {
    id: 'ship_tanker_ice_v2',
    category: 'ship',
    typeHint: '远洋油轮/特种船',
    where: '{ ?item wdt:P31 wd:Q14970 } UNION { ?item wdt:P31 wd:Q15254 } UNION { ?item wdt:P31 wd:Q14928 } UNION { ?item wdt:P31 wd:Q473932 } UNION { ?item wdt:P31 wd:Q356847 } UNION { ?item wdt:P31 wd:Q353699 } UNION { ?item wdt:P31 wd:Q1504307 } UNION { ?item wdt:P31 wd:Q1797381 } UNION { ?item wdt:P31 wd:Q1165999 } UNION { ?item wdt:P31 wd:Q15247 } UNION { ?item wdt:P31 wd:Q1151009 } UNION { ?item wdt:P31 wd:Q14978 } UNION { ?item wdt:P31 wd:Q191826 } UNION { ?item wdt:P31 wd:Q848944 }',
    limit: 5500,
  },
  // --- GENERAL VERIFIED SHIPS (Q11446) ---
  {
    id: 'ship_generic_high',
    category: 'ship',
    typeHint: '历史船只',
    where: '?item wdt:P31 wd:Q11446 . FILTER(?sl >= 3)',
    limit: 6000,
  },
  {
    id: 'ship_generic_mid',
    category: 'ship',
    typeHint: '历史船只',
    where: '?item wdt:P31 wd:Q11446 . FILTER(?sl = 2)',
    limit: 6000,
  },
  {
    id: 'ship_generic_low1',
    category: 'ship',
    typeHint: '历史船只',
    where: '?item wdt:P31 wd:Q11446 . FILTER(?sl = 1)',
    limit: 6000,
  },
  // --- NAVAL EQUIPMENT (ALL VERIFIED) ---
  {
    id: 'equip_naval_all',
    category: 'equipment',
    typeHint: '海军装备',
    where: '{ ?item wdt:P31 wd:Q511450 } UNION { ?item wdt:P31 wd:Q165363 } UNION { ?item wdt:P31 wd:Q643532 } UNION { ?item wdt:P31 wd:Q189929 } UNION { ?item wdt:P31 wd:Q106512057 } UNION { ?item wdt:P31 wd:Q753224 } UNION { ?item wdt:P31 wd:Q1261534 } UNION { ?item wdt:P31 wd:Q1153376 } UNION { ?item wdt:P31 wd:Q1028695 } UNION { ?item wdt:P279 wd:Q753224 } UNION { ?item wdt:P279 wd:Q1261534 } UNION { ?item wdt:P279 wd:Q1153376 } UNION { ?item wdt:P279 wd:Q643532 } UNION { ?item wdt:P279 wd:Q165363 } UNION { ?item wdt:P279 wd:Q511450 }',
    limit: 2500,
  },
  // --- NAVAL OFFICERS (100% VERIFIED Q10669499) ---
  {
    id: 'fig_naval_officers_v2',
    category: 'figure',
    typeHint: '海军将领',
    where: '?item wdt:P106 wd:Q10669499 .',
    limit: 3500,
  },
  // --- NAVAL BATTLES (100% VERIFIED Q1261499) ---
  {
    id: 'battle_naval_all',
    category: 'battle',
    typeHint: '经典海战',
    where: '?item wdt:P31/wdt:P279* wd:Q1261499 .',
    limit: 1500,
  },
];

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithRetry(
  url: string,
  headers: Record<string, string>,
  retries = 4,
): Promise<Response | null> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(45000) });
      if (res.status === 429 || res.status >= 500) {
        const ra = Number(res.headers.get('retry-after') || '0');
        await sleep(Math.max(1500 * (attempt + 1), ra * 1000));
        continue;
      }
      return res;
    } catch {
      await sleep(1200 * (attempt + 1));
    }
  }
  return null;
}

function parseCommonsFile(p18Uri: string): string | null {
  if (!p18Uri) return null;
  const marker = '/Special:FilePath/';
  const idx = p18Uri.indexOf(marker);
  if (idx < 0) return null;
  const raw = p18Uri.slice(idx + marker.length);
  let decoded = '';
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const clean = decoded.replace(/ /g, '_').trim();
  if (!clean || BAD_FILE_REGEX.test(clean)) return null;
  if (!/\.(?:jpg|jpeg|png|webp)$/i.test(clean)) return null;
  return clean;
}

function toWmShorthand(commonsFile: string): string {
  const md5 = crypto.createHash('md5').update(commonsFile, 'utf8').digest('hex');
  return `wm:${md5[0]}/${md5.slice(0, 2)}/${commonsFile}`;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 44);
}

function extractYearClaim(claims: Record<string, any[]>, props: string[]): number | null {
  for (const p of props) {
    const arr = claims[p];
    if (!Array.isArray(arr)) continue;
    for (const st of arr) {
      const t = st?.mainsnak?.datavalue?.value?.time;
      if (typeof t !== 'string') continue;
      const m = t.match(/^([+-]?\d{1,5})-/);
      if (m) {
        const y = parseInt(m[1], 10);
        if (!Number.isNaN(y) && y !== 0 && y >= -3000 && y <= 2030) return y;
      }
    }
  }
  return null;
}

function extractQids(claims: Record<string, any[]>, props: string[]): string[] {
  const out: string[] = [];
  for (const p of props) {
    const arr = claims[p];
    if (!Array.isArray(arr)) continue;
    for (const st of arr) {
      const id = st?.mainsnak?.datavalue?.value?.id;
      if (typeof id === 'string') out.push(id);
    }
  }
  return out;
}

function inferFaction(qids: string[], nameEn: string, desc: string): FactionId {
  for (const q of qids) {
    if (COUNTRY_QID_TO_FACTION[q]) return COUNTRY_QID_TO_FACTION[q];
  }
  const s = `${nameEn} ${desc}`;
  if (/^(USS|USNS|USCGC|CSS)\b|\bUnited States\b|\bAmerican\b|美国/i.test(s)) return 'us';
  if (/^(HMS|HMAV|RFA|HMCS|HMAS|HMNZS|RMS)\b|\bRoyal Navy\b|\bBritish\b|英国|皇家海军/i.test(s)) return 'uk';
  if (/^(IJN|JDS|JS)\b|\bJapanese\b|日本|丸$|號戰艦|驅逐艦/i.test(s)) return 'jp';
  if (/^(SMS|KMS|FGS|U-\d+)\b|\bGerman\b|\bKriegsmarine\b|德国/i.test(s)) return 'de';
  if (/\b(Soviet|Russian|Imperial Russian)\b|苏联|俄罗|俄国/i.test(s)) return 'ru';
  if (/^(FS)\b|\bFrench\b|\bMarine Nationale\b|法国/i.test(s)) return 'fr';
  if (/^(RN|ITS)\b|\bItalian\b|\bRegia Marina\b|意大利/i.test(s)) return 'it';
  if (/^(HNLMS|Hr\.Ms\.)\b|\bDutch\b|\bNetherlands\b|荷兰/i.test(s)) return 'nl';
  if (/^(SPS|ESPS)\b|\bSpanish\b|西班牙/i.test(s)) return 'es';
  if (/^(PLAN|ROCS)\b|\bChinese\b|中国|清朝|明朝/i.test(s)) return 'cn';
  if (/^(ROKS)\b|\bKorean\b|韩国|朝鲜/i.test(s)) return 'kr';
  if (/^(HSwMS|KNM|HDMS|ORP|HS|TCG|FNS)\b|\b(Swedish|Norwegian|Danish|Finnish|Polish|Greek|Turkish|Austro-Hungarian|Portuguese)\b/i.test(s)) return 'nordic';
  if (/^(ARA|BAP|BAE|ARM)\b|\b(Brazilian|Argentine|Chilean|Peruvian|Mexican)\b/i.test(s)) return 'pan_america';
  if (/^(INS|KRI|HTMS|KD|BRP|RSS)\b|\b(Indian|Indonesian|Thai|Malaysian|Philippine|Singaporean)\b/i.test(s)) return 'pan_asia';
  if (/\b(Ottoman|Roman|Byzantine|Greek galley|Carthaginian|Ancient Egypt)\b|古罗马|奥斯曼|拜占庭/i.test(s)) return 'med_ancient';
  return 'intl';
}

function eraFromYear(year: number): NavalEra {
  if (year < 1500) return 'ancient';
  if (year < 1860) return 'sail';
  if (year < 1906) return 'ironclad';
  if (year < 1923) return 'dreadnought';
  if (year < 1947) return 'ww2';
  if (year < 1992) return 'cold_war';
  return 'modern';
}

function classifyShipType(
  typeHint: string,
  nameEn: string,
  desc: string,
  era: NavalEra,
): { label: string; silId: string; baseRadar: [number, number, number, number, number] } {
  const s = `${typeHint} ${nameEn} ${desc}`.toLowerCase();
  if (/aircraft carrier|escort carrier|light carrier|航空母舰|航母/.test(s)) {
    return {
      label: era === 'modern' || era === 'cold_war' ? '现代航母' : '航空母舰',
      silId: era === 'modern' || era === 'cold_war' ? 'ship_cv_modern' : 'ship_cv_ww2',
      baseRadar: [80, 68, 78, 36, 94],
    };
  }
  if (/nuclear submarine|ballistic missile submarine|ssbn|ssn|核潜艇/.test(s)) {
    return { label: '核动力潜艇', silId: 'ship_sub_nuclear', baseRadar: [84, 70, 80, 94, 90] };
  }
  if (/submarine|u-boat|u-\d+|潜艇/.test(s)) {
    return { label: '潜艇', silId: 'ship_sub_ww2', baseRadar: [72, 50, 64, 92, 60] };
  }
  if (/battlecruiser|战列巡洋舰/.test(s)) {
    return { label: '战列巡洋舰', silId: 'ship_dreadnought', baseRadar: [88, 72, 82, 34, 62] };
  }
  if (/battleship|dreadnought|战列舰/.test(s)) {
    return {
      label: era === 'dreadnought' ? '无畏战列舰' : '主力战列舰',
      silId: era === 'dreadnought' ? 'ship_dreadnought' : 'ship_bb_ww2',
      baseRadar: [90, 88, 60, 26, 60],
    };
  }
  if (/ironclad|monitor|铁甲/.test(s)) {
    return { label: '蒸汽铁甲舰', silId: 'ship_ironclad', baseRadar: [70, 78, 46, 36, 44] };
  }
  if (/heavy cruiser|armored cruiser|重巡洋舰|装甲巡洋舰/.test(s)) {
    return { label: '重巡洋舰', silId: 'ship_ca_ww2', baseRadar: [80, 70, 80, 56, 68] };
  }
  if (/cruiser|巡洋舰/.test(s)) {
    return { label: '巡洋舰', silId: 'ship_ca_ww2', baseRadar: [74, 64, 82, 62, 70] };
  }
  if (/destroyer|驱逐舰/.test(s)) {
    return {
      label: era === 'modern' || era === 'cold_war' ? '导弹驱逐舰' : '驱逐舰',
      silId: era === 'modern' || era === 'cold_war' ? 'ship_ddg_modern' : 'ship_dd_ww2',
      baseRadar: [70, 52, 88, 80, 74],
    };
  }
  if (/frigate|corvette|sloop|护卫舰/.test(s)) {
    return {
      label: era === 'sail' ? '风帆护卫舰' : '护卫舰',
      silId: era === 'sail' ? 'ship_galleon' : era === 'modern' || era === 'cold_war' ? 'ship_ddg_modern' : 'ship_dd_ww2',
      baseRadar: [62, 54, 76, 76, 68],
    };
  }
  if (/ocean liner|cruise ship|passenger ship|ferry|邮轮|客轮/.test(s)) {
    return { label: '远洋邮轮', silId: 'ship_ironclad', baseRadar: [22, 64, 78, 32, 74] };
  }
  if (/icebreaker|破冰/.test(s)) {
    return { label: '破冰船', silId: 'ship_ironclad', baseRadar: [34, 86, 62, 38, 76] };
  }
  if (/research|hospital|training|科考|测量|医院/.test(s)) {
    return { label: '科考/特种船', silId: 'ship_ddg_modern', baseRadar: [26, 56, 66, 52, 86] };
  }
  if (/ship of the line|galleon|clipper|schooner|barque|brig|tall ship|sailing|风帆|帆船|盖伦/.test(s)) {
    return {
      label: era === 'ancient' ? '古代桨帆战船' : '风帆战舰/帆船',
      silId: era === 'ancient' ? 'ship_trireme' : 'ship_galleon',
      baseRadar: [54, 52, 56, 58, 52],
    };
  }
  if (/cargo|merchant|container|tanker|liberty ship|freighter|steamship|tugboat|trawler|商船|货轮|油轮|蒸汽船/.test(s)) {
    return { label: '远洋商船/蒸汽船', silId: 'ship_ironclad', baseRadar: [24, 58, 56, 44, 56] };
  }
  if (/minesweeper|patrol|gunboat|torpedo boat|landing|炮艇|扫雷|巡逻/.test(s)) {
    return { label: '炮艇/巡逻舰', silId: 'ship_dd_ww2', baseRadar: [56, 42, 78, 84, 62] };
  }
  if (era === 'ancient') {
    return { label: '古代战船', silId: 'ship_trireme', baseRadar: [52, 48, 56, 60, 44] };
  }
  if (era === 'sail') {
    return { label: '历史风帆船', silId: 'ship_galleon', baseRadar: [50, 50, 56, 54, 50] };
  }
  return {
    label: typeHint || '历史舰船',
    silId: era === 'modern' || era === 'cold_war' ? 'ship_ddg_modern' : 'ship_ironclad',
    baseRadar: [54, 54, 64, 58, 60],
  };
}

function assignRarity(sitelinks: number, category: CardCategory, typeLabel: string): RarityTier {
  const isCapital = /战列舰|航空母舰|现代航母|核动力潜艇|战列巡洋舰/.test(typeLabel);
  if (category === 'battle') {
    if (sitelinks >= 42) return 4;
    if (sitelinks >= 26) return 3;
    if (sitelinks >= 15) return 2;
    if (sitelinks >= 7) return 1;
    return 0;
  }
  if (category === 'figure') {
    if (sitelinks >= 55) return 4;
    if (sitelinks >= 32) return 3;
    if (sitelinks >= 16) return 2;
    if (sitelinks >= 7) return 1;
    return 0;
  }
  if (category === 'equipment') {
    if (sitelinks >= 38) return 4;
    if (sitelinks >= 22) return 3;
    if (sitelinks >= 12) return 2;
    if (sitelinks >= 5) return 1;
    return 0;
  }
  // Ships: balanced distribution across 25k–35k ships (~1% UR, ~4% SSR, ~14% SR, ~30% R, ~51% N)
  if (sitelinks >= 38 || (isCapital && sitelinks >= 30)) return 4;
  if (sitelinks >= 22 || (isCapital && sitelinks >= 17)) return 3;
  if (sitelinks >= 10 || (isCapital && sitelinks >= 8)) return 2;
  if (sitelinks >= 4) return 1;
  return 0;
}

function computeRadar(
  base: [number, number, number, number, number],
  rarity: RarityTier,
  sitelinks: number,
  seed: number,
): RadarStats {
  const jitter = (offset: number) => ((seed >> offset) % 13) - 6;
  const rBoost = rarity * 3;
  const clamp = (v: number) => Math.max(15, Math.min(99, Math.round(v)));
  const fame = clamp(42 + rarity * 12 + Math.min(20, Math.floor(sitelinks / 2)));
  return [
    clamp(base[0] + rBoost + jitter(0)),
    clamp(base[1] + rBoost + jitter(4)),
    clamp(base[2] + rBoost + jitter(8)),
    clamp(base[3] + rBoost + jitter(12)),
    clamp(base[4] + rBoost + jitter(16)),
    fame,
  ];
}

async function runSparqlSlice(slice: SliceDef): Promise<HarvestSeed[]> {
  const cachePath = path.join(CHECKPOINT_DIR, `slice_${slice.id}.json`);
  try {
    const cached = JSON.parse(await fs.readFile(cachePath, 'utf-8')) as HarvestSeed[];
    if (Array.isArray(cached) && cached.length > 0) {
      console.log(`  [cache] ${slice.id}: ${cached.length} seeds`);
      return cached;
    }
  } catch {
    // Not cached yet
  }

  const q = `
    SELECT ?item (SAMPLE(?img) AS ?pic) (MAX(?sl) AS ?sitelinks) WHERE {
      ${slice.where}
      ?item wdt:P18 ?img ;
            wikibase:sitelinks ?sl .
    }
    GROUP BY ?item
    ORDER BY DESC(?sitelinks)
    LIMIT ${slice.limit}
  `;
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`;
  const res = await fetchWithRetry(
    url,
    { 'User-Agent': UA, Accept: 'application/sparql-results+json' },
    4,
  );
  if (!res || !res.ok) {
    console.warn(`  [warn] slice ${slice.id} failed (${res?.status ?? 'timeout'})`);
    return [];
  }
  const data = (await res.json()) as {
    results?: { bindings?: Array<Record<string, { value: string }>> };
  };
  const out: HarvestSeed[] = [];
  for (const row of data.results?.bindings || []) {
    const qid = row.item?.value?.split('/').pop() || '';
    const file = parseCommonsFile(row.pic?.value || '');
    if (!qid || !file) continue;
    out.push({
      qid,
      category: slice.category,
      typeHint: slice.typeHint,
      sitelinks: Number(row.sitelinks?.value || 1),
      commonsFile: file,
    });
  }
  await fs.mkdir(CHECKPOINT_DIR, { recursive: true });
  await fs.writeFile(cachePath, JSON.stringify(out), 'utf-8');
  console.log(`  [fetched] ${slice.id}: ${out.length} valid-image seeds`);
  return out;
}

/**
 * Multi-Wiki supplemental pass: pull lead page images from multiple Wikipedia editions
 * (en/zh/ja/de/ru/fr) for notable naval vessels / maritime ships that lacked a Commons P18 claim.
 */
async function harvestMultiWikiBonus(
  existingQids: Set<string>,
  existingNames: Set<string>,
): Promise<CompactCardTuple[]> {
  const cachePath = path.join(CHECKPOINT_DIR, 'multiwiki_bonus.json');
  try {
    const cached = JSON.parse(await fs.readFile(cachePath, 'utf-8')) as CompactCardTuple[];
    if (Array.isArray(cached) && cached.length > 0) {
      console.log(`  [cache] multiwiki bonus: ${cached.length} cards`);
      return cached;
    }
  } catch {
    // Fresh fetch
  }

  // Find notable naval warships / ships WITH Wikipedia sitelinks but WITHOUT P18 on Wikidata
  const q = `
    SELECT ?item (MAX(?sl) AS ?sitelinks) WHERE {
      { ?item wdt:P31 wd:Q174736 } UNION { ?item wdt:P31 wd:Q2811 } UNION { ?item wdt:P31 wd:Q161705 } UNION { ?item wdt:P31 wd:Q104843 } UNION { ?item wdt:P31 wd:Q182531 } UNION { ?item wdt:P31 wd:Q17205 }
      FILTER NOT EXISTS { ?item wdt:P18 ?anyImg }
      ?item wikibase:sitelinks ?sl .
      FILTER(?sl >= 4)
    }
    GROUP BY ?item
    ORDER BY DESC(?sitelinks)
    LIMIT 1800
  `;
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`;
  const res = await fetchWithRetry(
    url,
    { 'User-Agent': UA, Accept: 'application/sparql-results+json' },
    3,
  );
  if (!res || !res.ok) {
    console.warn(`  [warn] multiwiki SPARQL failed (${res?.status ?? 'timeout'})`);
    return [];
  }
  const data = (await res.json()) as {
    results?: { bindings?: Array<Record<string, { value: string }>> };
  };
  const qids: Array<{ qid: string; sl: number }> = [];
  for (const r of data.results?.bindings || []) {
    const qid = r.item?.value?.split('/').pop() || '';
    if (qid && !existingQids.has(qid)) {
      qids.push({ qid, sl: Number(r.sitelinks?.value || 4) });
    }
  }
  if (qids.length === 0) return [];

  // Hydrate sitelinks + labels from Wikidata
  const wikiCandidates: Array<{
    qid: string;
    sl: number;
    wiki: string;
    title: string;
    nameZh: string;
    nameEn: string;
    desc: string;
    faction: FactionId;
    yearStart: number;
    yearEnd: number | null;
  }> = [];

  const WIKI_ORDER = ['enwiki', 'zhwiki', 'jawiki', 'dewiki', 'ruwiki', 'frwiki'] as const;
  for (let i = 0; i < qids.length; i += 50) {
    const batch = qids.slice(i, i + 50);
    const wurl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch.map((b) => b.qid).join('|')}&props=labels|descriptions|claims|sitelinks&languages=zh-hans|zh-cn|zh|en&format=json`;
    const wres = await fetchWithRetry(wurl, { 'User-Agent': UA }, 3);
    if (!wres || !wres.ok) continue;
    const wjson = (await wres.json()) as { entities?: Record<string, any> };
    for (const item of batch) {
      const ent = wjson.entities?.[item.qid];
      if (!ent || ent.missing) continue;
      const sls = ent.sitelinks || {};
      let chosenWiki = '';
      let chosenTitle = '';
      for (const wk of WIKI_ORDER) {
        if (sls[wk]?.title) {
          chosenWiki = wk.replace('wiki', '');
          chosenTitle = sls[wk].title;
          break;
        }
      }
      if (!chosenWiki || !chosenTitle) continue;
      const labels = ent.labels || {};
      const descs = ent.descriptions || {};
      const claims = ent.claims || {};
      const nameEn = (labels.en?.value || chosenTitle).trim();
      const nameZh = (labels['zh-hans']?.value || labels['zh-cn']?.value || labels.zh?.value || nameEn).trim();
      if (!nameEn || /^(list of|category:|template:)/i.test(nameEn)) continue;
      if (existingNames.has(nameEn.toLowerCase())) continue;
      const desc = `${descs['zh-hans']?.value || descs.zh?.value || ''} ${descs.en?.value || ''}`.trim();
      const qidClaims = extractQids(claims, ['P17', 'P137', 'P495']);
      const faction = inferFaction(qidClaims, nameEn, desc);
      let yearStart = extractYearClaim(claims, ['P729', 'P571', 'P793']);
      if (yearStart === null) {
        const ym = desc.match(/\b(1[5-9]\d{2}|20[0-2]\d)\b/);
        yearStart = ym ? Number(ym[1]) : 1940;
      }
      const yearEnd = extractYearClaim(claims, ['P730', 'P576']);
      wikiCandidates.push({
        qid: item.qid,
        sl: item.sl,
        wiki: chosenWiki,
        title: chosenTitle,
        nameZh,
        nameEn,
        desc,
        faction,
        yearStart,
        yearEnd: yearEnd && yearEnd >= yearStart ? yearEnd : null,
      });
    }
    await sleep(60);
  }

  // Query each Wikipedia edition's pageimages API in batches of 45
  const byWiki = new Map<string, typeof wikiCandidates>();
  for (const c of wikiCandidates) {
    const arr = byWiki.get(c.wiki) || [];
    arr.push(c);
    byWiki.set(c.wiki, arr);
  }

  const tuples: CompactCardTuple[] = [];
  for (const [lang, items] of byWiki.entries()) {
    for (let i = 0; i < items.length; i += 45) {
      const chunk = items.slice(i, i + 45);
      const titles = chunk.map((c) => c.title).join('|');
      const api = `https://${lang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&prop=pageimages&pithumbsize=500&format=json`;
      const pres = await fetchWithRetry(api, { 'User-Agent': UA }, 3);
      if (!pres || !pres.ok) continue;
      const pjson = (await pres.json()) as {
        query?: {
          normalized?: Array<{ from: string; to: string }>;
          pages?: Record<string, { title?: string; thumbnail?: { source?: string; width?: number; height?: number } }>;
        };
      };
      const thumbByTitle = new Map<string, string>();
      for (const page of Object.values(pjson.query?.pages || {})) {
        const src = page.thumbnail?.source;
        if (!src || !page.title) continue;
        if ((page.thumbnail?.width ?? 0) < 240) continue;
        if (BAD_FILE_REGEX.test(src)) continue;
        thumbByTitle.set(page.title, src);
      }
      for (const norm of pjson.query?.normalized || []) {
        const hit = thumbByTitle.get(norm.to);
        if (hit) thumbByTitle.set(norm.from, hit);
      }

      for (const c of chunk) {
        const thumbUrl = thumbByTitle.get(c.title);
        if (!thumbUrl) continue;
        const era = eraFromYear(c.yearStart);
        const shipInfo = classifyShipType('海军舰艇', c.nameEn, c.desc, era);
        const rarity = assignRarity(c.sl, 'ship', shipInfo.label);
        const seed = hashSeed(c.qid);
        const radar = computeRadar(shipInfo.baseRadar, rarity, c.sl, seed);
        const slug = `${slugify(c.nameEn) || c.qid.toLowerCase()}_${c.qid.toLowerCase()}`;
        existingQids.add(c.qid);
        existingNames.add(c.nameEn.toLowerCase());
        tuples.push([
          slug,
          CAT_IDX_MAP.get('ship')!,
          c.nameZh,
          c.nameEn === c.nameZh ? '' : c.nameEn,
          ERA_IDX_MAP.get(era)!,
          FAC_IDX_MAP.get(c.faction)!,
          rarity,
          c.yearStart,
          c.yearEnd,
          radar,
          shipInfo.label,
          thumbUrl,
          SIL_IDX_MAP.get(shipInfo.silId) ?? 0,
          c.desc.slice(0, 140),
          `${lang.toUpperCase()} Wiki`,
        ]);
      }
      await sleep(70);
    }
  }

  await fs.mkdir(CHECKPOINT_DIR, { recursive: true });
  await fs.writeFile(cachePath, JSON.stringify(tuples), 'utf-8');
  console.log(`  [multiwiki] added ${tuples.length} multi-edition Wikipedia illustrated ships`);
  return tuples;
}

async function loadExistingCoreIndex(): Promise<{
  ids: Set<string>;
  names: Set<string>;
  existingShardsLocalImages: Map<string, string>;
}> {
  const ids = new Set<string>();
  const names = new Set<string>();
  const dirs = ['ships', 'equipment', 'figures', 'battles'];
  for (const sub of dirs) {
    const fullDir = path.join(CONTENT_HIST_DIR, sub);
    const files = await fs.readdir(fullDir);
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      const arr = JSON.parse(await fs.readFile(path.join(fullDir, f), 'utf-8')) as NavalCard[];
      for (const c of arr) {
        ids.add(c.id);
        names.add(c.nameEn.toLowerCase().trim());
        names.add(c.name.toLowerCase().trim());
      }
    }
  }

  // Preserve any already locally cached WebP paths from existing shards across re-runs
  const existingShardsLocalImages = new Map<string, string>();
  try {
    const shardFiles = await fs.readdir(SHARDS_DIR);
    for (const f of shardFiles) {
      if (!f.endsWith('.json')) continue;
      const sf = JSON.parse(await fs.readFile(path.join(SHARDS_DIR, f), 'utf-8')) as CatalogShardFile;
      for (const t of sf.cards || []) {
        if (typeof t[11] === 'string' && t[11].startsWith('assets/cards/')) {
          try {
            await fs.access(path.join(ROOT, 'public', t[11]));
            existingShardsLocalImages.set(t[0], t[11]);
          } catch {
            // Skip missing disk file
          }
        }
      }
    }
  } catch {
    // First harvest
  }

  return { ids, names, existingShardsLocalImages };
}

async function main(): Promise<void> {
  console.log('=== OpenCard v0.4 Full Maritime & Naval Encyclopedia Harvester ===');
  await fs.mkdir(CHECKPOINT_DIR, { recursive: true });
  await fs.mkdir(SHARDS_DIR, { recursive: true });

  const { ids: coreIds, names: coreNames, existingShardsLocalImages } = await loadExistingCoreIndex();
  console.log(`Loaded existing core history index: ${coreIds.size} cards, ${existingShardsLocalImages.size} preserved local WebPs.`);

  // 1. Collect all unique QIDs across 18 fast SPARQL slices
  const seedMap = new Map<string, HarvestSeed>();
  for (const slice of SLICES) {
    const rows = await runSparqlSlice(slice);
    for (const r of rows) {
      const prev = seedMap.get(r.qid);
      if (!prev) {
        seedMap.set(r.qid, r);
      } else if (prev.typeHint === '历史船只' && r.typeHint !== '历史船只') {
        seedMap.set(r.qid, r);
      }
    }
    await sleep(200);
  }
  const allSeeds = Array.from(seedMap.values()).sort((a, b) => b.sitelinks - a.sitelinks);
  console.log(`Total unique Wikidata illustrated seeds across all slices: ${allSeeds.length}`);

  // 2. Hydrate entities in parallel batches of 50 (with checkpoint)
  const hydratedCachePath = path.join(CHECKPOINT_DIR, 'hydrated_tuples.json');
  let tuples: CompactCardTuple[] = [];
  let useCachedHydrated = false;
  try {
    const stat = await fs.stat(hydratedCachePath);
    if (stat.size > 100000 && !process.argv.includes('--force-hydrate')) {
      tuples = JSON.parse(await fs.readFile(hydratedCachePath, 'utf-8')) as CompactCardTuple[];
      console.log(`Loaded ${tuples.length} hydrated tuples from checkpoint.`);
      useCachedHydrated = true;
    }
  } catch {
    // Fresh hydration
  }

  const seenQids = new Set<string>();
  const seenNames = new Set<string>(coreNames);
  const usedShortIds = new Set<string>();

  if (!useCachedHydrated) {
    const batches: HarvestSeed[][] = [];
    for (let i = 0; i < allSeeds.length; i += HYDRATE_BATCH) {
      batches.push(allSeeds.slice(i, i + HYDRATE_BATCH));
    }
    console.log(`Hydrating ${allSeeds.length} entities in ${batches.length} batches (${HYDRATE_CONCURRENCY} workers)...`);

    const hydratedBuckets: CompactCardTuple[][] = new Array(batches.length);
    let batchCursor = 0;
    let doneBatches = 0;

    const worker = async (): Promise<void> => {
      while (batchCursor < batches.length) {
        const bIdx = batchCursor++;
        const chunk = batches[bIdx];
        const qids = chunk.map((s) => s.qid).join('|');
        const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qids}&props=labels|descriptions|claims&languages=zh-hans|zh-cn|zh|en&format=json`;
        const res = await fetchWithRetry(url, { 'User-Agent': UA }, 4);
        const localOut: CompactCardTuple[] = [];

        if (res && res.ok) {
          const data = (await res.json()) as { entities?: Record<string, any> };
          for (const seed of chunk) {
            const ent = data.entities?.[seed.qid];
            if (!ent || ent.missing) continue;
            const labels = ent.labels || {};
            const descs = ent.descriptions || {};
            const claims = ent.claims || {};

            const nameEn = String(labels.en?.value || labels['zh-hans']?.value || labels.zh?.value || '').trim();
            const nameZh = String(
              labels['zh-hans']?.value || labels['zh-cn']?.value || labels.zh?.value || nameEn,
            ).trim();
            if (!nameEn || /^Q\d+$/.test(nameEn)) continue;
            if (/^(list of|category:|template:|ship class|class of|index of|wikimedia)/i.test(nameEn)) continue;

            const descZh = String(descs['zh-hans']?.value || descs['zh-cn']?.value || descs.zh?.value || '').trim();
            const descEn = String(descs.en?.value || '').trim();
            const combinedDesc = `${descZh} ${descEn}`.trim();
            // Skip fictional ships / video games / movies / albums / ship classes
            if (/\b(fictional|video game|film|movie|novel|album|song|painting by|stamp|ship class|class of)\b/i.test(descEn)) {
              if (seed.category === 'ship') continue;
            }

            let yearStart =
              seed.category === 'figure'
                ? extractYearClaim(claims, ['P569'])
                : seed.category === 'battle'
                  ? extractYearClaim(claims, ['P585', 'P580'])
                  : extractYearClaim(claims, ['P729', 'P571', 'P793']);
            if (yearStart === null) {
              const m = combinedDesc.match(/\b(1[4-9]\d{2}|20[0-2]\d)\b/);
              yearStart = m ? Number(m[1]) : seed.category === 'battle' ? 1942 : 1930;
            }
            let yearEnd =
              seed.category === 'figure'
                ? extractYearClaim(claims, ['P570'])
                : seed.category === 'battle'
                  ? yearStart
                  : extractYearClaim(claims, ['P730', 'P576']);
            if (yearEnd !== null && yearEnd < yearStart) yearEnd = null;

            const era = eraFromYear(yearStart);
            const countryQids = extractQids(claims, ['P17', 'P27', 'P495', 'P137']);
            const faction = inferFaction(countryQids, nameEn, combinedDesc);

            let typeLabel = seed.typeHint;
            let silId = 'ship_ironclad';
            let baseRadar: [number, number, number, number, number] = [56, 56, 62, 56, 58];
            let extra = '';

            if (seed.category === 'ship') {
              const info = classifyShipType(seed.typeHint, nameEn, combinedDesc, era);
              typeLabel = info.label;
              silId = info.silId;
              baseRadar = info.baseRadar;
            } else if (seed.category === 'equipment') {
              const s = `${nameEn} ${combinedDesc}`.toLowerCase();
              if (/missile|导弹/.test(s)) {
                typeLabel = '反舰/防空导弹';
                silId = 'equip_missile';
                baseRadar = [88, 60, 86, 82, 84];
              } else if (/torpedo|鱼雷/.test(s)) {
                typeLabel = '海军鱼雷';
                silId = 'equip_torpedo';
                baseRadar = [86, 56, 76, 84, 72];
              } else if (/aircraft|fighter|bomber|flying boat|seaplane|战机|飞艇|水上飞机/.test(s)) {
                typeLabel = '海军舰载机/水上机';
                silId = 'equip_aircraft';
                baseRadar = [78, 66, 86, 74, 88];
              } else if (/radar|sonar|雷达|声呐/.test(s)) {
                typeLabel = '海军雷达/声呐';
                silId = 'equip_radar';
                baseRadar = [58, 70, 74, 92, 94];
              } else {
                typeLabel = '海军舰炮/武备';
                silId = 'equip_cannon';
                baseRadar = [84, 72, 68, 54, 70];
              }
            } else if (seed.category === 'figure') {
              typeLabel = '海军将领';
              silId =
                era === 'ancient'
                  ? 'fig_ancient_commander'
                  : era === 'sail' || era === 'ironclad'
                    ? 'fig_admiral_sail'
                    : 'fig_admiral_modern';
              baseRadar = [78, 74, 72, 76, 74];
            } else {
              typeLabel = '经典海战';
              silId =
                era === 'ancient' || era === 'sail'
                  ? 'battle_sail_clash'
                  : era === 'ww2' || era === 'cold_war' || era === 'modern'
                    ? 'battle_carrier_air'
                    : 'battle_fleet_line';
              baseRadar = [80, 74, 76, 70, 78];
            }

            const rarity = assignRarity(seed.sitelinks, seed.category, typeLabel);
            const hSeed = hashSeed(seed.qid);
            const radar = computeRadar(baseRadar, rarity, seed.sitelinks, hSeed);
            const shortSlug = `${slugify(nameEn) || seed.qid.toLowerCase()}_${seed.qid.toLowerCase()}`;
            const imgRef = seed.commonsFile ? toWmShorthand(seed.commonsFile) : '';
            const summary = (descZh || descEn || `${typeLabel}`).slice(0, 140);

            const tuple: CompactCardTuple = extra
              ? [
                  shortSlug,
                  CAT_IDX_MAP.get(seed.category)!,
                  nameZh,
                  nameEn === nameZh ? '' : nameEn,
                  ERA_IDX_MAP.get(era)!,
                  FAC_IDX_MAP.get(faction)!,
                  rarity,
                  yearStart,
                  yearEnd,
                  radar,
                  typeLabel,
                  imgRef,
                  SIL_IDX_MAP.get(silId) ?? 0,
                  summary,
                  extra,
                ]
              : [
                  shortSlug,
                  CAT_IDX_MAP.get(seed.category)!,
                  nameZh,
                  nameEn === nameZh ? '' : nameEn,
                  ERA_IDX_MAP.get(era)!,
                  FAC_IDX_MAP.get(faction)!,
                  rarity,
                  yearStart,
                  yearEnd,
                  radar,
                  typeLabel,
                  imgRef,
                  SIL_IDX_MAP.get(silId) ?? 0,
                  summary,
                ];
            localOut.push(tuple);
          }
        }
        hydratedBuckets[bIdx] = localOut;
        doneBatches += 1;
        if (doneBatches % 50 === 0 || doneBatches === batches.length) {
          console.log(`  hydrated ${doneBatches}/${batches.length} batches...`);
        }
        await sleep(45);
      }
    };

    await Promise.all(Array.from({ length: HYDRATE_CONCURRENCY }, () => worker()));

    // Deduplicate against core cards & within harvest
    for (const bucket of hydratedBuckets) {
      if (!bucket) continue;
      for (const t of bucket) {
        const cat = SHARD_CATEGORIES[t[1]];
        const prefix = cat === 'equipment' ? 'equip' : cat === 'figure' ? 'fig' : cat;
        const fullId = `hist:${prefix}:${t[0]}`;
        const nameKey = (t[3] || t[2]).toLowerCase().trim();
        const qidPart = t[0].split('_').pop()?.toUpperCase() || '';
        if (coreIds.has(fullId) || seenNames.has(nameKey) || usedShortIds.has(fullId)) continue;
        seenNames.add(nameKey);
        if (qidPart.startsWith('Q')) seenQids.add(qidPart);
        usedShortIds.add(fullId);
        // Restore local WebP path if already downloaded in a prior cache run
        const preservedLocal = existingShardsLocalImages.get(t[0]);
        if (preservedLocal) t[11] = preservedLocal;
        tuples.push(t);
      }
    }

    await fs.writeFile(hydratedCachePath, JSON.stringify(tuples), 'utf-8');
    console.log(`Saved ${tuples.length} unique Wikidata tuples to checkpoint.`);
  } else {
    for (const t of tuples) {
      const qidPart = t[0].split('_').pop()?.toUpperCase() || '';
      if (qidPart.startsWith('Q')) seenQids.add(qidPart);
      seenNames.add((t[3] || t[2]).toLowerCase().trim());
      const preservedLocal = existingShardsLocalImages.get(t[0]);
      if (preservedLocal) t[11] = preservedLocal;
    }
  }

  // 3. Multi-Wiki Wikipedia pageimages bonus harvest
  const multiWikiTuples = await harvestMultiWikiBonus(seenQids, seenNames);
  for (const t of multiWikiTuples) {
    const preservedLocal = existingShardsLocalImages.get(t[0]);
    if (preservedLocal) t[11] = preservedLocal;
    tuples.push(t);
  }

  // 4. Sort globally by rarity DESC then yearStart ASC so high-rarity cards appear in shard-000 first!
  tuples.sort((a, b) => b[6] - a[6] || a[7] - b[7]);

  // 5. Clear old shards and write fresh compact shards + manifest
  const oldFiles = await fs.readdir(SHARDS_DIR);
  for (const f of oldFiles) {
    if (f.endsWith('.json')) await fs.unlink(path.join(SHARDS_DIR, f));
  }

  const shardMetas: CatalogShardManifest['shards'] = [];
  let localCount = 0;
  let remoteCount = 0;
  const catCounts: Record<string, number> = { ship: 0, equipment: 0, figure: 0, battle: 0 };
  const rarityTotals: [number, number, number, number, number] = [0, 0, 0, 0, 0];

  for (let i = 0; i < tuples.length; i += SHARD_SIZE) {
    const slice = tuples.slice(i, i + SHARD_SIZE);
    const shardIdx = Math.floor(i / SHARD_SIZE);
    const shardId = `history-${String(shardIdx).padStart(3, '0')}`;
    const fileName = `${shardId}.json`;
    const rCounts: [number, number, number, number, number] = [0, 0, 0, 0, 0];

    for (const t of slice) {
      rCounts[t[6]] += 1;
      rarityTotals[t[6]] += 1;
      catCounts[SHARD_CATEGORIES[t[1]]] += 1;
      if (t[11].startsWith('assets/cards/')) localCount += 1;
      else if (t[11]) remoteCount += 1;
    }

    const shardFile: CatalogShardFile = {
      schemaVersion: 1,
      shardId,
      moduleId: 'history-core',
      cards: slice,
    };
    await fs.writeFile(path.join(SHARDS_DIR, fileName), JSON.stringify(shardFile), 'utf-8');
    shardMetas.push({
      id: shardId,
      moduleId: 'history-core',
      file: `catalog/shards/${fileName}`,
      count: slice.length,
      rarityCounts: rCounts,
    });
  }

  const manifest: CatalogShardManifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    totalExternalCards: tuples.length,
    localWebpBudgetMB: 600,
    localWebpCount: localCount,
    remoteCdnCount: remoteCount,
    shards: shardMetas,
  };
  await fs.writeFile(path.join(CATALOG_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');

  console.log('\n=== HARVEST COMPLETE ===');
  console.log(`External shard cards : ${tuples.length}`);
  console.log(`Total shards written : ${shardMetas.length} (${SHARD_SIZE}/shard)`);
  console.log(`By category          : ship=${catCounts.ship}, equip=${catCounts.equipment}, fig=${catCounts.figure}, battle=${catCounts.battle}`);
  console.log(`By rarity (N..UR)    : N=${rarityTotals[0]}, R=${rarityTotals[1]}, SR=${rarityTotals[2]}, SSR=${rarityTotals[3]}, UR=${rarityTotals[4]}`);
  console.log(`Image split          : localWebp=${localCount}, remoteCdn=${remoteCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
