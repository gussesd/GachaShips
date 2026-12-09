import type {
  ContentModule,
  ModuleManifest,
  NavalCard,
  PackDefinition,
  SynergyDefinition,
  TraitDefinition,
} from '../data/index.ts';

export class ModuleRegistry {
  private readonly allModules = new Map<string, ContentModule>();
  private readonly cardById = new Map<string, NavalCard>();
  private readonly searchKeyCache = new WeakMap<NavalCard, string>();
  private enabledIds = new Set<string>();
  private version = 1;

  // Versioned caches invalidated whenever modules toggle or external shards append
  private cachedActiveCards: NavalCard[] | null = null;
  private cachedAllCards: NavalCard[] | null = null;
  private cachedAllTraits: Map<string, TraitDefinition> | null = null;

  constructor(modules: ContentModule[], initialEnabledIds?: string[]) {
    for (const mod of modules) {
      // Clone cards array so appending shards never mutates static module exports across tests
      const cloned: ContentModule = {
        ...mod,
        cards: [...mod.cards],
      };
      this.allModules.set(cloned.manifest.id, cloned);
      for (const card of cloned.cards) {
        this.cardById.set(card.id, card);
      }
    }
    if (initialEnabledIds && initialEnabledIds.length > 0) {
      this.setEnabledModules(initialEnabledIds);
    } else {
      for (const mod of modules) {
        if (mod.manifest.defaultEnabled) {
          this.enabledIds.add(mod.manifest.id);
        }
      }
    }
  }

  getVersion(): number {
    return this.version;
  }

  private invalidate(): void {
    this.version += 1;
    this.cachedActiveCards = null;
    this.cachedAllCards = null;
    this.cachedAllTraits = null;
  }

  /**
   * Append lazily loaded external shard cards to an existing module with O(1) deduplication.
   */
  appendModuleCards(moduleId: string, extraCards: readonly NavalCard[]): number {
    const mod = this.allModules.get(moduleId);
    if (!mod || extraCards.length === 0) return 0;
    let added = 0;
    for (const card of extraCards) {
      if (this.cardById.has(card.id)) continue;
      mod.cards.push(card);
      this.cardById.set(card.id, card);
      added += 1;
    }
    if (added > 0) {
      this.invalidate();
    }
    return added;
  }

  getAllManifests(): ModuleManifest[] {
    return Array.from(this.allModules.values()).map((m) => m.manifest);
  }

  getManifest(moduleId: string): ModuleManifest | undefined {
    return this.allModules.get(moduleId)?.manifest;
  }

  getEnabledModuleIds(): string[] {
    return Array.from(this.enabledIds);
  }

  isModuleEnabled(moduleId: string): boolean {
    return this.enabledIds.has(moduleId);
  }

  setEnabledModules(moduleIds: string[]): void {
    const next = new Set<string>();
    // core module is always enabled to ensure baseline pool
    for (const mod of this.allModules.values()) {
      if (mod.manifest.kind === 'core' || moduleIds.includes(mod.manifest.id)) {
        next.add(mod.manifest.id);
      }
    }
    let changed = next.size !== this.enabledIds.size;
    if (!changed) {
      for (const id of next) {
        if (!this.enabledIds.has(id)) {
          changed = true;
          break;
        }
      }
    }
    this.enabledIds = next;
    if (changed) {
      this.invalidate();
    }
  }

  getEnabledModules(): ContentModule[] {
    return Array.from(this.allModules.values()).filter((m) => this.enabledIds.has(m.manifest.id));
  }

  getCards(includeDisabled = false): NavalCard[] {
    if (includeDisabled) {
      if (!this.cachedAllCards) {
        const list: NavalCard[] = [];
        for (const mod of this.allModules.values()) {
          for (let i = 0; i < mod.cards.length; i++) list.push(mod.cards[i]);
        }
        this.cachedAllCards = list;
      }
      return this.cachedAllCards;
    }
    if (!this.cachedActiveCards) {
      const list: NavalCard[] = [];
      for (const mod of this.allModules.values()) {
        if (!this.enabledIds.has(mod.manifest.id)) continue;
        for (let i = 0; i < mod.cards.length; i++) list.push(mod.cards[i]);
      }
      this.cachedActiveCards = list;
    }
    return this.cachedActiveCards;
  }

  getTotalCardCount(includeDisabled = false): number {
    let total = 0;
    for (const mod of this.allModules.values()) {
      if (!includeDisabled && !this.enabledIds.has(mod.manifest.id)) continue;
      total += mod.cards.length;
    }
    return total;
  }

  getPacks(includeDisabled = false): PackDefinition[] {
    const mods = includeDisabled ? Array.from(this.allModules.values()) : this.getEnabledModules();
    return mods.flatMap((m) => m.packs);
  }

  getTraitMap(includeDisabled = true): Map<string, TraitDefinition> {
    if (includeDisabled && this.cachedAllTraits) {
      return this.cachedAllTraits;
    }
    const map = new Map<string, TraitDefinition>();
    const mods = includeDisabled ? Array.from(this.allModules.values()) : this.getEnabledModules();
    for (const mod of mods) {
      for (const trait of mod.traits) {
        map.set(trait.id, trait);
      }
    }
    if (includeDisabled) {
      this.cachedAllTraits = map;
    }
    return map;
  }

  getSynergies(includeDisabled = false): SynergyDefinition[] {
    const mods = includeDisabled ? Array.from(this.allModules.values()) : this.getEnabledModules();
    return mods.flatMap((m) => m.synergies);
  }

  findCardById(cardId: string): NavalCard | undefined {
    return this.cardById.get(cardId);
  }

  getSearchKey(card: NavalCard): string {
    let key = this.searchKeyCache.get(card);
    if (key === undefined) {
      key = `${card.name} ${card.nameEn} ${card.subtitle ?? ''} ${card.summary}`.toLowerCase();
      this.searchKeyCache.set(card, key);
    }
    return key;
  }
}
