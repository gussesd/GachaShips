import type {
  CardCategory,
  EquipmentType,
  FactionId,
  FigureRole,
  NavalEra,
  PackShelf,
  RarityTier,
  ShipFate,
  ShopLevelConfig,
} from './types.ts';

export interface RarityMeta {
  tier: RarityTier;
  key: 'N' | 'R' | 'SR' | 'SSR' | 'UR';
  label: string;
  color: string;
  glow: string;
  bgGradient: string;
  baseScore: number;
  minScore: number;
  maxScore: number;
  expGain: number;
}

export const RARITIES: readonly RarityMeta[] = [
  {
    tier: 0,
    key: 'N',
    label: '常见',
    color: '#94a3b8',
    glow: 'rgba(148, 163, 184, 0.35)',
    bgGradient: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)',
    baseScore: 45,
    minScore: 40,
    maxScore: 99,
    expGain: 1,
  },
  {
    tier: 1,
    key: 'R',
    label: '稀有',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.45)',
    bgGradient: 'linear-gradient(135deg, #0c2d48 0%, #145da0 100%)',
    baseScore: 72,
    minScore: 100,
    maxScore: 119,
    expGain: 2,
  },
  {
    tier: 2,
    key: 'SR',
    label: '超稀有',
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.55)',
    bgGradient: 'linear-gradient(135deg, #2e1065 0%, #6b21a8 100%)',
    baseScore: 96,
    minScore: 120,
    maxScore: 139,
    expGain: 4,
  },
  {
    tier: 3,
    key: 'SSR',
    label: '极稀有',
    color: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.65)',
    bgGradient: 'linear-gradient(135deg, #451a03 0%, #b45309 100%)',
    baseScore: 118,
    minScore: 140,
    maxScore: 159,
    expGain: 7,
  },
  {
    tier: 4,
    key: 'UR',
    label: '至臻',
    color: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.78)',
    bgGradient: 'linear-gradient(135deg, #4c0519 0%, #be123c 50%, #f59e0b 100%)',
    baseScore: 142,
    minScore: 160,
    maxScore: 200,
    expGain: 10,
  },
] as const;

export const RADAR_AXES: Record<CardCategory, readonly [string, string, string, string, string, string]> = {
  ship: ['火力', '防护', '机动', '隐蔽侦测', '远程投送', '历史声望'],
  equipment: ['威力', '射程', '精度火控', '可靠性', '技术跨度', '战局影响'],
  figure: ['战术', '战略', '统御', '胆略', '运气', '历史声望'],
  battle: ['规模', '烈度', '战术价值', '历史转折', '科技代差', '知名度'],
};

export const CATEGORIES: Record<CardCategory, { label: string; short: string; icon: string }> = {
  ship: { label: '舰船', short: '舰船', icon: '⚓' },
  equipment: { label: '海战装备', short: '装备', icon: '⚙' },
  figure: { label: '历史人物', short: '人物', icon: '★' },
  battle: { label: '经典战役', short: '战役', icon: '⚔' },
};

export const ERAS: Record<NavalEra, { label: string; span: string; order: number }> = {
  ancient: { label: '古代桨帆时代', span: '前1200–1450', order: 0 },
  sail: { label: '大航海与风帆', span: '1451–1850', order: 1 },
  ironclad: { label: '蒸汽与铁甲', span: '1851–1905', order: 2 },
  dreadnought: { label: '无畏舰与一战', span: '1906–1922', order: 3 },
  ww2: { label: '二战钢铁巨兽', span: '1923–1945', order: 4 },
  cold_war: { label: '冷战导弹核海', span: '1946–1991', order: 5 },
  modern: { label: '现代蓝水海军', span: '1992–至今', order: 6 },
  blueprint: { label: '纸面幻影方案', span: '图纸/未完工', order: 7 },
};

export const FACTIONS: Record<FactionId, { label: string; short: string; color: string }> = {
  uk: { label: '皇家海军 (英国)', short: '英国', color: '#3b82f6' },
  us: { label: '美国海军', short: '美国', color: '#2563eb' },
  jp: { label: '日本联合舰队', short: '日本', color: '#ef4444' },
  de: { label: '德国海军', short: '德国', color: '#64748b' },
  cn: { label: '中国海军 / 水师', short: '中国', color: '#e11d48' },
  ru: { label: '苏俄海军', short: '苏俄', color: '#dc2626' },
  fr: { label: '法国海军', short: '法国', color: '#6366f1' },
  it: { label: '意大利海军', short: '意大利', color: '#10b981' },
  es: { label: '西班牙海军', short: '西班牙', color: '#f59e0b' },
  nl: { label: '荷兰海军', short: '荷兰', color: '#f97316' },
  kr: { label: '朝鲜水师 / 韩国', short: '朝鲜/韩', color: '#06b6d4' },
  med_ancient: { label: '古地中海 / 城邦', short: '古地中海', color: '#eab308' },
  nordic: { label: '北欧 / 维京', short: '北欧', color: '#14b8a6' },
  pan_asia: { label: '泛亚海军', short: '泛亚', color: '#84cc16' },
  pan_america: { label: '泛美海军', short: '泛美', color: '#22c55e' },
  intl: { label: '跨国 / 通用', short: '通用', color: '#94a3b8' },
};

export const PACK_SHELVES: Record<PackShelf, string> = {
  featured: '全史综合',
  era: '时代专题',
  faction: '海军阵营',
  category: '品类专包',
  game: '游戏专题模块',
  legend: '神话与大航海传奇',
  cinema: '银幕航海影史',
  rare: '稀有臻品',
};

export const FATE_LABELS: Record<ShipFate, string> = {
  sunk: '战沉 / 击沉',
  scrapped: '退役拆解',
  museum: '博物馆保留',
  active: '仍在服役',
  cancelled: '建造取消',
  blueprint: '纸面方案',
  lost: '海难失踪',
};

export const EQUIP_TYPE_LABELS: Record<EquipmentType, string> = {
  gun: '舰炮火炮',
  torpedo: '鱼雷武器',
  missile: '导弹系统',
  sensor: '雷达声呐',
  aircraft: '舰载战机',
  propulsion: '动力推进',
  armor: '装甲防护',
  ancient_weapon: '古代海战兵器',
};

export const FIGURE_ROLE_LABELS: Record<FigureRole, string> = {
  admiral: '海军统帅',
  captain: '传奇舰长',
  designer: '舰船总师',
  explorer: '航海家',
  corsair: '私掠船长',
};

export interface SilhouetteSpec {
  id: string;
  label: string;
  category: CardCategory;
  path: string;
}

export const SILHOUETTE_CATALOG: readonly SilhouetteSpec[] = [
  { id: 'ship_trireme', label: '三列桨战船', category: 'ship', path: 'assets/silhouettes/ship_trireme.svg' },
  { id: 'ship_junk', label: '中式多桅宝船', category: 'ship', path: 'assets/silhouettes/ship_junk.svg' },
  { id: 'ship_turtle', label: '龙首龟甲战船', category: 'ship', path: 'assets/silhouettes/ship_turtle.svg' },
  { id: 'ship_galleon', label: '风帆战列舰', category: 'ship', path: 'assets/silhouettes/ship_galleon.svg' },
  { id: 'ship_ironclad', label: '蒸汽铁甲舰', category: 'ship', path: 'assets/silhouettes/ship_ironclad.svg' },
  { id: 'ship_dreadnought', label: '无畏级战列舰', category: 'ship', path: 'assets/silhouettes/ship_dreadnought.svg' },
  { id: 'ship_bb_ww2', label: '二战高速战列舰', category: 'ship', path: 'assets/silhouettes/ship_bb_ww2.svg' },
  { id: 'ship_bb_yamato', label: '大和型超战列舰', category: 'ship', path: 'assets/silhouettes/ship_bb_yamato.svg' },
  { id: 'ship_cv_ww2', label: '二战直通甲板航母', category: 'ship', path: 'assets/silhouettes/ship_cv_ww2.svg' },
  { id: 'ship_cv_modern', label: '现代斜角甲板核航母', category: 'ship', path: 'assets/silhouettes/ship_cv_modern.svg' },
  { id: 'ship_ca_ww2', label: '重型巡洋舰', category: 'ship', path: 'assets/silhouettes/ship_ca_ww2.svg' },
  { id: 'ship_dd_ww2', label: '二战驱逐舰', category: 'ship', path: 'assets/silhouettes/ship_dd_ww2.svg' },
  { id: 'ship_ddg_modern', label: '现代相控阵驱逐舰', category: 'ship', path: 'assets/silhouettes/ship_ddg_modern.svg' },
  { id: 'ship_sub_ww2', label: '常规潜艇', category: 'ship', path: 'assets/silhouettes/ship_sub_ww2.svg' },
  { id: 'ship_sub_nuclear', label: '现代水滴核潜艇', category: 'ship', path: 'assets/silhouettes/ship_sub_nuclear.svg' },
  { id: 'ship_blueprint', label: '超巨型方案图纸舰', category: 'ship', path: 'assets/silhouettes/ship_blueprint.svg' },
  { id: 'equip_ancient_fire', label: '古代火焰/撞角兵器', category: 'equipment', path: 'assets/silhouettes/equip_ancient_fire.svg' },
  { id: 'equip_cannon', label: '三联装主炮塔', category: 'equipment', path: 'assets/silhouettes/equip_cannon.svg' },
  { id: 'equip_torpedo', label: '鱼雷兵器', category: 'equipment', path: 'assets/silhouettes/equip_torpedo.svg' },
  { id: 'equip_radar', label: '海空雷达阵列', category: 'equipment', path: 'assets/silhouettes/equip_radar.svg' },
  { id: 'equip_aircraft', label: '舰载作战飞机', category: 'equipment', path: 'assets/silhouettes/equip_aircraft.svg' },
  { id: 'equip_missile', label: '反舰导弹/垂发系统', category: 'equipment', path: 'assets/silhouettes/equip_missile.svg' },
  { id: 'fig_ancient_commander', label: '古代/航海统帅', category: 'figure', path: 'assets/silhouettes/fig_ancient_commander.svg' },
  { id: 'fig_admiral_sail', label: '风帆时代海军将领', category: 'figure', path: 'assets/silhouettes/fig_admiral_sail.svg' },
  { id: 'fig_admiral_modern', label: '近现代海军统帅', category: 'figure', path: 'assets/silhouettes/fig_admiral_modern.svg' },
  { id: 'battle_sail_clash', label: '风帆战列交锋图', category: 'battle', path: 'assets/silhouettes/battle_sail_clash.svg' },
  { id: 'battle_fleet_line', label: 'T字战列线交战图', category: 'battle', path: 'assets/silhouettes/battle_fleet_line.svg' },
  { id: 'battle_carrier_air', label: '航母海空决战图', category: 'battle', path: 'assets/silhouettes/battle_carrier_air.svg' },
] as const;

export const SILHOUETTE_MAP = new Map<string, SilhouetteSpec>(
  SILHOUETTE_CATALOG.map((item) => [item.id, item]),
);

export const LEVEL_START_WEIGHTS: readonly [number, number, number, number, number] = [62, 26, 9.5, 2.2, 0.3];
export const LEVEL_FULL_WEIGHTS: readonly [number, number, number, number, number] = [42, 34, 17.5, 5.5, 1.0];

export const PITY_RULES = {
  srHardAt: 10,
  ssrSoftStart: 50,
  ssrSoftStep: 4.5,
  ssrHardAt: 70,
  urHardAt: 180,
} as const;

export const LEVEL_CELLS = 10;
export const MAX_LEVEL = 100;

export const CHEST_PACK_WEIGHTS: ReadonlyArray<{ packId: string; weight: number }> = [
  { packId: 'hist:pack:all_eras', weight: 30 },
  { packId: 'hist:pack:us', weight: 12 },
  { packId: 'hist:pack:uk', weight: 12 },
  { packId: 'hist:pack:jp', weight: 12 },
  { packId: 'hist:pack:de', weight: 10 },
  { packId: 'hist:pack:pan_asia', weight: 10 },
  { packId: 'hist:pack:europe', weight: 6 },
  { packId: 'wows:pack:harbor_standard', weight: 8 },
];

export const INITIAL_STARDUST = 160;
export const DUPLICATE_STARDUST: readonly [number, number, number, number, number] = [1, 2, 5, 20, 100];
export const CARD_EXCHANGE_BASE_PRICE: readonly [number, number, number, number, number] = [8, 20, 60, 220, 800];
export const DIRECT_EXCHANGE_MULTIPLIER = 1.25;
export const SYNERGY_STARDUST_BONUS = 15;
export const PACK_OPEN_SHOP_EXP = 3;

export const SHOP_PACK_SHELF_RULES: Record<PackShelf, { basePrice: number; unlockLevel: number }> = {
  featured: { basePrice: 12, unlockLevel: 1 },
  era: { basePrice: 14, unlockLevel: 1 },
  category: { basePrice: 14, unlockLevel: 1 },
  faction: { basePrice: 16, unlockLevel: 2 },
  legend: { basePrice: 18, unlockLevel: 3 },
  cinema: { basePrice: 18, unlockLevel: 3 },
  game: { basePrice: 18, unlockLevel: 4 },
  rare: { basePrice: 36, unlockLevel: 5 },
};

export const SHOP_LEVELS: readonly ShopLevelConfig[] = [
  {
    level: 1,
    expRequired: 0,
    discountPct: 0,
    refreshMinutes: 5,
    featuredCardSlots: 4,
    maxFeaturedRarity: 2,
    maxDirectExchangeRarity: 2,
    freeRefreshesPerCycle: 1,
    stockBonus: 0,
    supplyStardust: 100,
    unlockSummary: '每 5 分钟及手动刷新同步重置免费福利（含 +100 星辰补贴），开放综合/时代/品类包及 N~SR 兑换',
  },
  {
    level: 2,
    expRequired: 60,
    discountPct: 0,
    refreshMinutes: 5,
    featuredCardSlots: 5,
    maxFeaturedRarity: 2,
    maxDirectExchangeRarity: 2,
    freeRefreshesPerCycle: 1,
    stockBonus: 0,
    supplyStardust: 100,
    unlockSummary: '解锁全部各国海军阵营指定包（免费主题包可刷出阵营包），精选扩至 5 槽',
  },
  {
    level: 3,
    expRequired: 160,
    discountPct: 5,
    refreshMinutes: 5,
    featuredCardSlots: 6,
    maxFeaturedRarity: 3,
    maxDirectExchangeRarity: 3,
    freeRefreshesPerCycle: 1,
    stockBonus: 1,
    supplyStardust: 100,
    unlockSummary: '解锁神话传奇/航海影史指定包、SSR 单卡兑换与全店 95 折',
  },
  {
    level: 4,
    expRequired: 320,
    discountPct: 8,
    refreshMinutes: 5,
    featuredCardSlots: 6,
    maxFeaturedRarity: 3,
    maxDirectExchangeRarity: 3,
    freeRefreshesPerCycle: 1,
    stockBonus: 1,
    supplyStardust: 100,
    unlockSummary: '解锁全部游戏专题模块指定包（WoWS/碧蓝/舰C/舰R）与 92 折',
  },
  {
    level: 5,
    expRequired: 560,
    discountPct: 10,
    refreshMinutes: 5,
    featuredCardSlots: 8,
    maxFeaturedRarity: 3,
    maxDirectExchangeRarity: 4,
    freeRefreshesPerCycle: 2,
    stockBonus: 1,
    supplyStardust: 100,
    unlockSummary: '解锁 UR 至臻指定卡定向直兑、每轮免费刷新增至 2 次与 9 折',
  },
  {
    level: 6,
    expRequired: 900,
    discountPct: 12,
    refreshMinutes: 5,
    featuredCardSlots: 8,
    maxFeaturedRarity: 4,
    maxDirectExchangeRarity: 4,
    freeRefreshesPerCycle: 2,
    stockBonus: 2,
    supplyStardust: 100,
    unlockSummary: '限时精选单卡开放 UR 限时现身、全店 88 折与限购库存 +2',
  },
  {
    level: 7,
    expRequired: 1350,
    discountPct: 15,
    refreshMinutes: 5,
    featuredCardSlots: 8,
    maxFeaturedRarity: 4,
    maxDirectExchangeRarity: 4,
    freeRefreshesPerCycle: 2,
    stockBonus: 2,
    supplyStardust: 100,
    unlockSummary: '全店 85 折、高稀有精选单卡概率提升与限购库存 +2',
  },
  {
    level: 8,
    expRequired: 1900,
    discountPct: 18,
    refreshMinutes: 5,
    featuredCardSlots: 10,
    maxFeaturedRarity: 4,
    maxDirectExchangeRarity: 4,
    freeRefreshesPerCycle: 2,
    stockBonus: 3,
    supplyStardust: 100,
    unlockSummary: '精选单卡扩至 10 槽、全店 82 折与每轮限购 +3',
  },
  {
    level: 9,
    expRequired: 2600,
    discountPct: 22,
    refreshMinutes: 5,
    featuredCardSlots: 10,
    maxFeaturedRarity: 4,
    maxDirectExchangeRarity: 4,
    freeRefreshesPerCycle: 3,
    stockBonus: 3,
    supplyStardust: 100,
    unlockSummary: '每轮免费刷新增至 3 次与全店 78 折',
  },
  {
    level: 10,
    expRequired: 3500,
    discountPct: 25,
    refreshMinutes: 5,
    featuredCardSlots: 10,
    maxFeaturedRarity: 4,
    maxDirectExchangeRarity: 4,
    freeRefreshesPerCycle: 3,
    stockBonus: 4,
    supplyStardust: 100,
    unlockSummary: '满级皇家港务商店：75 折、每轮必出未收录 SSR/UR 与每轮 3 次免费刷新',
  },
];
