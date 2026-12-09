import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CatalogShardFile,
  CatalogShardManifest,
  CompactCardTuple,
  NavalCard,
  RarityTier,
} from '../src/data/index.ts';

const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'raw-assets', 'harvest-cache');
const CATALOG_DIR = path.join(ROOT, 'public', 'catalog');
const SHARDS_DIR = path.join(CATALOG_DIR, 'shards');
const MANIFEST_PATH = path.join(CATALOG_DIR, 'manifest.json');
const SHARD_SIZE = 2500;

/**
 * Target grand-total rarity shares across core + external shards:
 *   UR  :  1.0%  (within 1–3%)
 *   SSR :  7.5%  (within 5–10%)
 *   SR  : 26.5%  (within 20–35%)
 *   R   : 34.0%  (largest bucket, 30%+)
 *   N   : 31.0%  (second largest, 30%+)
 */
const TARGET_SHARES = {
  4: 0.01,
  3: 0.075,
  2: 0.265,
  1: 0.34,
  0: 0.31,
} as const;

function hashUnit(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

export function computeTieBreakWeight(t: CompactCardTuple): number {
  const catIdx = t[1]; // 0=ship, 1=equip, 2=figure, 3=battle
  const name = t[2] || '';
  const nameEn = t[3] || '';
  const eraIdx = t[4]; // 0=ancient..4=ww2, 5=cold_war, 6=modern
  const typeLabel = t[10] || '';
  const summary = t[13] || '';

  let w = 0;

  // Ship class / category prestige weight (used ONLY to break sitelinks ties)
  if (catIdx === 0) {
    if (/战列舰|航空母舰|现代航母|核动力潜艇|战列巡洋舰/.test(typeLabel)) {
      w += 4.8;
    } else if (/巡洋舰|驱逐舰|潜艇|护卫舰|蒸汽铁甲舰|炮艇|海军舰艇/.test(typeLabel)) {
      w += 2.3;
    } else if (/历史帆船|远洋邮轮|破冰船|古代战船/.test(typeLabel)) {
      w += 1.4;
    }
  } else if (catIdx === 3) {
    w += 3.2; // Historic naval battles
  } else if (catIdx === 2) {
    w += 2.4; // Admirals & naval commanders
  } else {
    w += 2.6; // Naval equipment / aircraft / missiles
  }

  // Chinese localization indicates stronger regional recognition on ties
  if (/[\u4e00-\u9fff]/.test(name) && name !== nameEn) {
    w += 1.8;
  }

  // Historic era & rich archival description bonus
  if (eraIdx <= 4) w += 0.45;
  if (summary.length >= 28) w += 0.4;

  // Deterministic micro tie-breaker
  w += hashUnit(t[0]) * 0.35;
  return w;
}

async function countCoreRarities(): Promise<[number, number, number, number, number]> {
  const counts: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  const dirs = [
    path.join(ROOT, 'content', 'history-core', 'ships'),
    path.join(ROOT, 'content', 'history-core', 'equipment'),
    path.join(ROOT, 'content', 'history-core', 'figures'),
    path.join(ROOT, 'content', 'history-core', 'battles'),
    path.join(ROOT, 'content', 'game-wows', 'ships'),
  ];
  for (const dir of dirs) {
    const files = await fs.readdir(dir);
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      const arr = JSON.parse(await fs.readFile(path.join(dir, f), 'utf-8')) as NavalCard[];
      for (const c of arr) counts[c.rarity] += 1;
    }
  }
  return counts;
}

async function loadSitelinksMap(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  try {
    const files = await fs.readdir(CACHE_DIR);
    for (const f of files) {
      if (!f.startsWith('slice_') || !f.endsWith('.json')) continue;
      const rows = JSON.parse(await fs.readFile(path.join(CACHE_DIR, f), 'utf-8')) as Array<{
        qid?: string;
        sitelinks?: number;
      }>;
      for (const r of rows) {
        if (!r.qid) continue;
        const sl = Number(r.sitelinks || 1);
        if (sl > (map.get(r.qid) ?? 0)) map.set(r.qid, sl);
      }
    }
  } catch {
    // Fallback if no cache
  }
  return map;
}

async function main(): Promise<void> {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf-8')) as CatalogShardManifest;
  const coreCounts = await countCoreRarities();
  const coreTotal = coreCounts.reduce((a, b) => a + b, 0);
  const slMap = await loadSitelinksMap();

  const allTuples: CompactCardTuple[] = [];
  for (const meta of manifest.shards) {
    const sf = JSON.parse(
      await fs.readFile(path.join(ROOT, 'public', meta.file), 'utf-8'),
    ) as CatalogShardFile;
    allTuples.push(...sf.cards);
  }

  const grandTotal = coreTotal + allTuples.length;
  const wantUR = Math.max(0, Math.round(grandTotal * TARGET_SHARES[4]) - coreCounts[4]);
  const wantSSR = Math.max(0, Math.round(grandTotal * TARGET_SHARES[3]) - coreCounts[3]);
  const wantSR = Math.max(0, Math.round(grandTotal * TARGET_SHARES[2]) - coreCounts[2]);
  const wantR = Math.max(0, Math.round(grandTotal * TARGET_SHARES[1]) - coreCounts[1]);

  const scored = allTuples.map((tuple) => {
    const qid = String(tuple[0]).split('_').pop()?.toUpperCase() || '';
    const sl = slMap.get(qid) ?? 2;
    return { tuple, sl, tieWeight: computeTieBreakWeight(tuple) };
  });

  // Primary sort strictly by global Wikipedia sitelinks DESC;
  // Secondary tie-breaker uses prestige/category/Chinese-localization weight ONLY when sitelinks tie.
  scored.sort((a, b) => b.sl - a.sl || b.tieWeight - a.tieWeight || a.tuple[7] - b.tuple[7]);

  const cutUR = wantUR;
  const cutSSR = cutUR + wantSSR;
  const cutSR = cutSSR + wantSR;
  const cutR = cutSR + wantR;

  const shardCounts: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  const reordered: CompactCardTuple[] = new Array(scored.length);

  for (let i = 0; i < scored.length; i++) {
    const { tuple, sl } = scored[i];
    let newRarity: RarityTier;
    if (i < cutUR) newRarity = 4;
    else if (i < cutSSR) newRarity = 3;
    else if (i < cutSR) newRarity = 2;
    else if (i < cutR) newRarity = 1;
    else newRarity = 0;

    const oldRarity = tuple[6];
    const diff = (newRarity - oldRarity) * 3;
    tuple[6] = newRarity;
    // Keep radar stats & fame axis calibrated smoothly with the new rarity tier
    for (let k = 0; k < 5; k++) {
      tuple[9][k] = Math.max(15, Math.min(99, Math.round(tuple[9][k] + diff)));
    }
    tuple[9][5] = Math.max(
      20,
      Math.min(99, Math.round(38 + newRarity * 12 + Math.min(18, Math.floor(sl / 2)))),
    );
    shardCounts[newRarity] += 1;
    reordered[i] = tuple;
  }

  // Write rebalanced shards (already sorted UR -> SSR -> SR -> R -> N!)
  const newShardMetas: CatalogShardManifest['shards'] = [];
  let localCount = 0;
  let remoteCount = 0;

  for (let i = 0; i < reordered.length; i += SHARD_SIZE) {
    const slice = reordered.slice(i, i + SHARD_SIZE);
    const idx = Math.floor(i / SHARD_SIZE);
    const shardId = `history-${String(idx).padStart(3, '0')}`;
    const fileName = `${shardId}.json`;
    const rCounts: [number, number, number, number, number] = [0, 0, 0, 0, 0];
    for (const t of slice) {
      rCounts[t[6]] += 1;
      if (t[11].startsWith('assets/cards/')) localCount += 1;
      else if (t[11]) remoteCount += 1;
    }
    const sf: CatalogShardFile = {
      schemaVersion: 1,
      shardId,
      moduleId: 'history-core',
      cards: slice,
    };
    await fs.writeFile(path.join(SHARDS_DIR, fileName), JSON.stringify(sf), 'utf-8');
    newShardMetas.push({
      id: shardId,
      moduleId: 'history-core',
      file: `catalog/shards/${fileName}`,
      count: slice.length,
      rarityCounts: rCounts,
    });
  }

  manifest.generatedAt = new Date().toISOString();
  manifest.totalExternalCards = reordered.length;
  manifest.localWebpCount = localCount;
  manifest.remoteCdnCount = remoteCount;
  manifest.shards = newShardMetas;
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');

  const names = ['N', 'R', 'SR', 'SSR', 'UR'];
  console.log('=== REBALANCED RARITY DISTRIBUTION (BY HISTORICAL INFLUENCE) ===');
  for (let r = 4; r >= 0; r--) {
    const tot = coreCounts[r] + shardCounts[r];
    const pct = ((tot / grandTotal) * 100).toFixed(2);
    console.log(
      `  ${names[r].padEnd(3)}: core=${String(coreCounts[r]).padStart(3)} + shards=${String(shardCounts[r]).padStart(5)} = ${String(tot).padStart(5)} (${pct.padStart(5)}%)`,
    );
  }
  console.log(`\nExact sitelinks boundaries across tiers:`);
  console.log(`  UR  min sitelinks: ${scored[cutUR - 1]?.sl}  | SSR max sitelinks: ${scored[cutUR]?.sl}`);
  console.log(`  SSR min sitelinks: ${scored[cutSSR - 1]?.sl}  | SR  max sitelinks: ${scored[cutSSR]?.sl}`);
  console.log(`  SR  min sitelinks: ${scored[cutSR - 1]?.sl}  | R   max sitelinks: ${scored[cutSR]?.sl}`);
  console.log(`  R   min sitelinks: ${scored[cutR - 1]?.sl}  | N   max sitelinks: ${scored[cutR]?.sl}`);
  console.log(`\nTop 10 UR boundary sample (#${cutUR - 5}..#${cutUR + 4}):`);
  for (let i = Math.max(0, cutUR - 5); i < Math.min(scored.length, cutUR + 5); i++) {
    const s = scored[i];
    console.log(
      `  #${i + 1} [${names[s.tuple[6]]}] sl=${s.sl} tie=${s.tieWeight.toFixed(1)} | ${s.tuple[2]} (${s.tuple[10]})`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
