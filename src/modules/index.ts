import { historyCoreModule } from './historyCore.ts';
import { gameWowsModule } from './gameWows.ts';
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
  const mods: ContentModule[] = [historyCoreModule];
  if (isGameWowsCompiledIn()) {
    mods.push(gameWowsModule);
  }
  return mods;
}

export function createDefaultRegistry(enabledIds?: string[]): ModuleRegistry {
  return new ModuleRegistry(getBuiltinModules(), enabledIds);
}

export { ModuleRegistry, historyCoreModule, gameWowsModule };
