import {
  CARD_EXCHANGE_BASE_PRICE,
  DIRECT_EXCHANGE_MULTIPLIER,
  SHOP_LEVELS,
  SHOP_PACK_SHELF_RULES,
} from '../data/index.ts';
import type {
  NavalCard,
  PackDefinition,
  PackShelf,
  RarityTier,
  ShopCardOffer,
  ShopFreeOffer,
  ShopLevelConfig,
  ShopPackOffer,
  ShopStateV1,
} from '../data/index.ts';
import { rollWeightedIndex } from './probability.ts';

export function computeShopLevel(exp: number): number {
  const safeExp = Math.max(0, Math.floor(exp));
  let level = 1;
  for (const cfg of SHOP_LEVELS) {
    if (safeExp >= cfg.expRequired) {
      level = cfg.level;
    } else {
      break;
    }
  }
  return level;
}

export function getShopLevelConfig(level: number): ShopLevelConfig {
  const clamped = Math.max(1, Math.min(SHOP_LEVELS.length, Math.floor(level)));
  return SHOP_LEVELS[clamped - 1];
}

export function getNextShopLevelConfig(level: number): ShopLevelConfig | null {
  const clamped = Math.max(1, Math.floor(level));
  return clamped < SHOP_LEVELS.length ? SHOP_LEVELS[clamped] : null;
}

export function applyShopDiscount(basePrice: number, level: number): number {
  const cfg = getShopLevelConfig(level);
  const mult = (100 - cfg.discountPct) / 100;
  return Math.max(1, Math.round(basePrice * mult));
}

export function createInitialShopState(now = Date.now(), initialExp = 0): ShopStateV1 {
  const exp = Math.max(0, Math.floor(initialExp));
  const level = computeShopLevel(exp);
  const cfg = getShopLevelConfig(level);
  return {
    exp,
    level,
    cycleId: 0,
    nextRefreshAt: now,
    opensInCycle: 0,
    freeRefreshesLeft: cfg.freeRefreshesPerCycle,
    paidRefreshesUsed: 0,
    supplyClaimedCycle: 0,
    freeOffers: [],
    packOffers: [],
    cardOffers: [],
  };
}

export function addShopExp(
  shop: ShopStateV1,
  delta: number,
): { leveledUp: boolean; prevLevel: number; nextLevel: number } {
  const prevLevel = shop.level;
  if (delta > 0) {
    shop.exp = Math.max(0, Math.floor(shop.exp + delta));
  }
  const nextLevel = computeShopLevel(shop.exp);
  shop.level = nextLevel;
  if (nextLevel > prevLevel) {
    const nextCfg = getShopLevelConfig(nextLevel);
    // Grant an instant bonus free refresh on shop level-up so players can inspect newly unlocked shelves right away
    shop.freeRefreshesLeft = Math.max(shop.freeRefreshesLeft, nextCfg.freeRefreshesPerCycle);
  }
  return { leveledUp: nextLevel > prevLevel, prevLevel, nextLevel };
}

export function getPackShopPricing(
  pack: PackDefinition,
  shopLevel: number,
): { price: number; basePrice: number; unlockLevel: number; unlocked: boolean } {
  const rule = SHOP_PACK_SHELF_RULES[pack.shelf] ?? { basePrice: 14, unlockLevel: 1 };
  const scale = Math.max(0.6, pack.cardsPerPack / 5);
  const basePrice = Math.max(6, Math.round(rule.basePrice * scale));
  const price = applyShopDiscount(basePrice, shopLevel);
  return {
    price,
    basePrice,
    unlockLevel: rule.unlockLevel,
    unlocked: shopLevel >= rule.unlockLevel,
  };
}

export function getDirectCardPricing(
  card: NavalCard,
  shopLevel: number,
): { price: number; basePrice: number; unlockLevel: number; unlocked: boolean } {
  const unlockLevel = card.rarity <= 2 ? 1 : card.rarity === 3 ? 3 : 5;
  const basePrice = Math.max(
    5,
    Math.round(CARD_EXCHANGE_BASE_PRICE[card.rarity] * DIRECT_EXCHANGE_MULTIPLIER),
  );
  const price = applyShopDiscount(basePrice, shopLevel);
  return {
    price,
    basePrice,
    unlockLevel,
    unlocked: shopLevel >= unlockLevel,
  };
}

export function getManualRefreshCost(shop: ShopStateV1): number {
  if (shop.freeRefreshesLeft > 0) return 0;
  return Math.min(50, 15 + shop.paidRefreshesUsed * 10);
}

function shelfTagLabel(shelf: PackShelf): string {
  switch (shelf) {
    case 'faction':
      return '阵营指定';
    case 'legend':
      return '传奇限定';
    case 'cinema':
      return '影史限定';
    case 'game':
      return '游戏专题';
    case 'era':
      return '时代专包';
    case 'category':
      return '品类专包';
    case 'rare':
      return '臻品专包';
    default:
      return '综合推荐';
  }
}

function pickRandomDistinct<T>(pool: readonly T[], count: number, rng: () => number): T[] {
  if (pool.length <= count) return [...pool];
  const copy = [...pool];
  const out: T[] = [];
  for (let i = 0; i < count && copy.length > 0; i++) {
    const idx = Math.min(copy.length - 1, Math.floor(rng() * copy.length));
    out.push(copy[idx]);
    copy.splice(idx, 1);
  }
  return out;
}

function sampleCardFromBucket(
  bucket: readonly NavalCard[],
  collection: Readonly<Record<string, unknown>>,
  usedIds: ReadonlySet<string>,
  preferUnowned: boolean,
  rng: () => number,
): NavalCard | null {
  if (bucket.length === 0) return null;
  let fallback: NavalCard | null = null;
  const attempts = Math.min(48, Math.max(12, bucket.length * 2));
  for (let i = 0; i < attempts; i++) {
    const c = bucket[Math.min(bucket.length - 1, Math.floor(rng() * bucket.length))];
    if (usedIds.has(c.id)) continue;
    if (!fallback) fallback = c;
    if (!preferUnowned || !collection[c.id]) {
      return c;
    }
  }
  return fallback;
}

export function rollShopOffers(
  shop: ShopStateV1,
  availablePacks: readonly PackDefinition[],
  cardsByRarity: readonly (readonly NavalCard[])[],
  collection: Readonly<Record<string, unknown>>,
  now: number,
  rng: () => number,
  isTimedCycleReset: boolean,
): void {
  const cfg = getShopLevelConfig(shop.level);

  if (isTimedCycleReset) {
    shop.cycleId += 1;
    shop.nextRefreshAt = now + cfg.refreshMinutes * 60 * 1000;
    shop.opensInCycle = 0;
    shop.freeRefreshesLeft = cfg.freeRefreshesPerCycle;
    shop.paidRefreshesUsed = 0;
  } else {
    // Manual refresh also resets this round's free-claim offers and open-progress counter
    shop.opensInCycle = 0;
  }

  const unlockedPacks = availablePacks.filter((p) => getPackShopPricing(p, shop.level).unlocked);
  const packPool = unlockedPacks.length > 0 ? unlockedPacks : [...availablePacks];

  // 0) Build 3 conditional Free Offers on BOTH timed 5-min refresh and manual refresh (only in Shop)
  const prevThemePackId = (shop.freeOffers ?? []).find(
    (o) => o.kind === 'pack' && (o.requiredOpens ?? 0) === 1,
  )?.packId;
  const rollTag = `${shop.cycleId}_${now.toString(36)}_${shop.paidRefreshesUsed}_${shop.freeRefreshesLeft}`;
  const corePack =
    availablePacks.find((p) => p.id === 'hist:pack:all_eras') ?? packPool[0];
  const allThemeCandidates = packPool.filter((p) => p.id !== corePack?.id);
  const distinctThemeCandidates =
    !isTimedCycleReset && prevThemePackId && allThemeCandidates.length > 1
      ? allThemeCandidates.filter((p) => p.id !== prevThemePackId)
      : allThemeCandidates;
  const themeCandidates =
    distinctThemeCandidates.length > 0 ? distinctThemeCandidates : allThemeCandidates;
  const themePack =
    themeCandidates.length > 0
      ? themeCandidates[Math.min(themeCandidates.length - 1, Math.floor(rng() * themeCandidates.length))]
      : corePack;

  const freeOffers: ShopFreeOffer[] = [];
  if (corePack) {
    freeOffers.push({
      id: `free_core_${rollTag}`,
      kind: 'pack',
      title: corePack.name,
      subtitle: '本轮限领 1 包',
      packId: corePack.id,
      qty: 1,
      requiredOpens: 0,
      claimed: false,
    });
  }
  if (themePack) {
    freeOffers.push({
      id: `free_theme_${rollTag}`,
      kind: 'pack',
      title: themePack.name,
      subtitle: `${shelfTagLabel(themePack.shelf)} · 需本轮开包 1 次`,
      packId: themePack.id,
      qty: 1,
      requiredOpens: 1,
      claimed: false,
    });
  }
  freeOffers.push({
    id: `free_dust_${rollTag}`,
    kind: 'stardust',
    title: '活跃星辰津贴',
    subtitle: '需本轮开包 2 次解锁',
    qty: cfg.supplyStardust,
    requiredOpens: 2,
    claimed: false,
  });
  shop.freeOffers = freeOffers;

  // 1) Roll 6 rotating designated-type pack offers across unlocked shelves

  // Ensure shelf diversity: try picking up to 1 pack from distinct shelves first, then fill to 6
  const byShelf = new Map<PackShelf, PackDefinition[]>();
  for (const p of packPool) {
    const arr = byShelf.get(p.shelf) ?? [];
    arr.push(p);
    byShelf.set(p.shelf, arr);
  }
  const chosenPacks: PackDefinition[] = [];
  const chosenIds = new Set<string>();
  const shelfKeys = pickRandomDistinct(Array.from(byShelf.keys()), 6, rng);
  for (const sh of shelfKeys) {
    const arr = byShelf.get(sh)!;
    const pick = arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
    if (pick && !chosenIds.has(pick.id)) {
      chosenPacks.push(pick);
      chosenIds.add(pick.id);
    }
  }
  const restPacks = packPool.filter((p) => !chosenIds.has(p.id));
  for (const p of pickRandomDistinct(restPacks, Math.max(0, 6 - chosenPacks.length), rng)) {
    chosenPacks.push(p);
    chosenIds.add(p.id);
  }

  const maxStockBase = 3 + cfg.stockBonus;
  const packOffers: ShopPackOffer[] = chosenPacks.map((pack, idx) => {
    const pricing = getPackShopPricing(pack, shop.level);
    const isBundle = idx < 2;
    const bundleQty = isBundle ? 3 : 1;
    const rawBase = pricing.basePrice * bundleQty;
    // Rotating offers carry an extra ~12% flash discount on top of shop level discount
    const flashPrice = Math.max(
      1,
      Math.round(pricing.price * bundleQty * (isBundle ? 0.85 : 0.9)),
    );
    const stock = isBundle ? Math.max(2, Math.floor(maxStockBase * 0.7)) : maxStockBase;
    return {
      id: `pack_${shop.cycleId}_${idx}_${pack.id}`,
      packId: pack.id,
      price: flashPrice,
      basePrice: rawBase,
      bundleQty,
      stock,
      maxStock: stock,
      tag: isBundle ? '特惠3连' : shelfTagLabel(pack.shelf),
    };
  });

  // 2) Roll featured single-card exchange offers (4..10 slots by shop level)
  const cardOffers: ShopCardOffer[] = [];
  const usedCardIds = new Set<string>();
  const maxTier = cfg.maxFeaturedRarity;

  const rollWeightsForSlot = (slotIdx: number): [number, number, number, number, number] => {
    if (slotIdx === 0) {
      // Top showcase slot guarantees high rarity for the player's shop tier
      if (shop.level >= 10) return [0, 0, 0, 55, 45];
      if (shop.level >= 8) return [0, 0, 10, 60, 30];
      if (shop.level >= 6) return [0, 0, 20, 62, 18];
      if (shop.level >= 3) return [0, 0, 35, 65, 0];
      return [0, 25, 75, 0, 0];
    }
    const w: [number, number, number, number, number] = [
      shop.level <= 2 ? 22 : 10,
      shop.level <= 2 ? 42 : 28,
      36,
      maxTier >= 3 ? (shop.level >= 7 ? 24 : 18) : 0,
      maxTier >= 4 ? (shop.level >= 9 ? 10 : 5) : 0,
    ];
    return w;
  };

  for (let i = 0; i < cfg.featuredCardSlots; i++) {
    const weights = rollWeightsForSlot(i);
    let tier = rollWeightedIndex(weights, rng) as RarityTier;
    if (tier > maxTier) tier = maxTier;

    // Try rolled tier first, then fall back downward/upward to nearest non-empty bucket
    let picked: NavalCard | null = null;
    const preferUnowned = shop.level >= 10 && i === 0 ? true : rng() < 0.85;
    for (let offset = 0; offset <= 4 && !picked; offset++) {
      const candidates: RarityTier[] =
        offset === 0
          ? [tier]
          : ([tier - offset, tier + offset].filter((t) => t >= 0 && t <= 4) as RarityTier[]);
      for (const t of candidates) {
        if (t > maxTier && offset < 3) continue;
        picked = sampleCardFromBucket(cardsByRarity[t] ?? [], collection, usedCardIds, preferUnowned, rng);
        if (picked) break;
      }
    }
    if (!picked) continue;

    usedCardIds.add(picked.id);
    const basePrice = CARD_EXCHANGE_BASE_PRICE[picked.rarity];
    const price = applyShopDiscount(basePrice, shop.level);
    const unowned = !collection[picked.id];
    const tag =
      picked.rarity === 4
        ? 'UR 限时现身'
        : picked.rarity === 3
          ? unowned
            ? '未收录 SSR'
            : 'SSR 精选'
          : unowned
            ? '未收录'
            : '限时精选';

    cardOffers.push({
      id: `card_${shop.cycleId}_${i}_${picked.id}`,
      cardId: picked.id,
      rarity: picked.rarity,
      price,
      basePrice,
      sold: false,
      tag,
    });
  }

  // Display highest rarity featured cards first so SSR / UR spotlights shine at the top
  cardOffers.sort((a, b) => b.rarity - a.rarity);

  shop.packOffers = packOffers;
  shop.cardOffers = cardOffers;
}
