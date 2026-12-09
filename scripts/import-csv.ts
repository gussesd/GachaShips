import fs from 'node:fs/promises';
import path from 'node:path';
import type { CardCategory, FactionId, NavalCard, NavalEra, RarityTier } from '../src/data/types.ts';

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

async function main(): Promise<void> {
  const inputIdx = process.argv.indexOf('--input');
  const outputIdx = process.argv.indexOf('--output');
  const inputPath = path.resolve(inputIdx !== -1 && process.argv[inputIdx + 1] ? process.argv[inputIdx + 1] : 'sheets/example-cards.csv');
  const outputPath = path.resolve(outputIdx !== -1 && process.argv[outputIdx + 1] ? process.argv[outputIdx + 1] : 'raw-assets/imported-cards.json');

  const raw = await fs.readFile(inputPath, 'utf-8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new Error('CSV must have header + at least 1 row');

  const headers = parseCsvLine(lines[0]);
  const cards: NavalCard[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const row = Object.fromEntries(headers.map((h, idx) => [h, cols[idx] ?? '']));
    const category = (row.category || 'ship') as CardCategory;
    const radar = row.radar.split('|').map((n) => Number(n) || 50) as [number, number, number, number, number, number];

    const base = {
      id: row.id,
      moduleId: row.moduleId || 'history-core',
      category,
      name: row.name,
      nameEn: row.nameEn,
      subtitle: row.subtitle || undefined,
      era: (row.era || 'ww2') as NavalEra,
      faction: (row.faction || 'intl') as FactionId,
      rarity: Number(row.rarity || 0) as RarityTier,
      yearStart: Number(row.yearStart || 1940),
      yearEnd: row.yearEnd ? Number(row.yearEnd) : null,
      radar,
      traitIds: row.traitIds ? row.traitIds.split('|').filter(Boolean) : ['trait:mass_production'],
      synergyTags: row.synergyTags ? row.synergyTags.split('|').filter(Boolean) : [],
      snapshots: [
        {
          year: Number(row.snapshotYear || row.yearStart || 1940),
          title: row.snapshotTitle || '服役时刻',
          quote: row.snapshotQuote || row.summary,
          weight: 1,
        },
      ],
      summary: row.summary,
      media: {
        origin: 'silhouette_only' as const,
        silhouetteId: row.silhouetteId || 'ship_bb_ww2',
      },
    };

    if (category === 'ship') {
      cards.push({
        ...base,
        category: 'ship',
        detail: {
          shipType: row.subType || '战舰',
          shipClassName: row.classOrSpec || row.name,
          mainArmament: row.armament || '主炮系统',
          fate: 'scrapped',
        },
      });
    } else if (category === 'equipment') {
      cards.push({
        ...base,
        category: 'equipment',
        detail: {
          equipType: 'gun',
          specSummary: row.classOrSpec || '海战装备',
          notableCarriers: [],
        },
      });
    } else if (category === 'figure') {
      cards.push({
        ...base,
        category: 'figure',
        detail: {
          role: 'admiral',
          rankTitle: row.classOrSpec || '海军将领',
          flagships: [],
          notableBattles: [],
        },
      });
    } else {
      cards.push({
        ...base,
        category: 'battle',
        detail: {
          theater: row.classOrSpec || '公海',
          dateText: String(base.yearStart),
          belligerents: [],
          outcome: '历史重要海战',
          keyParticipants: [],
        },
      });
    }
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, `${JSON.stringify(cards, null, 2)}\n`, 'utf-8');
  console.log(`Converted ${cards.length} CSV rows -> ${outputPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
