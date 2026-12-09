import { RARITIES } from '../data/index.ts';
import type { NavalCard, TraitDefinition } from '../data/index.ts';

export function computeCardScore(
  card: NavalCard,
  traitMap: ReadonlyMap<string, TraitDefinition>,
  snapshotIndex = 0,
): number {
  const rarityMeta = RARITIES[card.rarity] ?? RARITIES[0];
  const radarSum = card.radar.reduce((acc, v) => acc + v, 0);
  const radarAvg = radarSum / 6;

  let traitSum = 0;
  for (const tid of card.traitIds) {
    const t = traitMap.get(tid);
    if (t) traitSum += t.scoreBonus;
  }
  const snap = card.snapshots[snapshotIndex] ?? card.snapshots[0];
  const snapBonus = snap?.rarityShift ? 4 * snap.rarityShift : 0;
  const extra = Math.min(18, traitSum) + snapBonus;

  const raw = Math.floor(rarityMeta.baseScore + 0.42 * radarAvg + extra);
  return Math.max(rarityMeta.minScore, Math.min(rarityMeta.maxScore, raw));
}
