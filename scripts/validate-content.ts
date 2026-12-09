import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ERAS, FACTIONS, SILHOUETTE_MAP } from '../src/data/constants.ts';
import { filterPackCards } from '../src/engine/probability.ts';
import type { NavalCard, PackDefinition, SynergyDefinition, TraitDefinition } from '../src/data/types.ts';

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
  const errors: string[] = [];
  const history = await loadModuleContent(path.join(ROOT, 'content', 'history-core'));
  const wows = await loadModuleContent(path.join(ROOT, 'content', 'game-wows'));

  const allCards = [...history.cards, ...wows.cards];
  const allTraits = [...history.traits, ...wows.traits];
  const allSynergies = [...history.synergies, ...wows.synergies];
  const allPacks = [...history.packs, ...wows.packs];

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
      if (card.moduleId === 'history-core') {
        if (!card.media.credit || !card.media.credit.license || !card.media.credit.author || !card.media.credit.sourceUrl) {
          errors.push(`${card.id}: historical imagePath requires complete credit metadata (license, author, sourceUrl)`);
        } else {
          creditCount++;
        }
      } else if (card.moduleId === 'game-wows') {
        if (card.media.credit?.license !== 'GAME_FAN_NONCOMMERCIAL') {
          errors.push(`${card.id}: game-wows imagePath requires GAME_FAN_NONCOMMERCIAL credit`);
        }
      }
    }
  }

  let cursor = 0;
  async function imgWorker() {
    while (cursor < imageCheckQueue.length) {
      const card = imageCheckQueue[cursor++];
      const diskPath = path.join(PUBLIC_DIR, card.media.imagePath!);
      if (!(await fileExists(diskPath))) {
        errors.push(`${card.id}: missing imagePath file ${card.media.imagePath}`);
        continue;
      }
      webpCount++;
      const st = await fs.stat(diskPath);
      totalWebpBytes += st.size;
      if (st.size < MIN_WEBP_BYTES || st.size > MAX_WEBP_BYTES) {
        errors.push(`${card.id}: image size ${(st.size / 1024).toFixed(1)} KB outside standard [2..55 KB] (${card.media.imagePath})`);
      }
      try {
        const meta = await sharp(diskPath).metadata();
        if (meta.format !== 'webp') {
          errors.push(`${card.id}: image format must be webp, got ${meta.format}`);
        }
        if (meta.width !== STANDARD_W || meta.height !== STANDARD_H) {
          errors.push(`${card.id}: image dimensions must be ${STANDARD_W}x${STANDARD_H}, got ${meta.width}x${meta.height}`);
        }
      } catch (err) {
        errors.push(`${card.id}: unreadable image ${card.media.imagePath} (${(err as Error).message})`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => imgWorker()));

  const diskWebps = (await listByExt(path.join(PUBLIC_DIR, 'assets', 'cards'), '.webp')).map((p) =>
    path.relative(PUBLIC_DIR, p).replace(/\\/g, '/'),
  );
  for (const rel of diskWebps) {
    if (!referencedWebps.has(rel)) {
      errors.push(`Orphan unreferenced WebP asset: ${rel}`);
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
  console.log(`  history-core cards : ${history.cards.length}`);
  console.log(`  game-wows cards    : ${wows.cards.length}`);
  console.log(`  total cards        : ${allCards.length}`);
  console.log(`  packs              : ${allPacks.length}`);
  console.log(`  traits             : ${allTraits.length}`);
  console.log(`  synergies          : ${allSynergies.length}`);
  console.log(
    `  verified WebP imgs : ${webpCount} / ${allCards.length} (credited PD/CC: ${creditCount}, total ${(totalWebpBytes / (1024 * 1024)).toFixed(2)} MB, avg ${(totalWebpBytes / 1024 / Math.max(1, webpCount)).toFixed(1)} KB)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
