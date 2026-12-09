import fs from 'node:fs/promises';
import path from 'node:path';
import type { NavalCard } from '../src/data/types.ts';

const ROOT = process.cwd();

function normalizeShipKey(nameEn: string): string {
  return nameEn
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/^(uss|hms|hmcs|hmas|ijn|sms|kms|dkm|rn|fs|hnlms|orp|plans|roks|js|jds|japanese battleship|german battleship|german cruiser|german submarine|russian battlecruiser|spanish ship|chinese ironclad|chinese cruiser|french battleship|italian battleship|soviet battlecruiser)\s+/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

async function listJson(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries.filter((e) => e.isFile() && e.name.endsWith('.json')).map((e) => path.join(dir, e.name));
}

async function main(): Promise<void> {
  const histFiles = await listJson(path.join(ROOT, 'content', 'history-core', 'ships'));
  const wowsFiles = await listJson(path.join(ROOT, 'content', 'game-wows', 'ships'));

  const histData = new Map<string, NavalCard[]>();
  const histByKey = new Map<string, NavalCard>();
  for (const f of histFiles) {
    const arr = JSON.parse(await fs.readFile(f, 'utf-8')) as NavalCard[];
    histData.set(f, arr);
    for (const c of arr) {
      const k = `${c.faction}:${normalizeShipKey(c.nameEn)}`;
      if (!histByKey.has(k)) histByKey.set(k, c);
    }
  }

  let linkedPairs = 0;
  for (const f of wowsFiles) {
    const arr = JSON.parse(await fs.readFile(f, 'utf-8')) as NavalCard[];
    let changed = false;
    for (const w of arr) {
      if (w.linkedCardId) continue;
      const key = `${w.faction}:${normalizeShipKey(w.nameEn)}`;
      const h = histByKey.get(key);
      if (h) {
        w.linkedCardId = h.id;
        if (!h.linkedCardId) h.linkedCardId = w.id;
        linkedPairs++;
        changed = true;
      }
    }
    if (changed) {
      await fs.writeFile(f, `${JSON.stringify(arr, null, 2)}\n`, 'utf-8');
    }
  }

  if (linkedPairs > 0) {
    for (const [f, arr] of histData.entries()) {
      await fs.writeFile(f, `${JSON.stringify(arr, null, 2)}\n`, 'utf-8');
    }
  }

  console.log(`Cross-module ship linking complete: newly linked ${linkedPairs} History <-> WoWS ship pairs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
