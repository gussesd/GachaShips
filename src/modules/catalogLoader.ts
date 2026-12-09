import { inflateCompactCard, resolveAssetUrl } from '../data/index.ts';
import type { CatalogShardFile, CatalogShardManifest, NavalCard } from '../data/index.ts';
import type { ModuleRegistry } from './registry.ts';

export interface CatalogLoadProgress {
  loadedShards: number;
  totalShards: number;
  loadedCards: number;
  totalExpectedCards: number;
  done: boolean;
}

export interface CatalogLoadSummary {
  loadedCards: number;
  totalShards: number;
  localWebpBudgetMB: number;
  localWebpCount: number;
  remoteCdnCount: number;
}

const SHARD_CONCURRENCY = 4;

/**
 * Progressively fetch and hydrate external compact shards from `public/catalog/manifest.json`.
 * App boots instantaneously with core built-in cards; thousands to hundreds of thousands of
 * extended cards stream cleanly in the background without bloating initial JS bundles.
 */
export async function loadExternalCatalogShards(
  registry: ModuleRegistry,
  onProgress?: (progress: CatalogLoadProgress) => void,
): Promise<CatalogLoadSummary> {
  if (typeof fetch !== 'function') {
    return {
      loadedCards: 0,
      totalShards: 0,
      localWebpBudgetMB: 600,
      localWebpCount: 0,
      remoteCdnCount: 0,
    };
  }

  let manifest: CatalogShardManifest | null = null;
  try {
    const res = await fetch(resolveAssetUrl('catalog/manifest.json'), { cache: 'default' });
    if (!res.ok) {
      return {
        loadedCards: 0,
        totalShards: 0,
        localWebpBudgetMB: 600,
        localWebpCount: 0,
        remoteCdnCount: 0,
      };
    }
    manifest = (await res.json()) as CatalogShardManifest;
  } catch {
    return {
      loadedCards: 0,
      totalShards: 0,
      localWebpBudgetMB: 600,
      localWebpCount: 0,
      remoteCdnCount: 0,
    };
  }

  if (!manifest || !Array.isArray(manifest.shards) || manifest.shards.length === 0) {
    return {
      loadedCards: 0,
      totalShards: 0,
      localWebpBudgetMB: manifest?.localWebpBudgetMB ?? 600,
      localWebpCount: manifest?.localWebpCount ?? 0,
      remoteCdnCount: manifest?.remoteCdnCount ?? 0,
    };
  }

  const totalShards = manifest.shards.length;
  const totalExpectedCards = manifest.totalExternalCards || manifest.shards.reduce((s, sh) => s + sh.count, 0);
  let loadedShards = 0;
  let loadedCards = 0;

  onProgress?.({
    loadedShards: 0,
    totalShards,
    loadedCards: 0,
    totalExpectedCards,
    done: false,
  });

  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (cursor < totalShards) {
      const idx = cursor++;
      const meta = manifest!.shards[idx];
      try {
        const res = await fetch(resolveAssetUrl(meta.file), { cache: 'default' });
        if (res.ok) {
          const shard = (await res.json()) as CatalogShardFile;
          if (shard && Array.isArray(shard.cards) && shard.cards.length > 0) {
            const moduleId = shard.moduleId || meta.moduleId || 'history-core';
            const inflated: NavalCard[] = new Array(shard.cards.length);
            for (let i = 0; i < shard.cards.length; i++) {
              inflated[i] = inflateCompactCard(shard.cards[i], moduleId);
            }
            loadedCards += registry.appendModuleCards(moduleId, inflated);
          }
        }
      } catch {
        // Skip unreachable shard without interrupting remaining encyclopedia shards
      }
      loadedShards += 1;
      onProgress?.({
        loadedShards,
        totalShards,
        loadedCards,
        totalExpectedCards,
        done: loadedShards >= totalShards,
      });
    }
  };

  const workers = Array.from({ length: Math.min(SHARD_CONCURRENCY, totalShards) }, () => worker());
  await Promise.all(workers);

  return {
    loadedCards,
    totalShards,
    localWebpBudgetMB: manifest.localWebpBudgetMB ?? 600,
    localWebpCount: manifest.localWebpCount ?? 0,
    remoteCdnCount: manifest.remoteCdnCount ?? 0,
  };
}
