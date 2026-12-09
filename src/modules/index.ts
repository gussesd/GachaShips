import { historyCoreModule } from './historyCore.ts';
import { legendVoyageModule } from './legendVoyage.ts';
import { mediaCinemaModule } from './mediaCinema.ts';
import { gameWowsModule } from './gameWows.ts';
import { gameAzurLaneModule } from './gameAzurLane.ts';
import { gameKanColleModule } from './gameKanColle.ts';
import { gameWsgModule } from './gameWsg.ts';
import { ModuleRegistry } from './registry.ts';
import type { ContentModule } from '../data/index.ts';

declare const __ENABLE_GAME_WOWS__: boolean | undefined;

function isGameWowsCompiledIn(): boolean {
  try {
    if (typeof __ENABLE_GAME_WOWS__ !== 'undefined') {
      return Boolean(__ENABLE_GAME_WOWS__);
    }
  } catch {
    // Fallback for Node test/script environments
  }
  return true;
}

export function getBuiltinModules(): ContentModule[] {
  const mods: ContentModule[] = [historyCoreModule, legendVoyageModule, mediaCinemaModule];
  if (isGameWowsCompiledIn()) {
    mods.push(gameWowsModule);
  }
  mods.push(gameAzurLaneModule, gameKanColleModule, gameWsgModule);
  return mods;
}

export function createDefaultRegistry(enabledIds?: string[]): ModuleRegistry {
  return new ModuleRegistry(getBuiltinModules(), enabledIds);
}

export {
  ModuleRegistry,
  historyCoreModule,
  legendVoyageModule,
  mediaCinemaModule,
  gameWowsModule,
  gameAzurLaneModule,
  gameKanColleModule,
  gameWsgModule,
};
export { loadExternalCatalogShards } from './catalogLoader.ts';
export type { CatalogLoadProgress, CatalogLoadSummary } from './catalogLoader.ts';
