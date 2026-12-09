import manifest from '@content/history-core/manifest.json';
import ancientSailShips from '@content/history-core/ships/ancient-sail.json';
import ironcladWw1Ships from '@content/history-core/ships/ironclad-ww1.json';
import ww2Ships from '@content/history-core/ships/ww2.json';
import coldwarModernShips from '@content/history-core/ships/coldwar-modern.json';
import workhorsesShips from '@content/history-core/ships/workhorses.json';
import wikiExpandedShips from '@content/history-core/ships/wiki-expanded.json';
import equipmentAll from '@content/history-core/equipment/all.json';
import wikiExpandedEquipment from '@content/history-core/equipment/wiki-expanded.json';
import figuresAll from '@content/history-core/figures/all.json';
import wikiExpandedFigures from '@content/history-core/figures/wiki-expanded.json';
import battlesAll from '@content/history-core/battles/all.json';
import wikiExpandedBattles from '@content/history-core/battles/wiki-expanded.json';
import traits from '@content/history-core/traits.json';
import synergies from '@content/history-core/synergies.json';
import packs from '@content/history-core/packs.json';
import type { ContentModule, ModuleManifest, NavalCard, PackDefinition, SynergyDefinition, TraitDefinition } from '../data/index.ts';

export const historyCoreModule: ContentModule = {
  manifest: manifest as ModuleManifest,
  cards: [
    ...(ancientSailShips as NavalCard[]),
    ...(ironcladWw1Ships as NavalCard[]),
    ...(ww2Ships as NavalCard[]),
    ...(coldwarModernShips as NavalCard[]),
    ...(workhorsesShips as NavalCard[]),
    ...(wikiExpandedShips as NavalCard[]),
    ...(equipmentAll as NavalCard[]),
    ...(wikiExpandedEquipment as NavalCard[]),
    ...(figuresAll as NavalCard[]),
    ...(wikiExpandedFigures as NavalCard[]),
    ...(battlesAll as NavalCard[]),
    ...(wikiExpandedBattles as NavalCard[]),
  ],
  packs: packs as PackDefinition[],
  traits: traits as TraitDefinition[],
  synergies: synergies as SynergyDefinition[],
};
