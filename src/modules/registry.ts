import type { ContentModule, ModuleManifest, NavalCard, PackDefinition, SynergyDefinition, TraitDefinition } from '../data/index.ts';

export class ModuleRegistry {
  private readonly allModules = new Map<string, ContentModule>();
  private enabledIds = new Set<string>();

  constructor(modules: ContentModule[], initialEnabledIds?: string[]) {
    for (const mod of modules) {
      this.allModules.set(mod.manifest.id, mod);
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
    this.enabledIds = next;
  }

  getEnabledModules(): ContentModule[] {
    return Array.from(this.allModules.values()).filter((m) => this.enabledIds.has(m.manifest.id));
  }

  getCards(includeDisabled = false): NavalCard[] {
    const mods = includeDisabled ? Array.from(this.allModules.values()) : this.getEnabledModules();
    return mods.flatMap((m) => m.cards);
  }

  getPacks(includeDisabled = false): PackDefinition[] {
    const mods = includeDisabled ? Array.from(this.allModules.values()) : this.getEnabledModules();
    return mods.flatMap((m) => m.packs);
  }

  getTraitMap(includeDisabled = true): Map<string, TraitDefinition> {
    const map = new Map<string, TraitDefinition>();
    const mods = includeDisabled ? Array.from(this.allModules.values()) : this.getEnabledModules();
    for (const mod of mods) {
      for (const trait of mod.traits) {
        map.set(trait.id, trait);
      }
    }
    return map;
  }

  getSynergies(includeDisabled = false): SynergyDefinition[] {
    const mods = includeDisabled ? Array.from(this.allModules.values()) : this.getEnabledModules();
    return mods.flatMap((m) => m.synergies);
  }

  findCardById(cardId: string): NavalCard | undefined {
    for (const mod of this.allModules.values()) {
      const found = mod.cards.find((c) => c.id === cardId);
      if (found) return found;
    }
    return undefined;
  }
}
