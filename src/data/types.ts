export type RarityTier = 0 | 1 | 2 | 3 | 4;
export type CardCategory = 'ship' | 'equipment' | 'figure' | 'battle';
export type NavalEra =
  | 'ancient'
  | 'sail'
  | 'ironclad'
  | 'dreadnought'
  | 'ww2'
  | 'cold_war'
  | 'modern'
  | 'blueprint';

export type FactionId =
  | 'uk'
  | 'us'
  | 'jp'
  | 'de'
  | 'cn'
  | 'ru'
  | 'fr'
  | 'it'
  | 'es'
  | 'nl'
  | 'kr'
  | 'med_ancient'
  | 'nordic'
  | 'pan_asia'
  | 'pan_america'
  | 'intl';

export type VisualOrigin =
  | 'historical_photo'
  | 'historical_art'
  | 'game_render'
  | 'silhouette_only';

export type VisualMode = 'auto' | 'silhouette';

export type RadarStats = [number, number, number, number, number, number];

export interface TimelineSnapshot {
  year: number;
  month?: number;
  title: string;
  quote: string;
  rarityShift?: 0 | 1;
  weight?: number;
}

export interface MediaCredit {
  license: 'PD' | 'CC0' | 'CC-BY' | 'CC-BY-SA' | 'GAME_FAN_NONCOMMERCIAL';
  author: string;
  sourceTitle: string;
  sourceUrl?: string;
}

export interface MediaAsset {
  origin: VisualOrigin;
  imagePath?: string;
  silhouetteId: string;
  accentColor?: string;
  credit?: MediaCredit;
}

export type ShipFate =
  | 'sunk'
  | 'scrapped'
  | 'museum'
  | 'active'
  | 'cancelled'
  | 'blueprint'
  | 'lost';

export interface GameMeta {
  tier: number; // 1..11
  acquisition: 'tech' | 'premium' | 'coal' | 'steel' | 'research' | 'supership';
  consumables: string[];
}

export interface ShipDetail {
  shipType: string;
  shipClassName: string;
  displacementTons?: number;
  speedKnots?: number;
  mainArmament: string;
  fate: ShipFate;
  gameMeta?: GameMeta;
}

export type EquipmentType =
  | 'gun'
  | 'torpedo'
  | 'missile'
  | 'sensor'
  | 'aircraft'
  | 'propulsion'
  | 'armor'
  | 'ancient_weapon';

export interface EquipmentDetail {
  equipType: EquipmentType;
  specSummary: string;
  notableCarriers: string[];
}

export type FigureRole = 'admiral' | 'captain' | 'designer' | 'explorer' | 'corsair';

export interface FigureDetail {
  role: FigureRole;
  rankTitle: string;
  flagships: string[];
  notableBattles: string[];
}

export interface BattleDetail {
  theater: string;
  dateText: string;
  belligerents: string[];
  outcome: string;
  keyParticipants: string[];
}

export interface CardBase {
  id: string;
  moduleId: string;
  category: CardCategory;
  name: string;
  nameEn: string;
  subtitle?: string;
  era: NavalEra;
  faction: FactionId;
  rarity: RarityTier;
  yearStart: number;
  yearEnd: number | null;
  radar: RadarStats;
  traitIds: string[];
  synergyTags: string[];
  snapshots: TimelineSnapshot[];
  summary: string;
  media: MediaAsset;
  linkedCardId?: string;
}

export type NavalCard =
  | (CardBase & { category: 'ship'; detail: ShipDetail })
  | (CardBase & { category: 'equipment'; detail: EquipmentDetail })
  | (CardBase & { category: 'figure'; detail: FigureDetail })
  | (CardBase & { category: 'battle'; detail: BattleDetail });

export interface ModuleManifest {
  id: string;
  name: string;
  version: string;
  kind: 'core' | 'game_extension' | 'community_pack';
  description: string;
  defaultEnabled: boolean;
  badge: {
    label: string;
    color: string;
  };
  licenseNotice: string;
}

export type PackShelf =
  | 'featured'
  | 'era'
  | 'faction'
  | 'category'
  | 'game'
  | 'legend'
  | 'cinema'
  | 'rare';
export type FoilStyle = 'paper' | 'steel' | 'cobalt' | 'amethyst' | 'gold' | 'prismatic';

export interface PackFilter {
  moduleIds?: string[];
  categories?: CardCategory[];
  eras?: NavalEra[];
  factions?: FactionId[];
  minRarity?: RarityTier;
  tagsAny?: string[];
}

export interface PackDefinition {
  id: string;
  moduleId: string;
  name: string;
  subtitle: string;
  shelf: PackShelf;
  cardsPerPack: number;
  foilStyle: FoilStyle;
  emblemId: string;
  weightsOverride?: [number, number, number, number, number];
  categoryRatio?: Partial<Record<CardCategory, number>>;
  filter: PackFilter;
}

export interface TraitDefinition {
  id: string;
  name: string;
  tier: RarityTier;
  description: string;
  scoreBonus: number;
}

export type SynergyRequirement =
  | { type: 'cards'; cardIds: string[] }
  | { type: 'tag_count'; tag: string; count: number };

export interface SynergyDefinition {
  id: string;
  name: string;
  description: string;
  requirement: SynergyRequirement;
  rewardExp: number;
}

export interface ContentModule {
  manifest: ModuleManifest;
  cards: NavalCard[];
  packs: PackDefinition[];
  traits: TraitDefinition[];
  synergies: SynergyDefinition[];
}

export interface CollectionEntry {
  cardId: string;
  bestScore: number;
  bestSnapshotIdx: number;
  count: number;
  firstObtainedAt: number;
  favorite: boolean;
}

export interface ShopPackOffer {
  id: string;
  packId: string;
  price: number;
  basePrice: number;
  bundleQty: number;
  stock: number;
  maxStock: number;
  tag?: string;
}

export interface ShopCardOffer {
  id: string;
  cardId: string;
  rarity: RarityTier;
  price: number;
  basePrice: number;
  sold: boolean;
  tag?: string;
}

export interface ShopLevelConfig {
  level: number;
  expRequired: number;
  discountPct: number; // e.g. 0, 5, 10, 25 -> multiplier (100 - discountPct) / 100
  refreshMinutes: number;
  featuredCardSlots: number;
  maxFeaturedRarity: RarityTier;
  maxDirectExchangeRarity: RarityTier;
  freeRefreshesPerCycle: number;
  stockBonus: number;
  supplyStardust: number;
  unlockSummary: string;
}

export interface ShopFreeOffer {
  id: string;
  kind: 'pack' | 'stardust';
  title: string;
  subtitle: string;
  packId?: string;
  qty: number;
  requiredOpens?: number;
  claimed: boolean;
}

export interface ShopStateV1 {
  exp: number;
  level: number;
  cycleId: number;
  nextRefreshAt: number;
  opensInCycle?: number;
  freeRefreshesLeft: number;
  paidRefreshesUsed: number;
  supplyClaimedCycle: number;
  freeOffers?: ShopFreeOffer[];
  packOffers: ShopPackOffer[];
  cardOffers: ShopCardOffer[];
}

export interface SaveDataV1 {
  schemaVersion: 1;
  updatedAt: number;
  settings: {
    visualMode: VisualMode;
    enabledModules: string[];
    knownModules?: string[];
    soundEnabled: boolean;
    reducedMotion: boolean;
  };
  player: {
    level: number;
    expCells: number;
    pendingChests: number;
    totalDraws: number;
    totalPacks: number;
    streakDays: number;
    lastOpenDate: string;
  };
  stardust?: number;
  shop?: ShopStateV1;
  pity: {
    sinceSR: number;
    sinceSSR: number;
    sinceUR: number;
  };
  packs: Record<string, number>;
  collection: Record<string, CollectionEntry>;
  unlockedSynergies: string[];
  trophyStats: Record<string, number>;
}

export interface DrawResultItem {
  card: NavalCard;
  snapshotIndex: number;
  score: number;
  isNew: boolean;
  triggeredPity: 'none' | 'SR' | 'SSR' | 'UR';
  stardustRefund?: number;
}

export interface CollectionFilter {
  moduleId?: string | 'all';
  category?: CardCategory | 'all';
  era?: NavalEra | 'all';
  faction?: FactionId | 'all';
  rarity?: RarityTier | 'all';
  favoriteOnly?: boolean;
  ownedOnly?: boolean;
  search?: string;
}

export interface CollectionStats {
  totalCards: number;
  ownedCards: number;
  byCategory: Record<CardCategory, { total: number; owned: number }>;
  byRarity: Record<RarityTier, { total: number; owned: number }>;
  byModule: Record<string, { name: string; total: number; owned: number }>;
}

export interface SynergyState {
  definition: SynergyDefinition;
  unlocked: boolean;
  current: number;
  target: number;
  matchedCardIds: string[];
}

export interface TrophyStep {
  goal: number;
  grade: RarityTier;
}

export interface TrophyState {
  id: string;
  name: string;
  description: string;
  currentValue: number;
  unlockedGrade: number; // -1..4
  nextGoal: number | null;
  steps: TrophyStep[];
}

export interface PackOddsPreview {
  pack: PackDefinition;
  poolCount: number;
  probabilities: [number, number, number, number, number];
  pity: SaveDataV1['pity'];
}
