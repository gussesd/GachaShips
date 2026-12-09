import manifest from '@content/legend-voyage/manifest.json';
import mythShips from '@content/legend-voyage/ships/myth-ships.json';
import piratesExplorers from '@content/legend-voyage/figures/pirates-explorers.json';
import traits from '@content/legend-voyage/traits.json';
import synergies from '@content/legend-voyage/synergies.json';
import packs from '@content/legend-voyage/packs.json';
import type {
  ContentModule,
  ModuleManifest,
  NavalCard,
  PackDefinition,
  SynergyDefinition,
  TraitDefinition,
} from '../data/index.ts';

export const legendVoyageModule: ContentModule = {
  manifest: manifest as ModuleManifest,
  cards: [
    ...(mythShips as NavalCard[]),
    ...(piratesExplorers as NavalCard[]),
  ],
  packs: packs as PackDefinition[],
  traits: traits as TraitDefinition[],
  synergies: synergies as SynergyDefinition[],
};
