import { RARITIES } from '../data/index.ts';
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
  SynergyState,
  TraitDefinition,
  TrophyState,
  VisualMode,
} from '../data/index.ts';
import type { ModuleRegistry } from '../modules/index.ts';
import {
  applySoftPityWeights,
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
  createInitialSave,
  decodeShareCard,
  encodeShareCard,
  loadSaveFromLocalStorage,
  parseSaveJson,
  persistSaveToLocalStorage,
} from './storage.ts';

export interface OpenPackOutcome {
  items: DrawResultItem[];
  leveledUp: number;
  newlyUnlockedSynergies: SynergyState[];
}

export class GachaEngine {
  private registry: ModuleRegistry;
  private save: SaveDataV1;
  private rng: () => number;

  constructor(registry: ModuleRegistry, initialSave?: SaveDataV1, rng: () => number = Math.random) {
    this.registry = registry;
    this.rng = rng;
    const defaultIds = registry.getEnabledModuleIds();
    this.save = initialSave ? structuredClone(initialSave) : loadSaveFromLocalStorage(defaultIds);
    this.registry.setEnabledModules(this.save.settings.enabledModules);
    this.save.settings.enabledModules = this.registry.getEnabledModuleIds();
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
    const activeCards = this.getAllActiveCards();
    return this.registry.getPacks(false).filter((p) => filterPackCards(p, activeCards).length > 0);
  }

  getPackById(packId: string): PackDefinition | undefined {
    return this.getAvailablePacks().find((p) => p.id === packId);
  }

  getPackCardCount(packId: string): number {
    const pack = this.getPackById(packId);
    if (!pack) return 0;
    return filterPackCards(pack, this.getAllActiveCards()).length;
  }

  getMatchedPacksForCard(card: NavalCard): PackDefinition[] {
    return this.registry
      .getPacks(true)
      .filter((pack) => filterPackCards(pack, [card]).length > 0);
  }

  getPackOddsPreview(packId: string): PackOddsPreview | null {
    const pack = this.getPackById(packId);
    if (!pack) return null;
    const pool = filterPackCards(pack, this.getAllActiveCards());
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

    const activeCards = this.getAllActiveCards();
    const packPool = filterPackCards(pack, activeCards);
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

    for (let i = 0; i < totalCards; i++) {
      const { tier, triggeredPity } = rollTierWithPity(baseWeights, this.save.pity, this.rng);
      const { card, snapshotIndex } = pickCardInPack(
        pack,
        tier,
        packPool,
        this.save.collection,
        this.rng,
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

      if (existing) {
        existing.count += 1;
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
      items.push({ card, snapshotIndex, score, isNew, triggeredPity });
    }

    const { newlyUnlocked } = this.syncSynergies();
    const synExp = newlyUnlocked.reduce((sum, s) => sum + s.definition.rewardExp, 0);
    const { leveledUp } = addPlayerExp(this.save, gainedExp + synExp);

    this.touchAndPersist();
    return { items, leveledUp, newlyUnlockedSynergies: newlyUnlocked };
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
    const cards = this.registry.getCards(true).filter((c) => {
      if (!this.registry.isModuleEnabled(c.moduleId) && !this.save.collection[c.id]) {
        return false;
      }
      if (filter.moduleId && filter.moduleId !== 'all' && c.moduleId !== filter.moduleId) {
        return false;
      }
      if (filter.category && filter.category !== 'all' && c.category !== filter.category) {
        return false;
      }
      if (filter.era && filter.era !== 'all' && c.era !== filter.era) {
        return false;
      }
      if (filter.faction && filter.faction !== 'all' && c.faction !== filter.faction) {
        return false;
      }
      if (filter.rarity !== undefined && filter.rarity !== 'all' && c.rarity !== filter.rarity) {
        return false;
      }
      const entry = this.save.collection[c.id];
      if (filter.ownedOnly && !entry) return false;
      if (filter.favoriteOnly && !entry?.favorite) return false;
      if (filter.search && filter.search.trim().length > 0) {
        const q = filter.search.trim().toLowerCase();
        const hay = `${c.name} ${c.nameEn} ${c.subtitle ?? ''} ${c.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return cards.sort((a, b) => b.rarity - a.rarity || a.yearStart - b.yearStart);
  }

  getCollectionStats(): CollectionStats {
    const cards = this.getAllActiveCards();
    const byCategory: Record<CardCategory, { total: number; owned: number }> = {
      ship: { total: 0, owned: 0 },
      equipment: { total: 0, owned: 0 },
      figure: { total: 0, owned: 0 },
      battle: { total: 0, owned: 0 },
    };
    const byRarity: Record<RarityTier, { total: number; owned: number }> = {
      0: { total: 0, owned: 0 },
      1: { total: 0, owned: 0 },
      2: { total: 0, owned: 0 },
      3: { total: 0, owned: 0 },
      4: { total: 0, owned: 0 },
    };
    const byModule: Record<string, { name: string; total: number; owned: number }> = {};

    for (const m of this.registry.getEnabledModules()) {
      byModule[m.manifest.id] = { name: m.manifest.name, total: 0, owned: 0 };
    }

    let ownedCards = 0;
    for (const c of cards) {
      const owned = Boolean(this.save.collection[c.id]);
      if (owned) ownedCards++;
      byCategory[c.category].total += 1;
      if (owned) byCategory[c.category].owned += 1;
      byRarity[c.rarity].total += 1;
      if (owned) byRarity[c.rarity].owned += 1;
      if (byModule[c.moduleId]) {
        byModule[c.moduleId].total += 1;
        if (owned) byModule[c.moduleId].owned += 1;
      }
    }

    return {
      totalCards: cards.length,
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
    );
  }

  getTrophyStates(): TrophyState[] {
    return computeTrophyStates(this.save, this.registry.getCards(true));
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
    persistSaveToLocalStorage(this.save);
  }
}
