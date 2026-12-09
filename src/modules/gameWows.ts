import manifest from '@content/game-wows/manifest.json';
import wowsSeedShips from '@content/game-wows/ships/wows-seed.json';
import wowsCatalogShips from '@content/game-wows/ships/wows-catalog.json';
import traits from '@content/game-wows/traits.json';
import synergies from '@content/game-wows/synergies.json';
import packs from '@content/game-wows/packs.json';
import type { ContentModule, ModuleManifest, NavalCard, PackDefinition, SynergyDefinition, TraitDefinition } from '../data/index.ts';

export const gameWowsModule: ContentModule = {
  manifest: manifest as ModuleManifest,
  cards: [...(wowsSeedShips as NavalCard[]), ...(wowsCatalogShips as NavalCard[])],
  packs: packs as PackDefinition[],
  traits: traits as TraitDefinition[],
  synergies: synergies as SynergyDefinition[],
};
