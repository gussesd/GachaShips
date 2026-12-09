import fs from 'node:fs/promises';
import path from 'node:path';
import type { FactionId, NavalCard, NavalEra, RarityTier } from '../src/data/types.ts';

interface WgShipEntry {
  ship_id: number;
  name: string;
  tier: number;
  nation: string;
  type: string;
  is_premium?: boolean;
  is_special?: boolean;
  description?: string;
  images?: { large?: string; small?: string; contour?: string };
  default_profile?: {
    armour?: { total?: number };
    artillery?: { total?: number };
    torpedoes?: { total?: number };
    anti_aircraft?: { total?: number };
    mobility?: { total?: number };
    concealment?: { total?: number };
    hull?: { health?: number; max_speed?: number };
  };
}

const ROOT = process.cwd();
const SEED_JSON = path.join(ROOT, 'content', 'game-wows', 'ships', 'wows-seed.json');
const OUT_JSON = path.join(ROOT, 'content', 'game-wows', 'ships', 'synced.json');
const RAW_WOWS_DIR = path.join(ROOT, 'raw-assets', 'wows', 'ship');
const WIKI_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

const WIKI_PAGE_MAP: Record<string, string[]> = {
  'wows:ship:yamato': ['Yamato'],
  'wows:ship:bismarck': ['Bismarck'],
  'wows:ship:tirpitz': ['Tirpitz'],
  'wows:ship:iowa': ['Iowa'],
  'wows:ship:enterprise': ['Enterprise'],
  'wows:ship:hood': ['Hood'],
  'wows:ship:warspite': ['Warspite'],
  'wows:ship:prinz_eugen': ['Prinz_Eugen'],
  'wows:ship:montana': ['Montana'],
  'wows:ship:kremlin': ['Kremlin'],
  'wows:ship:hannover': ['Hannover'],
  'wows:ship:satsuma': ['Satsuma'],
  'wows:ship:smolensk': ['Smolensk'],
  'wows:ship:colbert': ['Colbert'],
  'wows:ship:shimakaze': ['Shimakaze'],
  'wows:ship:des_moines': ['Des_Moines'],
  'wows:ship:kongo': ['Kongo', 'Kongō'],
  'wows:ship:omaha': ['Omaha'],
};

const NATION_MAP: Record<string, FactionId> = {
  usa: 'us',
  japan: 'jp',
  ussr: 'ru',
  germany: 'de',
  uk: 'uk',
  france: 'fr',
  italy: 'it',
  pan_asia: 'pan_asia',
  europe: 'nordic',
  netherlands: 'nl',
  spain: 'es',
  pan_america: 'pan_america',
  commonwealth: 'uk',
};

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function tierToRarity(tier: number, isSpecial?: boolean): RarityTier {
  if (tier >= 11) return 4;
  if (tier === 10) return isSpecial ? 3 : 2;
  if (tier >= 8) return 2;
  if (tier >= 5) return 1;
  return 0;
}

function typeToSilhouette(type: string): string {
  switch (type) {
    case 'AirCarrier':
      return 'ship_cv_ww2';
    case 'Destroyer':
      return 'ship_dd_ww2';
    case 'Cruiser':
      return 'ship_ca_ww2';
    case 'Submarine':
      return 'ship_sub_ww2';
    default:
      return 'ship_bb_ww2';
  }
}

function mapToCard(entry: WgShipEntry, hasImage: boolean): NavalCard {
  const slug = `wg_${entry.ship_id}_${entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'ship'}`;
  const p = entry.default_profile;
  const era: NavalEra = entry.tier <= 5 ? 'dreadnought' : entry.tier >= 10 ? 'blueprint' : 'ww2';
  return {
    id: `wows:ship:${slug}`,
    moduleId: 'game-wows',
    category: 'ship',
    name: `${entry.name} (WoWS · T${entry.tier})`,
    nameEn: `${entry.name} (Tier ${entry.tier})`,
    subtitle: `游戏港口 · ${entry.type}`,
    era,
    faction: NATION_MAP[entry.nation] || 'intl',
    rarity: tierToRarity(entry.tier, entry.is_special || entry.is_premium),
    yearStart: 2015,
    yearEnd: null,
    radar: [
      Math.min(100, Math.round(p?.artillery?.total ?? 65)),
      Math.min(100, Math.round(p?.armour?.total ?? 60)),
      Math.min(100, Math.round(p?.mobility?.total ?? 65)),
      Math.min(100, Math.round(p?.concealment?.total ?? 55)),
      Math.min(100, Math.round(p?.anti_aircraft?.total ?? 60)),
      Math.min(100, entry.tier * 9),
    ],
    traitIds: ['wows:trait:repair_party'],
    synergyTags: [`wows:tier${entry.tier}`],
    snapshots: [
      {
        year: 2024,
        title: `T${entry.tier} 出港出击`,
        quote: entry.description?.slice(0, 90) || `${entry.name} 在港口完成整备，准备驶入随机战斗。`,
        weight: 1,
      },
    ],
    summary: entry.description?.slice(0, 118) || `《战舰世界》T${entry.tier} ${entry.nation} ${entry.type}。`,
    media: {
      origin: 'game_render',
      imagePath: hasImage ? `assets/cards/wows/ship/${slug}.webp` : undefined,
      silhouetteId: typeToSilhouette(entry.type),
      accentColor: '#38bdf8',
      credit: hasImage
        ? {
            license: 'GAME_FAN_NONCOMMERCIAL',
            author: 'Wargaming.net',
            sourceTitle: `World of Warships (${entry.name})`,
            sourceUrl: 'https://developers.wargaming.net/',
          }
        : undefined,
    },
    detail: {
      shipType: entry.type,
      shipClassName: `${entry.nation.toUpperCase()} Tier ${entry.tier}`,
      speedKnots: p?.hull?.max_speed,
      mainArmament: '参见游戏内火控数据',
      fate: 'active',
      gameMeta: {
        tier: Math.max(1, Math.min(11, entry.tier)),
        acquisition: entry.tier >= 11 ? 'supership' : entry.is_special ? 'steel' : entry.is_premium ? 'premium' : 'tech',
        consumables: ['伤害控制小组'],
      },
    },
  };
}

function fallbackPageNames(card: NavalCard): string[] {
  if (WIKI_PAGE_MAP[card.id]) return WIKI_PAGE_MAP[card.id];
  const base = card.nameEn.replace(/\s*\(WoWS.*?\)\s*/i, '').trim().replace(/\s+/g, '_');
  return [base];
}

async function fetchWikiShipRenderUrl(pageName: string): Promise<{ imageUrl: string; pageUrl: string } | null> {
  const pageUrl = `https://wiki.wargaming.net/en/Ship:${encodeURIComponent(pageName)}`;
  try {
    const res = await fetch(pageUrl, { headers: { 'User-Agent': WIKI_UA } });
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/https:\/\/wows-media-wowswiki-prod\.wgcdn\.co\/[0-9a-f]\/[0-9a-f]{2}\/Ship_[^"'\s>]+\.png/i);
    if (!match) return null;
    return { imageUrl: match[0], pageUrl };
  } catch {
    return null;
  }
}

async function syncFromPublicWiki(): Promise<void> {
  const cards = JSON.parse(await fs.readFile(SEED_JSON, 'utf-8')) as NavalCard[];
  await fs.mkdir(RAW_WOWS_DIR, { recursive: true });

  let ok = 0;
  let skipped = 0;
  let changed = false;

  for (const card of cards) {
    const slug = card.id.split(':')[2];
    const candidates = fallbackPageNames(card);
    let found: { imageUrl: string; pageUrl: string } | null = null;

    for (const candidate of candidates) {
      found = await fetchWikiShipRenderUrl(candidate);
      if (found) break;
      await sleep(120);
    }

    if (!found) {
      console.log(`[skip] ${card.id}: no Ship_*.png found on wiki.wargaming.net`);
      skipped++;
      await sleep(180);
      continue;
    }

    try {
      const imgRes = await fetch(found.imageUrl, { headers: { 'User-Agent': WIKI_UA } });
      if (!imgRes.ok) {
        console.log(`[skip] ${card.id}: HTTP ${imgRes.status} on ${found.imageUrl}`);
        skipped++;
        await sleep(180);
        continue;
      }
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length < 1024) {
        skipped++;
        continue;
      }
      const rawFile = path.join(RAW_WOWS_DIR, `${slug}.png`);
      await fs.writeFile(rawFile, buf);

      card.media.origin = 'game_render';
      card.media.imagePath = `assets/cards/wows/ship/${slug}.webp`;
      card.media.credit = {
        license: 'GAME_FAN_NONCOMMERCIAL',
        author: 'Wargaming.net',
        sourceTitle: `World of Warships Wiki (${card.nameEn})`,
        sourceUrl: found.pageUrl,
      };
      changed = true;
      ok++;
      console.log(`[ok]   ${card.id} -> assets/cards/wows/ship/${slug}.webp`);
    } catch (err) {
      console.log(`[skip] ${card.id}: ${(err as Error).message}`);
      skipped++;
    }
    await sleep(180);
  }

  if (changed) {
    await fs.writeFile(SEED_JSON, `${JSON.stringify(cards, null, 2)}\n`, 'utf-8');
  }
  console.log(`\nKeyless WoWS Wiki sync complete: ok=${ok}, skipped=${skipped}. Next run: npm run assets:build && npm run validate`);
}

async function main(): Promise<void> {
  const inputIdx = process.argv.indexOf('--input');
  const forceWiki = process.argv.includes('--wiki');
  const appId = process.env.WOWS_APP_ID;
  const region = process.env.WOWS_REGION || 'asia';

  if (forceWiki || (!appId && inputIdx === -1)) {
    console.log('No WOWS_APP_ID or --input specified -> running keyless WoWS Wiki render sync...');
    await syncFromPublicWiki();
    return;
  }

  let entries: WgShipEntry[] = [];

  if (inputIdx !== -1 && process.argv[inputIdx + 1]) {
    const raw = JSON.parse(await fs.readFile(path.resolve(process.argv[inputIdx + 1]), 'utf-8')) as Record<string, WgShipEntry> | WgShipEntry[];
    entries = Array.isArray(raw) ? raw : Object.values(raw);
  } else if (appId) {
    const limit = Number(process.env.WOWS_LIMIT || '30');
    const url = `https://api.worldofwarships.${region}/wows/encyclopedia/ships/?application_id=${encodeURIComponent(appId)}&language=zh-cn&limit=${limit}&page_no=1`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`WG API HTTP ${res.status}`);
    const payload = (await res.json()) as { status: string; data?: Record<string, WgShipEntry> };
    if (payload.status !== 'ok' || !payload.data) {
      throw new Error(`WG API error: ${JSON.stringify(payload)}`);
    }
    entries = Object.values(payload.data);
  }

  await fs.mkdir(RAW_WOWS_DIR, { recursive: true });
  const cards: NavalCard[] = [];
  for (const entry of entries) {
    const slug = `wg_${entry.ship_id}_${entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'ship'}`;
    let hasImg = false;
    const imgUrl = entry.images?.large || entry.images?.small;
    if (imgUrl) {
      try {
        const res = await fetch(imgUrl);
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          await fs.writeFile(path.join(RAW_WOWS_DIR, `${slug}.png`), buf);
          hasImg = true;
        }
      } catch {
        hasImg = false;
      }
    }
    cards.push(mapToCard(entry, hasImg));
  }

  await fs.writeFile(OUT_JSON, `${JSON.stringify(cards, null, 2)}\n`, 'utf-8');
  console.log(`Synced ${cards.length} WoWS ships to ${OUT_JSON}. Next run: npm run assets:build && npm run validate`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
