import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  ERAS,
  FACTIONS,
  SILHOUETTE_MAP,
  inflateCompactCard,
  isExternalAssetPath,
  resolveAssetUrl,
} from '../src/data/index.ts';
import { filterPackCards } from '../src/engine/probability.ts';
import type {
  CatalogShardFile,
  CatalogShardManifest,
  NavalCard,
  PackDefinition,
  SynergyDefinition,
  TraitDefinition,
} from '../src/data/index.ts';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const STANDARD_W = 672;
const STANDARD_H = 352;
const MIN_WEBP_BYTES = 2 * 1024;
const MAX_WEBP_BYTES = 55 * 1024;
const CONCURRENCY = 16;

async function listByExt(dir: string, ext: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const out: string[] = [];
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...(await listByExt(full, ext)));
      else if (e.name.endsWith(ext)) out.push(full);
    }
    return out;
  } catch {
    return [];
  }
}

async function listJson(dir: string): Promise<string[]> {
  return listByExt(dir, '.json');
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function loadModuleContent(moduleDir: string) {
  const shipFiles = await listJson(path.join(moduleDir, 'ships'));
  const equipFiles = await listJson(path.join(moduleDir, 'equipment'));
  const figFiles = await listJson(path.join(moduleDir, 'figures'));
  const battleFiles = await listJson(path.join(moduleDir, 'battles'));

  const cards: NavalCard[] = [];
  for (const f of [...shipFiles, ...equipFiles, ...figFiles, ...battleFiles]) {
    const list = JSON.parse(await fs.readFile(f, 'utf-8')) as NavalCard[];
    cards.push(...list);
  }

  const traits = JSON.parse(await fs.readFile(path.join(moduleDir, 'traits.json'), 'utf-8')) as TraitDefinition[];
  const synergies = JSON.parse(await fs.readFile(path.join(moduleDir, 'synergies.json'), 'utf-8')) as SynergyDefinition[];
  const packs = JSON.parse(await fs.readFile(path.join(moduleDir, 'packs.json'), 'utf-8')) as PackDefinition[];
  return { cards, traits, synergies, packs };
}

async function main(): Promise<void> {
  const allowInflightExt = process.argv.includes('--allow-inflight-ext');
  const errors: string[] = [];
  const history = await loadModuleContent(path.join(ROOT, 'content', 'history-core'));

  // Dynamically discover & validate all extension modules under content/ (excluding history-core)
  const contentEntries = await fs.readdir(path.join(ROOT, 'content'), { withFileTypes: true });
  const extModDirs: string[] = [];
  for (const e of contentEntries) {
    if (!e.isDirectory() || e.name === 'history-core') continue;
    if (await fileExists(path.join(ROOT, 'content', e.name, 'manifest.json'))) {
      extModDirs.push(e.name);
    }
  }
  extModDirs.sort();
  const gameModules: Array<{ id: string; data: Awaited<ReturnType<typeof loadModuleContent>> }> = [];
  for (const modId of extModDirs) {
    gameModules.push({ id: modId, data: await loadModuleContent(path.join(ROOT, 'content', modId)) });
  }

  const allCards = [...history.cards, ...gameModules.flatMap((m) => m.data.cards)];
  const allTraits = [...history.traits, ...gameModules.flatMap((m) => m.data.traits)];
  const allSynergies = [...history.synergies, ...gameModules.flatMap((m) => m.data.synergies)];
  const allPacks = [...history.packs, ...gameModules.flatMap((m) => m.data.packs)];

  const cardIds = new Set<string>();
  const traitIds = new Set(allTraits.map((t) => t.id));
  const referencedWebps = new Set<string>();
  const checkedSilhouettes = new Set<string>();
  let webpCount = 0;
  let totalWebpBytes = 0;
  let creditCount = 0;

  const imageCheckQueue: NavalCard[] = [];

  for (const card of allCards) {
    if (!/^[a-z0-9_-]+:[a-z]+:[a-z0-9_-]+$/.test(card.id)) {
      errors.push(`Invalid card id format: ${card.id}`);
    }
    if (cardIds.has(card.id)) {
      errors.push(`Duplicate card id: ${card.id}`);
    }
    cardIds.add(card.id);

    if (!(card.era in ERAS)) errors.push(`${card.id}: unknown era ${card.era}`);
    if (!(card.faction in FACTIONS)) errors.push(`${card.id}: unknown faction ${card.faction}`);
    if (![0, 1, 2, 3, 4].includes(card.rarity)) errors.push(`${card.id}: invalid rarity ${card.rarity}`);
    if (!Array.isArray(card.radar) || card.radar.length !== 6 || card.radar.some((v) => v < 0 || v > 100 || !Number.isFinite(v))) {
      errors.push(`${card.id}: invalid radar values`);
    }
    if (!card.snapshots || card.snapshots.length === 0) {
      errors.push(`${card.id}: must have at least 1 snapshot`);
    }
    if (!SILHOUETTE_MAP.has(card.media.silhouetteId)) {
      errors.push(`${card.id}: unknown silhouetteId ${card.media.silhouetteId}`);
    } else if (!checkedSilhouettes.has(card.media.silhouetteId)) {
      checkedSilhouettes.add(card.media.silhouetteId);
      const spec = SILHOUETTE_MAP.get(card.media.silhouetteId)!;
      if (!(await fileExists(path.join(PUBLIC_DIR, spec.path)))) {
        errors.push(`${card.id}: missing silhouette SVG ${spec.path}`);
      }
    }

    for (const tid of card.traitIds) {
      if (!traitIds.has(tid)) errors.push(`${card.id}: missing trait ${tid}`);
    }

    if (card.media.imagePath) {
      referencedWebps.add(card.media.imagePath);
      imageCheckQueue.push(card);
      if (card.moduleId === 'history-core' || card.moduleId === 'legend-voyage') {
        if (!card.media.credit || !card.media.credit.license || !card.media.credit.author || !card.media.credit.sourceUrl) {
          errors.push(`${card.id}: ${card.moduleId} imagePath requires complete credit metadata (license, author, sourceUrl)`);
        } else {
          creditCount++;
        }
      } else if (card.moduleId.startsWith('game-') || card.moduleId === 'media-cinema') {
        if (card.media.credit?.license !== 'GAME_FAN_NONCOMMERCIAL') {
          errors.push(`${card.id}: ${card.moduleId} imagePath requires GAME_FAN_NONCOMMERCIAL credit`);
        }
      }
    }
  }

  let externalShardCount = 0;
  let externalCardCount = 0;
  let externalLocalWebpCount = 0;
  let externalRemoteCdnCount = 0;
  let externalBudgetMB = 600;
  const shardLocalCheckQueue: Array<{ id: string; imagePath: string }> = [];

  const manifestPath = path.join(PUBLIC_DIR, 'catalog', 'manifest.json');
  if (await fileExists(manifestPath)) {
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf-8')) as CatalogShardManifest;
    externalBudgetMB = manifest.localWebpBudgetMB || 600;
    if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.shards)) {
      errors.push('public/catalog/manifest.json: invalid schemaVersion or shards array');
    } else {
      externalShardCount = manifest.shards.length;
      for (const meta of manifest.shards) {
        const shardPath = path.join(PUBLIC_DIR, meta.file);
        if (!(await fileExists(shardPath))) {
          errors.push(`Missing catalog shard file: ${meta.file}`);
          continue;
        }
        const shard = JSON.parse(await fs.readFile(shardPath, 'utf-8')) as CatalogShardFile;
        if (!Array.isArray(shard.cards)) {
          errors.push(`Shard ${meta.file}: cards must be an array`);
          continue;
        }
        if (shard.cards.length !== meta.count) {
          errors.push(`Shard ${meta.file}: manifest count (${meta.count}) != actual (${shard.cards.length})`);
        }
        for (const tuple of shard.cards) {
          const card = inflateCompactCard(tuple, shard.moduleId || 'history-core');
          externalCardCount += 1;
          if (cardIds.has(card.id)) {
            errors.push(`Shard ${meta.file}: duplicate card id ${card.id}`);
          }
          cardIds.add(card.id);
          if (!(card.era in ERAS)) errors.push(`${card.id}: unknown era ${card.era}`);
          if (!(card.faction in FACTIONS)) errors.push(`${card.id}: unknown faction ${card.faction}`);
          if (![0, 1, 2, 3, 4].includes(card.rarity)) errors.push(`${card.id}: invalid rarity ${card.rarity}`);
          if (card.media.imagePath) {
            if (isExternalAssetPath(card.media.imagePath)) {
              const resolved = resolveAssetUrl(card.media.imagePath);
              if (!resolved.startsWith('https://') && !resolved.startsWith('http://')) {
                errors.push(`${card.id}: unresolvable external imagePath ${card.media.imagePath}`);
              } else {
                externalRemoteCdnCount += 1;
              }
            } else {
              referencedWebps.add(card.media.imagePath);
              shardLocalCheckQueue.push({ id: card.id, imagePath: card.media.imagePath });
              externalLocalWebpCount += 1;
            }
          }
        }
      }
    }
  }

  let cursor = 0;
  const combinedImgQueue: Array<{ id: string; imagePath: string }> = [
    ...imageCheckQueue.map((c) => ({ id: c.id, imagePath: c.media.imagePath! })),
    ...shardLocalCheckQueue,
  ];
  async function imgWorker() {
    while (cursor < combinedImgQueue.length) {
      const item = combinedImgQueue[cursor++];
      const diskPath = path.join(PUBLIC_DIR, item.imagePath);
      if (!(await fileExists(diskPath))) {
        errors.push(`${item.id}: missing imagePath file ${item.imagePath}`);
        continue;
      }
      webpCount++;
      const st = await fs.stat(diskPath);
      totalWebpBytes += st.size;
      if (st.size < MIN_WEBP_BYTES || st.size > MAX_WEBP_BYTES) {
        errors.push(`${item.id}: image size ${(st.size / 1024).toFixed(1)} KB outside standard [2..55 KB] (${item.imagePath})`);
      }
      try {
        const meta = await sharp(diskPath).metadata();
        if (meta.format !== 'webp') {
          errors.push(`${item.id}: image format must be webp, got ${meta.format}`);
        }
        if (meta.width !== STANDARD_W || meta.height !== STANDARD_H) {
          errors.push(`${item.id}: image dimensions must be ${STANDARD_W}x${STANDARD_H}, got ${meta.width}x${meta.height}`);
        }
      } catch (err) {
        errors.push(`${item.id}: unreadable image ${item.imagePath} (${(err as Error).message})`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => imgWorker()));

  if (totalWebpBytes > (externalBudgetMB + 5) * 1024 * 1024) {
    errors.push(
      `Total local WebP size ${(totalWebpBytes / (1024 * 1024)).toFixed(2)} MB exceeds configured budget ${externalBudgetMB} MB`,
    );
  }

  const diskWebps = (await listByExt(path.join(PUBLIC_DIR, 'assets', 'cards'), '.webp')).map((p) =>
    path.relative(PUBLIC_DIR, p).replace(/\\/g, '/'),
  );
  let inflightExtCount = 0;
  for (const rel of diskWebps) {
    if (!referencedWebps.has(rel)) {
      if (allowInflightExt && rel.startsWith('assets/cards/ext/')) {
        inflightExtCount += 1;
      } else {
        errors.push(`Orphan unreferenced WebP asset: ${rel}`);
      }
    }
  }

  for (const card of allCards) {
    if (card.linkedCardId && !cardIds.has(card.linkedCardId)) {
      errors.push(`${card.id}: broken linkedCardId ${card.linkedCardId}`);
    }
  }

  for (const syn of allSynergies) {
    if (syn.requirement.type === 'cards') {
      for (const cid of syn.requirement.cardIds) {
        if (!cardIds.has(cid)) errors.push(`Synergy ${syn.id}: missing cardId ${cid}`);
      }
    }
  }

  for (const pack of allPacks) {
    const matched = filterPackCards(pack, allCards);
    if (matched.length === 0) {
      errors.push(`Pack ${pack.id} matches 0 cards!`);
    }
  }

  if (errors.length > 0) {
    console.error(`Validation FAILED with ${errors.length} error(s):`);
    for (const e of errors.slice(0, 40)) console.error(' -', e);
    if (errors.length > 40) console.error(` ... and ${errors.length - 40} more`);
    process.exit(1);
  }

  console.log('Validation PASSED:');
  console.log(`  core history cards : ${history.cards.length}`);
  for (const gm of gameModules) {
    console.log(`  ${gm.id.padEnd(18)} : ${gm.data.cards.length} cards, ${gm.data.packs.length} packs`);
  }
  console.log(`  external shards    : ${externalShardCount} shards (${externalCardCount} cards: ${externalLocalWebpCount} local WebP + ${externalRemoteCdnCount} remote CDN)`);
  console.log(`  GRAND TOTAL cards  : ${allCards.length + externalCardCount}`);
  console.log(`  packs              : ${allPacks.length}`);
  console.log(`  traits             : ${allTraits.length}`);
  console.log(`  synergies          : ${allSynergies.length}`);
  console.log(
    `  verified local WebP: ${webpCount} files (${(totalWebpBytes / (1024 * 1024)).toFixed(2)} / ${externalBudgetMB} MB budget, avg ${(totalWebpBytes / 1024 / Math.max(1, webpCount)).toFixed(1)} KB; core PD/CC credits: ${creditCount})${inflightExtCount > 0 ? ` [+${inflightExtCount} inflight ext WebPs]` : ''}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
