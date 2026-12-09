import {
  LEVEL_FULL_WEIGHTS,
  LEVEL_START_WEIGHTS,
  MAX_LEVEL,
  PITY_RULES,
} from '../data/index.ts';
import type {
  CollectionEntry,
  NavalCard,
  PackDefinition,
  RarityTier,
  SaveDataV1,
} from '../data/index.ts';

export function computeLevelWeights(level: number): [number, number, number, number, number] {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, level));
  const p = Math.pow((clamped - 1) / (MAX_LEVEL - 1), 0.85);
  return [0, 1, 2, 3, 4].map((i) => {
    const start = LEVEL_START_WEIGHTS[i];
    const full = LEVEL_FULL_WEIGHTS[i];
    return Number((start + p * (full - start)).toFixed(4));
  }) as [number, number, number, number, number];
}

export function normalizeWeights(weights: readonly number[]): [number, number, number, number, number] {
  const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (total <= 0) return [100, 0, 0, 0, 0];
  return weights.map((w) => (Math.max(0, w) / total) * 100) as [number, number, number, number, number];
}

export function applySoftPityWeights(
  baseWeights: readonly [number, number, number, number, number],
  pity: SaveDataV1['pity'],
): [number, number, number, number, number] {
  const probs = normalizeWeights(baseWeights);
  if (pity.sinceSSR >= PITY_RULES.ssrSoftStart && pity.sinceSSR < PITY_RULES.ssrHardAt - 1) {
    const extraSsr = Math.min(
      85,
      (pity.sinceSSR - PITY_RULES.ssrSoftStart + 1) * PITY_RULES.ssrSoftStep,
    );
    const lowSum = probs[0] + probs[1];
    if (lowSum > 0) {
      const deduct = Math.min(lowSum, extraSsr);
      const r0 = probs[0] / lowSum;
      const r1 = probs[1] / lowSum;
      probs[0] = Math.max(0, probs[0] - deduct * r0);
      probs[1] = Math.max(0, probs[1] - deduct * r1);
      probs[3] += deduct;
    }
  }
  return probs;
}

export function rollWeightedIndex(weights: readonly number[], rng: () => number): number {
  const total = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (total <= 0) return 0;
  let cursor = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    const w = Math.max(0, weights[i]);
    if (w <= 0) continue;
    if (cursor < w) return i;
    cursor -= w;
  }
  return weights.length - 1;
}

export function rollTierWithPity(
  baseWeights: readonly [number, number, number, number, number],
  pity: SaveDataV1['pity'],
  rng: () => number = Math.random,
): { tier: RarityTier; triggeredPity: 'none' | 'SR' | 'SSR' | 'UR' } {
  // Check UR hard pity (180th draw)
  if (pity.sinceUR >= PITY_RULES.urHardAt - 1) {
    return { tier: 4, triggeredPity: 'UR' };
  }

  // Check SSR hard pity (70th draw) - can still naturally upgrade to UR
  if (pity.sinceSSR >= PITY_RULES.ssrHardAt - 1) {
    const probs = normalizeWeights(baseWeights);
    const urShare = probs[4];
    const roll = rng() * 100;
    if (roll < urShare) {
      return { tier: 4, triggeredPity: 'SSR' };
    }
    return { tier: 3, triggeredPity: 'SSR' };
  }

  // Check SR hard pity (10th draw)
  if (pity.sinceSR >= PITY_RULES.srHardAt - 1) {
    const probs = applySoftPityWeights(baseWeights, pity);
    const highWeights = [0, 0, Math.max(1, probs[2]), probs[3], probs[4]];
    const picked = rollWeightedIndex(highWeights, rng) as RarityTier;
    return { tier: Math.max(2, picked) as RarityTier, triggeredPity: 'SR' };
  }

  const effective = applySoftPityWeights(baseWeights, pity);
  const rolled = rollWeightedIndex(effective, rng) as RarityTier;
  return { tier: rolled, triggeredPity: 'none' };
}

export function filterPackCards(pack: PackDefinition, allCards: readonly NavalCard[]): NavalCard[] {
  const f = pack.filter;
  return allCards.filter((card) => {
    if (f.moduleIds && f.moduleIds.length > 0 && !f.moduleIds.includes(card.moduleId)) {
      return false;
    }
    if (f.categories && f.categories.length > 0 && !f.categories.includes(card.category)) {
      return false;
    }
    if (f.eras && f.eras.length > 0 && !f.eras.includes(card.era)) {
      return false;
    }
    if (f.factions && f.factions.length > 0 && !f.factions.includes(card.faction)) {
      return false;
    }
    if (f.minRarity !== undefined && card.rarity < f.minRarity) {
      return false;
    }
    if (f.tagsAny && f.tagsAny.length > 0 && !f.tagsAny.some((t) => card.synergyTags.includes(t))) {
      return false;
    }
    return true;
  });
}

export function buildRarityBuckets(pool: readonly NavalCard[]): NavalCard[][] {
  const buckets: NavalCard[][] = [[], [], [], [], []];
  for (let i = 0; i < pool.length; i++) {
    const c = pool[i];
    buckets[c.rarity]?.push(c);
  }
  return buckets;
}

function selectBucketFromBuckets(
  buckets: readonly (readonly NavalCard[])[],
  targetTier: RarityTier,
): readonly NavalCard[] {
  if (buckets[targetTier]?.length) return buckets[targetTier];
  for (let d = 1; d <= 4; d++) {
    const lower = targetTier - d;
    if (lower >= 0 && buckets[lower]?.length) return buckets[lower];
  }
  for (let d = 1; d <= 4; d++) {
    const higher = targetTier + d;
    if (higher <= 4 && buckets[higher]?.length) return buckets[higher];
  }
  return [];
}

function selectBucketWithFallback(pool: readonly NavalCard[], targetTier: RarityTier): NavalCard[] {
  const exact = pool.filter((c) => c.rarity === targetTier);
  if (exact.length > 0) return exact;

  // Prefer stepping down first, then up if pack only holds higher rarity cards
  for (let d = 1; d <= 4; d++) {
    const lower = targetTier - d;
    if (lower >= 0) {
      const b = pool.filter((c) => c.rarity === lower);
      if (b.length > 0) return b;
    }
  }
  for (let d = 1; d <= 4; d++) {
    const higher = targetTier + d;
    if (higher <= 4) {
      const b = pool.filter((c) => c.rarity === higher);
      if (b.length > 0) return b;
    }
  }
  return [...pool];
}

export function pickSnapshotIndex(card: NavalCard, rng: () => number = Math.random): number {
  if (card.snapshots.length <= 1) return 0;
  const weights = card.snapshots.map((s) => Math.max(0.01, s.weight ?? 1));
  return rollWeightedIndex(weights, rng);
}

function pickCardWithAntiDup(
  candidates: readonly NavalCard[],
  collection: Readonly<Record<string, CollectionEntry>>,
  rng: () => number,
): NavalCard {
  const n = candidates.length;
  if (n <= 1) return candidates[0];

  // O(1) exact rejection sampling for large pools (257 .. 1,000,000+ cards).
  // Every weight is in [0.25, 1.0], so expected attempts <= 4 with exact anti-dup distribution.
  if (n > 256) {
    for (let attempt = 0; attempt < 32; attempt++) {
      const idx = Math.min(n - 1, Math.floor(rng() * n));
      const card = candidates[idx];
      const count = collection[card.id]?.count ?? 0;
      const w = count <= 0 ? 1.0 : Math.max(0.25, Math.pow(0.55, count));
      if (w >= 1.0 || rng() < w) {
        return card;
      }
    }
    return candidates[Math.min(n - 1, Math.floor(rng() * n))];
  }

  // Exact deterministic scan for small pools (preserves seeded test determinism)
  const weights = candidates.map((card) => {
    const count = collection[card.id]?.count ?? 0;
    if (count <= 0) return 1.0;
    return Math.max(0.25, Math.pow(0.55, count));
  });
  return candidates[rollWeightedIndex(weights, rng)];
}

export function pickCardInPack(
  pack: PackDefinition,
  targetTier: RarityTier,
  packPool: readonly NavalCard[],
  collection: Readonly<Record<string, CollectionEntry>>,
  rng: () => number = Math.random,
  precomputedBuckets?: readonly (readonly NavalCard[])[],
): { card: NavalCard; snapshotIndex: number } {
  const bucket = precomputedBuckets
    ? selectBucketFromBuckets(precomputedBuckets, targetTier)
    : selectBucketWithFallback(packPool, targetTier);

  // If pack defines categoryRatio, pick category first among categories present in bucket
  let candidates: readonly NavalCard[] = bucket.length > 0 ? bucket : packPool;
  if (pack.categoryRatio) {
    const presentSet = new Set<NavalCard['category']>();
    for (let i = 0; i < candidates.length; i++) {
      presentSet.add(candidates[i].category);
      if (presentSet.size === 4) break;
    }
    const presentCats = Array.from(presentSet);
    if (presentCats.length > 1) {
      const catWeights = presentCats.map((cat) => pack.categoryRatio?.[cat] ?? 0.1);
      const chosenCat = presentCats[rollWeightedIndex(catWeights, rng)];
      const filtered = candidates.filter((c) => c.category === chosenCat);
      if (filtered.length > 0) candidates = filtered;
    }
  }

  const chosen = pickCardWithAntiDup(candidates, collection, rng);
  const snapshotIndex = pickSnapshotIndex(chosen, rng);
  return { card: chosen, snapshotIndex };
}
