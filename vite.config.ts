import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const includeEditor = process.env.VITE_INCLUDE_EDITOR === 'true';
const enableGameWows = process.env.VITE_ENABLE_GAME_WOWS !== 'false';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  define: {
    __ENABLE_GAME_WOWS__: JSON.stringify(enableGameWows),
  },
  resolve: {
    alias: {
      '@content': resolve(__dirname, 'content'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      input: includeEditor
        ? {
            main: resolve(__dirname, 'index.html'),
            editor: resolve(__dirname, 'editor.html'),
          }
        : {
            main: resolve(__dirname, 'index.html'),
          },
      output: {
        manualChunks(id) {
          if (id.includes('content/history-core/')) return 'catalog-history';
          if (id.includes('content/legend-voyage/')) return 'catalog-legend';
          if (id.includes('content/media-cinema/')) return 'catalog-cinema';
          if (id.includes('content/game-wows/')) return 'catalog-wows';
          if (id.includes('content/game-azurlane/')) return 'catalog-azurlane';
          if (id.includes('content/game-kancolle/')) return 'catalog-kancolle';
          if (id.includes('content/game-wsg/')) return 'catalog-wsg';
          return undefined;
        },
      },
    },
  },
});
