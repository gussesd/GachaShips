import manifest from '@content/game-wsg/manifest.json';
import catalogShips from '@content/game-wsg/ships/wsg-catalog.json';
import traits from '@content/game-wsg/traits.json';
import synergies from '@content/game-wsg/synergies.json';
import packs from '@content/game-wsg/packs.json';
import type {
  ContentModule,
  ModuleManifest,
  NavalCard,
  PackDefinition,
  SynergyDefinition,
  TraitDefinition,
} from '../data/index.ts';

export const gameWsgModule: ContentModule = {
  manifest: manifest as ModuleManifest,
  cards: [...(catalogShips as NavalCard[])],
  packs: packs as PackDefinition[],
  traits: traits as TraitDefinition[],
  synergies: synergies as SynergyDefinition[],
};
