import manifest from '@content/game-azurlane/manifest.json';
import catalogShips from '@content/game-azurlane/ships/azurlane-catalog.json';
import traits from '@content/game-azurlane/traits.json';
import synergies from '@content/game-azurlane/synergies.json';
import packs from '@content/game-azurlane/packs.json';
import type {
  ContentModule,
  ModuleManifest,
  NavalCard,
  PackDefinition,
  SynergyDefinition,
  TraitDefinition,
} from '../data/index.ts';

export const gameAzurLaneModule: ContentModule = {
  manifest: manifest as ModuleManifest,
  cards: [...(catalogShips as NavalCard[])],
  packs: packs as PackDefinition[],
  traits: traits as TraitDefinition[],
  synergies: synergies as SynergyDefinition[],
};
