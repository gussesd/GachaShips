import {
  CHEST_PACK_WEIGHTS,
  LEVEL_CELLS,
  MAX_LEVEL,
  RARITIES,
} from '../data/index.ts';
import type {
  NavalCard,
  SaveDataV1,
  SynergyDefinition,
  SynergyState,
  TrophyState,
  TrophyStep,
} from '../data/index.ts';
import { rollWeightedIndex } from './probability.ts';

export function addPlayerExp(save: SaveDataV1, expAmount: number): { leveledUp: number } {
  let leveledUp = 0;
  let cells = save.player.expCells + Math.max(0, expAmount);
  while (cells >= LEVEL_CELLS) {
    cells -= LEVEL_CELLS;
    if (save.player.level < MAX_LEVEL) {
      save.player.level += 1;
    }
    save.player.pendingChests += 1;
    leveledUp += 1;
  }
  save.player.expCells = cells;
  return { leveledUp };
}

export function rollChestPackId(
  availablePackIds: ReadonlySet<string>,
  rng: () => number = Math.random,
): string {
  const valid = CHEST_PACK_WEIGHTS.filter((item) => availablePackIds.has(item.packId));
  if (valid.length === 0) {
    return Array.from(availablePackIds)[0] ?? 'hist:pack:all_eras';
  }
  const idx = rollWeightedIndex(
    valid.map((v) => v.weight),
    rng,
  );
  return valid[idx].packId;
}

export function evaluateSynergies(
  synergies: readonly SynergyDefinition[],
  collection: Readonly<Record<string, unknown>>,
  allCards: readonly NavalCard[],
  findCardById?: (id: string) => NavalCard | undefined,
): SynergyState[] {
  // O(owned) pre-index of synergy tags so evaluating against 100k–1M catalog takes <1ms
  let ownedByTag: Map<string, string[]> | null = null;
  if (findCardById) {
    ownedByTag = new Map<string, string[]>();
    for (const id of Object.keys(collection)) {
      const card = findCardById(id);
      if (!card) continue;
      for (const tag of card.synergyTags) {
        let arr = ownedByTag.get(tag);
        if (!arr) {
          arr = [];
          ownedByTag.set(tag, arr);
        }
        arr.push(id);
      }
    }
  }

  return synergies.map((def) => {
    if (def.requirement.type === 'cards') {
      const matched = def.requirement.cardIds.filter((id) => Boolean(collection[id]));
      const target = def.requirement.cardIds.length;
      return {
        definition: def,
        unlocked: matched.length >= target && target > 0,
        current: matched.length,
        target,
        matchedCardIds: matched,
      };
    }
    const reqTag = def.requirement.tag;
    const reqCount = def.requirement.count;
    const matched = ownedByTag
      ? ownedByTag.get(reqTag) ?? []
      : allCards
          .filter((c) => Boolean(collection[c.id]) && c.synergyTags.includes(reqTag))
          .map((c) => c.id);
    return {
      definition: def,
      unlocked: matched.length >= reqCount,
      current: Math.min(matched.length, reqCount),
      target: reqCount,
      matchedCardIds: matched,
    };
  });
}

interface TrophyTrackDef {
  id: string;
  name: string;
  description: (goal: number) => string;
  steps: TrophyStep[];
  value: (save: SaveDataV1, cards: readonly NavalCard[]) => number;
}

function countOwnedBy(
  save: SaveDataV1,
  cards: readonly NavalCard[],
  pred: (card: NavalCard) => boolean,
): number {
  let n = 0;
  for (const card of cards) {
    if (save.collection[card.id] && pred(card)) n++;
  }
  return n;
}

const TROPHY_TRACKS: readonly TrophyTrackDef[] = [
  {
    id: 'total_owned',
    name: '海战编年史',
    description: (g) => `在图鉴中累计收录 ${g} 张不同卡牌`,
    steps: [
      { goal: 10, grade: 0 },
      { goal: 50, grade: 1 },
      { goal: 150, grade: 2 },
      { goal: 400, grade: 3 },
      { goal: 800, grade: 4 },
    ],
    value: (save) => Object.keys(save.collection).length,
  },
  {
    id: 'ships_owned',
    name: '钢铁舰队',
    description: (g) => `收录 ${g} 艘不同舰船`,
    steps: [
      { goal: 10, grade: 0 },
      { goal: 40, grade: 1 },
      { goal: 120, grade: 2 },
      { goal: 300, grade: 3 },
      { goal: 600, grade: 4 },
    ],
    value: (save, cards) => countOwnedBy(save, cards, (c) => c.category === 'ship'),
  },
  {
    id: 'equipment_owned',
    name: '海战军械库',
    description: (g) => `收录 ${g} 项海战装备与科技`,
    steps: [
      { goal: 2, grade: 0 },
      { goal: 5, grade: 1 },
      { goal: 8, grade: 2 },
      { goal: 11, grade: 3 },
      { goal: 13, grade: 4 },
    ],
    value: (save, cards) => countOwnedBy(save, cards, (c) => c.category === 'equipment'),
  },
  {
    id: 'figures_owned',
    name: '名将长廊',
    description: (g) => `收录 ${g} 位海战历史人物`,
    steps: [
      { goal: 3, grade: 0 },
      { goal: 10, grade: 1 },
      { goal: 25, grade: 2 },
      { goal: 50, grade: 3 },
      { goal: 90, grade: 4 },
    ],
    value: (save, cards) => countOwnedBy(save, cards, (c) => c.category === 'figure'),
  },
  {
    id: 'battles_owned',
    name: '决战沙盘',
    description: (g) => `收录 ${g} 场经典海战`,
    steps: [
      { goal: 3, grade: 0 },
      { goal: 10, grade: 1 },
      { goal: 25, grade: 2 },
      { goal: 50, grade: 3 },
      { goal: 85, grade: 4 },
    ],
    value: (save, cards) => countOwnedBy(save, cards, (c) => c.category === 'battle'),
  },
  {
    id: 'ancient_sail',
    name: '木墙与风帆',
    description: (g) => `收录 ${g} 张古代与风帆时代卡牌`,
    steps: [
      { goal: 2, grade: 0 },
      { goal: 6, grade: 1 },
      { goal: 10, grade: 2 },
      { goal: 15, grade: 3 },
    ],
    value: (save, cards) => countOwnedBy(save, cards, (c) => c.era === 'ancient' || c.era === 'sail'),
  },
  {
    id: 'modern_sea',
    name: '核动力与神盾',
    description: (g) => `收录 ${g} 张冷战与现代海战卡牌`,
    steps: [
      { goal: 2, grade: 0 },
      { goal: 5, grade: 1 },
      { goal: 8, grade: 2 },
      { goal: 12, grade: 3 },
    ],
    value: (save, cards) => countOwnedBy(save, cards, (c) => c.era === 'cold_war' || c.era === 'modern'),
  },
  {
    id: 'ssr_ur_owned',
    name: '传奇压舱石',
    description: (g) => `收录 ${g} 张 SSR 或 UR 级珍稀卡牌`,
    steps: [
      { goal: 1, grade: 1 },
      { goal: 4, grade: 2 },
      { goal: 10, grade: 3 },
      { goal: 18, grade: 4 },
    ],
    value: (save, cards) => countOwnedBy(save, cards, (c) => c.rarity >= 3),
  },
  {
    id: 'wows_mirror',
    name: '跨次元港区',
    description: (g) => `在 WoWS 模块中收录 ${g} 艘游戏舰船`,
    steps: [
      { goal: 5, grade: 0 },
      { goal: 20, grade: 1 },
      { goal: 60, grade: 2 },
      { goal: 150, grade: 3 },
      { goal: 300, grade: 4 },
    ],
    value: (save, cards) => countOwnedBy(save, cards, (c) => c.moduleId === 'game-wows'),
  },
  {
    id: 'synergies_unlocked',
    name: '海战历史拼图',
    description: (g) => `解锁 ${g} 条跨品类海战羁绊`,
    steps: [
      { goal: 1, grade: 1 },
      { goal: 3, grade: 2 },
      { goal: 7, grade: 3 },
      { goal: 12, grade: 4 },
    ],
    value: (save) => save.unlockedSynergies.length,
  },
  {
    id: 'packs_opened',
    name: '远洋启封',
    description: (g) => `累计开启 ${g} 个卡包`,
    steps: [
      { goal: 3, grade: 0 },
      { goal: 15, grade: 1 },
      { goal: 40, grade: 2 },
      { goal: 100, grade: 3 },
    ],
    value: (save) => save.player.totalPacks,
  },
  {
    id: 'favorites_count',
    name: '舰长私藏室',
    description: (g) => `在图鉴中星标收藏 ${g} 张卡牌`,
    steps: [
      { goal: 1, grade: 0 },
      { goal: 5, grade: 1 },
      { goal: 15, grade: 2 },
      { goal: 30, grade: 3 },
    ],
    value: (save) => Object.values(save.collection).filter((e) => e.favorite).length,
  },
];

export function computeTrophyStates(
  save: SaveDataV1,
  allCards: readonly NavalCard[],
): TrophyState[] {
  return TROPHY_TRACKS.map((track) => {
    const val = track.value(save, allCards);
    let unlockedGrade = -1;
    let nextGoal: number | null = null;
    for (const step of track.steps) {
      if (val >= step.goal) {
        unlockedGrade = step.grade;
      } else if (nextGoal === null) {
        nextGoal = step.goal;
      }
    }
    const targetGoal = nextGoal ?? track.steps[track.steps.length - 1].goal;
    return {
      id: track.id,
      name: track.name,
      description: track.description(targetGoal),
      currentValue: val,
      unlockedGrade,
      nextGoal,
      steps: track.steps,
    };
  });
}

export function getRarityExpGain(tier: number): number {
  return RARITIES[tier]?.expGain ?? 1;
}
