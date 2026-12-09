import { FACTIONS, RARITIES, SILHOUETTE_CATALOG } from './constants.ts';
import type {
  CardCategory,
  EquipmentType,
  FactionId,
  FigureRole,
  NavalCard,
  NavalEra,
  RadarStats,
  RarityTier,
  ShipFate,
} from './types.ts';

export const SHARD_CATEGORIES: readonly CardCategory[] = [
  'ship',
  'equipment',
  'figure',
  'battle',
] as const;

export const SHARD_ERAS: readonly NavalEra[] = [
  'ancient',
  'sail',
  'ironclad',
  'dreadnought',
  'ww2',
  'cold_war',
  'modern',
  'blueprint',
] as const;

export const SHARD_FACTIONS: readonly FactionId[] = [
  'uk',
  'us',
  'jp',
  'de',
  'cn',
  'ru',
  'fr',
  'it',
  'es',
  'nl',
  'kr',
  'med_ancient',
  'nordic',
  'pan_asia',
  'pan_america',
  'intl',
] as const;

/**
 * Compact wire tuple for large-scale sharded catalog (~170B raw / ~42B gzipped).
 * Index layout:
 *  0: id (full id e.g. "hist:ship:..." or short suffix without "hist:")
 *  1: category index (SHARD_CATEGORIES)
 *  2: name (localized primary title)
 *  3: nameEn ("" means same as name)
 *  4: era index (SHARD_ERAS)
 *  5: faction index (SHARD_FACTIONS)
 *  6: rarity (0..4)
 *  7: yearStart
 *  8: yearEnd (null if unknown/ongoing)
 *  9: radar6 [a,b,c,d,e,f]
 * 10: typeLabel (e.g. "驱逐舰" / "远洋邮轮" / "海战将领" / "经典海战")
 * 11: imagePath ("assets/cards/..." | "wm:a/ab/File.jpg" | "https://..." | "")
 * 12: silhouette index (SILHOUETTE_SPECS)
 * 13: summary (short 1-line description)
 * 14: extra (optional: class/theater/rank/source)
 */
export type CompactCardTuple = [
  string,
  number,
  string,
  string,
  number,
  number,
  RarityTier,
  number,
  number | null,
  RadarStats,
  string,
  string,
  number,
  string,
  string?,
];

export interface CatalogShardMeta {
  id: string;
  moduleId: string;
  file: string;
  count: number;
  rarityCounts?: [number, number, number, number, number];
}

export interface CatalogShardManifest {
  schemaVersion: 1;
  generatedAt: string;
  totalExternalCards: number;
  localWebpBudgetMB: number;
  localWebpCount: number;
  remoteCdnCount: number;
  shards: CatalogShardMeta[];
}

export interface CatalogShardFile {
  schemaVersion: 1;
  shardId: string;
  moduleId: string;
  cards: CompactCardTuple[];
}

function inferShipTraits(typeLabel: string, era: NavalEra): string[] {
  if (/航母|母舰/.test(typeLabel)) return ['trait:carrier_strike', 'trait:armored_deck'];
  if (/核潜艇/.test(typeLabel)) return ['trait:nuclear_endurance', 'trait:wolfpack_hunt'];
  if (/潜艇/.test(typeLabel)) return ['trait:wolfpack_hunt', 'trait:night_torpedo'];
  if (/战列|无畏/.test(typeLabel)) {
    return era === 'dreadnought'
      ? ['trait:all_big_gun', 'trait:iron_belt']
      : ['trait:fast_capital', 'trait:iron_belt'];
  }
  if (/铁甲/.test(typeLabel)) return ['trait:iron_belt', 'trait:first_ironclad'];
  if (/巡洋/.test(typeLabel)) return ['trait:night_torpedo', 'trait:aegis_defense'];
  if (/驱逐/.test(typeLabel)) return ['trait:night_torpedo', 'trait:escort_shield'];
  if (/风帆|帆船|盖伦|桨帆|邮轮|商船|破冰|科考/.test(typeLabel)) {
    return era === 'ancient'
      ? ['trait:bronze_ram', 'trait:oar_agility']
      : ['trait:broadside_volley', 'trait:ocean_voyage'];
  }
  if (era === 'modern' || era === 'cold_war') return ['trait:aegis_defense', 'trait:escort_shield'];
  return ['trait:escort_shield', 'trait:mass_production'];
}

function inferEquipType(typeLabel: string): EquipmentType {
  if (/导弹/.test(typeLabel)) return 'missile';
  if (/鱼雷/.test(typeLabel)) return 'torpedo';
  if (/战机|舰载|飞艇|水上飞机|轰炸|侦察机/.test(typeLabel)) return 'aircraft';
  if (/雷达|声呐|传感/.test(typeLabel)) return 'sensor';
  if (/装甲/.test(typeLabel)) return 'armor';
  if (/引擎|轮机|核反应/.test(typeLabel)) return 'propulsion';
  if (/古代|希腊火/.test(typeLabel)) return 'ancient_weapon';
  return 'gun';
}

function inferFigureRole(typeLabel: string): FigureRole {
  if (/探险|航海/.test(typeLabel)) return 'explorer';
  if (/设计|造船/.test(typeLabel)) return 'designer';
  if (/私掠|海盗/.test(typeLabel)) return 'corsair';
  if (/舰长|潜艇/.test(typeLabel)) return 'captain';
  return 'admiral';
}

function inferShipFate(yearStart: number, yearEnd: number | null, era: NavalEra): ShipFate {
  if (era === 'blueprint') return 'blueprint';
  if (yearEnd === null && yearStart >= 1985) return 'active';
  if (yearStart < 1946 && yearEnd !== null && yearEnd >= 1939 && yearEnd <= 1945) return 'sunk';
  return 'scrapped';
}

export function inflateCompactCard(tuple: CompactCardTuple, moduleId: string): NavalCard {
  const [
    rawId,
    catIdx,
    name,
    rawNameEn,
    eraIdx,
    facIdx,
    rarity,
    yearStart,
    yearEnd,
    radar,
    typeLabel,
    imagePath,
    silIdx,
    summary,
    extra,
  ] = tuple;

  const category = SHARD_CATEGORIES[catIdx] ?? 'ship';
  const era = SHARD_ERAS[eraIdx] ?? 'ww2';
  const faction = SHARD_FACTIONS[facIdx] ?? 'intl';
  const factionMeta = FACTIONS[faction];
  const silSpec = SILHOUETTE_CATALOG[silIdx] ?? SILHOUETTE_CATALOG[0];
  const id = rawId.includes(':') ? rawId : `hist:${category === 'equipment' ? 'equip' : category === 'figure' ? 'fig' : category}:${rawId}`;
  const nameEn = rawNameEn || name;
  const yearLabel = yearStart < 0 ? `前${Math.abs(yearStart)}年` : `${yearStart}年`;
  const accentColor = RARITIES[rarity]?.color ?? '#94a3b8';

  const media = {
    origin: (imagePath
      ? era === 'ancient' || era === 'sail' || category === 'battle'
        ? 'historical_art'
        : 'historical_photo'
      : 'silhouette_only') as NavalCard['media']['origin'],
    ...(imagePath ? { imagePath } : {}),
    silhouetteId: silSpec.id,
    accentColor,
  };

  const base = {
    id,
    moduleId,
    name,
    nameEn,
    era,
    faction,
    rarity,
    yearStart,
    yearEnd,
    radar,
    synergyTags: [`era:${era}`, `faction:${faction}`],
    summary: summary || `${factionMeta.label} · ${typeLabel}`,
    media,
  };

  if (category === 'ship') {
    const className = extra || `${factionMeta.label}${typeLabel}`;
    return {
      ...base,
      category: 'ship',
      subtitle: `${typeLabel} · ${factionMeta.label}`,
      traitIds: inferShipTraits(typeLabel, era),
      snapshots: [
        {
          year: yearStart,
          title: `${yearLabel} 航海与服役档案`,
          quote: summary || `${name}（${typeLabel}）的历史航海记录。`,
          weight: 1,
        },
      ],
      detail: {
        shipType: typeLabel || '历史舰船',
        shipClassName: className,
        mainArmament: /商船|邮轮|客轮|帆船|破冰|科考|灯船|拖船/.test(typeLabel)
          ? '远洋航行与特种航海设备'
          : era === 'ancient' || era === 'sail'
            ? '舷侧火炮 / 接舷战具'
            : era === 'modern' || era === 'cold_war'
              ? '舰炮、防空反舰导弹与传感火控系统'
              : '主炮、鱼雷与防空火炮编组',
        fate: inferShipFate(yearStart, yearEnd, era),
      },
    };
  }

  if (category === 'equipment') {
    const equipType = inferEquipType(typeLabel);
    return {
      ...base,
      category: 'equipment',
      subtitle: `${typeLabel} · ${factionMeta.label}`,
      traitIds: equipType === 'aircraft' ? ['trait:carrier_strike', 'trait:radar_firecontrol'] : ['trait:radar_firecontrol', 'trait:mass_production'],
      snapshots: [
        {
          year: yearStart,
          title: `${yearLabel} 装备定型档案`,
          quote: summary || `${name} 海军装备历史记录。`,
          weight: 1,
        },
      ],
      detail: {
        equipType,
        specSummary: summary || `${typeLabel}（${factionMeta.label}）`,
        notableCarriers: extra ? [extra] : [`${factionMeta.label}海军主力舰艇`],
      },
    };
  }

  if (category === 'figure') {
    const role = inferFigureRole(typeLabel);
    return {
      ...base,
      category: 'figure',
      subtitle: `${factionMeta.label}${typeLabel || '海军将领'} · 名将录`,
      traitIds: ['trait:fleet_doctrine', 'trait:decisive_command'],
      snapshots: [
        {
          year: yearStart,
          title: `${yearLabel} 人物生平档案`,
          quote: summary || `${name}，${factionMeta.label}海军历史人物。`,
          weight: 1,
        },
      ],
      detail: {
        role,
        rankTitle: extra || typeLabel || '海军将领',
        flagships: [`${factionMeta.label}舰队`],
        notableBattles: ['历代海上战役档案'],
      },
    };
  }

  return {
    ...base,
    category: 'battle',
    subtitle: `${yearLabel} · 经典海战`,
    traitIds: ['trait:decisive_command', 'trait:crossing_the_t'],
    snapshots: [
      {
        year: yearStart,
        title: `${yearLabel} 战役复盘`,
        quote: summary || `${name}（${yearLabel}）海战档案。`,
        weight: 1,
      },
    ],
    detail: {
      theater: extra || '世界海战史战区',
      dateText: yearLabel,
      belligerents: [`${factionMeta.label}海军`, '交战方舰队'],
      outcome: summary || '载入海战史册的重要海上交锋',
      keyParticipants: [`${factionMeta.label}主力舰队`],
    },
  };
}
