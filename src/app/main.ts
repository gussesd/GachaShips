import '../ui/styles.css';
import { createDefaultRegistry } from '../modules/index.ts';
import { createGachaEngine } from '../engine/index.ts';
import { mountAppUI } from '../ui/index.ts';

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app root container');

  const registry = createDefaultRegistry();
  const engine = createGachaEngine(registry);
  mountAppUI(root, engine);
}

bootstrap();
