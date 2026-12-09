import crypto from 'node:crypto';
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
const OUT_JSON = path.join(ROOT, 'content', 'game-wsg', 'ships', 'wsg-catalog.json');
const OUT_IMG_DIR = path.join(ROOT, 'public', 'assets', 'cards', 'wsg', 'ship');
const ZJSNR_LUA_API =
  'https://www.zjsnrwiki.com/api.php?action=query&titles=%E6%A8%A1%E5%9D%97:%E6%95%B0%E6%8D%AE%E5%BA%93/%E8%88%B0%E5%A8%98&prop=revisions&rvprop=content&rvslots=main&format=json';
const CONCURRENCY = 10;

interface ParsedWsgShip {
  name: string;
  index: number;
  rarity: number;
  type: string;
  country: string;
  shipClass: string;
  skill: string;
  hp: number;
  atk: number;
  tpd: number;
  def: number;
  aa: number;
  eva: number;
  speed: number;
  luck: number;
  eq1: string;
}

function parseWsgLua(lua: string): ParsedWsgShip[] {
  const out: ParsedWsgShip[] = [];
  const blockRegex = /ships\['([^']+)'\]\s*=\s*\{([\s\S]*?)\n\}/g;
  let m: RegExpExecArray | null;
  while ((m = blockRegex.exec(lua))) {
    const name = m[1].trim();
    const body = m[2];
    const num = (k: string, fb = 0) => {
      const mm = body.match(new RegExp(`\\b${k}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`));
      return mm ? Number(mm[1]) : fb;
    };
    const str = (k: string) => {
      const mm = body.match(new RegExp(`\\b${k}\\s*=\\s*'([^']*)'`));
      return mm ? mm[1].trim() : '';
    };
    const index = num('index', -1);
    if (index <= 0) continue;
    out.push({
      name,
      index,
      rarity: num('rarity', 3),
      type: str('type'),
      country: str('country'),
      shipClass: str('class'),
      skill: str('skill'),
      hp: num('hp', 45),
      atk: num('atkMax', num('atk', 50)),
      tpd: num('tpdMax', num('tpd', 0)),
      def: num('defMax', num('def', 45)),
      aa: num('aaMax', num('aa', 40)),
      eva: num('evaMax', num('eva', 50)),
      speed: num('speed', 30),
      luck: num('luck', 15),
      eq1: str('eq1'),
    });
  }
  return out;
}

function mapCountry(c: string): FactionId {
  if (/中国|中华|清/.test(c)) return 'cn';
  if (/美国/.test(c)) return 'us';
  if (/英国|澳大利亚|加拿大|新西兰/.test(c)) return 'uk';
  if (/日本/.test(c)) return 'jp';
  if (/德国/.test(c)) return 'de';
  if (/苏联|俄国|俄罗斯/.test(c)) return 'ru';
  if (/法国/.test(c)) return 'fr';
  if (/意大利/.test(c)) return 'it';
  if (/荷兰/.test(c)) return 'nl';
  if (/西班牙/.test(c)) return 'es';
  if (/韩国|朝鲜/.test(c)) return 'kr';
  if (/瑞典|芬兰|波兰|希腊|奥匈|土耳其|挪威|冰岛|丹麦|芬|瑞典|南斯拉夫|葡萄牙|蒙古/.test(c)) return 'nordic';
  if (/巴西|阿根廷|智利|秘鲁|墨西哥/.test(c)) return 'pan_america';
  if (/泰国|印度|印尼|新加坡/.test(c)) return 'pan_asia';
  return 'intl';
}

function mapWsgRarity(r: number): RarityTier {
  if (r >= 6) return 4;
  if (r === 5) return 3;
  if (r === 4) return 2;
  if (r === 3) return 1;
  return 0;
}

function mapWsgType(t: string): { label: string; sil: string; traits: string[] } {
  switch (t) {
    case 'BB':
    case 'BBV':
      return { label: t === 'BBV' ? '航空战列舰 (BBV)' : '战列舰 (BB)', sil: 'ship_bb_ww2', traits: ['wsg:trait:big_seven', 'wsg:trait:armor_guard'] };
    case 'BC':
      return { label: '战列巡洋舰 (BC)', sil: 'ship_dreadnought', traits: ['wsg:trait:flagship_glory', 'wsg:trait:big_seven'] };
    case 'CV':
    case 'CVL':
    case 'AV':
      return { label: t === 'CVL' ? '轻型航母 (CVL)' : t === 'AV' ? '装母/航母 (AV)' : '航空母舰 (CV)', sil: 'ship_cv_ww2', traits: ['wsg:trait:air_supremacy', 'wsg:trait:retrofit_mod'] };
    case 'CA':
    case 'CAV':
    case 'CB':
      return { label: t === 'CB' ? '大型巡洋舰 (CB)' : '重巡洋舰 (CA)', sil: 'ship_ca_ww2', traits: ['wsg:trait:armor_guard', 'wsg:trait:night_torp'] };
    case 'CL':
    case 'CLT':
      return { label: t === 'CLT' ? '雷巡 (CLT)' : '轻巡洋舰 (CL)', sil: 'ship_ca_ww2', traits: ['wsg:trait:night_torp', 'wsg:trait:retrofit_mod'] };
    case 'DD':
      return { label: '驱逐舰 (DD)', sil: 'ship_dd_ww2', traits: ['wsg:trait:night_torp', 'wsg:trait:retrofit_mod'] };
    case 'DDG':
    case 'CLG':
    case 'BBG':
    case 'BG':
      return { label: `导弹舰 (${t})`, sil: 'ship_ddg_modern', traits: ['wsg:trait:missile_salvo', 'wsg:trait:retrofit_mod'] };
    case 'SS':
    case 'SC':
    case 'SSG':
      return { label: '潜艇 (SS)', sil: 'ship_sub_ww2', traits: ['wsg:trait:sub_ambush', 'wsg:trait:night_torp'] };
    case 'BM':
      return { label: '浅水重炮舰 (BM)', sil: 'ship_ironclad', traits: ['wsg:trait:big_seven', 'wsg:trait:armor_guard'] };
    default:
      return { label: `特型舰 (${t || 'SP'})`, sil: 'ship_dd_ww2', traits: ['wsg:trait:armor_guard', 'wsg:trait:retrofit_mod'] };
  }
}

function wsgImgUrl(index: number): string {
  const fn = `L_NORMAL_${index}.png`;
  const h = crypto.createHash('md5').update(fn).digest('hex');
  return `https://0v0.zjsnrwiki.com/images/${h[0]}/${h.slice(0, 2)}/${fn}`;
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
  console.log('=== Syncing Warship Girls R (game-wsg) Full Character Module ===');
  await fs.mkdir(path.dirname(OUT_JSON), { recursive: true });
  await fs.mkdir(OUT_IMG_DIR, { recursive: true });

  const histIndex = await buildHistoryShipLinkIndex(ROOT);
  const res = await fetch(ZJSNR_LUA_API, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Failed to fetch ZJSNR Lua DB: ${res.status}`);
  const data = (await res.json()) as { query?: { pages?: Record<string, any> } };
  const page = Object.values(data.query?.pages || {})[0];
  const lua: string = page?.revisions?.[0]?.slots?.main?.['*'] || '';
  const allParsed = parseWsgLua(lua);
  console.log(`Parsed ${allParsed.length} entries from ZJSNR Lua DB.`);

  // Deduplicate base forms (index < 1000) while checking if a retrofit (index + 1000) boosts peak rarity/skill
  const modByBase = new Map<number, ParsedWsgShip>();
  for (const s of allParsed) {
    if (s.index >= 1000 && s.index < 2000) {
      modByBase.set(s.index - 1000, s);
    }
  }
  const baseShips = allParsed.filter((s) => s.index >= 1 && s.index < 1000);
  // Deduplicate by index
  const uniqueMap = new Map<number, ParsedWsgShip>();
  for (const s of baseShips) {
    if (!uniqueMap.has(s.index)) uniqueMap.set(s.index, s);
  }
  const work = Array.from(uniqueMap.values()).sort((a, b) => a.index - b.index);
  console.log(`Unique base Warship Girls R characters: ${work.length}`);

  const cards: Array<NavalCard | null> = new Array(work.length).fill(null);
  let cursor = 0;
  let okCount = 0;
  let reusedCount = 0;
  let failCount = 0;
  let linkedCount = 0;

  const worker = async (): Promise<void> => {
    while (cursor < work.length) {
      const idx = cursor++;
      const s = work[idx];
      const mod = modByBase.get(s.index);
      const slug = `no_${String(s.index).padStart(4, '0')}`;
      const outPath = path.join(OUT_IMG_DIR, `${slug}.webp`);
      const relPath = `assets/cards/wsg/ship/${slug}.webp`;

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
          (await fetchBuf(wsgImgUrl(s.index))) ||
          (mod ? await fetchBuf(wsgImgUrl(mod.index)) : null);
        if (buf) {
          try {
            const webp = await compressPortraitToCardWebp(buf, {
              bgR: 22,
              bgG: 26,
              bgB: 54,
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

      const faction = mapCountry(s.country);
      const peakRarityNum = Math.max(s.rarity, mod?.rarity ?? s.rarity);
      const rarity = mapWsgRarity(peakRarityNum);
      const tInfo = mapWsgType(mod?.type || s.type);
      const skillName = mod?.skill || s.skill;

      const attackStat = clamp(Math.max(s.atk * 0.82, s.tpd * 0.85) + rarity * 4);
      const defenseStat = clamp(s.def * 0.82 + s.hp * 0.25 + rarity * 3);
      const mobilityStat = clamp(s.speed * 2.1 + s.eva * 0.3);
      const stealthStat = clamp(s.tpd * 0.55 + s.eva * 0.5 + 15);
      const techStat = clamp(s.aa * 0.8 + rarity * 5 + 16);
      const fameStat = clamp(48 + rarity * 11 + Math.min(12, s.luck / 3));

      const linkedCardId = matchHistoryShipId(histIndex, s.name, s.name);
      if (linkedCardId) linkedCount += 1;

      const synergyTags = [`wsg:faction:${faction}`, 'era:ww2', `faction:${faction}`];
      if (['ru', 'fr', 'it', 'nl', 'es', 'nordic'].includes(faction)) {
        synergyTags.push('wsg:euro');
      }

      const accentColors = ['#94a3b8', '#38bdf8', '#a855f7', '#f59e0b', '#ec4899'];

      cards[idx] = {
        id: `wsg:ship:${slug}`,
        moduleId: 'game-wsg',
        category: 'ship',
        name: s.name,
        nameEn: s.name,
        subtitle: `舰R No.${s.index} · ${tInfo.label}`,
        era: /DDG|CLG|BBG|BG|SSG/.test(mod?.type || s.type) ? 'modern' : 'ww2',
        faction,
        rarity,
        yearStart: 2014,
        yearEnd: null,
        radar: [attackStat, defenseStat, mobilityStat, stealthStat, techStat, fameStat],
        traitIds: tInfo.traits,
        synergyTags,
        snapshots: [
          {
            year: 2014,
            title: `港区图鉴 No.${s.index}${mod ? ' · 可改造' : ''}`,
            quote: skillName
              ? `专属技能：${skillName}${s.eq1 && s.eq1 !== '无' ? ` · 初始主装：${s.eq1}` : ''}`
              : `${s.country || '港区'}${s.shipClass || tInfo.label}角色档案。`,
            weight: 1,
          },
        ],
        summary: `《战舰少女R》${s.country}${s.shipClass ? `${s.shipClass}` : tInfo.label}${skillName ? `，代表技能「${skillName}」` : ''}。`,
        media: {
          origin: 'game_render',
          imagePath: relPath,
          silhouetteId: tInfo.sil,
          accentColor: accentColors[rarity],
          credit: {
            license: 'GAME_FAN_NONCOMMERCIAL',
            author: 'Moefantasy / ZJSNR Wiki Community',
            sourceTitle: `Warship Girls R Character Art — No.${s.index} ${s.name}`,
            sourceUrl: `https://www.zjsnrwiki.com/wiki/${encodeURIComponent(s.name)}`,
          },
        },
        ...(linkedCardId ? { linkedCardId } : {}),
        detail: {
          shipType: tInfo.label,
          shipClassName: s.shipClass || `${s.country}${tInfo.label}`,
          mainArmament: skillName
            ? `技能：${skillName}${s.eq1 && s.eq1 !== '无' ? ` / ${s.eq1}` : ''}`
            : s.eq1 && s.eq1 !== '无'
              ? s.eq1
              : '港区标准舰装',
          fate: 'active',
        },
      };

      const done = okCount + reusedCount + failCount;
      if (done % 80 === 0) {
        console.log(`  progress: ${done}/${work.length} (ok=${okCount}, reused=${reusedCount}, fail=${failCount})`);
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const finalCards = cards.filter((c): c is NavalCard => c !== null);
  finalCards.sort((a, b) => b.rarity - a.rarity || a.id.localeCompare(b.id));
  await fs.writeFile(OUT_JSON, JSON.stringify(finalCards, null, 2) + '\n', 'utf-8');

  console.log(`\n=== WARSHIP GIRLS R SYNC COMPLETE ===`);
  console.log(`Total cards: ${finalCards.length} (downloaded=${okCount}, reused=${reusedCount}, failed=${failCount})`);
  console.log(`Cross-linked to history-core: ${linkedCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
