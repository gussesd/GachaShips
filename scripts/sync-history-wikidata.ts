import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CardCategory,
  EquipmentType,
  FactionId,
  FigureRole,
  MediaCredit,
  NavalCard,
  NavalEra,
  RarityTier,
  ShipFate,
} from '../src/data/types.ts';

const UA = 'OpenCardNavalArchive/0.2 (https://github.com/opencard; open-source educational naval archive)';
const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, 'content', 'history-core');
const RAW_DIR = path.join(ROOT, 'raw-assets', 'history');
const CREDIT_PATH = path.join(CONTENT_DIR, 'assets-credit.json');

const BAD_FILE_REGEX =
  /\.(?:svg|pdf|tif|tiff|gif|djvu|ogv|webm)$|(?:^|[_ -])(flag[_ ]of|coat[_ ]of[_ ]arms|map[_ ]of|locator|location[_ ]map|emblem|insignia|crest|seal[_ ]of|badge|patch|roundel|signature|autograph|grave|tomb|headstone|plaque|memorial[_ ]plaque|monument[_ ]plaque|diagram|schema|map\b|chart\b|plan\b|blueprint[_ ]text|commons-logo|wiki)/i;

const ALLOWED_LICENSE_PATTERNS: Array<{ match: RegExp; normalized: MediaCredit['license'] }> = [
  { match: /\bCC0\b|public\s*domain\s*dedication/i, normalized: 'CC0' },
  { match: /\bPD\b|public\s*domain|no\s*known\s*copyright/i, normalized: 'PD' },
  { match: /CC[- ]BY[- ]SA/i, normalized: 'CC-BY-SA' },
  { match: /CC[- ]BY/i, normalized: 'CC-BY' },
];

const COUNTRY_QID_TO_FACTION: Record<string, { faction: FactionId; label: string }> = {
  Q30: { faction: 'us', label: '美国' },
  Q145: { faction: 'uk', label: '英国' },
  Q174193: { faction: 'uk', label: '英国' },
  Q161885: { faction: 'uk', label: '英国' },
  Q16: { faction: 'uk', label: '加拿大' },
  Q408: { faction: 'uk', label: '澳大利亚' },
  Q664: { faction: 'uk', label: '新西兰' },
  Q17: { faction: 'jp', label: '日本' },
  Q188712: { faction: 'jp', label: '大日本帝国' },
  Q183: { faction: 'de', label: '德国' },
  Q7318: { faction: 'de', label: '德国' },
  Q43287: { faction: 'de', label: '德意志帝国' },
  Q41304: { faction: 'de', label: '德国' },
  Q159: { faction: 'ru', label: '俄罗斯' },
  Q15180: { faction: 'ru', label: '苏联' },
  Q34266: { faction: 'ru', label: '俄罗斯帝国' },
  Q142: { faction: 'fr', label: '法国' },
  Q70972: { faction: 'fr', label: '法国' },
  Q71084: { faction: 'fr', label: '法兰西帝国' },
  Q38: { faction: 'it', label: '意大利' },
  Q172579: { faction: 'it', label: '意大利王国' },
  Q4948: { faction: 'it', label: '威尼斯共和国' },
  Q55: { faction: 'nl', label: '荷兰' },
  Q170072: { faction: 'nl', label: '荷兰共和国' },
  Q29: { faction: 'es', label: '西班牙' },
  Q80702: { faction: 'es', label: '西班牙帝国' },
  Q148: { faction: 'cn', label: '中国' },
  Q8733: { faction: 'cn', label: '清朝' },
  Q9903: { faction: 'cn', label: '明朝' },
  Q13426199: { faction: 'cn', label: '中华民国' },
  Q865: { faction: 'cn', label: '中国台湾' },
  Q884: { faction: 'kr', label: '韩国' },
  Q28179: { faction: 'kr', label: '朝鲜王朝' },
  Q34: { faction: 'nordic', label: '瑞典' },
  Q20: { faction: 'nordic', label: '挪威' },
  Q35: { faction: 'nordic', label: '丹麦' },
  Q33: { faction: 'nordic', label: '芬兰' },
  Q36: { faction: 'nordic', label: '波兰' },
  Q41: { faction: 'nordic', label: '希腊' },
  Q43: { faction: 'nordic', label: '土耳其' },
  Q12560: { faction: 'med_ancient', label: '奥斯曼帝国' },
  Q28513: { faction: 'nordic', label: '奥匈帝国' },
  Q45: { faction: 'nordic', label: '葡萄牙' },
  Q1747689: { faction: 'med_ancient', label: '古罗马' },
  Q12544: { faction: 'med_ancient', label: '拜占庭帝国' },
  Q155: { faction: 'pan_america', label: '巴西' },
  Q414: { faction: 'pan_america', label: '阿根廷' },
  Q298: { faction: 'pan_america', label: '智利' },
  Q668: { faction: 'pan_asia', label: '印度' },
  Q252: { faction: 'pan_asia', label: '印尼' },
  Q869: { faction: 'pan_asia', label: '泰国' },
  // Major navy operator QIDs (P137) so warships with operator-only claims map cleanly
  Q11220: { faction: 'us', label: '美国' },
  Q172771: { faction: 'uk', label: '英国' },
  Q219712: { faction: 'jp', label: '日本' },
  Q730607: { faction: 'jp', label: '日本' },
  Q150644: { faction: 'de', label: '德国' },
  Q158268: { faction: 'de', label: '德意志帝国' },
  Q56010: { faction: 'de', label: '德国' },
  Q209839: { faction: 'ru', label: '苏联' },
  Q336581: { faction: 'ru', label: '俄罗斯帝国' },
  Q211567: { faction: 'ru', label: '俄罗斯' },
  Q217406: { faction: 'fr', label: '法国' },
  Q610237: { faction: 'it', label: '意大利' },
  Q610236: { faction: 'it', label: '意大利' },
  Q461487: { faction: 'nl', label: '荷兰' },
  Q640872: { faction: 'es', label: '西班牙' },
  Q57983: { faction: 'cn', label: '中国' },
};

const TYPE_QID_LABEL: Record<string, string> = {
  Q182531: 'battleship',
  Q214190: 'battlecruiser',
  Q17205: 'aircraft carrier',
  Q104843: 'cruiser',
  Q898771: 'heavy cruiser',
  Q778129: 'light cruiser',
  Q174736: 'destroyer',
  Q2811: 'submarine',
  Q757554: 'nuclear submarine',
  Q161705: 'frigate',
  Q170013: 'corvette',
  Q207452: 'ship of the line',
  Q1410980: 'ironclad warship',
  Q214196: 'gunboat',
  Q177597: 'naval vessel',
  Q511450: 'naval artillery',
  Q165363: 'torpedo',
  Q643532: 'anti-ship missile',
  Q106512057: 'naval aircraft',
};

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

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithRetry(url: string, headers: Record<string, string>, retries = 4): Promise<Response | null> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(35000) });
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

async function runSparql(query: string): Promise<Array<Record<string, { value: string }>>> {
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  const res = await fetchWithRetry(url, { 'User-Agent': UA, Accept: 'application/sparql-results+json' }, 3);
  if (!res || !res.ok) {
    console.warn(`[warn] SPARQL failed HTTP ${res?.status ?? 'TIMEOUT'}`);
    return [];
  }
  const j = (await res.json()) as { results?: { bindings?: Array<Record<string, { value: string }>> } };
  return j?.results?.bindings || [];
}

function mapFallbackFaction(nameEn: string, desc: string, year: number): { faction: FactionId; label: string } {
  const s = `${nameEn} ${desc}`.toLowerCase();
  if (/\b(uss |united states|american|u\.s\.|confederate)\b|美国/.test(s)) return { faction: 'us', label: '美国' };
  if (/\b(hms |hmcs |hmas |hmnzs |british|royal navy|united kingdom|england)\b|英国|皇家海军/.test(s)) return { faction: 'uk', label: '英国' };
  if (/\b(ijn |js |jds |japanese|japan)\b|日本/.test(s)) return { faction: 'jp', label: '日本' };
  if (/\b(sms |kms |dkm |u-\d|german|germany|prussia|kriegsmarine)\b|德国/.test(s)) return { faction: 'de', label: '德国' };
  if (/\b(soviet|russian|russia|ussr)\b|苏联|俄国|俄罗斯/.test(s)) return { faction: 'ru', label: '苏俄' };
  if (/\b(french|france|marine nationale|fs )\b|法国/.test(s)) return { faction: 'fr', label: '法国' };
  if (/\b(italian|italy|regia marina|rn |venetian|genoa)\b|意大利|威尼斯/.test(s)) return { faction: 'it', label: '意大利' };
  if (/\b(dutch|netherlands|hnlms |hr\.ms\.)\b|荷兰/.test(s)) return { faction: 'nl', label: '荷兰' };
  if (/\b(spanish|spain|armada)\b|西班牙/.test(s)) return { faction: 'es', label: '西班牙' };
  if (/\b(chinese|china|plans |qing|ming|beiyang)\b|中国|清朝|明朝/.test(s)) return { faction: 'cn', label: '中国' };
  if (/\b(korean|korea|roks |joseon)\b|韩国|朝鲜/.test(s)) return { faction: 'kr', label: '韩国/朝鲜' };
  if (/\b(swedish|sweden|norwegian|norway|danish|denmark|polish|orp |greek|ottoman|austro|portuguese)\b|瑞典|挪威|丹麦|波兰|希腊|奥斯曼/.test(s)) {
    return { faction: year < 1500 ? 'med_ancient' : 'nordic', label: year < 1500 ? '古地中海' : '北欧/欧陆' };
  }
  if (/\b(roman|athens|carthage|persia|byzantine|sparta|punic)\b|罗马|雅典|迦太基|波斯/.test(s)) return { faction: 'med_ancient', label: '古地中海' };
  if (/\b(brazil|argentina|chile|peru)\b|巴西|阿根廷|智利/.test(s)) return { faction: 'pan_america', label: '泛美' };
  if (/\b(india|indonesia|thailand|vietnam|singapore)\b|印度|印尼|泰国/.test(s)) return { faction: 'pan_asia', label: '泛亚' };
  return { faction: 'intl', label: '世界海军' };
}

function yearToEra(year: number): NavalEra {
  if (year < 1450) return 'ancient';
  if (year <= 1850) return 'sail';
  if (year <= 1905) return 'ironclad';
  if (year <= 1922) return 'dreadnought';
  if (year <= 1945) return 'ww2';
  if (year <= 1991) return 'cold_war';
  return 'modern';
}

function sitelinksToRarity(sitelinks: number, cat: CardCategory): RarityTier {
  if (cat === 'battle') {
    if (sitelinks >= 65) return 4;
    if (sitelinks >= 36) return 3;
    if (sitelinks >= 20) return 2;
    if (sitelinks >= 11) return 1;
    return 0;
  }
  if (cat === 'figure') {
    if (sitelinks >= 75) return 4;
    if (sitelinks >= 42) return 3;
    if (sitelinks >= 24) return 2;
    if (sitelinks >= 14) return 1;
    return 0;
  }
  if (sitelinks >= 52) return 4;
  if (sitelinks >= 28) return 3;
  if (sitelinks >= 16) return 2;
  if (sitelinks >= 9) return 1;
  return 0;
}

function commonsFilenameFromP18(uri: string): string | null {
  try {
    const decoded = decodeURIComponent(uri);
    const m = decoded.match(/\/Special:FilePath\/(.+)$/i);
    if (!m) return null;
    const fname = m[1].replace(/\?.*$/, '').trim();
    if (!fname || BAD_FILE_REGEX.test(fname)) return null;
    return `File:${fname.replace(/_/g, ' ')}`;
  } catch {
    return null;
  }
}

function extractYearClaim(claims: Record<string, any> | undefined, props: string[]): number | null {
  if (!claims) return null;
  for (const p of props) {
    const arr = claims[p];
    if (!Array.isArray(arr) || arr.length === 0) continue;
    const timeStr: string | undefined = arr[0]?.mainsnak?.datavalue?.value?.time;
    if (!timeStr) continue;
    const m = timeStr.match(/^([+-])(\d{4})-/);
    if (!m) continue;
    const yr = (m[1] === '-' ? -1 : 1) * Number(m[2]);
    if (yr >= -1200 && yr <= 2026) return yr;
  }
  return null;
}

function extractQidClaim(claims: Record<string, any> | undefined, props: string[]): string | null {
  if (!claims) return null;
  for (const p of props) {
    const arr = claims[p];
    if (!Array.isArray(arr) || arr.length === 0) continue;
    const id: string | undefined = arr[0]?.mainsnak?.datavalue?.value?.id;
    if (id) return id;
  }
  return null;
}

interface SeedRow {
  qid: string;
  category: CardCategory;
  typeHint: string;
  sitelinks: number;
  commonsFile: string;
}

interface HydratedCandidate extends SeedRow {
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  faction: FactionId;
  countryLabel: string;
  yearStart: number;
  yearEnd: number | null;
}

interface CommonsVerifiedInfo {
  imageUrl: string;
  width: number;
  height: number;
  credit: MediaCredit;
}

async function sparqlFastSeeds(
  whereBody: string,
  category: CardCategory,
  defaultType: string,
  limit: number,
): Promise<SeedRow[]> {
  const q = `
    SELECT ?item (SAMPLE(?img) AS ?pic) (MAX(?sl) AS ?sitelinks) (SAMPLE(?type) AS ?tp) WHERE {
      ${whereBody}
      ?item wdt:P18 ?img ;
            wikibase:sitelinks ?sl .
    }
    GROUP BY ?item
    ORDER BY DESC(?sitelinks)
    LIMIT ${limit}
  `;
  const rows = await runSparql(q);
  const out: SeedRow[] = [];
  for (const r of rows) {
    const qid = r.item?.value?.split('/').pop() || '';
    const commonsFile = commonsFilenameFromP18(r.pic?.value || '');
    if (!qid || !commonsFile) continue;
    const typeQid = r.tp?.value?.split('/').pop() || '';
    out.push({
      qid,
      category,
      typeHint: TYPE_QID_LABEL[typeQid] || defaultType,
      sitelinks: Number(r.sitelinks?.value || 6),
      commonsFile,
    });
  }
  return out;
}

async function hydrateEntities(seeds: SeedRow[]): Promise<HydratedCandidate[]> {
  const mapByQid = new Map<string, SeedRow>();
  for (const s of seeds) {
    if (!mapByQid.has(s.qid)) mapByQid.set(s.qid, s);
  }
  const qids = [...mapByQid.keys()];
  const hydrated: HydratedCandidate[] = [];
  const BATCH = 50;

  for (let i = 0; i < qids.length; i += BATCH) {
    const chunk = qids.slice(i, i + BATCH);
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${chunk.join('|')}&props=labels|descriptions|claims&languages=zh-hans|zh-cn|zh|en&format=json`;
    const res = await fetchWithRetry(url, { 'User-Agent': UA }, 4);
    if (!res || !res.ok) continue;
    const data = (await res.json()) as { entities?: Record<string, any> };
    for (const [qid, ent] of Object.entries(data?.entities || {})) {
      const seed = mapByQid.get(qid);
      if (!seed || !ent || ent.missing) continue;
      const labels = ent.labels || {};
      const descs = ent.descriptions || {};
      const claims = ent.claims || {};

      const nameEn: string = labels.en?.value || labels['zh-hans']?.value || labels.zh?.value || '';
      const nameZh: string = labels['zh-hans']?.value || labels['zh-cn']?.value || labels.zh?.value || nameEn;
      if (!nameEn || /^Q\d+$/.test(nameEn)) continue;
      if (/^(list of|category:|template:|ship class)/i.test(nameEn)) continue;

      const descZh: string = descs['zh-hans']?.value || descs['zh-cn']?.value || descs.zh?.value || '';
      const descEn: string = descs.en?.value || '';

      let yearStart =
        seed.category === 'figure'
          ? extractYearClaim(claims, ['P569'])
          : seed.category === 'battle'
            ? extractYearClaim(claims, ['P585', 'P580'])
            : extractYearClaim(claims, ['P729', 'P571', 'P793']);
      if (yearStart === null) yearStart = seed.category === 'battle' ? 1942 : 1938;

      let yearEnd =
        seed.category === 'figure'
          ? extractYearClaim(claims, ['P570'])
          : seed.category === 'battle'
            ? yearStart
            : extractYearClaim(claims, ['P730', 'P576']);
      if (yearEnd !== null && yearEnd < yearStart) yearEnd = null;

      const countryQid = extractQidClaim(claims, ['P17', 'P27', 'P495', 'P137']);
      const mappedCountry =
        (countryQid && COUNTRY_QID_TO_FACTION[countryQid]) ||
        mapFallbackFaction(nameEn, `${descZh} ${descEn}`, yearStart);

      // Refine typeHint from P31 claim if available
      const p31Qid = extractQidClaim(claims, ['P31']);
      const typeHint = (p31Qid && TYPE_QID_LABEL[p31Qid]) || seed.typeHint;

      hydrated.push({
        ...seed,
        typeHint,
        nameZh: nameZh.trim(),
        nameEn: nameEn.trim(),
        descZh: descZh.trim(),
        descEn: descEn.trim(),
        faction: mappedCountry.faction,
        countryLabel: mappedCountry.label,
        yearStart,
        yearEnd,
      });
    }
    await sleep(90);
  }

  return hydrated;
}

async function batchQueryCommons(files: string[]): Promise<Map<string, CommonsVerifiedInfo>> {
  const result = new Map<string, CommonsVerifiedInfo>();
  const unique = [...new Set(files)];
  const BATCH = 45;

  for (let i = 0; i < unique.length; i += BATCH) {
    const chunk = unique.slice(i, i + BATCH);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.join('|'))}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1000&format=json`;
    const res = await fetchWithRetry(url, { 'User-Agent': UA }, 4);
    if (!res || !res.ok) continue;
    const data = (await res.json()) as {
      query?: {
        normalized?: Array<{ from: string; to: string }>;
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              url?: string;
              thumburl?: string;
              width?: number;
              height?: number;
              mime?: string;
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
    };

    const normBack = new Map<string, string[]>();
    for (const n of data?.query?.normalized || []) {
      const list = normBack.get(n.to) || [];
      list.push(n.from);
      normBack.set(n.to, list);
    }

    for (const p of Object.values(data?.query?.pages || {})) {
      const title = p.title;
      const ii = p.imageinfo?.[0];
      if (!title || !ii) continue;
      if (!ii.mime || !/^image\/(jpeg|png|webp)$/i.test(ii.mime)) continue;
      if ((ii.width || 0) < 400 || (ii.height || 0) < 240) continue;

      const rawLicense = ii.extmetadata?.LicenseShortName?.value || '';
      const license = normalizeLicense(rawLicense);
      if (!license) continue;

      const imageUrl = ii.thumburl || ii.url;
      if (!imageUrl || /\.svg(\?|$)/i.test(imageUrl)) continue;

      const verified: CommonsVerifiedInfo = {
        imageUrl,
        width: ii.width || 800,
        height: ii.height || 600,
        credit: {
          license,
          author: stripHtml(ii.extmetadata?.Artist?.value),
          sourceTitle: stripHtml(ii.extmetadata?.ObjectName?.value || title.replace(/^File:/, '')),
          sourceUrl: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
        },
      };

      result.set(title.toLowerCase(), verified);
      for (const orig of normBack.get(title) || []) {
        result.set(orig.toLowerCase(), verified);
      }
    }
    await sleep(100);
  }

  return result;
}

function shipTypeInfo(typeHint: string, era: NavalEra) {
  const s = typeHint.toLowerCase();
  if (/aircraft carrier|航空母舰|航母/.test(s)) {
    return {
      label: era === 'modern' || era === 'cold_war' ? '现代航母' : '航空母舰',
      sil: era === 'modern' || era === 'cold_war' ? 'ship_cv_modern' : 'ship_cv_ww2',
      radar: [82, 70, 80, 38, 96] as const,
      traits: ['trait:carrier_strike', 'trait:armored_deck'],
      arm: '舰载打击机联队与防空炮群',
    };
  }
  if (/nuclear submarine|核潜艇/.test(s)) {
    return {
      label: '核动力潜艇',
      sil: 'ship_sub_nuclear',
      radar: [84, 70, 82, 94, 92] as const,
      traits: ['trait:nuclear_endurance', 'trait:wolfpack_hunt'],
      arm: '533mm 重型鱼雷与潜射巡航/战略导弹',
    };
  }
  if (/submarine|潜艇/.test(s)) {
    return {
      label: '常规潜艇',
      sil: 'ship_sub_ww2',
      radar: [74, 52, 66, 92, 64] as const,
      traits: ['trait:wolfpack_hunt', 'trait:night_torpedo'],
      arm: '533mm 鱼雷发射管与甲板炮',
    };
  }
  if (/battlecruiser|战列巡洋舰/.test(s)) {
    return {
      label: '战列巡洋舰',
      sil: 'ship_dreadnought',
      radar: [88, 72, 82, 34, 62] as const,
      traits: ['trait:fast_capital', 'trait:all_big_gun'],
      arm: '大口径主炮与高速蒸汽轮机',
    };
  }
  if (/battleship|战列舰/.test(s)) {
    return {
      label: era === 'dreadnought' ? '无畏级战列舰' : '主力战列舰',
      sil: era === 'dreadnought' ? 'ship_dreadnought' : 'ship_bb_ww2',
      radar: [92, 90, 62, 26, 62] as const,
      traits: era === 'dreadnought' ? ['trait:all_big_gun', 'trait:iron_belt'] : ['trait:fast_capital', 'trait:iron_belt'],
      arm: '305–406mm 重型主炮与厚重水线装甲',
    };
  }
  if (/ironclad|铁甲/.test(s)) {
    return {
      label: '蒸汽铁甲舰',
      sil: 'ship_ironclad',
      radar: [72, 80, 48, 36, 44] as const,
      traits: ['trait:iron_belt', 'trait:first_ironclad'],
      arm: '铁甲炮廓与前膛/后膛重炮',
    };
  }
  if (/ship of the line|风帆/.test(s) || era === 'sail' || era === 'ancient') {
    return {
      label: era === 'ancient' ? '古代战船' : '风帆战列舰',
      sil: era === 'ancient' ? 'ship_trireme' : 'ship_galleon',
      radar: [72, 66, 56, 48, 52] as const,
      traits: era === 'ancient' ? ['trait:ramming_prow', 'trait:sea_navigation'] : ['trait:broadside_volley', 'trait:sea_navigation'],
      arm: '多层舷侧滑膛舰炮与风帆索具',
    };
  }
  if (/cruiser|巡洋舰/.test(s)) {
    return {
      label: /heavy/.test(s) ? '重巡洋舰' : /light/.test(s) ? '轻巡洋舰' : '巡洋舰',
      sil: era === 'cold_war' || era === 'modern' ? 'ship_ddg_modern' : 'ship_ca_ww2',
      radar: [78, 66, 82, 58, 72] as const,
      traits: era === 'cold_war' || era === 'modern' ? ['trait:missile_era', 'trait:radar_eye'] : ['trait:fast_capital', 'trait:escort_shield'],
      arm: era === 'cold_war' || era === 'modern' ? '反舰/防空导弹与舰炮' : '152–203mm 主炮与防空火炮',
    };
  }
  if (/destroyer|驱逐舰/.test(s)) {
    return {
      label: era === 'modern' || era === 'cold_war' ? '导弹驱逐舰' : '驱逐舰',
      sil: era === 'modern' || era === 'cold_war' ? 'ship_ddg_modern' : 'ship_dd_ww2',
      radar: [70, 50, 88, 74, 72] as const,
      traits: era === 'modern' || era === 'cold_war' ? ['trait:aegis_dome', 'trait:missile_era'] : ['trait:night_torpedo', 'trait:escort_shield'],
      arm: era === 'modern' || era === 'cold_war' ? '垂直发射导弹与相控阵雷达' : '高平两用主炮与鱼雷发射管',
    };
  }
  if (/frigate|corvette|护卫/.test(s)) {
    return {
      label: '护卫舰',
      sil: era === 'modern' || era === 'cold_war' ? 'ship_ddg_modern' : 'ship_dd_ww2',
      radar: [60, 52, 76, 76, 66] as const,
      traits: era === 'modern' ? ['trait:stealth_hull', 'trait:escort_shield'] : ['trait:escort_shield', 'trait:mass_production'],
      arm: '反潜声呐、护航舰炮与防空武器',
    };
  }
  return {
    label: '海军作战舰艇',
    sil: era === 'modern' || era === 'cold_war' ? 'ship_ddg_modern' : 'ship_ca_ww2',
    radar: [68, 62, 74, 60, 66] as const,
    traits: ['trait:mass_production', 'trait:coastal_patrol'],
    arm: '标准舰载火炮与海战装备',
  };
}

function equipTypeInfo(typeHint: string): { equipType: EquipmentType; sil: string; traits: string[]; radar: readonly [number, number, number, number, number] } {
  const s = typeHint.toLowerCase();
  if (/missile/.test(s)) {
    return { equipType: 'missile', sil: 'equip_missile', traits: ['trait:missile_era', 'trait:radar_eye'], radar: [88, 92, 88, 80, 90] };
  }
  if (/torpedo/.test(s)) {
    return { equipType: 'torpedo', sil: 'equip_torpedo', traits: ['trait:night_torpedo', 'trait:wolfpack_hunt'], radar: [86, 64, 68, 76, 82] };
  }
  if (/aircraft/.test(s)) {
    return { equipType: 'aircraft', sil: 'equip_aircraft', traits: ['trait:carrier_strike', 'trait:mass_production'], radar: [80, 88, 76, 78, 84] };
  }
  return { equipType: 'gun', sil: 'equip_cannon', traits: ['trait:all_big_gun', 'trait:broadside_volley'], radar: [86, 78, 74, 82, 76] };
}

function buildHistoryCard(c: HydratedCandidate, finalSlug: string, info: CommonsVerifiedInfo): NavalCard {
  const era = yearToEra(c.yearStart);
  const rarity = sitelinksToRarity(c.sitelinks, c.category);
  const h = hashSeed(c.qid);
  const jitter = (idx: number) => (((h >> (idx * 4)) & 15) - 7);
  const rarityBoost = rarity * 4;
  const clamp = (v: number) => Math.max(20, Math.min(99, v));
  const prestige = clamp(50 + Math.min(46, Math.round(c.sitelinks * 0.85)));

  const displayName = (c.nameZh || c.nameEn).slice(0, 42);
  const summaryRaw = c.descZh || c.descEn || `${displayName}（${c.nameEn}），海战史档案收录词条。`;
  const summary = summaryRaw.length > 115 ? `${summaryRaw.slice(0, 112)}…` : summaryRaw;

  const catPath = c.category === 'equipment' ? 'equip' : c.category === 'figure' ? 'fig' : c.category;
  const webpPath = `assets/cards/history/${catPath}/${finalSlug}.webp`;
  const accentColor = rarity >= 4 ? '#f43f5e' : rarity === 3 ? '#f59e0b' : rarity === 2 ? '#a855f7' : '#3b82f6';

  if (c.category === 'ship') {
    const st = shipTypeInfo(c.typeHint, era);
    const fate: ShipFate = c.yearEnd && c.yearEnd < 1947 ? 'sunk' : c.yearEnd ? 'scrapped' : c.yearStart >= 1985 ? 'active' : 'scrapped';
    return {
      id: `hist:ship:${finalSlug}`,
      moduleId: 'history-core',
      category: 'ship',
      name: displayName,
      nameEn: c.nameEn,
      subtitle: `${st.label} · ${c.countryLabel}`,
      era,
      faction: c.faction,
      rarity,
      yearStart: c.yearStart,
      yearEnd: c.yearEnd,
      radar: [
        clamp(st.radar[0] + rarityBoost + jitter(0)),
        clamp(st.radar[1] + rarityBoost + jitter(1)),
        clamp(st.radar[2] + jitter(2)),
        clamp(st.radar[3] + jitter(3)),
        clamp(st.radar[4] + jitter(4)),
        prestige,
      ],
      traitIds: st.traits,
      synergyTags: [`era:${era}`, `faction:${c.faction}`],
      snapshots: [
        {
          year: c.yearStart,
          title: `${c.yearStart < 0 ? `前${-c.yearStart}` : c.yearStart}年 入役海战档案`,
          quote: summary.slice(0, 88),
          weight: 1,
        },
      ],
      summary,
      media: {
        origin: era === 'ancient' || era === 'sail' ? 'historical_art' : 'historical_photo',
        imagePath: webpPath,
        silhouetteId: st.sil,
        accentColor,
        credit: info.credit,
      },
      detail: {
        shipType: st.label,
        shipClassName: `${c.countryLabel}${st.label}`,
        mainArmament: st.arm,
        fate,
      },
    };
  }

  if (c.category === 'equipment') {
    const et = equipTypeInfo(c.typeHint);
    return {
      id: `hist:equip:${finalSlug}`,
      moduleId: 'history-core',
      category: 'equipment',
      name: displayName,
      nameEn: c.nameEn,
      subtitle: `${c.countryLabel} · 海战装备档案`,
      era,
      faction: c.faction,
      rarity,
      yearStart: c.yearStart,
      yearEnd: c.yearEnd,
      radar: [
        clamp(et.radar[0] + rarityBoost + jitter(0)),
        clamp(et.radar[1] + jitter(1)),
        clamp(et.radar[2] + jitter(2)),
        clamp(et.radar[3] + jitter(3)),
        clamp(et.radar[4] + rarityBoost + jitter(4)),
        prestige,
      ],
      traitIds: et.traits,
      synergyTags: [`era:${era}`, `faction:${c.faction}`],
      snapshots: [
        {
          year: c.yearStart,
          title: '列装服役记录',
          quote: summary.slice(0, 88),
          weight: 1,
        },
      ],
      summary,
      media: {
        origin: 'historical_photo',
        imagePath: webpPath,
        silhouetteId: et.sil,
        accentColor,
        credit: info.credit,
      },
      detail: {
        equipType: et.equipType,
        specSummary: c.typeHint || '制式海军装备',
        notableCarriers: [`${c.countryLabel}主力舰艇`],
      },
    };
  }

  if (c.category === 'figure') {
    const sil = era === 'ancient' ? 'fig_ancient_commander' : era === 'sail' ? 'fig_admiral_sail' : 'fig_admiral_modern';
    const role: FigureRole = era === 'sail' && /explorer|航海/i.test(summary) ? 'explorer' : 'admiral';
    return {
      id: `hist:fig:${finalSlug}`,
      moduleId: 'history-core',
      category: 'figure',
      name: displayName,
      nameEn: c.nameEn,
      subtitle: `${c.countryLabel}海军将领 · 名将录`,
      era,
      faction: c.faction,
      rarity,
      yearStart: c.yearStart,
      yearEnd: c.yearEnd,
      radar: [
        clamp(70 + rarityBoost + jitter(0)),
        clamp(68 + rarityBoost + jitter(1)),
        clamp(74 + rarityBoost + jitter(2)),
        clamp(76 + jitter(3)),
        clamp(66 + jitter(4)),
        prestige,
      ],
      traitIds: rarity >= 3 ? ['trait:strategic_master', 'trait:crossing_the_t'] : ['trait:sea_navigation', 'trait:escort_shield'],
      synergyTags: [`era:${era}`, `faction:${c.faction}`],
      snapshots: [
        {
          year: Math.min(2025, c.yearStart + 35),
          title: '舰队指挥生涯',
          quote: summary.slice(0, 88),
          weight: 1,
        },
      ],
      summary,
      media: {
        origin: c.yearStart < 1835 ? 'historical_art' : 'historical_photo',
        imagePath: webpPath,
        silhouetteId: sil,
        accentColor,
        credit: info.credit,
      },
      detail: {
        role,
        rankTitle: '海军将领 / 指挥官',
        flagships: [`${c.countryLabel}主力旗舰`],
        notableBattles: ['海战史重要战役'],
      },
    };
  }

  const sil = era === 'ancient' || era === 'sail' ? 'battle_sail_clash' : era === 'ww2' || era === 'cold_war' ? 'battle_carrier_air' : 'battle_fleet_line';
  return {
    id: `hist:battle:${finalSlug}`,
    moduleId: 'history-core',
    category: 'battle',
    name: displayName,
    nameEn: c.nameEn,
    subtitle: `${c.yearStart < 0 ? `公元前${-c.yearStart}年` : `${c.yearStart}年`} · 经典海战`,
    era,
    faction: c.faction,
    rarity,
    yearStart: c.yearStart,
    yearEnd: c.yearStart,
    radar: [
      clamp(68 + rarityBoost + jitter(0)),
      clamp(72 + rarityBoost + jitter(1)),
      clamp(70 + rarityBoost + jitter(2)),
      clamp(66 + jitter(3)),
      clamp(62 + jitter(4)),
      prestige,
    ],
    traitIds: rarity >= 3 ? ['trait:decisive_turning', 'trait:crossing_the_t'] : ['trait:broadside_volley', 'trait:escort_shield'],
    synergyTags: [`era:${era}`, `faction:${c.faction}`],
    snapshots: [
      {
        year: c.yearStart,
        title: `${displayName} 战局时刻`,
        quote: summary.slice(0, 88),
        weight: 1,
      },
    ],
    summary,
    media: {
      origin: c.yearStart < 1906 ? 'historical_art' : 'historical_photo',
      imagePath: webpPath,
      silhouetteId: sil,
      accentColor,
      credit: info.credit,
    },
    detail: {
      theater: c.countryLabel || '大洋与沿海战区',
      dateText: c.yearStart < 0 ? `公元前${-c.yearStart}年` : `${c.yearStart}年`,
      belligerents: ['交战舰队双方'],
      outcome: '载入世界海战史册',
      keyParticipants: [displayName],
    },
  };
}

async function listCuratedJson(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const out: string[] = [];
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...(await listCuratedJson(full)));
      else if (e.name.endsWith('.json') && e.name !== 'wiki-expanded.json') out.push(full);
    }
    return out;
  } catch {
    return [];
  }
}

async function main(): Promise<void> {
  const existingFiles = [
    ...(await listCuratedJson(path.join(CONTENT_DIR, 'ships'))),
    ...(await listCuratedJson(path.join(CONTENT_DIR, 'equipment'))),
    ...(await listCuratedJson(path.join(CONTENT_DIR, 'figures'))),
    ...(await listCuratedJson(path.join(CONTENT_DIR, 'battles'))),
  ];
  const existingCards: NavalCard[] = [];
  for (const f of existingFiles) {
    existingCards.push(...(JSON.parse(await fs.readFile(f, 'utf-8')) as NavalCard[]));
  }

  const usedIds = new Set(existingCards.map((c) => c.id));
  const usedNameKeys = new Set(existingCards.flatMap((c) => [slugify(c.nameEn), c.name.toLowerCase().trim()]));
  const usedImageTitles = new Set(
    existingCards
      .map((c) => c.media.credit?.sourceUrl)
      .filter((u): u is string => Boolean(u))
      .map((u) => decodeURIComponent(u).split('/wiki/').pop()?.replace(/_/g, ' ').toLowerCase() || ''),
  );

  console.log(`Loaded ${existingCards.length} existing curated history cards.`);
  console.log('Running fast minimal Wikidata SPARQL queries...');

  const seeds: SeedRow[] = [];
  const tasks: Array<{ name: string; run: () => Promise<SeedRow[]> }> = [
    {
      name: 'battleships+battlecruisers+ironclads+sail',
      run: () => sparqlFastSeeds('VALUES ?type { wd:Q182531 wd:Q214190 wd:Q1410980 wd:Q207452 } ?item wdt:P31 ?type .', 'ship', 'battleship', 450),
    },
    {
      name: 'carriers+cruisers',
      run: () => sparqlFastSeeds('VALUES ?type { wd:Q17205 wd:Q898771 wd:Q778129 wd:Q104843 } ?item wdt:P31 ?type .', 'ship', 'cruiser', 450),
    },
    {
      name: 'destroyers+frigates+corvettes',
      run: () => sparqlFastSeeds('VALUES ?type { wd:Q174736 wd:Q161705 wd:Q170013 } ?item wdt:P31 ?type .', 'ship', 'destroyer', 420),
    },
    {
      name: 'submarines+nuclear_subs',
      run: () => sparqlFastSeeds('VALUES ?type { wd:Q2811 wd:Q757554 } ?item wdt:P31 ?type .', 'ship', 'submarine', 280),
    },
    {
      name: 'nation_boost_ru_fr_it_nl_es_cn_kr_nordic',
      run: () =>
        sparqlFastSeeds(
          'VALUES ?c { wd:Q159 wd:Q15180 wd:Q34266 wd:Q142 wd:Q38 wd:Q172579 wd:Q55 wd:Q29 wd:Q148 wd:Q8733 wd:Q884 wd:Q34 wd:Q20 wd:Q35 wd:Q36 } VALUES ?type { wd:Q182531 wd:Q214190 wd:Q17205 wd:Q104843 wd:Q898771 wd:Q778129 wd:Q174736 wd:Q2811 wd:Q757554 wd:Q161705 wd:Q170013 wd:Q207452 wd:Q1410980 } ?item wdt:P31 ?type ; wdt:P17 ?c .',
          'ship',
          'warship',
          420,
        ),
    },
    {
      name: 'naval_equipment',
      run: () => sparqlFastSeeds('VALUES ?type { wd:Q511450 wd:Q165363 wd:Q643532 wd:Q106512057 } ?item wdt:P31 ?type .', 'equipment', 'naval artillery', 240),
    },
    {
      name: 'admirals_naval_officers',
      run: () => sparqlFastSeeds('?item wdt:P31 wd:Q5 ; wdt:P106 wd:Q10669499 . BIND(wd:Q10669499 AS ?type)', 'figure', 'naval officer', 300),
    },
    {
      name: 'naval_battles',
      run: () => sparqlFastSeeds('?item wdt:P31 wd:Q1261499 . BIND(wd:Q1261499 AS ?type)', 'battle', 'naval battle', 280),
    },
  ];

  for (const t of tasks) {
    const res = await t.run();
    console.log(`  [sparql] ${t.name}: ${res.length} seeds`);
    seeds.push(...res);
    await sleep(450);
  }

  console.log(`\nHydrating ${seeds.length} Wikidata entities via wbgetentities (50/req)...`);
  const hydratedAll = await hydrateEntities(seeds);
  console.log(`Hydrated ${hydratedAll.length} valid entities.`);

  // Sort ships to favor underrepresented nations + Chinese labels + global notability
  hydratedAll.sort((a, b) => {
    const boostA = ['ru', 'fr', 'it', 'nl', 'es', 'cn', 'kr', 'nordic'].includes(a.faction) ? 16 : 0;
    const boostB = ['ru', 'fr', 'it', 'nl', 'es', 'cn', 'kr', 'nordic'].includes(b.faction) ? 16 : 0;
    const zhA = /[\u4e00-\u9fff]/.test(a.nameZh) ? 10 : 0;
    const zhB = /[\u4e00-\u9fff]/.test(b.nameZh) ? 10 : 0;
    return b.sitelinks + boostB + zhB - (a.sitelinks + boostA + zhA);
  });

  // Pre-filter duplicates against existing curated cards
  const filteredByCat: Record<CardCategory, HydratedCandidate[]> = { ship: [], equipment: [], figure: [], battle: [] };
  const preCap: Record<CardCategory, number> = { ship: 1050, equipment: 180, figure: 240, battle: 220 };
  const seenPre = new Set<string>();

  for (const c of hydratedAll) {
    if (filteredByCat[c.category].length >= preCap[c.category]) continue;
    const enKey = slugify(c.nameEn);
    if (!enKey || seenPre.has(c.qid) || usedNameKeys.has(enKey) || usedNameKeys.has(c.nameZh.toLowerCase())) continue;
    if (usedImageTitles.has(c.commonsFile.toLowerCase())) continue;
    seenPre.add(c.qid);
    filteredByCat[c.category].push(c);
  }

  const candidatePool = [
    ...filteredByCat.ship,
    ...filteredByCat.equipment,
    ...filteredByCat.figure,
    ...filteredByCat.battle,
  ];
  console.log(
    `\nVerifying Wikimedia Commons PD/CC licenses for ${candidatePool.length} candidates (ship=${filteredByCat.ship.length}, equip=${filteredByCat.equipment.length}, fig=${filteredByCat.figure.length}, battle=${filteredByCat.battle.length})...`,
  );

  const verifiedMap = await batchQueryCommons(candidatePool.map((c) => c.commonsFile));
  console.log(`Commons PD/CC verified images available: ${verifiedMap.size}`);

  // Final target caps -> ~1,200+ total history-core cards (81 curated + ~1,140 new)
  const finalCap: Record<CardCategory, number> = { ship: 780, equipment: 100, figure: 160, battle: 130 };
  const finalCount: Record<CardCategory, number> = { ship: 0, equipment: 0, figure: 0, battle: 0 };
  const selected: Array<{ cand: HydratedCandidate; slug: string; info: CommonsVerifiedInfo }> = [];

  for (const c of candidatePool) {
    if (finalCount[c.category] >= finalCap[c.category]) continue;
    const info = verifiedMap.get(c.commonsFile.toLowerCase());
    if (!info) continue;
    const catKey = c.category === 'equipment' ? 'equip' : c.category === 'figure' ? 'fig' : c.category;
    let slug = slugify(c.nameEn);
    if (!slug) continue;
    if (usedIds.has(`hist:${catKey}:${slug}`)) {
      slug = `${slug}_${c.qid.toLowerCase()}`;
    }
    if (usedIds.has(`hist:${catKey}:${slug}`)) continue;
    usedIds.add(`hist:${catKey}:${slug}`);
    usedNameKeys.add(slugify(c.nameEn));
    finalCount[c.category]++;
    selected.push({ cand: c, slug, info });
  }

  console.log(
    `\nDownloading ${selected.length} verified Commons images (ship=${finalCount.ship}, equip=${finalCount.equipment}, fig=${finalCount.figure}, battle=${finalCount.battle}, concurrency=8)...`,
  );

  const outputByCat: Record<CardCategory, NavalCard[]> = { ship: [], equipment: [], figure: [], battle: [] };
  let existingCredits: Record<string, MediaCredit & { rawFile: string; webpPath: string }> = {};
  try {
    const parsed = JSON.parse(await fs.readFile(CREDIT_PATH, 'utf-8')) as {
      items?: Record<string, MediaCredit & { rawFile: string; webpPath: string }>;
    };
    existingCredits = parsed.items || {};
  } catch {
    existingCredits = {};
  }

  let dl = 0;
  let reused = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < selected.length) {
      const idx = cursor++;
      const { cand, slug, info } = selected[idx];
      const catPath = cand.category === 'equipment' ? 'equip' : cand.category === 'figure' ? 'fig' : cand.category;
      const dir = path.join(RAW_DIR, catPath);
      await fs.mkdir(dir, { recursive: true });

      const extM = info.imageUrl.split('?')[0].match(/\.(jpg|jpeg|png|webp)$/i);
      const ext = (extM ? extM[1].toLowerCase() : 'jpg').replace('jpeg', 'jpg');
      const rawPath = path.join(dir, `${slug}.${ext}`);

      let ok = false;
      try {
        const st = await fs.stat(rawPath);
        if (st.size >= 1500) {
          ok = true;
          reused++;
        }
      } catch {
        // need download
      }

      if (!ok) {
        const res = await fetchWithRetry(info.imageUrl, { 'User-Agent': UA }, 4);
        if (res && res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length >= 1500) {
            await fs.writeFile(rawPath, buf);
            ok = true;
            dl++;
          } else {
            failed++;
          }
        } else {
          failed++;
        }
        await sleep(120);
      }

      if (ok) {
        const card = buildHistoryCard(cand, slug, info);
        outputByCat[cand.category].push(card);
        existingCredits[card.id] = {
          ...info.credit,
          rawFile: path.relative(ROOT, rawPath).replace(/\\/g, '/'),
          webpPath: card.media.imagePath!,
        };
      }

      const done = dl + reused + failed;
      if (done % 100 === 0) {
        console.log(`  progress: ${done}/${selected.length} (dl=${dl}, reused=${reused}, fail=${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: 8 }, () => worker()));

  for (const cat of ['ship', 'equipment', 'figure', 'battle'] as const) {
    outputByCat[cat].sort((a, b) => b.rarity - a.rarity || a.id.localeCompare(b.id));
  }

  await fs.writeFile(
    path.join(CONTENT_DIR, 'ships', 'wiki-expanded.json'),
    `${JSON.stringify(outputByCat.ship, null, 2)}\n`,
    'utf-8',
  );
  await fs.writeFile(
    path.join(CONTENT_DIR, 'equipment', 'wiki-expanded.json'),
    `${JSON.stringify(outputByCat.equipment, null, 2)}\n`,
    'utf-8',
  );
  await fs.writeFile(
    path.join(CONTENT_DIR, 'figures', 'wiki-expanded.json'),
    `${JSON.stringify(outputByCat.figure, null, 2)}\n`,
    'utf-8',
  );
  await fs.writeFile(
    path.join(CONTENT_DIR, 'battles', 'wiki-expanded.json'),
    `${JSON.stringify(outputByCat.battle, null, 2)}\n`,
    'utf-8',
  );

  await fs.writeFile(
    CREDIT_PATH,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), count: Object.keys(existingCredits).length, items: existingCredits }, null, 2)}\n`,
    'utf-8',
  );

  const totalNew =
    outputByCat.ship.length +
    outputByCat.equipment.length +
    outputByCat.figure.length +
    outputByCat.battle.length;
  console.log(
    `\nHistory Wikidata sync complete: added=${totalNew} (ship=${outputByCat.ship.length}, equip=${outputByCat.equipment.length}, fig=${outputByCat.figure.length}, battle=${outputByCat.battle.length}), dl=${dl}, reused=${reused}, fail=${failed}, totalHistory=${existingCards.length + totalNew}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
