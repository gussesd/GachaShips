import {
  DUPLICATE_STARDUST,
  INITIAL_STARDUST,
  PACK_OPEN_SHOP_EXP,
  RARITIES,
  SYNERGY_STARDUST_BONUS,
} from '../data/index.ts';
import type {
  CardCategory,
  CollectionFilter,
  CollectionStats,
  DrawResultItem,
  ModuleManifest,
  NavalCard,
  PackDefinition,
  PackOddsPreview,
  RarityTier,
  SaveDataV1,
  ShopFreeOffer,
  ShopLevelConfig,
  ShopStateV1,
  SynergyState,
  TraitDefinition,
  TrophyState,
  VisualMode,
} from '../data/index.ts';
import type { ModuleRegistry } from '../modules/index.ts';
import {
  applySoftPityWeights,
  buildRarityBuckets,
  computeLevelWeights,
  filterPackCards,
  pickCardInPack,
  rollTierWithPity,
} from './probability.ts';
import {
  addPlayerExp,
  computeTrophyStates,
  evaluateSynergies,
  getRarityExpGain,
  rollChestPackId,
} from './progression.ts';
import { computeCardScore } from './scoring.ts';
import {
  addShopExp,
  createInitialShopState,
  getDirectCardPricing,
  getManualRefreshCost,
  getNextShopLevelConfig,
  getPackShopPricing,
  getShopLevelConfig,
  rollShopOffers,
} from './shop.ts';
import {
  createInitialSave,
  decodeShareCard,
  encodeShareCard,
  getStorageBackendName,
  loadSaveFromIndexedDB,
  loadSaveFromLocalStorage,
  parseSaveJson,
  persistSaveToLocalStorage,
} from './storage.ts';

export interface OpenPackOutcome {
  items: DrawResultItem[];
  leveledUp: number;
  newlyUnlockedSynergies: SynergyState[];
  stardustEarned: number;
  shopLeveledUp: boolean;
}

export class GachaEngine {
  private registry: ModuleRegistry;
  private save: SaveDataV1;
  private rng: () => number;

  // Version-keyed O(1) caches for 10k–1M+ scale
  private cacheRegistryVersion = -1;
  private availablePacksCache: PackDefinition[] = [];
  private packByIdCache = new Map<string, PackDefinition>();
  private packPoolCache = new Map<string, NavalCard[]>();
  private packBucketsCache = new Map<string, NavalCard[][]>();
  private activeCardsByRarityCache: NavalCard[][] = [[], [], [], [], []];
  private baseStatsCache: {
    totalCards: number;
    byCategory: Record<CardCategory, number>;
    byRarity: Record<RarityTier, number>;
    byModule: Record<string, { name: string; total: number }>;
  } | null = null;
  private saveMutationVersion = 0;
  private lastFilterCacheKey = '';
  private lastFilterResult: NavalCard[] = [];

  constructor(registry: ModuleRegistry, initialSave?: SaveDataV1, rng: () => number = Math.random) {
    this.registry = registry;
    this.rng = rng;
    const defaultIds = registry.getEnabledModuleIds();
    this.save = initialSave ? structuredClone(initialSave) : loadSaveFromLocalStorage(defaultIds);
    if (typeof this.save.stardust !== 'number' || !Number.isFinite(this.save.stardust)) {
      this.save.stardust = INITIAL_STARDUST;
    }
    if (!this.save.shop) {
      this.save.shop = createInitialShopState(Date.now(), this.save.player.totalPacks * PACK_OPEN_SHOP_EXP);
    }
    this.registry.setEnabledModules(this.save.settings.enabledModules);
    this.save.settings.enabledModules = this.registry.getEnabledModuleIds();
  }

  private ensureRegistryIndexes(): void {
    const ver = this.registry.getVersion();
    if (this.cacheRegistryVersion === ver) return;
    this.cacheRegistryVersion = ver;
    this.packPoolCache.clear();
    this.packBucketsCache.clear();
    this.packByIdCache.clear();
    this.lastFilterCacheKey = '';
    this.lastFilterResult = [];

    const activeCards = this.registry.getCards(false);
    this.activeCardsByRarityCache = buildRarityBuckets(activeCards);
    const enabledPacks = this.registry.getPacks(false);
    const available: PackDefinition[] = [];
    for (const pack of enabledPacks) {
      const pool = filterPackCards(pack, activeCards);
      if (pool.length > 0) {
        available.push(pack);
        this.packByIdCache.set(pack.id, pack);
        this.packPoolCache.set(pack.id, pool);
        this.packBucketsCache.set(pack.id, buildRarityBuckets(pool));
      }
    }
    this.availablePacksCache = available;

    const byCategory: Record<CardCategory, number> = {
      ship: 0,
      equipment: 0,
      figure: 0,
      battle: 0,
    };
    const byRarity: Record<RarityTier, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
    const byModule: Record<string, { name: string; total: number }> = {};
    for (const m of this.registry.getEnabledModules()) {
      byModule[m.manifest.id] = { name: m.manifest.name, total: 0 };
    }
    for (let i = 0; i < activeCards.length; i++) {
      const c = activeCards[i];
      byCategory[c.category] += 1;
      byRarity[c.rarity] += 1;
      if (byModule[c.moduleId]) byModule[c.moduleId].total += 1;
    }
    this.baseStatsCache = {
      totalCards: activeCards.length,
      byCategory,
      byRarity,
      byModule,
    };
  }

  async hydrateSaveFromIndexedDB(): Promise<boolean> {
    const idbSave = await loadSaveFromIndexedDB(this.registry.getEnabledModuleIds());
    if (!idbSave) return false;
    const idbOwned = Object.keys(idbSave.collection).length;
    const curOwned = Object.keys(this.save.collection).length;
    if (
      idbSave.updatedAt > this.save.updatedAt ||
      (this.save.updatedAt === 0 && idbOwned > 0) ||
      idbOwned > curOwned
    ) {
      this.save = idbSave;
      this.registry.setEnabledModules(this.save.settings.enabledModules);
      this.save.settings.enabledModules = this.registry.getEnabledModuleIds();
      this.saveMutationVersion += 1;
      this.lastFilterCacheKey = '';
      return true;
    }
    return false;
  }

  getStorageBackendName(): 'indexeddb+local' | 'indexeddb' | 'local' {
    return getStorageBackendName();
  }

  getTotalCatalogCount(): number {
    return this.registry.getTotalCardCount(false);
  }

  getSave(): SaveDataV1 {
    return this.save;
  }

  getVisualMode(): VisualMode {
    return this.save.settings.visualMode;
  }

  setVisualMode(mode: VisualMode): void {
    this.save.settings.visualMode = mode;
    this.touchAndPersist();
  }

  setSoundEnabled(enabled: boolean): void {
    this.save.settings.soundEnabled = enabled;
    this.touchAndPersist();
  }

  setReducedMotion(reduced: boolean): void {
    this.save.settings.reducedMotion = reduced;
    this.touchAndPersist();
  }

  getAllManifests(): ModuleManifest[] {
    return this.registry.getAllManifests();
  }

  getEnabledModuleIds(): string[] {
    return this.registry.getEnabledModuleIds();
  }

  setModuleEnabled(moduleId: string, enabled: boolean): void {
    const current = new Set(this.registry.getEnabledModuleIds());
    if (enabled) current.add(moduleId);
    else current.delete(moduleId);
    this.registry.setEnabledModules(Array.from(current));
    this.save.settings.enabledModules = this.registry.getEnabledModuleIds();
    this.save.settings.knownModules = this.registry.getAllManifests().map((m) => m.id);
    this.touchAndPersist();
  }

  getTraitMap(): Map<string, TraitDefinition> {
    return this.registry.getTraitMap(true);
  }

  getAllActiveCards(): NavalCard[] {
    return this.registry.getCards(false);
  }

  getCardById(cardId: string): NavalCard | undefined {
    return this.registry.findCardById(cardId);
  }

  getAvailablePacks(): PackDefinition[] {
    this.ensureRegistryIndexes();
    return this.availablePacksCache;
  }

  getPackById(packId: string): PackDefinition | undefined {
    this.ensureRegistryIndexes();
    return this.packByIdCache.get(packId);
  }

  getPackCardCount(packId: string): number {
    this.ensureRegistryIndexes();
    return this.packPoolCache.get(packId)?.length ?? 0;
  }

  getMatchedPacksForCard(card: NavalCard): PackDefinition[] {
    return this.registry
      .getPacks(true)
      .filter((pack) => filterPackCards(pack, [card]).length > 0);
  }

  getPackOddsPreview(packId: string): PackOddsPreview | null {
    this.ensureRegistryIndexes();
    const pack = this.packByIdCache.get(packId);
    if (!pack) return null;
    const pool = this.packPoolCache.get(packId) ?? [];
    const base = pack.weightsOverride ?? computeLevelWeights(this.save.player.level);
    const probs = applySoftPityWeights(base, this.save.pity);
    return {
      pack,
      poolCount: pool.length,
      probabilities: probs.map((p) => Number(p.toFixed(2))) as [number, number, number, number, number],
      pity: { ...this.save.pity },
    };
  }

  getPackCount(packId: string): number {
    return this.save.packs[packId] ?? 0;
  }

  getTotalPackCount(): number {
    return Object.values(this.save.packs).reduce((a, b) => a + b, 0);
  }

  claimPack(packId: string, amount = 1): number {
    const pack = this.getPackById(packId);
    if (!pack || amount <= 0) return 0;
    const next = (this.save.packs[packId] ?? 0) + Math.floor(amount);
    this.save.packs[packId] = next;
    this.touchAndPersist();
    return next;
  }

  openPack(packId: string, packCount = 1): OpenPackOutcome {
    const pack = this.getPackById(packId);
    if (!pack) {
      throw new Error(`Unknown or disabled pack: ${packId}`);
    }
    const countToOpen = Math.max(1, Math.min(10, Math.floor(packCount)));
    const ownedPacks = this.save.packs[packId] ?? 0;
    if (ownedPacks < countToOpen) {
      throw new Error(`Not enough packs for ${packId}: have ${ownedPacks}, need ${countToOpen}`);
    }

    this.ensureRegistryIndexes();
    const packPool = this.packPoolCache.get(packId) ?? [];
    const packBuckets = this.packBucketsCache.get(packId);
    if (packPool.length === 0) {
      throw new Error(`Pack ${packId} has empty card pool`);
    }

    this.save.packs[packId] = ownedPacks - countToOpen;
    this.save.player.totalPacks += countToOpen;
    this.updateStreak();

    const traitMap = this.getTraitMap();
    const baseWeights = pack.weightsOverride ?? computeLevelWeights(this.save.player.level);
    const totalCards = countToOpen * pack.cardsPerPack;
    const items: DrawResultItem[] = [];
    let gainedExp = 0;
    let stardustEarned = 0;

    for (let i = 0; i < totalCards; i++) {
      const { tier, triggeredPity } = rollTierWithPity(baseWeights, this.save.pity, this.rng);
      const { card, snapshotIndex } = pickCardInPack(
        pack,
        tier,
        packPool,
        this.save.collection,
        this.rng,
        packBuckets,
      );
      const score = computeCardScore(card, traitMap, snapshotIndex);
      const existing = this.save.collection[card.id];
      const isNew = !existing;

      // Update pity counters using actual obtained rarity
      const actualTier = card.rarity;
      this.save.pity.sinceSR = actualTier >= 2 ? 0 : this.save.pity.sinceSR + 1;
      this.save.pity.sinceSSR = actualTier >= 3 ? 0 : this.save.pity.sinceSSR + 1;
      this.save.pity.sinceUR = actualTier >= 4 ? 0 : this.save.pity.sinceUR + 1;
      this.save.player.totalDraws += 1;

      let stardustRefund = 0;
      if (existing) {
        existing.count += 1;
        stardustRefund = DUPLICATE_STARDUST[actualTier] ?? 1;
        stardustEarned += stardustRefund;
        if (score >= existing.bestScore) {
          existing.bestScore = score;
          existing.bestSnapshotIdx = snapshotIndex;
        }
      } else {
        this.save.collection[card.id] = {
          cardId: card.id,
          bestScore: score,
          bestSnapshotIdx: snapshotIndex,
          count: 1,
          firstObtainedAt: Date.now(),
          favorite: false,
        };
      }

      gainedExp += getRarityExpGain(actualTier);
      items.push({ card, snapshotIndex, score, isNew, triggeredPity, stardustRefund });
    }

    const { newlyUnlocked } = this.syncSynergies();
    const synExp = newlyUnlocked.reduce((sum, s) => sum + s.definition.rewardExp, 0);
    stardustEarned += newlyUnlocked.length * SYNERGY_STARDUST_BONUS;
    this.save.stardust = this.getStardust() + stardustEarned;

    const shop = this.ensureShopState();
    shop.opensInCycle = (shop.opensInCycle ?? 0) + countToOpen;
    const { leveledUp: shopLeveledUp } = addShopExp(shop, countToOpen * PACK_OPEN_SHOP_EXP);
    const { leveledUp } = addPlayerExp(this.save, gainedExp + synExp);

    this.touchAndPersist();
    return { items, leveledUp, newlyUnlockedSynergies: newlyUnlocked, stardustEarned, shopLeveledUp };
  }

  // ---------- Shop & Stardust Economy ----------

  getStardust(): number {
    return Math.max(0, Math.floor(this.save.stardust ?? INITIAL_STARDUST));
  }

  private ensureShopState(now = Date.now()): ShopStateV1 {
    if (!this.save.shop) {
      this.save.shop = createInitialShopState(now, this.save.player.totalPacks * PACK_OPEN_SHOP_EXP);
    }
    // Keep any unclaimed stardust allowance synced with current level config (e.g. upgraded to +100)
    const cfg = getShopLevelConfig(this.save.shop.level);
    for (const offer of this.save.shop.freeOffers ?? []) {
      if (offer.kind === 'stardust' && !offer.claimed && offer.qty !== cfg.supplyStardust) {
        offer.qty = cfg.supplyStardust;
      }
    }
    return this.save.shop;
  }

  getShopLevelConfig(level?: number): ShopLevelConfig {
    const lv = level ?? this.ensureShopState().level;
    return getShopLevelConfig(lv);
  }

  getNextShopLevelConfig(level?: number): ShopLevelConfig | null {
    const lv = level ?? this.ensureShopState().level;
    return getNextShopLevelConfig(lv);
  }

  getManualRefreshCost(now = Date.now()): number {
    this.refreshShopIfDue(now);
    return getManualRefreshCost(this.ensureShopState(now));
  }

  getPackShopPrice(pack: PackDefinition): {
    price: number;
    basePrice: number;
    unlockLevel: number;
    unlocked: boolean;
  } {
    return getPackShopPricing(pack, this.ensureShopState().level);
  }

  getDirectCardPrice(card: NavalCard): {
    price: number;
    basePrice: number;
    unlockLevel: number;
    unlocked: boolean;
  } {
    return getDirectCardPricing(card, this.ensureShopState().level);
  }

  getShopState(now = Date.now()): ShopStateV1 {
    this.refreshShopIfDue(now);
    return this.ensureShopState(now);
  }

  refreshShopIfDue(now = Date.now()): boolean {
    this.ensureRegistryIndexes();
    const shop = this.ensureShopState(now);
    const hasValidOffers =
      Array.isArray(shop.freeOffers) &&
      shop.freeOffers.length > 0 &&
      shop.freeOffers.every((o) => o.kind !== 'pack' || (o.packId && this.packByIdCache.has(o.packId))) &&
      shop.packOffers.length > 0 &&
      shop.packOffers.every((o) => this.packByIdCache.has(o.packId)) &&
      shop.cardOffers.length > 0 &&
      shop.cardOffers.every((o) => Boolean(this.registry.findCardById(o.cardId)));

    if (!hasValidOffers || shop.cycleId === 0 || now >= shop.nextRefreshAt) {
      rollShopOffers(
        shop,
        this.availablePacksCache,
        this.activeCardsByRarityCache,
        this.save.collection,
        now,
        this.rng,
        true,
      );
      this.touchAndPersist();
      return true;
    }
    return false;
  }

  manualRefreshShop(
    now = Date.now(),
  ): { ok: true; cost: number; usedFree: boolean; shopLeveledUp: boolean } | { ok: false; error: string } {
    this.ensureRegistryIndexes();
    this.refreshShopIfDue(now);
    const shop = this.ensureShopState(now);
    const usedFree = shop.freeRefreshesLeft > 0;
    const cost = getManualRefreshCost(shop);

    if (!usedFree && this.getStardust() < cost) {
      return { ok: false, error: `星辰不足（刷新需要 ${cost} 星辰）` };
    }

    let shopLeveledUp = false;
    if (usedFree) {
      shop.freeRefreshesLeft = Math.max(0, shop.freeRefreshesLeft - 1);
    } else {
      this.save.stardust = this.getStardust() - cost;
      shop.paidRefreshesUsed += 1;
      shopLeveledUp = addShopExp(shop, cost).leveledUp;
    }

    rollShopOffers(
      shop,
      this.availablePacksCache,
      this.activeCardsByRarityCache,
      this.save.collection,
      now,
      this.rng,
      false,
    );
    this.touchAndPersist();
    return { ok: true, cost, usedFree, shopLeveledUp };
  }

  hasUnclaimedFreeOffers(now = Date.now()): boolean {
    const shop = this.getShopState(now);
    const opens = shop.opensInCycle ?? 0;
    return (shop.freeOffers ?? []).some((o) => !o.claimed && opens >= (o.requiredOpens ?? 0));
  }

  claimShopFreeOffer(
    offerId: string,
    now = Date.now(),
  ): { ok: true; offer: ShopFreeOffer; pack?: PackDefinition } | { ok: false; error: string } {
    this.refreshShopIfDue(now);
    const shop = this.ensureShopState(now);
    const offer = (shop.freeOffers ?? []).find((o) => o.id === offerId);
    if (!offer) return { ok: false, error: '该免费福利已刷新，请领取最新一轮免费包！' };
    if (offer.claimed) return { ok: false, error: '本轮已领取过该项免费福利，5 分钟刷新后再来！' };
    const reqOpens = offer.requiredOpens ?? 0;
    const curOpens = shop.opensInCycle ?? 0;
    if (curOpens < reqOpens) {
      return {
        ok: false,
        error: `领取条件未达成：本轮需先开启 ${reqOpens} 包（当前 ${curOpens}/${reqOpens}）`,
      };
    }

    offer.claimed = true;
    if (offer.kind === 'stardust') {
      shop.supplyClaimedCycle = shop.cycleId;
      this.save.stardust = this.getStardust() + offer.qty;
      this.touchAndPersist();
      return { ok: true, offer };
    }
    const pack = offer.packId ? this.getPackById(offer.packId) : undefined;
    if (!pack) return { ok: false, error: '该卡包所属模块已停用' };
    this.save.packs[pack.id] = (this.save.packs[pack.id] ?? 0) + offer.qty;
    this.touchAndPersist();
    return { ok: true, offer, pack };
  }

  claimShopSupply(
    now = Date.now(),
  ): { ok: true; stardust: number; bonusPack: PackDefinition | null } | { ok: false; error: string } {
    this.refreshShopIfDue(now);
    const shop = this.ensureShopState(now);
    if (shop.supplyClaimedCycle >= shop.cycleId) {
      return { ok: false, error: '本轮补给已领取，等待商店下次定时刷新后再领！' };
    }
    const cfg = getShopLevelConfig(shop.level);
    shop.supplyClaimedCycle = shop.cycleId;
    const dustOffer = (shop.freeOffers ?? []).find((o) => o.kind === 'stardust');
    if (dustOffer) dustOffer.claimed = true;
    this.save.stardust = this.getStardust() + cfg.supplyStardust;
    const bonusPack =
      this.getPackById('hist:pack:all_eras') ?? this.getAvailablePacks()[0] ?? null;
    if (bonusPack) {
      this.save.packs[bonusPack.id] = (this.save.packs[bonusPack.id] ?? 0) + 2;
    }
    this.touchAndPersist();
    return { ok: true, stardust: cfg.supplyStardust, bonusPack };
  }

  buyShopPackOffer(
    offerId: string,
    now = Date.now(),
  ): { ok: true; pack: PackDefinition; qty: number; cost: number; shopLeveledUp: boolean } | { ok: false; error: string } {
    this.refreshShopIfDue(now);
    const shop = this.ensureShopState(now);
    const offer = shop.packOffers.find((o) => o.id === offerId);
    if (!offer) return { ok: false, error: '该限时卡包已下架，请刷新商店' };
    if (offer.stock <= 0) return { ok: false, error: '本轮该卡包已售罄，等待刷新或手动刷新' };
    const pack = this.getPackById(offer.packId);
    if (!pack) return { ok: false, error: '该卡包所属模块已停用' };
    if (this.getStardust() < offer.price) {
      return { ok: false, error: `星辰不足（需要 ${offer.price}，当前 ${this.getStardust()}）` };
    }

    this.save.stardust = this.getStardust() - offer.price;
    offer.stock -= 1;
    this.save.packs[pack.id] = (this.save.packs[pack.id] ?? 0) + offer.bundleQty;
    const { leveledUp: shopLeveledUp } = addShopExp(shop, offer.price);
    this.touchAndPersist();
    return { ok: true, pack, qty: offer.bundleQty, cost: offer.price, shopLeveledUp };
  }

  buyCatalogPack(
    packId: string,
    qty = 1,
  ): { ok: true; pack: PackDefinition; qty: number; cost: number; shopLeveledUp: boolean } | { ok: false; error: string } {
    const pack = this.getPackById(packId);
    if (!pack) return { ok: false, error: '未找到该卡包或所属模块已停用' };
    const count = Math.max(1, Math.min(10, Math.floor(qty)));
    const shop = this.ensureShopState();
    const pricing = getPackShopPricing(pack, shop.level);
    if (!pricing.unlocked) {
      return { ok: false, error: `需要商店达到 Lv.${pricing.unlockLevel} 解锁该类卡包` };
    }
    const cost = count >= 3 ? Math.max(1, Math.round(pricing.price * count * 0.92)) : pricing.price * count;
    if (this.getStardust() < cost) {
      return { ok: false, error: `星辰不足（需要 ${cost}，当前 ${this.getStardust()}）` };
    }

    this.save.stardust = this.getStardust() - cost;
    this.save.packs[pack.id] = (this.save.packs[pack.id] ?? 0) + count;
    const { leveledUp: shopLeveledUp } = addShopExp(shop, cost);
    this.touchAndPersist();
    return { ok: true, pack, qty: count, cost, shopLeveledUp };
  }

  private grantExchangedCard(card: NavalCard): { isNew: boolean; score: number; leveledUp: number; newlyUnlocked: SynergyState[] } {
    const score = computeCardScore(card, this.getTraitMap(), 0);
    const existing = this.save.collection[card.id];
    const isNew = !existing;
    if (existing) {
      existing.count += 1;
      if (score >= existing.bestScore) {
        existing.bestScore = score;
        existing.bestSnapshotIdx = 0;
      }
    } else {
      this.save.collection[card.id] = {
        cardId: card.id,
        bestScore: score,
        bestSnapshotIdx: 0,
        count: 1,
        firstObtainedAt: Date.now(),
        favorite: false,
      };
    }
    const { newlyUnlocked } = this.syncSynergies();
    const synExp = newlyUnlocked.reduce((sum, s) => sum + s.definition.rewardExp, 0);
    const { leveledUp } = addPlayerExp(this.save, getRarityExpGain(card.rarity) + synExp);
    if (newlyUnlocked.length > 0) {
      this.save.stardust = this.getStardust() + newlyUnlocked.length * SYNERGY_STARDUST_BONUS;
    }
    return { isNew, score, leveledUp, newlyUnlocked };
  }

  exchangeShopCardOffer(
    offerId: string,
    now = Date.now(),
  ):
    | { ok: true; card: NavalCard; cost: number; isNew: boolean; score: number; shopLeveledUp: boolean }
    | { ok: false; error: string } {
    this.refreshShopIfDue(now);
    const shop = this.ensureShopState(now);
    const offer = shop.cardOffers.find((o) => o.id === offerId);
    if (!offer) return { ok: false, error: '该精选卡牌已轮换下架，请刷新商店' };
    if (offer.sold) return { ok: false, error: '本轮已兑换过该精选卡' };
    const card = this.registry.findCardById(offer.cardId);
    if (!card) return { ok: false, error: '未找到该卡牌档案' };
    if (this.getStardust() < offer.price) {
      return { ok: false, error: `星辰不足（需要 ${offer.price}，当前 ${this.getStardust()}）` };
    }

    this.save.stardust = this.getStardust() - offer.price;
    offer.sold = true;
    const { isNew, score } = this.grantExchangedCard(card);
    const { leveledUp: shopLeveledUp } = addShopExp(shop, offer.price);
    this.touchAndPersist();
    return { ok: true, card, cost: offer.price, isNew, score, shopLeveledUp };
  }

  exchangeDirectCard(
    cardId: string,
  ):
    | { ok: true; card: NavalCard; cost: number; isNew: boolean; score: number; shopLeveledUp: boolean }
    | { ok: false; error: string } {
    const card = this.registry.findCardById(cardId);
    if (!card) return { ok: false, error: '未找到该卡牌档案' };
    const shop = this.ensureShopState();
    const pricing = getDirectCardPricing(card, shop.level);
    if (!pricing.unlocked) {
      return { ok: false, error: `定向兑换 ${RARITIES[card.rarity].key} 卡牌需要商店 Lv.${pricing.unlockLevel}` };
    }
    if (this.getStardust() < pricing.price) {
      return { ok: false, error: `星辰不足（需要 ${pricing.price}，当前 ${this.getStardust()}）` };
    }

    this.save.stardust = this.getStardust() - pricing.price;
    const { isNew, score } = this.grantExchangedCard(card);
    const { leveledUp: shopLeveledUp } = addShopExp(shop, pricing.price);
    this.touchAndPersist();
    return { ok: true, card, cost: pricing.price, isNew, score, shopLeveledUp };
  }

  openPendingChest(): PackDefinition | null {
    if (this.save.player.pendingChests <= 0) return null;
    const available = this.getAvailablePacks();
    const ids = new Set(available.map((p) => p.id));
    const packId = rollChestPackId(ids, this.rng);
    this.save.player.pendingChests -= 1;
    this.save.packs[packId] = (this.save.packs[packId] ?? 0) + 1;
    this.touchAndPersist();
    return available.find((p) => p.id === packId) ?? null;
  }

  openAllPendingChests(): Array<{ pack: PackDefinition; qty: number }> {
    const count = Math.max(0, Math.floor(this.save.player.pendingChests));
    if (count <= 0) return [];
    const available = this.getAvailablePacks();
    const packMap = new Map(available.map((p) => [p.id, p]));
    const ids = new Set(packMap.keys());
    const tally = new Map<string, number>();

    for (let i = 0; i < count; i++) {
      const packId = rollChestPackId(ids, this.rng);
      this.save.packs[packId] = (this.save.packs[packId] ?? 0) + 1;
      tally.set(packId, (tally.get(packId) ?? 0) + 1);
    }
    this.save.player.pendingChests = 0;
    this.touchAndPersist();

    const won: Array<{ pack: PackDefinition; qty: number }> = [];
    for (const [pid, qty] of tally.entries()) {
      const pack = packMap.get(pid);
      if (pack) won.push({ pack, qty });
    }
    return won;
  }

  toggleFavorite(cardId: string): boolean {
    const entry = this.save.collection[cardId];
    if (!entry) return false;
    entry.favorite = !entry.favorite;
    this.touchAndPersist();
    return entry.favorite;
  }

  redeemShareCode(code: string): { card: NavalCard; snapshotIndex: number; score: number; isNew: boolean } | null {
    const decoded = decodeShareCard(code, (id) => this.registry.findCardById(id));
    if (!decoded) return null;
    const { card, snapshotIndex } = decoded;
    const score = computeCardScore(card, this.getTraitMap(), snapshotIndex);
    const existing = this.save.collection[card.id];
    const isNew = !existing;
    if (existing) {
      existing.count += 1;
      if (score > existing.bestScore) {
        existing.bestScore = score;
        existing.bestSnapshotIdx = snapshotIndex;
      }
    } else {
      this.save.collection[card.id] = {
        cardId: card.id,
        bestScore: score,
        bestSnapshotIdx: snapshotIndex,
        count: 1,
        firstObtainedAt: Date.now(),
        favorite: false,
      };
      addPlayerExp(this.save, getRarityExpGain(card.rarity));
      this.syncSynergies();
    }
    this.touchAndPersist();
    return { card, snapshotIndex, score, isNew };
  }

  generateShareCode(cardId: string, snapshotIndex?: number): string {
    const entry = this.save.collection[cardId];
    const snap = snapshotIndex ?? entry?.bestSnapshotIdx ?? 0;
    return encodeShareCard(cardId, snap);
  }

  getFilteredCards(filter: CollectionFilter = {}): NavalCard[] {
    const cacheKey = `${this.registry.getVersion()}|${this.saveMutationVersion}|${filter.moduleId ?? ''}|${filter.category ?? ''}|${filter.era ?? ''}|${filter.faction ?? ''}|${filter.rarity ?? ''}|${filter.ownedOnly ? 1 : 0}|${filter.favoriteOnly ? 1 : 0}|${(filter.search ?? '').trim().toLowerCase()}`;
    if (cacheKey === this.lastFilterCacheKey) {
      return this.lastFilterResult;
    }

    const q = (filter.search ?? '').trim().toLowerCase();
    const allCards = this.registry.getCards(true);
    const out: NavalCard[] = [];

    for (let i = 0; i < allCards.length; i++) {
      const c = allCards[i];
      const entry = this.save.collection[c.id];
      if (!this.registry.isModuleEnabled(c.moduleId) && !entry) continue;
      if (filter.moduleId && filter.moduleId !== 'all' && c.moduleId !== filter.moduleId) continue;
      if (filter.category && filter.category !== 'all' && c.category !== filter.category) continue;
      if (filter.era && filter.era !== 'all' && c.era !== filter.era) continue;
      if (filter.faction && filter.faction !== 'all' && c.faction !== filter.faction) continue;
      if (filter.rarity !== undefined && filter.rarity !== 'all' && c.rarity !== filter.rarity) continue;
      if (filter.ownedOnly && !entry) continue;
      if (filter.favoriteOnly && !entry?.favorite) continue;
      if (q.length > 0 && !this.registry.getSearchKey(c).includes(q)) continue;
      out.push(c);
    }

    out.sort((a, b) => b.rarity - a.rarity || a.yearStart - b.yearStart);
    this.lastFilterCacheKey = cacheKey;
    this.lastFilterResult = out;
    return out;
  }

  getCollectionStats(): CollectionStats {
    this.ensureRegistryIndexes();
    const base = this.baseStatsCache!;

    const byCategory: Record<CardCategory, { total: number; owned: number }> = {
      ship: { total: base.byCategory.ship, owned: 0 },
      equipment: { total: base.byCategory.equipment, owned: 0 },
      figure: { total: base.byCategory.figure, owned: 0 },
      battle: { total: base.byCategory.battle, owned: 0 },
    };
    const byRarity: Record<RarityTier, { total: number; owned: number }> = {
      0: { total: base.byRarity[0], owned: 0 },
      1: { total: base.byRarity[1], owned: 0 },
      2: { total: base.byRarity[2], owned: 0 },
      3: { total: base.byRarity[3], owned: 0 },
      4: { total: base.byRarity[4], owned: 0 },
    };
    const byModule: Record<string, { name: string; total: number; owned: number }> = {};
    for (const [id, m] of Object.entries(base.byModule)) {
      byModule[id] = { name: m.name, total: m.total, owned: 0 };
    }

    // O(owned) scan instead of O(totalCatalog)
    let ownedCards = 0;
    for (const cardId of Object.keys(this.save.collection)) {
      const c = this.registry.findCardById(cardId);
      if (!c || !this.registry.isModuleEnabled(c.moduleId)) continue;
      ownedCards += 1;
      byCategory[c.category].owned += 1;
      byRarity[c.rarity].owned += 1;
      if (byModule[c.moduleId]) byModule[c.moduleId].owned += 1;
    }

    return {
      totalCards: base.totalCards,
      ownedCards,
      byCategory,
      byRarity,
      byModule,
    };
  }

  getSynergyStates(): SynergyState[] {
    return evaluateSynergies(
      this.registry.getSynergies(false),
      this.save.collection,
      this.registry.getCards(true),
      (id) => this.registry.findCardById(id),
    );
  }

  getTrophyStates(): TrophyState[] {
    const ownedCards: NavalCard[] = [];
    for (const cardId of Object.keys(this.save.collection)) {
      const c = this.registry.findCardById(cardId);
      if (c) ownedCards.push(c);
    }
    return computeTrophyStates(this.save, ownedCards);
  }

  exportSaveJson(): string {
    return JSON.stringify(this.save, null, 2);
  }

  importSaveJson(raw: string): { ok: true } | { ok: false; error: string } {
    const parsed = parseSaveJson(raw, this.registry.getEnabledModuleIds());
    if (!parsed.ok) return parsed;
    this.save = parsed.data;
    this.registry.setEnabledModules(this.save.settings.enabledModules);
    this.save.settings.enabledModules = this.registry.getEnabledModuleIds();
    this.touchAndPersist();
    return { ok: true };
  }

  resetSave(): void {
    this.save = createInitialSave(this.registry.getEnabledModuleIds());
    this.touchAndPersist();
  }

  computeScore(card: NavalCard, snapshotIndex = 0): number {
    return computeCardScore(card, this.getTraitMap(), snapshotIndex);
  }

  getRarityMeta(tier: RarityTier) {
    return RARITIES[tier];
  }

  private syncSynergies(): { newlyUnlocked: SynergyState[] } {
    const states = this.getSynergyStates();
    const prev = new Set(this.save.unlockedSynergies);
    const newlyUnlocked: SynergyState[] = [];
    for (const st of states) {
      if (st.unlocked && !prev.has(st.definition.id)) {
        prev.add(st.definition.id);
        newlyUnlocked.push(st);
      }
    }
    this.save.unlockedSynergies = Array.from(prev);
    return { newlyUnlocked };
  }

  private updateStreak(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (this.save.player.lastOpenDate === today) return;
    if (!this.save.player.lastOpenDate) {
      this.save.player.streakDays = 1;
    } else {
      const prev = Date.parse(this.save.player.lastOpenDate);
      const curr = Date.parse(today);
      const diffDays = Math.round((curr - prev) / (86400 * 1000));
      this.save.player.streakDays = diffDays === 1 ? this.save.player.streakDays + 1 : 1;
    }
    this.save.player.lastOpenDate = today;
  }

  private touchAndPersist(): void {
    this.save.updatedAt = Date.now();
    this.saveMutationVersion += 1;
    persistSaveToLocalStorage(this.save);
  }
}
