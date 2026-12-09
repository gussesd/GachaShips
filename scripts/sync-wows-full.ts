import fs from 'node:fs/promises';
import path from 'node:path';
import type { FactionId, NavalCard, NavalEra, RarityTier } from '../src/data/types.ts';

const ROOT = process.cwd();
const SEED_JSON = path.join(ROOT, 'content', 'game-wows', 'ships', 'wows-seed.json');
const OUT_JSON = path.join(ROOT, 'content', 'game-wows', 'ships', 'wows-catalog.json');
const RAW_WOWS_DIR = path.join(ROOT, 'raw-assets', 'wows', 'ship');
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

interface NationSpec {
  wikiPage: string;
  faction: FactionId;
  nationLabel: string;
  tag: string;
}

const WOWS_NATIONS: NationSpec[] = [
  { wikiPage: 'U.S.A.', faction: 'us', nationLabel: '美国', tag: 'wows:us' },
  { wikiPage: 'Japan', faction: 'jp', nationLabel: '日本', tag: 'wows:jp' },
  { wikiPage: 'U.S.S.R.', faction: 'ru', nationLabel: '苏俄', tag: 'wows:ru' },
  { wikiPage: 'Germany', faction: 'de', nationLabel: '德国', tag: 'wows:de' },
  { wikiPage: 'U.K.', faction: 'uk', nationLabel: '英国', tag: 'wows:uk' },
  { wikiPage: 'France', faction: 'fr', nationLabel: '法国', tag: 'wows:fr' },
  { wikiPage: 'Italy', faction: 'it', nationLabel: '意大利', tag: 'wows:it' },
  { wikiPage: 'Pan-Asia', faction: 'pan_asia', nationLabel: '泛亚', tag: 'wows:pan_asia' },
  { wikiPage: 'Europe', faction: 'nordic', nationLabel: '欧洲', tag: 'wows:europe' },
  { wikiPage: 'Netherlands', faction: 'nl', nationLabel: '荷兰', tag: 'wows:nl' },
  { wikiPage: 'Commonwealth', faction: 'uk', nationLabel: '英联邦', tag: 'wows:commonwealth' },
  { wikiPage: 'Pan-America', faction: 'pan_america', nationLabel: '泛美', tag: 'wows:pan_america' },
  { wikiPage: 'Spain', faction: 'es', nationLabel: '西班牙', tag: 'wows:es' },
];

const ROMAN_TO_TIER: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  '★': 11,
  '*': 11,
  XI: 11,
};

const TIER_ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', '★'];

// Common well-known WoWS Chinese ship names (fallback to original official WoWS name when not listed)
const ZH_SHIP_NAMES: Record<string, string> = {
  Midway: '中途岛',
  Essex: '埃塞克斯',
  Lexington: '列克星敦',
  Yorktown: '约克城',
  Fletcher: '弗莱彻',
  Gearing: '基林',
  Cleveland: '克利夫兰',
  Worcester: '伍斯特',
  Baltimore: '巴尔的摩',
  Alaska: '阿拉斯加',
  Puerto_Rico: '波多黎各',
  Ohio: '俄亥俄',
  Vermont: '佛蒙特',
  North_Carolina: '北卡罗来纳',
  Massachusetts: '马萨诸塞',
  Georgia: '佐治亚',
  Missouri: '密苏里',
  Wisconsin: '威斯康星',
  Maine: '缅因',
  Annapolis: '安纳波利斯',
  Jacksonville: '杰克逊维尔',
  Joshua_Humphreys: '约书亚·汉弗莱斯',
  United_States: '合众国',
  Farragut: '法拉格特',
  Benson: '本森',
  Kidd: '基德',
  Black: '布莱克',
  Somers: '萨默斯',
  Forrest_Sherman: '福雷斯特·谢尔曼',
  Atlanta: '亚特兰大',
  San_Diego: '圣地亚哥',
  Helena: '海伦娜',
  Salem: '塞勒姆',
  Austin: '奥斯汀',
  Buffalo: '布法罗',
  New_Orleans: '新奥尔良',
  Pensacola: '彭萨科拉',
  Indianapolis: '印第安纳波利斯',
  New_Mexico: '新墨西哥',
  Colorado: '科罗拉多',
  Alabama: '阿拉巴马',
  South_Dakota: '南达科他',
  Arizona: '亚利桑那',
  Texas: '德克萨斯',
  New_York: '纽约',
  Wyoming: '怀俄明',
  Ranger: '突击者',
  Saipan: '塞班',
  Hornet: '大黄蜂',
  'Franklin_D._Roosevelt': '罗斯福',
  Balao: '巴劳鱵',
  Gato: '猫鲨',
  Salmon: '鲑鱼',
  Musashi: '武藏',
  Shikishima: '敷岛',
  Nagato: '长门',
  Amagi: '天城',
  Izumo: '出云',
  Fuso: '扶桑',
  Fusō: '扶桑',
  Bungo: '丰后',
  Kii: '纪伊',
  Zao: '藏王',
  Zaō: '藏王',
  Yoshino: '吉野',
  Azuma: '吾妻',
  Atago: '爱宕',
  Takao: '高雄',
  Mogami: '最上',
  Myoko: '妙高',
  Myōkō: '妙高',
  Furutaka: '古鹰',
  Aoba: '青叶',
  Yodo: '淀',
  Kitakami: '北上',
  Harugumo: '春云',
  Kitakaze: '北风',
  Akizuki: '秋月',
  Kagero: '阳炎',
  Kagerō: '阳炎',
  Yugumo: '夕云',
  Yūgumo: '夕云',
  Fubuki: '吹雪',
  Shiratsuyu: '白露',
  Asashio: '朝潮',
  Minekaze: '峰风',
  Hayate: '疾风',
  Yamagiri: '山雾',
  Hakuryu: '白龙',
  Hakuryū: '白龙',
  Shokaku: '翔鹤',
  Shōkaku: '翔鹤',
  Kaga: '加贺',
  Sekiryu: '赤龙',
  Sekiryū: '赤龙',
  Shinano: '信浓',
  Hindenburg: '兴登堡',
  Schlieffen: '施里芬',
  Preussen: '普鲁士',
  Großer_Kurfürst: '大选帝侯',
  Friedrich_der_Große: '腓特烈大帝',
  Scharnhorst: '沙恩霍斯特',
  Gneisenau: '格奈森瑙',
  Bayern: '巴伐利亚',
  König: '国王',
  Kaiser: '凯撒',
  Mecklenburg: '梅克伦堡',
  Pommern: '波美拉尼亚',
  Rupprecht: '鲁普雷希特亲王',
  Prinz_Rupprecht: '鲁普雷希特亲王',
  Admiral_Hipper: '希佩尔海军上将',
  Admiral_Graf_Spee: '斯佩伯爵海军上将',
  Mainz: '美因茨',
  Roon: '罗恩',
  Ägir: '埃吉尔',
  Siegfried: '齐格弗里德',
  Clausewitz: '克劳塞维茨',
  Elbing: '埃尔宾',
  'Z-52': 'Z-52',
  'Z-46': 'Z-46',
  'Z-23': 'Z-23',
  Manfred_von_Richthofen: '曼弗雷德·冯·里希特霍芬',
  August_von_Parseval: '奥古斯特·冯·帕塞瓦尔',
  Graf_Zeppelin: '齐柏林伯爵',
  Max_Immelmann: '马克斯·殷麦曼',
  'U-2501': 'U-2501',
  'U-190': 'U-190',
  'U-69': 'U-69',
  Conqueror: '征服者',
  Thunderer: '雷神',
  'St._Vincent': '圣文森特',
  Incomparable: '无比',
  Devastation: '毁灭',
  King_George_V: '乔治五世国王',
  Queen_Elizabeth: '伊丽莎白女王',
  Nelson: '纳尔逊',
  Vanguard: '前卫',
  Duke_of_York: '约克公爵',
  Lion: '狮',
  Monarch: '君主',
  Iron_Duke: '铁公爵',
  Minotaur: '米诺陶',
  Goliath: '歌利亚',
  Plymouth: '普利茅斯',
  Belfast: '贝尔法斯特',
  Fiji: '斐济',
  Edinburgh: '爱丁堡',
  Neptune: '海王星',
  Edgar: '埃德加',
  Daring: '果敢',
  Jutland: '日德兰',
  Lightning: '闪电',
  Jervis: '杰维斯',
  Cossack: '哥萨克',
  Audacious: '大胆',
  Implacable: '怨仇',
  Ark_Royal: '皇家方舟',
  Malta: '马耳他',
  Eagle: '鹰',
  Thrasher: '长尾鲨',
  Petropavlovsk: '彼得罗巴甫洛夫斯克',
  Stalingrad: '斯大林格勒',
  Moskva: '莫斯科',
  Alexander_Nevsky: '亚历山大·涅夫斯基',
  Novosibirsk: '新西伯利亚',
  Slava: '光荣',
  Vladivostok: '符拉迪沃斯托克',
  Sovetsky_Soyuz: '苏维埃联盟',
  Sinop: '锡诺普',
  Lenin: '列宁',
  Kirov: '基洛夫',
  Chapayev: '恰巴耶夫',
  Dmitri_Donskoi: '迪米特里·顿斯科伊',
  Khabarovsk: '哈巴罗夫斯克',
  Grozovoi: '雷暴',
  Delny: '果敢(苏)',
  Tashkent: '塔什干',
  Kiev: '基辅',
  Zorky: '敏锐',
  Admiral_Nakhimov: '纳希莫夫海军上将',
  Pobeda: '胜利',
  Chkalov: '契卡洛夫',
  Ushakov: '乌沙科夫海军上将',
  Admiral_Ushakov: '乌沙科夫海军上将',
  République: '共和国',
  Bourgogne: '勃艮第',
  Jean_Bart: '让·巴尔',
  Richelieu: '黎塞留',
  Alsace: '阿尔萨斯',
  Dunkerque: '敦刻尔克',
  Strasbourg: '斯特拉斯堡',
  Patrie: '祖国',
  Henri_IV: '亨利四世',
  Marseille: '马赛',
  Brest: '布雷斯特',
  Cherbourg: '瑟堡',
  Condé: '孔代',
  Kléber: '克莱贝尔',
  Marceau: '玛索',
  Mogador: '莫加多尔',
  Le_Fantasque: '空想',
  Béarn: '贝亚恩',
  Cristoforo_Colombo: '克里斯托弗·哥伦布',
  Venezia: '威尼斯',
  Napoli: '那不勒斯',
  Roma: '罗马',
  Vittorio_Veneto: '维托里奥·维内托',
  Lepanto: '勒班陀',
  Marco_Polo: '马可·波罗',
  Giuseppe_Verdi: '朱塞佩·威尔第',
  Sicilia: '西西里',
  Piemonte: '皮埃蒙特',
  Attilio_Regolo: '阿蒂利奥·雷戈洛',
  Paolo_Emilio: '保罗·埃米利奥',
  Aquila: '天鹰',
  Yueyang: '岳阳',
  Jinan: '济南',
  Sejong: '世宗',
  Harbin: '哈尔滨',
  Chung_Mu: '忠武',
  Hsienyang: '咸阳',
  Gadjah_Mada: '加扎·马达',
  Fushun: '抚顺',
  Anshan: '鞍山',
  Lo_Yang: '洛阳',
  Loyang: '洛阳',
  Huanghe: '黄河',
  Irian: '伊里安',
  Dalian: '大连',
  Lushun: '旅顺',
  Kunming: '昆明',
  Halland: '哈兰',
  Småland: '斯莫兰',
  Ragnar: '拉格纳',
  Gdansk: '格但斯克',
  Gdańsk: '格但斯克',
  Dalarna: '达拉纳',
  Friesland: '弗里斯兰',
  Błyskawica: '闪电(波)',
  Gouden_Leeuw: '金狮',
  Tromp: '特龙普',
  De_Zeven_Provinciën: '七省',
  Johan_de_Witt: '约翰·德·维特',
  Haarlem: '哈勒姆',
  Utrecht: '乌得勒支',
  Castilla: '卡斯蒂利亚',
  Andalucía: '安达卢西亚',
  Cataluña: '加泰罗尼亚',
  San_Martín: '圣马丁',
  Libertad: '自由',
  Los_Andes: '洛斯安第斯',
  Atlântico: '大西洋',
  Brisbane: '布里斯班',
  Cerberus: '刻耳柏洛斯',
  Vampire_II: '吸血鬼 II',
  Haida: '海达人',
  Perth: '珀斯',
};

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface ParsedWowsTile {
  slug: string;
  rawSlug: string;
  nameEn: string;
  zhName: string;
  tier: number;
  shipClassCode: 'B' | 'C' | 'D' | 'A' | 'S';
  acquisition: 'tech' | 'premium' | 'coal' | 'steel' | 'research' | 'supership';
  imageUrl: string;
  pageUrl: string;
  yearHint: number;
  nation: NationSpec;
}

function detectClassFromImageUrl(url: string, fallback: 'B' | 'C' | 'D' | 'A' | 'S'): 'B' | 'C' | 'D' | 'A' | 'S' {
  const m = url.match(/Ship_P[A-Z]{2}([BCDAS])\d+/i);
  if (m) {
    const ch = m[1].toUpperCase();
    if (ch === 'B' || ch === 'C' || ch === 'D' || ch === 'A' || ch === 'S') return ch;
  }
  return fallback;
}

function detectYearFromUrl(url: string, tier: number): number {
  const m = url.match(/_(18\d{2}|19\d{2}|20\d{2})(?:_|\.)/);
  if (m) return Number(m[1]);
  if (tier <= 3) return 1914;
  if (tier <= 5) return 1922;
  if (tier <= 8) return 1941;
  if (tier <= 10) return 1946;
  return 1952;
}

function parseNationPage(html: string, nation: NationSpec): ParsedWowsTile[] {
  const results: ParsedWowsTile[] = [];
  // Track current heading class section (Destroyers / Cruisers / Battleships / Aircraft_Carriers / Submarines)
  const headingRegex = /<h2[^>]*id="(Destroyers|Cruisers|Battleships|Aircraft_Carriers|Submarines)[^"]*"[^>]*>/gi;
  const headingPositions: Array<{ pos: number; cls: 'B' | 'C' | 'D' | 'A' | 'S' }> = [];
  let hm: RegExpExecArray | null;
  while ((hm = headingRegex.exec(html))) {
    const raw = hm[1].toLowerCase();
    const cls: 'B' | 'C' | 'D' | 'A' | 'S' = raw.startsWith('destroyer')
      ? 'D'
      : raw.startsWith('cruiser')
        ? 'C'
        : raw.startsWith('battleship')
          ? 'B'
          : raw.startsWith('aircraft')
            ? 'A'
            : 'S';
    headingPositions.push({ pos: hm.index, cls });
  }

  const classAt = (pos: number): 'B' | 'C' | 'D' | 'A' | 'S' => {
    let cur: 'B' | 'C' | 'D' | 'A' | 'S' = 'B';
    for (const h of headingPositions) {
      if (h.pos <= pos) cur = h.cls;
      else break;
    }
    return cur;
  };

  // Match each <div class="tleft" style="clear:none;"> ... </div> block
  const tileRegex = /<div class="tleft"[^>]*>([\s\S]*?)<\/center><\/div>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tileRegex.exec(html))) {
    const block = tm[1];
    const imgM = block.match(/https:\/\/wows-media-wowswiki-prod\.wgcdn\.co\/[0-9a-f]\/[0-9a-f]{2}\/Ship_[^"'\s<>)]+\.png/i);
    if (!imgM) continue;
    const imageUrl = imgM[0];

    const linkM = block.match(/href="(\/Ship:([^"]+))"/i);
    const pagePath = linkM ? linkM[1] : '';
    const pageTitleRaw = linkM ? decodeURIComponent(linkM[2]) : '';

    // Display name inside <center>...<a href="/Ship:...">NAME</a>
    const centerIdx = block.indexOf('<center>');
    const centerHtml = centerIdx >= 0 ? block.slice(centerIdx) : block;
    const tierM = centerHtml.match(/<b>\s*(★|\*|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\s*<\/b>/i);
    const tier = tierM ? (ROMAN_TO_TIER[tierM[1].toUpperCase()] ?? 5) : 5;

    const nameM = centerHtml.match(/<a href="\/Ship:[^"]+"[^>]*>([^<]+)<\/a>/i);
    const nameEn = decodeHtmlEntities(nameM ? nameM[1] : pageTitleRaw.replace(/_/g, ' '));
    if (!nameEn) continue;

    // Detect acquisition currency icon
    let acquisition: ParsedWowsTile['acquisition'] = 'tech';
    if (tier >= 11) acquisition = 'supership';
    else if (/title="Steel"|Steel\.png/i.test(centerHtml)) acquisition = 'steel';
    else if (/title="Research|Research_Points/i.test(centerHtml)) acquisition = 'research';
    else if (/title="Coal"|Coal\.png/i.test(centerHtml)) acquisition = 'coal';
    else if (/title="Doubloons"|Doubloons\.png|Special_ship|Premium/i.test(centerHtml)) acquisition = 'premium';

    const shipClassCode = detectClassFromImageUrl(imageUrl, classAt(tm.index));
    const lookupKey = pageTitleRaw || nameEn.replace(/\s+/g, '_');
    const zhName = ZH_SHIP_NAMES[lookupKey] || ZH_SHIP_NAMES[nameEn.replace(/\s+/g, '_')] || nameEn;

    const rawSlug = slugify(nameEn);
    if (!rawSlug) continue;

    results.push({
      slug: rawSlug,
      rawSlug,
      nameEn,
      zhName,
      tier,
      shipClassCode,
      acquisition,
      imageUrl,
      pageUrl: `https://wiki.wargaming.net/en${pagePath || `/Ship:${encodeURIComponent(nameEn.replace(/\s+/g, '_'))}`}`,
      yearHint: detectYearFromUrl(imageUrl, tier),
      nation,
    });
  }

  return results;
}

function classMeta(code: 'B' | 'C' | 'D' | 'A' | 'S') {
  switch (code) {
    case 'B':
      return {
        shipType: '战列舰 (BB)',
        silhouette: 'ship_bb_ww2',
        tag: 'wows:bb',
        baseRadar: [84, 86, 62, 34, 62] as const,
        traits: ['wows:trait:repair_party', 'wows:trait:overmatch_ap'],
        consumables: ['伤害控制小组', '维修小组', '侦察机'],
      };
    case 'C':
      return {
        shipType: '巡洋舰 (CA/CL)',
        silhouette: 'ship_ca_ww2',
        tag: 'wows:ca',
        baseRadar: [76, 64, 78, 62, 74] as const,
        traits: ['wows:trait:hydro', 'wows:trait:radar'],
        consumables: ['伤害控制小组', '水底搜索', '防御型对空火力'],
      };
    case 'D':
      return {
        shipType: '驱逐舰 (DD)',
        silhouette: 'ship_dd_ww2',
        tag: 'wows:dd',
        baseRadar: [70, 42, 92, 90, 56] as const,
        traits: ['wows:trait:smoke', 'wows:trait:torp_wall'],
        consumables: ['伤害控制小组', '发烟器', '引擎增压'],
      };
    case 'A':
      return {
        shipType: '航空母舰 (CV)',
        silhouette: 'ship_cv_ww2',
        tag: 'wows:cv',
        baseRadar: [80, 58, 76, 48, 96] as const,
        traits: ['wows:trait:dfaa', 'wows:trait:engine_boost'],
        consumables: ['伤害控制小组', '巡逻战斗机'],
      };
    case 'S':
      return {
        shipType: '潜艇 (SS)',
        silhouette: 'ship_sub_ww2',
        tag: 'wows:ss',
        baseRadar: [72, 36, 74, 96, 42] as const,
        traits: ['wows:trait:hydro', 'wows:trait:torp_wall'],
        consumables: ['伤害控制小组', '潜艇监视设备', '水听器'],
      };
  }
}

function tierToRarity(tier: number, acq: ParsedWowsTile['acquisition']): RarityTier {
  if (tier >= 11) return 4;
  if (tier === 10 && (acq === 'steel' || acq === 'research')) return 4;
  if (tier === 10) return 3;
  if (tier === 9 && acq !== 'tech') return 3;
  if (tier >= 8) return 2;
  if (tier >= 5) return 1;
  return 0;
}

function acqLabel(acq: ParsedWowsTile['acquisition']): string {
  switch (acq) {
    case 'supership':
      return '超级战舰';
    case 'steel':
      return '钢铁战舰';
    case 'research':
      return '研发局战舰';
    case 'coal':
      return '煤炭战舰';
    case 'premium':
      return '金币/特种战舰';
    default:
      return '银币科技树';
  }
}

function buildWowsCard(t: ParsedWowsTile, finalSlug: string): NavalCard {
  const cm = classMeta(t.shipClassCode);
  const tierStr = TIER_ROMAN[t.tier] || String(t.tier);
  const rarity = tierToRarity(t.tier, t.acquisition);
  const h = hashSeed(finalSlug);
  const tierShift = Math.round((t.tier - 6) * 2.6);
  const jitter = (idx: number) => (((h >> (idx * 4)) & 15) - 7);
  const clamp = (v: number) => Math.max(18, Math.min(99, v));

  const radar: [number, number, number, number, number, number] = [
    clamp(cm.baseRadar[0] + tierShift + jitter(0)),
    clamp(cm.baseRadar[1] + tierShift + jitter(1)),
    clamp(cm.baseRadar[2] + Math.round(tierShift * 0.5) + jitter(2)),
    clamp(cm.baseRadar[3] + jitter(3)),
    clamp(cm.baseRadar[4] + tierShift + jitter(4)),
    clamp(38 + t.tier * 5 + (t.acquisition !== 'tech' ? 8 : 0)),
  ];

  const era: NavalEra =
    t.tier >= 11 ? 'blueprint' : t.yearHint <= 1924 ? 'dreadnought' : t.yearHint >= 1950 ? 'cold_war' : 'ww2';

  const traitIds = [...cm.traits];
  if (t.tier >= 11) traitIds.unshift('wows:trait:combat_instructions');
  else if (t.acquisition === 'steel' || t.acquisition === 'research') traitIds.push('wows:trait:mbrb');

  const displayName = `${t.zhName} (WoWS · ${tierStr})`;
  const subtitle = `游戏港口 · ${t.nation.nationLabel}${cm.shipType.split(' ')[0]} · ${acqLabel(t.acquisition)}`;

  return {
    id: `wows:ship:${finalSlug}`,
    moduleId: 'game-wows',
    category: 'ship',
    name: displayName,
    nameEn: `${t.nameEn} (WoWS Tier ${tierStr})`,
    subtitle,
    era,
    faction: t.nation.faction,
    rarity,
    yearStart: t.yearHint,
    yearEnd: null,
    radar,
    traitIds: [...new Set(traitIds)].slice(0, 3),
    synergyTags: [`wows:tier${t.tier}`, cm.tag, t.nation.tag, ...(t.tier >= 11 ? ['wows:supership'] : [])],
    snapshots: [
      {
        year: Math.max(2015, Math.min(2026, 2015 + (h % 11))),
        title: `${tierStr}级${t.nation.nationLabel}港湾出击`,
        quote: `${t.zhName} 作为《战舰世界》${t.nation.nationLabel} ${tierStr} 级${cm.shipType}完成整备，驶入随机海战战区。`,
        weight: 1,
      },
    ],
    summary: `《战舰世界》${t.nation.nationLabel} ${tierStr} 级${acqLabel(t.acquisition)}${cm.shipType}，隶属 ${t.nation.wikiPage} 科技线与港湾图鉴。`,
    media: {
      origin: 'game_render',
      imagePath: `assets/cards/wows/ship/${finalSlug}.webp`,
      silhouetteId: t.tier >= 11 ? 'ship_blueprint' : cm.silhouette,
      accentColor: rarity >= 4 ? '#f43f5e' : '#38bdf8',
      credit: {
        license: 'GAME_FAN_NONCOMMERCIAL',
        author: 'Wargaming.net',
        sourceTitle: `World of Warships Wiki (${t.nameEn})`,
        sourceUrl: t.pageUrl,
      },
    },
    detail: {
      shipType: t.tier >= 11 ? `超级${cm.shipType}` : cm.shipType,
      shipClassName: `${t.nation.nationLabel} ${tierStr} 级 · ${acqLabel(t.acquisition)}`,
      mainArmament: `参见《战舰世界》${tierStr}级配置档案`,
      fate: t.tier >= 11 ? 'blueprint' : 'active',
      gameMeta: {
        tier: t.tier,
        acquisition: t.acquisition,
        consumables: cm.consumables,
      },
    },
  };
}

async function downloadWithRetry(url: string, retries = 3): Promise<Buffer | null> {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA } });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length >= 800) return buf;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
  return null;
}

async function main(): Promise<void> {
  const seedCards = JSON.parse(await fs.readFile(SEED_JSON, 'utf-8')) as NavalCard[];
  const seedSlugs = new Set(seedCards.map((c) => c.id.split(':')[2]));
  const seedNameKeys = new Set(
    seedCards.map((c) => slugify(c.nameEn.replace(/\s*\(WoWS.*?\)\s*/i, ''))),
  );

  await fs.mkdir(RAW_WOWS_DIR, { recursive: true });

  console.log('Fetching all 13 WoWS Wiki nation index pages...');
  const allTiles: ParsedWowsTile[] = [];
  for (const nation of WOWS_NATIONS) {
    const url = `https://wiki.wargaming.net/en/Ship:Ships_of_${encodeURIComponent(nation.wikiPage)}`;
    const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA } });
    if (!res.ok) {
      console.warn(`[warn] ${nation.wikiPage}: HTTP ${res.status}`);
      continue;
    }
    const html = await res.text();
    const tiles = parseNationPage(html, nation);
    console.log(`  [${nation.wikiPage.padEnd(12)}] parsed ${tiles.length} ship tiles`);
    allTiles.push(...tiles);
  }

  // Deduplicate tiles across pages & against seed cards
  const seenSlugs = new Set<string>(seedSlugs);
  const seenPageUrls = new Set<string>();
  const toProcess: Array<{ tile: ParsedWowsTile; finalSlug: string }> = [];

  for (const t of allTiles) {
    if (seenPageUrls.has(t.pageUrl.toLowerCase())) continue;
    if (seedNameKeys.has(t.rawSlug) || seedSlugs.has(t.rawSlug)) {
      seenPageUrls.add(t.pageUrl.toLowerCase());
      continue;
    }
    let finalSlug = t.rawSlug;
    if (seenSlugs.has(finalSlug)) {
      finalSlug = `${t.nation.faction}_${t.rawSlug}`;
    }
    if (seenSlugs.has(finalSlug)) {
      finalSlug = `${finalSlug}_t${t.tier}`;
    }
    if (seenSlugs.has(finalSlug)) continue;
    seenSlugs.add(finalSlug);
    seenPageUrls.add(t.pageUrl.toLowerCase());
    toProcess.push({ tile: t, finalSlug });
  }

  console.log(`\nDownloading transparent PNG renders for ${toProcess.length} new WoWS ships (concurrency=16)...`);
  const catalogCards: NavalCard[] = [];
  let downloaded = 0;
  let reused = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < toProcess.length) {
      const idx = cursor++;
      const { tile, finalSlug } = toProcess[idx];
      const rawPath = path.join(RAW_WOWS_DIR, `${finalSlug}.png`);
      let hasFile = false;
      try {
        const st = await fs.stat(rawPath);
        if (st.size >= 800) {
          hasFile = true;
          reused++;
        }
      } catch {
        // need download
      }
      if (!hasFile) {
        const buf = await downloadWithRetry(tile.imageUrl, 3);
        if (buf) {
          await fs.writeFile(rawPath, buf);
          hasFile = true;
          downloaded++;
        } else {
          failed++;
        }
      }
      if (hasFile) {
        catalogCards.push(buildWowsCard(tile, finalSlug));
      }
      const doneCount = downloaded + reused + failed;
      if (doneCount % 100 === 0) {
        console.log(`  progress: ${doneCount}/${toProcess.length} (dl=${downloaded}, reused=${reused}, fail=${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: 16 }, () => worker()));

  // Sort deterministically by faction, tier desc, name
  catalogCards.sort(
    (a, b) =>
      a.faction.localeCompare(b.faction) ||
      ((b.detail as any).gameMeta?.tier ?? 0) - ((a.detail as any).gameMeta?.tier ?? 0) ||
      a.id.localeCompare(b.id),
  );

  await fs.writeFile(OUT_JSON, `${JSON.stringify(catalogCards, null, 2)}\n`, 'utf-8');
  console.log(
    `\nWoWS full catalog sync complete: seed=${seedCards.length}, catalog=${catalogCards.length}, total=${seedCards.length + catalogCards.length} (dl=${downloaded}, reused=${reused}, fail=${failed})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
