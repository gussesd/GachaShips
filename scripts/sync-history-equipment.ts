import fs from 'node:fs/promises';
import path from 'node:path';
import type { EquipmentType, FactionId, MediaCredit, NavalCard, NavalEra, RarityTier } from '../src/data/types.ts';

const UA = 'OpenCardNavalArchive/0.2 (https://github.com/opencard; open-source educational naval archive)';
const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, 'content', 'history-core');
const EQUIP_OUT = path.join(CONTENT_DIR, 'equipment', 'wiki-expanded.json');
const RAW_EQUIP_DIR = path.join(ROOT, 'raw-assets', 'history', 'equip');
const CREDIT_PATH = path.join(CONTENT_DIR, 'assets-credit.json');

const BAD_FILE_REGEX =
  /\.(?:svg|pdf|tif|tiff|gif|djvu|ogv|webm)$|(?:^|[_ -])(flag[_ ]of|coat[_ ]of[_ ]arms|map[_ ]of|locator|emblem|insignia|crest|seal[_ ]of|badge|roundel|diagram|schema|map\b|chart\b|commons-logo)/i;

const ALLOWED_LICENSE_PATTERNS: Array<{ match: RegExp; normalized: MediaCredit['license'] }> = [
  { match: /\bCC0\b|public\s*domain\s*dedication/i, normalized: 'CC0' },
  { match: /\bPD\b|public\s*domain|no\s*known\s*copyright/i, normalized: 'PD' },
  { match: /CC[- ]BY[- ]SA/i, normalized: 'CC-BY-SA' },
  { match: /CC[- ]BY/i, normalized: 'CC-BY' },
];

const COUNTRY_QID: Record<string, { faction: FactionId; label: string }> = {
  Q30: { faction: 'us', label: '美国' },
  Q145: { faction: 'uk', label: '英国' },
  Q17: { faction: 'jp', label: '日本' },
  Q188712: { faction: 'jp', label: '日本' },
  Q183: { faction: 'de', label: '德国' },
  Q7318: { faction: 'de', label: '德国' },
  Q43287: { faction: 'de', label: '德国' },
  Q159: { faction: 'ru', label: '俄罗斯' },
  Q15180: { faction: 'ru', label: '苏联' },
  Q142: { faction: 'fr', label: '法国' },
  Q38: { faction: 'it', label: '意大利' },
  Q172579: { faction: 'it', label: '意大利' },
  Q55: { faction: 'nl', label: '荷兰' },
  Q29: { faction: 'es', label: '西班牙' },
  Q148: { faction: 'cn', label: '中国' },
  Q884: { faction: 'kr', label: '韩国' },
  Q34: { faction: 'nordic', label: '瑞典' },
  Q20: { faction: 'nordic', label: '挪威' },
  Q11220: { faction: 'us', label: '美国' },
  Q172771: { faction: 'uk', label: '英国' },
  Q219712: { faction: 'jp', label: '日本' },
  Q150644: { faction: 'de', label: '德国' },
  Q209839: { faction: 'ru', label: '苏联' },
  Q211567: { faction: 'ru', label: '俄罗斯' },
  Q217406: { faction: 'fr', label: '法国' },
  Q610237: { faction: 'it', label: '意大利' },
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
        const ra = Number(res.headers.get('retry-after') || '0');
        await sleep(Math.max(1200 * (attempt + 1), ra * 1000));
        continue;
      }
      return res;
    } catch {
      await sleep(900 * (attempt + 1));
    }
  }
  return null;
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

interface EquipSeed {
  qid: string;
  equipType: EquipmentType;
  specLabel: string;
  sitelinks: number;
  commonsFile: string;
}

async function sparqlEquip(typeQid: string, equipType: EquipmentType, specLabel: string, limit: number): Promise<EquipSeed[]> {
  const q = `
    SELECT ?item (SAMPLE(?img) AS ?pic) (MAX(?sl) AS ?sitelinks) WHERE {
      { ?item wdt:P31 wd:${typeQid} . } UNION { ?item wdt:P279 wd:${typeQid} . }
      ?item wdt:P18 ?img ;
            wikibase:sitelinks ?sl .
    }
    GROUP BY ?item
    ORDER BY DESC(?sitelinks)
    LIMIT ${limit}
  `;
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`;
  const res = await fetchWithRetry(url, { 'User-Agent': UA, Accept: 'application/sparql-results+json' }, 3);
  if (!res || !res.ok) return [];
  const data = (await res.json()) as { results?: { bindings?: Array<Record<string, { value: string }>> } };
  const out: EquipSeed[] = [];
  for (const r of data?.results?.bindings || []) {
    const qid = r.item?.value?.split('/').pop() || '';
    const commonsFile = commonsFilenameFromP18(r.pic?.value || '');
    if (!qid || !commonsFile) continue;
    out.push({
      qid,
      equipType,
      specLabel,
      sitelinks: Number(r.sitelinks?.value || 5),
      commonsFile,
    });
  }
  return out;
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

function equipVisualMeta(et: EquipmentType) {
  switch (et) {
    case 'aircraft':
      return { sil: 'equip_aircraft', traits: ['trait:carrier_strike', 'trait:mass_production'], radar: [80, 88, 76, 78, 84] as const };
    case 'missile':
      return { sil: 'equip_missile', traits: ['trait:missile_era', 'trait:radar_eye'], radar: [90, 94, 88, 80, 90] as const };
    case 'torpedo':
      return { sil: 'equip_torpedo', traits: ['trait:night_torpedo', 'trait:wolfpack_hunt'], radar: [86, 66, 70, 78, 82] as const };
    case 'sensor':
      return { sil: 'equip_radar', traits: ['trait:radar_eye', 'trait:aegis_dome'], radar: [52, 92, 94, 84, 88] as const };
    default:
      return { sil: 'equip_cannon', traits: ['trait:all_big_gun', 'trait:broadside_volley'], radar: [86, 78, 76, 82, 76] as const };
  }
}

async function main(): Promise<void> {
  const existingCurated = JSON.parse(await fs.readFile(path.join(CONTENT_DIR, 'equipment', 'all.json'), 'utf-8')) as NavalCard[];
  let existingExpanded: NavalCard[] = [];
  try {
    existingExpanded = JSON.parse(await fs.readFile(EQUIP_OUT, 'utf-8')) as NavalCard[];
  } catch {
    existingExpanded = [];
  }

  const usedIds = new Set([...existingCurated, ...existingExpanded].map((c) => c.id));
  const usedNames = new Set(
    [...existingCurated, ...existingExpanded].flatMap((c) => [slugify(c.nameEn), c.name.toLowerCase().trim()]),
  );

  const specs: Array<[string, EquipmentType, string, number]> = [
    ['Q753224', 'aircraft', '舰载鱼雷轰炸机', 45],
    ['Q1261534', 'aircraft', '航母舰载战机', 45],
    ['Q1153376', 'aircraft', '海军水上飞机/侦察艇', 35],
    ['Q643532', 'missile', '反舰导弹系统', 50],
    ['Q1066330', 'missile', '潜射战略弹道导弹', 30],
    ['Q165363', 'torpedo', '舰载/潜射鱼雷', 40],
    ['Q511450', 'gun', '海军舰炮火炮', 45],
    ['Q189929', 'torpedo', '海军水雷/反潜兵器', 20],
    ['Q1028695', 'sensor', '舰载火控/搜索雷达', 25],
  ];

  const rawSeeds: EquipSeed[] = [];
  for (const [qid, et, label, lim] of specs) {
    const batch = await sparqlEquip(qid, et, label, lim);
    console.log(`  [equip-sparql] ${qid} (${label}): ${batch.length}`);
    rawSeeds.push(...batch);
    await sleep(350);
  }

  const uniqueByQ = new Map<string, EquipSeed>();
  for (const s of rawSeeds) {
    if (!uniqueByQ.has(s.qid)) uniqueByQ.set(s.qid, s);
  }
  const qids = [...uniqueByQ.keys()];
  const hydrated: Array<EquipSeed & { nameZh: string; nameEn: string; desc: string; faction: FactionId; countryLabel: string; yearStart: number }> = [];

  for (let i = 0; i < qids.length; i += 50) {
    const chunk = qids.slice(i, i + 50);
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${chunk.join('|')}&props=labels|descriptions|claims&languages=zh-hans|zh-cn|zh|en&format=json`;
    const res = await fetchWithRetry(url, { 'User-Agent': UA }, 4);
    if (!res || !res.ok) continue;
    const data = (await res.json()) as { entities?: Record<string, any> };
    for (const [qid, ent] of Object.entries(data?.entities || {})) {
      const seed = uniqueByQ.get(qid);
      if (!seed || !ent || ent.missing) continue;
      const labels = ent.labels || {};
      const descs = ent.descriptions || {};
      const claims = ent.claims || {};
      const nameEn: string = (labels.en?.value || labels.zh?.value || '').trim();
      const nameZh: string = (labels['zh-hans']?.value || labels['zh-cn']?.value || labels.zh?.value || nameEn).trim();
      if (!nameEn || /^Q\d+$/.test(nameEn) || /^(list of|category:)/i.test(nameEn)) continue;
      const slug = slugify(nameEn);
      if (!slug || usedNames.has(slug) || usedNames.has(nameZh.toLowerCase())) continue;

      let yr = 1942;
      for (const p of ['P729', 'P571', 'P606']) {
        const t = claims[p]?.[0]?.mainsnak?.datavalue?.value?.time as string | undefined;
        const m = t?.match(/^([+-])(\d{4})-/);
        if (m) {
          const parsedYr = (m[1] === '-' ? -1 : 1) * Number(m[2]);
          if (parsedYr >= 1800 && parsedYr <= 2026) {
            yr = parsedYr;
            break;
          }
        }
      }
      const cQid = claims.P495?.[0]?.mainsnak?.datavalue?.value?.id || claims.P17?.[0]?.mainsnak?.datavalue?.value?.id;
      const mapped = (cQid && COUNTRY_QID[cQid]) || { faction: 'intl' as FactionId, label: '多国海军' };
      const desc = (descs['zh-hans']?.value || descs['zh-cn']?.value || descs.zh?.value || descs.en?.value || `${nameZh}，海军装备档案。`).trim();
      hydrated.push({ ...seed, nameZh, nameEn, desc, faction: mapped.faction, countryLabel: mapped.label, yearStart: yr });
    }
    await sleep(90);
  }

  // Verify Commons PD/CC licenses
  const commonsFiles = [...new Set(hydrated.map((h) => h.commonsFile))];
  const verified = new Map<string, { imageUrl: string; credit: MediaCredit }>();
  for (let i = 0; i < commonsFiles.length; i += 45) {
    const chunk = commonsFiles.slice(i, i + 45);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.join('|'))}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1000&format=json`;
    const res = await fetchWithRetry(url, { 'User-Agent': UA }, 4);
    if (!res || !res.ok) continue;
    const d = (await res.json()) as any;
    const normBack = new Map<string, string[]>();
    for (const n of d?.query?.normalized || []) {
      const l = normBack.get(n.to) || [];
      l.push(n.from);
      normBack.set(n.to, l);
    }
    for (const p of Object.values(d?.query?.pages || {}) as any[]) {
      const ii = p.imageinfo?.[0];
      if (!ii || !/^image\/(jpeg|png|webp)$/i.test(ii.mime || '') || (ii.width || 0) < 400 || (ii.height || 0) < 240) continue;
      const lic = normalizeLicense(ii.extmetadata?.LicenseShortName?.value || '');
      if (!lic) continue;
      const imageUrl = ii.thumburl || ii.url;
      if (!imageUrl || /\.svg(\?|$)/i.test(imageUrl)) continue;
      const entry = {
        imageUrl,
        credit: {
          license: lic,
          author: stripHtml(ii.extmetadata?.Artist?.value),
          sourceTitle: stripHtml(ii.extmetadata?.ObjectName?.value || p.title.replace(/^File:/, '')),
          sourceUrl: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
        },
      };
      verified.set(p.title.toLowerCase(), entry);
      for (const orig of normBack.get(p.title) || []) verified.set(orig.toLowerCase(), entry);
    }
    await sleep(100);
  }

  hydrated.sort((a, b) => b.sitelinks - a.sitelinks);
  const target = hydrated.filter((h) => verified.has(h.commonsFile.toLowerCase())).slice(0, 95);
  console.log(`Downloading ${target.length} verified naval equipment images...`);

  await fs.mkdir(RAW_EQUIP_DIR, { recursive: true });
  const creditDoc = JSON.parse(await fs.readFile(CREDIT_PATH, 'utf-8')) as {
    items: Record<string, MediaCredit & { rawFile: string; webpPath: string }>;
  };

  const added: NavalCard[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < target.length) {
      const h = target[cursor++];
      const info = verified.get(h.commonsFile.toLowerCase());
      if (!info) continue;
      let slug = slugify(h.nameEn);
      if (!slug) continue;
      if (usedIds.has(`hist:equip:${slug}`)) slug = `${slug}_${h.qid.toLowerCase()}`;
      if (usedIds.has(`hist:equip:${slug}`)) continue;
      usedIds.add(`hist:equip:${slug}`);

      const extM = info.imageUrl.split('?')[0].match(/\.(jpg|jpeg|png|webp)$/i);
      const ext = (extM ? extM[1].toLowerCase() : 'jpg').replace('jpeg', 'jpg');
      const rawPath = path.join(RAW_EQUIP_DIR, `${slug}.${ext}`);

      const res = await fetchWithRetry(info.imageUrl, { 'User-Agent': UA }, 4);
      if (!res || !res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1500) continue;
      await fs.writeFile(rawPath, buf);

      const era = yearToEra(h.yearStart);
      const rarity: RarityTier = h.sitelinks >= 42 ? 4 : h.sitelinks >= 24 ? 3 : h.sitelinks >= 14 ? 2 : h.sitelinks >= 8 ? 1 : 0;
      const vm = equipVisualMeta(h.equipType);
      const seed = hashSeed(h.qid);
      const jit = (i: number) => (((seed >> (i * 4)) & 15) - 7);
      const clamp = (v: number) => Math.max(22, Math.min(99, v));
      const summary = h.desc.length > 115 ? `${h.desc.slice(0, 112)}…` : h.desc;
      const webpPath = `assets/cards/history/equip/${slug}.webp`;

      const card: NavalCard = {
        id: `hist:equip:${slug}`,
        moduleId: 'history-core',
        category: 'equipment',
        name: h.nameZh.slice(0, 42),
        nameEn: h.nameEn,
        subtitle: `${h.specLabel} · ${h.countryLabel}`,
        era,
        faction: h.faction,
        rarity,
        yearStart: h.yearStart,
        yearEnd: null,
        radar: [
          clamp(vm.radar[0] + rarity * 3 + jit(0)),
          clamp(vm.radar[1] + jit(1)),
          clamp(vm.radar[2] + jit(2)),
          clamp(vm.radar[3] + jit(3)),
          clamp(vm.radar[4] + rarity * 3 + jit(4)),
          clamp(52 + Math.min(44, Math.round(h.sitelinks * 0.9))),
        ],
        traitIds: vm.traits,
        synergyTags: [`era:${era}`, `faction:${h.faction}`],
        snapshots: [
          {
            year: h.yearStart,
            title: `${h.yearStart}年 制式列装`,
            quote: summary.slice(0, 88),
            weight: 1,
          },
        ],
        summary,
        media: {
          origin: 'historical_photo',
          imagePath: webpPath,
          silhouetteId: vm.sil,
          accentColor: rarity >= 4 ? '#f43f5e' : rarity === 3 ? '#f59e0b' : '#3b82f6',
          credit: info.credit,
        },
        detail: {
          equipType: h.equipType,
          specSummary: h.specLabel,
          notableCarriers: [`${h.countryLabel}主力舰队`],
        },
      };
      added.push(card);
      creditDoc.items[card.id] = {
        ...info.credit,
        rawFile: path.relative(ROOT, rawPath).replace(/\\/g, '/'),
        webpPath,
      };
      await sleep(110);
    }
  }

  await Promise.all(Array.from({ length: 8 }, () => worker()));
  const merged = [...existingExpanded, ...added].sort((a, b) => b.rarity - a.rarity || a.id.localeCompare(b.id));
  await fs.writeFile(EQUIP_OUT, `${JSON.stringify(merged, null, 2)}\n`, 'utf-8');
  await fs.writeFile(
    CREDIT_PATH,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), count: Object.keys(creditDoc.items).length, items: creditDoc.items }, null, 2)}\n`,
    'utf-8',
  );
  console.log(`Equipment supplemental sync complete: added=${added.length}, totalExpandedEquip=${merged.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
