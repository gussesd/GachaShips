import manifest from '@content/media-cinema/manifest.json';
import maritimeFilms from '@content/media-cinema/battles/maritime-films.json';
import traits from '@content/media-cinema/traits.json';
import synergies from '@content/media-cinema/synergies.json';
import packs from '@content/media-cinema/packs.json';
import type {
  ContentModule,
  ModuleManifest,
  NavalCard,
  PackDefinition,
  SynergyDefinition,
  TraitDefinition,
} from '../data/index.ts';

export const mediaCinemaModule: ContentModule = {
  manifest: manifest as ModuleManifest,
  cards: [...(maritimeFilms as NavalCard[])],
  packs: packs as PackDefinition[],
  traits: traits as TraitDefinition[],
  synergies: synergies as SynergyDefinition[],
};
