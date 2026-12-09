import manifest from '@content/game-kancolle/manifest.json';
import catalogShips from '@content/game-kancolle/ships/kancolle-catalog.json';
import traits from '@content/game-kancolle/traits.json';
import synergies from '@content/game-kancolle/synergies.json';
import packs from '@content/game-kancolle/packs.json';
import type {
  ContentModule,
  ModuleManifest,
  NavalCard,
  PackDefinition,
  SynergyDefinition,
  TraitDefinition,
} from '../data/index.ts';

export const gameKanColleModule: ContentModule = {
  manifest: manifest as ModuleManifest,
  cards: [...(catalogShips as NavalCard[])],
  packs: packs as PackDefinition[],
  traits: traits as TraitDefinition[],
  synergies: synergies as SynergyDefinition[],
};
