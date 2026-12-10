import type { ModuleRegistry } from '../modules/index.ts';
import type { SaveDataV1 } from '../data/index.ts';
import { GachaEngine } from './gachaEngine.ts';

export function createGachaEngine(
  registry: ModuleRegistry,
  initialSave?: SaveDataV1,
  rng?: () => number,
): GachaEngine {
  return new GachaEngine(registry, initialSave, rng);
}

export { GachaEngine };
export type { OpenPackOutcome } from './gachaEngine.ts';
export { computeCardScore } from './scoring.ts';
export {
  computeLevelWeights,
  applySoftPityWeights,
  rollTierWithPity,
  filterPackCards,
  pickCardInPack,
} from './probability.ts';
export {
  encodeShareCard,
  decodeShareCard,
  createInitialSave,
  parseSaveJson,
} from './storage.ts';
export {
  computeShopLevel,
  getShopLevelConfig,
  getNextShopLevelConfig,
  getManualRefreshCost,
  getPackShopPricing,
  getDirectCardPricing,
} from './shop.ts';
