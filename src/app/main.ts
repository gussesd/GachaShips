import '../ui/styles.css';
import { createDefaultRegistry, loadExternalCatalogShards } from '../modules/index.ts';
import { createGachaEngine } from '../engine/index.ts';
import { mountAppUI } from '../ui/index.ts';

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app root container');

  const registry = createDefaultRegistry();
  const engine = createGachaEngine(registry);
  const ui = mountAppUI(root, engine);

  // Restore large IndexedDB save if newer than localStorage mirror
  void engine.hydrateSaveFromIndexedDB().then((hydrated) => {
    if (hydrated) ui.onSaveHydrated();
  });

  // Progressively hydrate massive external catalog shards in the background
  void loadExternalCatalogShards(registry, (p) => {
    if (!p.done) {
      const total = engine.getTotalCatalogCount();
      ui.setCatalogSyncStatus(
        `同步全船舶百科分片 ${p.loadedShards}/${p.totalShards} · 已载入 ${total.toLocaleString()} 张`,
      );
      if (p.loadedShards % 2 === 0 || p.loadedShards === 1) {
        ui.onCatalogUpdated();
      }
    } else {
      ui.setCatalogSyncStatus(null);
      ui.onCatalogUpdated();
    }
  });
}

bootstrap();
