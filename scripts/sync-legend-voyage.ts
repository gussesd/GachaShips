import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  FactionId,
  FigureRole,
  MediaCredit,
  NavalCard,
  NavalEra,
  RadarStats,
  RarityTier,
  ShipFate,
} from '../src/data/types.ts';
import { compressArtworkToCardWebp } from './lib/portrait-webp.ts';

const UA = 'OpenCardNavalArchive/0.4 (https://ship.maashiro.cloud; open-source maritime & naval archive)';
const ROOT = process.cwd();
const OUT_SHIP_JSON = path.join(ROOT, 'content', 'legend-voyage', 'ships', 'myth-ships.json');
const OUT_FIG_JSON = path.join(ROOT, 'content', 'legend-voyage', 'figures', 'pirates-explorers.json');
const OUT_SHIP_IMG_DIR = path.join(ROOT, 'public', 'assets', 'cards', 'legend', 'ship');
const OUT_FIG_IMG_DIR = path.join(ROOT, 'public', 'assets', 'cards', 'legend', 'figure');

const CONCURRENCY = 2;
const INITIAL_GAP_MS = 680;
const TARGET_PIRATES = 85;
const TARGET_EXPLORERS = 100;
const TARGET_MYTH_SHIPS = 72;

const BAD_FILE_REGEX =
  /\.(?:svg|pdf|tif|tiff|gif|djvu|ogv|webm|ogg|mp3|wav|flac|mid|xcf|stl|glb)$|(?:^|[_ -])(flag[_ ]of|coat[_ ]of[_ ]arms|map[_ ]of|locator|location[_ ]map|emblem|insignia|crest|seal[_ ]of|badge|patch|roundel|signature|autograph|grave|tomb|headstone|plaque|memorial[_ ]plaque|diagram|schema|commons-logo|wiki[_ -]?logo|icon|symbol|banner|stamp[_ ]of|postage[_ ]stamp|disambig|question[_ ]book)/i;

const NON_MARITIME_SHIP_REGEX =
  /\b(space|starship|spaceship|spacecraft|airship|zeppelin|blimp|star trek|star wars|enterprise \(nx|enterprise \(ncc|battlestar|millennium falcon|serenity|nostromo|yamato \(space|aircraft|hovercraft|train|railway|video game|episode|album|band|song|novel|film|television|series|list of|category:|disambiguation)\b/i;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

class AdaptivePacer {
  private nextAllowedAt = 0;
  private gapMs: number;
  private okStreak = 0;

  constructor(initialGapMs = INITIAL_GAP_MS) {
    this.gapMs = initialGapMs;
  }

  async waitTurn(): Promise<void> {
    const now = Date.now();
    const waitUntil = Math.max(now, this.nextAllowedAt);
    this.nextAllowedAt = waitUntil + this.gapMs;
    const delay = waitUntil - now;
    if (delay > 0) await sleep(delay);
  }

  onSuccess(): void {
    this.okStreak += 1;
    if (this.okStreak >= 24 && this.gapMs > 480) {
      this.gapMs = Math.max(480, Math.round(this.gapMs * 0.92));
      this.okStreak = 0;
    }
  }

  onRateLimited(retryAfterSec: number): void {
    this.okStreak = 0;
    this.gapMs = Math.min(2200, Math.round(this.gapMs * 1.4) + 150);
    const pauseMs = Math.max(4000, (retryAfterSec + 2) * 1000);
    this.nextAllowedAt = Math.max(this.nextAllowedAt, Date.now() + pauseMs);
  }
}

const pacer = new AdaptivePacer(INITIAL_GAP_MS);

async function fetchJson<T>(url: string, retries = 4): Promise<T | null> {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(20000),
      });
      if (res.status === 429 || res.status === 503) {
        const ra = Number(res.headers.get('retry-after')) || 4 * (attempt + 1);
        await sleep(Math.min(18000, ra * 1000));
        continue;
      }
      if (!res.ok) {
        await sleep(900 * (attempt + 1));
        continue;
      }
      return (await res.json()) as T;
    } catch {
      await sleep(1000 * (attempt + 1));
    }
  }
  return null;
}

function commonsThumbUrl(fileName: string, width = 500): string {
  const clean = fileName.replace(/^File:/i, '').trim().replace(/ /g, '_');
  const md5 = crypto.createHash('md5').update(clean).digest('hex');
  const enc = encodeURIComponent(clean).replace(/%2F/g, '/');
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${md5[0]}/${md5.slice(0, 2)}/${enc}/${width}px-${enc}`;
}

function commonsOrigUrl(fileName: string): string {
  const clean = fileName.replace(/^File:/i, '').trim().replace(/ /g, '_');
  const md5 = crypto.createHash('md5').update(clean).digest('hex');
  const enc = encodeURIComponent(clean).replace(/%2F/g, '/');
  return `https://upload.wikimedia.org/wikipedia/commons/${md5[0]}/${md5.slice(0, 2)}/${enc}`;
}

async function fetchImageBuffer(url: string, fallbackUrl?: string): Promise<Buffer | null> {
  const urls = fallbackUrl && fallbackUrl !== url ? [url, fallbackUrl] : [url];
  for (const target of urls) {
    for (let attempt = 0; attempt < 4; attempt++) {
      await pacer.waitTurn();
      try {
        const res = await fetch(target, {
          headers: { 'User-Agent': UA, Accept: 'image/*,*/*;q=0.8' },
          signal: AbortSignal.timeout(22000),
        });
        if (res.status === 429 || res.status === 503) {
          const ra = Number(res.headers.get('retry-after')) || 6;
          pacer.onRateLimited(ra);
          continue;
        }
        if (res.status === 404 || res.status === 403) {
          break; // try fallback URL
        }
        if (!res.ok) {
          await sleep(1000 * (attempt + 1));
          continue;
        }
        const ct = res.headers.get('content-type') || '';
        if (!ct.startsWith('image/')) break;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1024) break;
        pacer.onSuccess();
        return buf;
      } catch {
        await sleep(1000 * (attempt + 1));
      }
    }
  }
  return null;
}

function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 46);
}

function hasCjk(s: string): boolean {
  return /[\u4e00-\u9fff]/.test(s);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function cleanWikiText(s: string, maxLen = 135): string {
  const clean = s
    .replace(/\([^()]*\)/g, (m) => (m.length > 36 ? '' : m))
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastStop = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('. '));
  if (lastStop > maxLen * 0.55) return cut.slice(0, lastStop + 1);
  return `${cut.trim()}…`;
}

// ---------- Curated Mythological, Literary, Ghost & Legendary Ships ----------

interface MythShipSeed {
  title: string;
  zh: string;
  sub: 'myth' | 'ghost' | 'literary';
  era: NavalEra;
  faction: FactionId;
  shipType: string;
  year: number;
  fate: ShipFate;
  boost: number;
  quote: string;
}

const MYTH_SHIP_SEEDS: MythShipSeed[] = [
  // Mythological & Epic
  { title: "Noah's Ark", zh: '诺亚方舟', sub: 'myth', era: 'ancient', faction: 'med_ancient', shipType: '创世神话巨舟', year: -2300, fate: 'lost', boost: 45, quote: '大洪水吞没大地之际，承载世间生灵火种的终极神启方舟。' },
  { title: 'Argo', zh: '阿尔戈号', sub: 'myth', era: 'ancient', faction: 'med_ancient', shipType: '希腊神话五十桨战船', year: -1250, fate: 'lost', boost: 38, quote: '伊阿宋率领半神英雄远征科尔基斯夺取金羊毛的传奇神舟。' },
  { title: 'Naglfar', zh: '纳吉尔法号', sub: 'myth', era: 'ancient', faction: 'nordic', shipType: '北欧末日冥船', year: -500, fate: 'lost', boost: 30, quote: '诸神黄昏降临时，载着洛基与霜巨人驶向战场维格里德的亡灵巨舰。' },
  { title: 'Skíðblaðnir', zh: '斯基德普拉特尼号', sub: 'myth', era: 'ancient', faction: 'nordic', shipType: '北欧神匠折叠神船', year: -500, fate: 'lost', boost: 26, quote: '侏儒神匠为丰饶之神弗雷锻造，出航必遇顺风、收拢可纳衣袋。' },
  { title: 'Hringhorni', zh: '灵霍尼号', sub: 'myth', era: 'ancient', faction: 'nordic', shipType: '北欧诸神巨型长船', year: -500, fate: 'sunk', boost: 20, quote: '光明之神巴德尔的葬礼之舟，北欧神话中最宏伟的维京长船。' },
  { title: 'Solar barque', zh: '太阳神拉之舟', sub: 'myth', era: 'ancient', faction: 'med_ancient', shipType: '古埃及神话太阳船', year: -2500, fate: 'lost', boost: 28, quote: '白昼渡穹苍、黑夜破冥河，承载古埃及太阳神拉永世轮回的圣舟。' },
  { title: 'Khufu ship', zh: '胡夫太阳船', sub: 'myth', era: 'ancient', faction: 'med_ancient', shipType: '古埃及王室雪松木圣船', year: -2500, fate: 'museum', boost: 24, quote: '封存于吉萨大金字塔旁的四千五百年古舟，送法老飞渡冥海。' },
  { title: 'Ship of Theseus', zh: '忒修斯之船', sub: 'myth', era: 'ancient', faction: 'med_ancient', shipType: '希腊英雄哲思圣船', year: -1200, fate: 'lost', boost: 35, quote: '当每一块木板都被逐一替换，它是否仍是雅典英雄凯旋时的那艘船？' },
  { title: 'Takarabune', zh: '七福神宝船', sub: 'myth', era: 'ancient', faction: 'jp', shipType: '东亚民俗祈福宝船', year: 1400, fate: 'lost', boost: 20, quote: '满载珊瑚黄金与七福神，在新年初梦中驶入人间的东瀛祥瑞宝船。' },
  { title: 'Caleuche', zh: '卡莱乌切号', sub: 'ghost', era: 'sail', faction: 'pan_america', shipType: '智利奇洛埃幽灵帆船', year: 1750, fate: 'lost', boost: 22, quote: '通体绽放幽蓝冷光、隐入浓雾与波涛之下的南美海域神秘魅影。' },
  { title: 'Ship of fools', zh: '愚人船', sub: 'literary', era: 'sail', faction: 'de', shipType: '文艺复兴寓言之舟', year: 1494, fate: 'lost', boost: 22, quote: '满载众生百态却没有舵手的讽刺寓言巨船，映照大航海前夜的人世浮沉。' },
  { title: 'Prydwen', zh: '普里德温号', sub: 'myth', era: 'ancient', faction: 'uk', shipType: '亚瑟王传奇战船', year: 550, fate: 'lost', boost: 18, quote: '亚瑟王率领圆桌骑士驶向凯尔特冥界安温夺取圣釜的传奇旗舰。' },

  // Ghost Ships & Unsolved Sea Mysteries
  { title: 'Flying Dutchman', zh: '飞翔的荷兰人号', sub: 'ghost', era: 'sail', faction: 'nl', shipType: '诅咒幽灵大帆船', year: 1641, fate: 'lost', boost: 45, quote: '受诅咒永世漂泊于好望角狂涛之间的幽灵巨舰，见者无不胆寒。' },
  { title: 'Mary Celeste', zh: '玛丽·西莱斯特号', sub: 'ghost', era: 'ironclad', faction: 'us', shipType: '双桅横帆幽灵商船', year: 1872, fate: 'lost', boost: 34, quote: '大西洋上风帆完好、餐桌未凉却空无一人的百年航海第一悬案。' },
  { title: 'Octavius (ship)', zh: '屋大维号幽灵船', sub: 'ghost', era: 'sail', faction: 'uk', shipType: '北极冰封幽灵帆船', year: 1762, fate: 'lost', boost: 22, quote: '传说全体船员冰冻于舱内，独自随冰流穿越西北航道十三载的寒霜鬼船。' },
  { title: 'SS Baychimo', zh: '贝奇莫号幽灵轮', sub: 'ghost', era: 'ww2', faction: 'uk', shipType: '北极钢壳蒸汽幽灵船', year: 1931, fate: 'lost', boost: 26, quote: '弃船后仍在阿拉斯加冰海无人漂泊三十八年、屡现屡隐的近代传奇鬼船。' },
  { title: 'Ourang Medan', zh: '棉兰号幽灵货轮', sub: 'ghost', era: 'cold_war', faction: 'nl', shipType: '马六甲悬疑货船', year: 1947, fate: 'sunk', boost: 24, quote: '发出最后一道“我死了”摩斯求救电码后，在马六甲海峡诡异爆炸沉没。' },
  { title: 'Carroll A. Deering', zh: '卡罗尔·A·迪林号', sub: 'ghost', era: 'dreadnought', faction: 'us', shipType: '五桅纵帆幽灵船', year: 1921, fate: 'lost', boost: 20, quote: '搁浅于“大西洋墓地”哈特拉斯角，全船人迹杳然、仅剩航海日志失窃。' },
  { title: 'SS Valencia', zh: '瓦伦西亚号', sub: 'ghost', era: 'ironclad', faction: 'us', shipType: '蒸汽客轮幽灵传说', year: 1906, fate: 'sunk', boost: 16, quote: '沉没于温哥华岛“太平洋墓场”后，救生艇与雾中船影流传数十年的海难传说。' },
  { title: 'MV Joyita', zh: '乔伊塔号', sub: 'ghost', era: 'cold_war', faction: 'us', shipType: '南太平洋失踪商船', year: 1955, fate: 'lost', boost: 18, quote: '被称为“南太平洋的玛丽·西莱斯特号”，25名乘员在无风浪海域离奇消失。' },
  { title: 'Lady Lovibond', zh: '洛维邦德夫人号', sub: 'ghost', era: 'sail', faction: 'uk', shipType: '古德温沙洲幽灵帆船', year: 1748, fate: 'sunk', boost: 16, quote: '据传每隔五十年便在英吉利海峡古德温沙洲雾海重现的婚礼悲剧幽灵船。' },
  { title: 'HMS Terror (1813)', zh: '恐怖号极地探险船', sub: 'ghost', era: 'sail', faction: 'uk', shipType: '北极冰海臼炮探险船', year: 1845, fate: 'sunk', boost: 26, quote: '随富兰克林北极远征队冰封于西北航道，沉睡168年后方在海底重见天日。' },
  { title: 'HMS Erebus (1826)', zh: '幽冥号极地探险船', sub: 'ghost', era: 'sail', faction: 'uk', shipType: '南极北极双极探险旗舰', year: 1845, fate: 'sunk', boost: 26, quote: '以希腊冥界黑暗之神命名，先后征服罗斯冰架又陨落于北极永冻冰原。' },

  // Classic Literary & Iconic Legendary Sea Vessels
  { title: 'Nautilus (fictional submarine)', zh: '鹦鹉螺号潜艇', sub: 'literary', era: 'ironclad', faction: 'fr', shipType: '凡尔纳科幻电动潜艇', year: 1870, fate: 'lost', boost: 44, quote: '尼摩船长驾驭它纵横海底两万里，“在流动的海洋中自由流动”。' },
  { title: 'Pequod (Moby-Dick)', zh: '佩科德号捕鲸船', sub: 'literary', era: 'sail', faction: 'us', shipType: '文学传奇捕鲸帆船', year: 1851, fate: 'sunk', boost: 34, quote: '亚哈船长倾尽执念追猎白色巨鲸莫比·迪克，最终化作漩涡中的宿命丰碑。' },
  { title: 'Hispaniola (ship)', zh: '伊斯帕尼奥拉号', sub: 'literary', era: 'sail', faction: 'uk', shipType: '金银岛传奇纵帆船', year: 1883, fate: 'lost', boost: 28, quote: '载着少年吉姆与独腿约翰·西尔弗驶向宝岛，奠定现代海盗冒险叙事范式。' },
  { title: 'Black Pearl', zh: '黑珍珠号', sub: 'literary', era: 'sail', faction: 'intl', shipType: '加勒比传奇黑帆战舰', year: 1720, fate: 'active', boost: 36, quote: '漆黑船身与黑帆掠过加勒比海面，号称七海之上无可匹敌的疾速海盗旗舰。' },
  { title: "Queen Anne's Revenge", zh: '安妮女王复仇号', sub: 'literary', era: 'sail', faction: 'uk', shipType: '黑胡子海盗旗舰', year: 1717, fate: 'sunk', boost: 34, quote: '传奇海盗“黑胡子”爱德华·蒂奇的四十四炮巨舰，令大西洋商船闻风丧胆。' },
  { title: 'Whydah Gally', zh: '维达号海盗旗舰', sub: 'literary', era: 'sail', faction: 'uk', shipType: '黑山姆海盗旗舰', year: 1717, fate: 'sunk', boost: 22, quote: '“海盗王子”黑山姆·贝拉米的黄金战舰，迄今唯一经考古实证沉船的海盗旗舰。' },
  { title: 'Golden Hind', zh: '金鹿号', sub: 'literary', era: 'sail', faction: 'uk', shipType: '德雷克环球私掠盖伦船', year: 1577, fate: 'scrapped', boost: 30, quote: '弗朗西斯·德雷克驾它劫掠西班牙秘鲁宝船并完成英国首次环球航行。' },
  { title: 'Santa María (ship)', zh: '圣玛丽亚号', sub: 'literary', era: 'sail', faction: 'es', shipType: '哥伦布大航海旗舰', year: 1492, fate: 'sunk', boost: 36, quote: '1492年哥伦布首航美洲时的旗舰克拉克帆船，彻底连接了旧大陆与新世界。' },
  { title: 'Victoria (ship)', zh: '维多利亚号', sub: 'literary', era: 'sail', faction: 'es', shipType: '人类首艘环球帆船', year: 1519, fate: 'lost', boost: 34, quote: '麦哲伦船队五船出征唯一生还者，以18名幸存水手实证地球为浑圆之球。' },
  { title: 'Mayflower', zh: '五月花号', sub: 'literary', era: 'sail', faction: 'uk', shipType: '大西洋远航传奇帆船', year: 1620, fate: 'scrapped', boost: 32, quote: '满载百余名清教徒横渡冬季北大西洋，成为北美拓荒史最具象征意义的木帆船。' },
  { title: 'HMS Bounty', zh: '邦蒂号', sub: 'literary', era: 'sail', faction: 'uk', shipType: '南太平洋叛变传奇帆船', year: 1789, fate: 'sunk', boost: 28, quote: '一场震撼英国海军的海上兵变，让叛变水手的后裔在皮特凯恩孤岛延续至今。' },
  { title: 'Endurance (1912 ship)', zh: '坚忍号', sub: 'literary', era: 'dreadnought', faction: 'uk', shipType: '南极传奇三桅探险帆船', year: 1914, fate: 'sunk', boost: 30, quote: '在威德尔海遭浮冰碾碎后，沙克尔顿率全员28人创造零伤亡生还的极地奇迹。' },
  { title: 'Fram (ship)', zh: '前进号', sub: 'literary', era: 'ironclad', faction: 'nordic', shipType: '南北双极圆底冰海探险船', year: 1892, fate: 'museum', boost: 30, quote: '南森、斯韦德鲁普与阿蒙森三代极地传奇座驾，人类驶向南北两极最远的木船。' },
  { title: 'HMS Beagle', zh: '小猎犬号', sub: 'literary', era: 'sail', faction: 'uk', shipType: '达尔文环球科考双桅舰', year: 1831, fate: 'scrapped', boost: 32, quote: '伴随年轻的达尔文环游世界五年，在加拉帕戈斯群岛孕育出《物种起源》。' },
  { title: 'HMS Endeavour', zh: '奋进号', sub: 'literary', era: 'sail', faction: 'uk', shipType: '库克船长太平洋探险船', year: 1768, fate: 'sunk', boost: 30, quote: '詹姆斯·库克首航太平洋座驾，改绘澳大利亚东岸与新西兰全境海图。' },
  { title: 'Kon-Tiki expedition', zh: '康提基号木筏', sub: 'literary', era: 'cold_war', faction: 'nordic', shipType: '巴尔沙木远洋实验筏', year: 1947, fate: 'museum', boost: 26, quote: '海尔达尔仅凭原始木筏横渡八千公里太平洋，点燃20世纪人类海洋冒险豪情。' },
  { title: 'Chinese treasure ship', zh: '郑和宝船', sub: 'literary', era: 'ancient', faction: 'cn', shipType: '大明七下西洋九桅宝船', year: 1405, fate: 'lost', boost: 36, quote: '“云帆高张，昼夜星驰”，郑和船队纵横印度洋的东方大航海传奇象征。' },
  { title: 'HMS Surprise (replica ship)', zh: '惊奇号巡防舰', sub: 'literary', era: 'sail', faction: 'uk', shipType: '奥布里-马图林文学名舰', year: 1805, fate: 'museum', boost: 26, quote: '帕特里克·奥布莱恩笔下“幸运杰克”的爱舰，也是电影《怒海争锋》实拍原型舰。' },
  { title: 'HMS Thunder Child', zh: '雷童号鱼雷撞角舰', sub: 'literary', era: 'ironclad', faction: 'uk', shipType: '科幻经典悲壮铁甲舰', year: 1898, fate: 'sunk', boost: 22, quote: '威尔斯《世界大战》中孤身冲锋掩护难民撤离、以命搏杀火星三脚战机的铁血战舰。' },
  { title: 'Niña', zh: '尼尼亚号', sub: 'literary', era: 'sail', faction: 'es', shipType: '哥伦布探险轻帆船', year: 1492, fate: 'lost', boost: 22, quote: '哥伦布最钟爱的卡拉维尔轻帆船，在旗舰失事后载着船长凯旋归报新大陆。' },
  { title: 'Pinta (ship)', zh: '平塔号', sub: 'literary', era: 'sail', faction: 'es', shipType: '哥伦布首望美洲快帆船', year: 1492, fate: 'lost', boost: 20, quote: '1492年10月12日凌晨，船上瞭望手率先高呼“陆地！”，开启美洲新纪元。' },
  { title: 'São Gabriel (ship)', zh: '圣加百列号', sub: 'literary', era: 'sail', faction: 'es', shipType: '达·伽马印度航路旗舰', year: 1497, fate: 'lost', boost: 20, quote: '瓦斯科·达·伽马绕过好望角、首次打通欧亚海上航线的葡萄牙传奇旗舰。' },
  { title: 'Adventure Galley', zh: '冒险桨帆船', sub: 'literary', era: 'sail', faction: 'uk', shipType: '基德船长传奇私掠战船', year: 1696, fate: 'sunk', boost: 18, quote: '威廉·基德船长满载东方珍宝的传奇私掠旗舰，引出流传百年的藏宝图传说。' },
];

// ---------- Curated Pirates & Great Maritime Explorers (Resolved by exact enwiki Title — ZERO guessed QIDs!) ----------

const SHIP_BLOCKLIST = new Set([
  'Ghost ship',
  'Pirate ship',
  'Flying Ship',
  'Ship of Fools (painting)',
  'Ship of Fools',
]);

const SHIP_ZH_FALLBACK: Record<string, string> = {
  'MV Alta': '阿尔塔号幽灵货轮',
  'SS Alkimos': '阿尔基莫斯号幽灵船',
  'Teignmouth Electron': '廷茅斯电子号',
  'Ryou-Un Maru': '渔运丸幽灵渔船',
  'Ghost ship of New Haven': '纽黑文幽灵船',
  Marlborough: '马尔伯勒号幽灵帆船',
  'Mendam Berahi': '满剌加王室宝船',
  Resolven: '雷索尔文号幽灵船',
  'Vital Spark': '生命火花号蒸汽船',
  'La barca de Aqueronte': '阿刻戎冥河渡舟',
  'Arctic Metagaz': '北极幽灵运输轮',
  Shahrat: '沙赫拉特神舟',
};

const CURATED_PIRATE_SEEDS: Array<{ title: string; zh: string; boost: number }> = [
  { title: 'Blackbeard', zh: '爱德华·蒂奇（黑胡子）', boost: 42 },
  { title: 'Zheng Yi Sao', zh: '郑一嫂（石阳）', boost: 36 },
  { title: 'Francis Drake', zh: '弗朗西斯·德雷克', boost: 44 },
  { title: 'Henry Morgan', zh: '亨利·摩根', boost: 34 },
  { title: 'William Kidd', zh: '威廉·基德（基德船长）', boost: 34 },
  { title: 'Anne Bonny', zh: '安妮·伯妮', boost: 32 },
  { title: 'Mary Read', zh: '玛丽·里德', boost: 30 },
  { title: 'Bartholomew Roberts', zh: '巴塞洛缪·罗伯茨（黑色准男爵）', boost: 34 },
  { title: 'Hayreddin Barbarossa', zh: '海雷丁·巴巴罗萨', boost: 38 },
  { title: 'Calico Jack', zh: '约翰·拉克姆（棉布杰克）', boost: 26 },
  { title: 'Samuel Bellamy', zh: '塞缪尔·贝拉米（黑山姆）', boost: 26 },
  { title: 'Stede Bonnet', zh: '斯蒂德·邦尼特（绅士海盗）', boost: 24 },
  { title: 'Charles Vane', zh: '查尔斯·范恩', boost: 24 },
  { title: 'Henry Every', zh: '亨利·埃夫里（海盗之王）', boost: 26 },
  { title: 'Edward Low', zh: '爱德华·罗', boost: 22 },
  { title: 'Benjamin Hornigold', zh: '本杰明·霍尼戈尔德', boost: 22 },
  { title: "François l'Olonnais", zh: '弗朗索瓦·罗洛内', boost: 20 },
  { title: "Grace O'Malley", zh: '格蕾丝·奥马利（海盗女王）', boost: 26 },
  { title: 'Cheung Po Tsai', zh: '张保仔', boost: 26 },
  { title: 'Wang Zhi (pirate)', zh: '汪直（五峰船主）', boost: 24 },
  { title: 'Klaus Störtebeker', zh: '克劳斯·施托特贝克', boost: 22 },
  { title: 'Robert Surcouf', zh: '罗伯特·絮库夫（私掠之王）', boost: 24 },
  { title: 'Jean Bart', zh: '让·巴尔', boost: 24 },
  { title: 'Jean Lafitte', zh: '让·拉菲特', boost: 24 },
  { title: 'Dragut', zh: '图尔古特雷斯（德拉古特）', boost: 24 },
  { title: 'Oruç Reis', zh: '奥鲁奇雷斯', boost: 22 },
  { title: 'Piet Pieterszoon Hein', zh: '彼得·海因', boost: 22 },
  { title: 'Walter Raleigh', zh: '沃尔特·雷利', boost: 26 },
  { title: 'John Hawkins (naval commander)', zh: '约翰·霍金斯', boost: 24 },
  { title: 'Koxinga', zh: '郑成功', boost: 34 },
  { title: 'Zheng Zhilong', zh: '郑芝龙', boost: 24 },
];

const CURATED_EXPLORER_SEEDS: Array<{ title: string; zh: string; boost: number }> = [
  { title: 'Christopher Columbus', zh: '克里斯托弗·哥伦布', boost: 50 },
  { title: 'Ferdinand Magellan', zh: '斐迪南·麦哲伦', boost: 48 },
  { title: 'Zheng He', zh: '郑和', boost: 48 },
  { title: 'Vasco da Gama', zh: '瓦斯科·达·伽马', boost: 44 },
  { title: 'James Cook', zh: '詹姆斯·库克（库克船长）', boost: 44 },
  { title: 'Roald Amundsen', zh: '罗阿尔·阿蒙森', boost: 40 },
  { title: 'Amerigo Vespucci', zh: '亚美利哥·韦斯普奇', boost: 36 },
  { title: 'Bartolomeu Dias', zh: '巴尔托洛梅乌·迪亚士', boost: 34 },
  { title: 'Ernest Shackleton', zh: '欧内斯特·沙克尔顿', boost: 36 },
  { title: 'Robert Falcon Scott', zh: '罗伯特·法尔肯·斯科特', boost: 34 },
  { title: 'Fridtjof Nansen', zh: '弗里德约夫·南森', boost: 34 },
  { title: 'Leif Erikson', zh: '莱夫·埃里克松', boost: 36 },
  { title: 'Erik the Red', zh: '红胡子埃里克', boost: 28 },
  { title: 'Juan Sebastián Elcano', zh: '胡安·塞巴斯蒂安·埃尔卡诺', boost: 32 },
  { title: 'Henry Hudson', zh: '亨利·哈德逊', boost: 30 },
  { title: 'Abel Tasman', zh: '阿贝尔·塔斯曼', boost: 30 },
  { title: 'Vitus Bering', zh: '维图斯·白令', boost: 30 },
  { title: 'John Cabot', zh: '约翰·卡博特', boost: 28 },
  { title: 'Jacques Cartier', zh: '雅克·卡蒂埃', boost: 28 },
  { title: 'Samuel de Champlain', zh: '萨缪尔·德·尚普兰', boost: 26 },
  { title: 'Pedro Álvares Cabral', zh: '佩德罗·阿尔瓦雷斯·卡布拉尔', boost: 28 },
  { title: 'John Franklin', zh: '约翰·富兰克林', boost: 28 },
  { title: 'George Vancouver', zh: '乔治·温哥华', boost: 24 },
  { title: 'Louis Antoine de Bougainville', zh: '路易·安托万·德·布干维尔', boost: 24 },
  { title: 'Jean-François de Galaup, comte de Lapérouse', zh: '拉佩鲁兹伯爵', boost: 22 },
  { title: 'Willem Barentsz', zh: '威廉·巴伦支', boost: 26 },
  { title: 'Thor Heyerdahl', zh: '托尔·海尔达尔', boost: 28 },
  { title: 'Jacques Cousteau', zh: '雅克-伊夫·库斯托', boost: 30 },
  { title: 'Matthew Flinders', zh: '马修·弗林德斯', boost: 24 },
  { title: 'William Bligh', zh: '威廉·布莱', boost: 24 },
  { title: 'Fabian Gottlieb von Bellingshausen', zh: '法比安·冯·别林斯高晋', boost: 24 },
  { title: 'Adam Johann von Krusenstern', zh: '伊万·克鲁森施滕', boost: 22 },
  { title: 'James Clark Ross', zh: '詹姆斯·克拉克·罗斯', boost: 24 },
  { title: 'Vasco Núñez de Balboa', zh: '瓦斯科·努涅斯·德·巴尔博亚', boost: 26 },
  { title: 'Giovanni da Verrazzano', zh: '乔瓦尼·达·韦拉扎诺', boost: 22 },
  { title: 'Pytheas', zh: '毕提亚斯', boost: 22 },
  { title: 'Hanno the Navigator', zh: '航海家汉诺', boost: 22 },
  { title: 'Ibn Battuta', zh: '伊本·白图泰', boost: 30 },
  { title: 'Prince Henry the Navigator', zh: '航海家恩里克王子', boost: 34 },
];

const FIGURE_BLOCKLIST_EN = new Set([
  'Arthur C. Clarke',
  'Ferdinand Stoliczka',
  'Frederick Catherwood',
  'Gebhard of Constance',
]);

const FIGURE_ZH_OVERRIDE: Record<string, string> = {
  'Gennady Nevelskoy': '根纳季·涅韦尔斯科伊',
};

const COUNTRY_QID_TO_FACTION: Record<string, FactionId> = {
  Q145: 'uk', Q174193: 'uk', Q161885: 'uk', Q179876: 'uk', Q230791: 'uk', Q16: 'uk', Q408: 'uk', Q664: 'uk', Q27: 'uk',
  Q30: 'us',
  Q17: 'jp',
  Q183: 'de', Q43287: 'de', Q12548: 'de', Q38872: 'de',
  Q148: 'cn', Q9903: 'cn', Q8733: 'cn', Q29520: 'cn',
  Q159: 'ru', Q34266: 'ru', Q15180: 'ru',
  Q142: 'fr', Q70972: 'fr', Q71084: 'fr',
  Q38: 'it', Q172579: 'it', Q4948: 'it', Q174306: 'it',
  Q29: 'es', Q80702: 'es', Q45: 'es', Q45670: 'es',
  Q55: 'nl', Q170072: 'nl', Q29999: 'nl',
  Q884: 'kr', Q28179: 'kr',
  Q20: 'nordic', Q34: 'nordic', Q35: 'nordic', Q189: 'nordic', Q33: 'nordic',
  Q41: 'med_ancient', Q43: 'med_ancient', Q12560: 'med_ancient', Q79: 'med_ancient', Q11768: 'med_ancient', Q1747689: 'med_ancient',
  Q155: 'pan_america', Q96: 'pan_america', Q414: 'pan_america', Q298: 'pan_america', Q419: 'pan_america',
};

function inferEraFromYear(year: number): NavalEra {
  if (year < 1451) return 'ancient';
  if (year <= 1850) return 'sail';
  if (year <= 1905) return 'ironclad';
  if (year <= 1922) return 'dreadnought';
  if (year <= 1945) return 'ww2';
  if (year <= 1991) return 'cold_war';
  return 'modern';
}

function assignTieredRarities<T extends { score: number }>(items: T[]): Map<T, RarityTier> {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const n = sorted.length;
  const urCut = Math.max(2, Math.round(n * 0.03));
  const ssrCut = urCut + Math.max(4, Math.round(n * 0.1));
  const srCut = ssrCut + Math.round(n * 0.27);
  const rCut = srCut + Math.round(n * 0.34);
  const out = new Map<T, RarityTier>();
  sorted.forEach((item, idx) => {
    let r: RarityTier = 0;
    if (idx < urCut) r = 4;
    else if (idx < ssrCut) r = 3;
    else if (idx < srCut) r = 2;
    else if (idx < rCut) r = 1;
    out.set(item, r);
  });
  return out;
}

// ---------- Batch Wikidata / Wikipedia Helpers ----------

interface WdEntitySummary {
  qid: string;
  zhLabel: string;
  enLabel: string;
  zhDesc: string;
  enDesc: string;
  sitelinks: number;
  p18?: string;
  countryQids: string[];
  occupationQids: string[];
  birthYear?: number;
  deathYear?: number;
  zhWikiTitle?: string;
  enWikiTitle?: string;
}

function parseWdYear(claim: unknown): number | undefined {
  try {
    const val = (claim as Array<{ mainsnak?: { datavalue?: { value?: { time?: string } } } }>)[0]
      ?.mainsnak?.datavalue?.value?.time;
    if (!val) return undefined;
    const m = /^([+-]\d+)-/.exec(val);
    return m ? Number(m[1]) : undefined;
  } catch {
    return undefined;
  }
}

function parseWdString(claim: unknown): string | undefined {
  try {
    return (claim as Array<{ mainsnak?: { datavalue?: { value?: string } } }>)[0]
      ?.mainsnak?.datavalue?.value;
  } catch {
    return undefined;
  }
}

function parseWdItemIds(claim: unknown): string[] {
  if (!Array.isArray(claim)) return [];
  const ids: string[] = [];
  for (const c of claim) {
    const id = (c as { mainsnak?: { datavalue?: { value?: { id?: string } } } })
      ?.mainsnak?.datavalue?.value?.id;
    if (id) ids.push(id);
  }
  return ids;
}

async function fetchWdEntities(qids: string[]): Promise<Map<string, WdEntitySummary>> {
  const out = new Map<string, WdEntitySummary>();
  const uniq = Array.from(new Set(qids.filter((q) => /^Q\d+$/.test(q))));
  for (let i = 0; i < uniq.length; i += 45) {
    const batch = uniq.slice(i, i + 45);
    const url =
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch.join('|')}` +
      `&props=labels|descriptions|claims|sitelinks&languages=zh-hans|zh-cn|zh|en&format=json`;
    const data = await fetchJson<{
      entities?: Record<
        string,
        {
          id: string;
          labels?: Record<string, { value: string }>;
          descriptions?: Record<string, { value: string }>;
          claims?: Record<string, unknown>;
          sitelinks?: Record<string, { title: string }>;
        }
      >;
    }>(url);
    if (!data?.entities) continue;
    for (const ent of Object.values(data.entities)) {
      if (!ent?.id) continue;
      const zhLabel =
        ent.labels?.['zh-hans']?.value ||
        ent.labels?.['zh-cn']?.value ||
        ent.labels?.zh?.value ||
        '';
      const enLabel = ent.labels?.en?.value || zhLabel || ent.id;
      const zhDesc =
        ent.descriptions?.['zh-hans']?.value ||
        ent.descriptions?.['zh-cn']?.value ||
        ent.descriptions?.zh?.value ||
        '';
      const enDesc = ent.descriptions?.en?.value || '';
      const sl = ent.sitelinks ? Object.keys(ent.sitelinks).length : 0;
      const claims = ent.claims || {};
      out.set(ent.id, {
        qid: ent.id,
        zhLabel,
        enLabel,
        zhDesc,
        enDesc,
        sitelinks: sl,
        p18: parseWdString(claims.P18),
        countryQids: parseWdItemIds(claims.P27),
        occupationQids: parseWdItemIds(claims.P106),
        birthYear: parseWdYear(claims.P569),
        deathYear: parseWdYear(claims.P570),
        zhWikiTitle: ent.sitelinks?.zhwiki?.title,
        enWikiTitle: ent.sitelinks?.enwiki?.title,
      });
    }
    await sleep(160);
  }
  return out;
}

async function fetchZhWikiExtracts(titles: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const uniq = Array.from(new Set(titles.filter(Boolean)));
  for (let i = 0; i < uniq.length; i += 20) {
    const batch = uniq.slice(i, i + 20);
    const url =
      `https://zh.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=2` +
      `&redirects=1&variant=zh-cn&titles=${encodeURIComponent(batch.join('|'))}&format=json`;
    const data = await fetchJson<{
      query?: {
        normalized?: Array<{ from: string; to: string }>;
        redirects?: Array<{ from: string; to: string }>;
        pages?: Record<string, { title?: string; extract?: string }>;
      };
    }>(url);
    if (!data?.query?.pages) continue;
    const revMap = new Map<string, string[]>();
    for (const n of [...(data.query.normalized || []), ...(data.query.redirects || [])]) {
      const arr = revMap.get(n.to) || [];
      arr.push(n.from);
      revMap.set(n.to, arr);
    }
    for (const p of Object.values(data.query.pages)) {
      if (!p.title || !p.extract) continue;
      const cleaned = cleanWikiText(p.extract, 130);
      out.set(p.title, cleaned);
      for (const orig of revMap.get(p.title) || []) out.set(orig, cleaned);
    }
    await sleep(140);
  }
  return out;
}

async function fetchEnCategoryMembers(category: string, limit = 60): Promise<string[]> {
  const url =
    `https://en.wikipedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(category)}` +
    `&cmnamespace=0&cmlimit=${limit}&format=json`;
  const data = await fetchJson<{ query?: { categorymembers?: Array<{ title: string }> } }>(url);
  return (data?.query?.categorymembers || []).map((m) => m.title);
}

interface EnWikiPageInfo {
  title: string;
  qid?: string;
  zhTitle?: string;
  thumbUrl?: string;
  pageimage?: string;
  extract?: string;
}

async function fetchEnWikiPages(titles: string[]): Promise<Map<string, EnWikiPageInfo>> {
  const out = new Map<string, EnWikiPageInfo>();
  const uniq = Array.from(new Set(titles));
  for (let i = 0; i < uniq.length; i += 25) {
    const batch = uniq.slice(i, i + 25);
    const url =
      `https://en.wikipedia.org/w/api.php?action=query&redirects=1` +
      `&prop=pageimages|extracts|langlinks|pageprops&pithumbsize=500&pilicense=any` +
      `&exintro=1&explaintext=1&exsentences=2&lllang=zh&lllimit=50&ppprop=wikibase_item` +
      `&titles=${encodeURIComponent(batch.join('|'))}&format=json`;
    const data = await fetchJson<{
      query?: {
        normalized?: Array<{ from: string; to: string }>;
        redirects?: Array<{ from: string; to: string }>;
        pages?: Record<
          string,
          {
            pageid?: number;
            title: string;
            thumbnail?: { source: string };
            pageimage?: string;
            extract?: string;
            langlinks?: Array<{ lang: string; '*': string }>;
            pageprops?: { wikibase_item?: string };
          }
        >;
      };
    }>(url);
    if (!data?.query?.pages) continue;

    // Build reverse lookup from final title back to queried titles
    const aliases = new Map<string, string[]>();
    for (const r of data.query.normalized || []) {
      const a = aliases.get(r.to) || [];
      a.push(r.from);
      aliases.set(r.to, a);
    }
    for (const r of data.query.redirects || []) {
      const a = aliases.get(r.to) || [];
      a.push(r.from);
      if (aliases.has(r.from)) a.push(...(aliases.get(r.from) || []));
      aliases.set(r.to, a);
    }

    for (const p of Object.values(data.query.pages)) {
      if (!p.pageid) continue;
      const info: EnWikiPageInfo = {
        title: p.title,
        qid: p.pageprops?.wikibase_item,
        zhTitle: p.langlinks?.find((l) => l.lang === 'zh')?.['*'],
        thumbUrl: p.thumbnail?.source,
        pageimage: p.pageimage,
        extract: p.extract,
      };
      out.set(p.title, info);
      for (const a of aliases.get(p.title) || []) out.set(a, info);
    }
    await sleep(150);
  }
  return out;
}

async function sparqlQuery(query: string): Promise<Array<Record<string, { value: string }>>> {
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  const data = await fetchJson<{ results?: { bindings?: Array<Record<string, { value: string }>> } }>(url, 3);
  return data?.results?.bindings || [];
}

async function fileValidWebp(diskPath: string): Promise<boolean> {
  try {
    const st = await fs.stat(diskPath);
    return st.size >= 2048 && st.size <= 55 * 1024;
  } catch {
    return false;
  }
}

// ---------- Part A: Mythological, Literary & Ghost Ships ----------

async function buildMythShips(): Promise<{ cards: NavalCard[]; keptFiles: Set<string> }> {
  console.log('\n[Legend-Voyage 1/2] Collecting Mythological, Literary & Ghost Ships...');
  await fs.mkdir(OUT_SHIP_IMG_DIR, { recursive: true });

  const seedMap = new Map<string, MythShipSeed>();
  for (const s of MYTH_SHIP_SEEDS) seedMap.set(s.title, s);

  const catSubMap: Array<{ cat: string; sub: 'myth' | 'ghost' | 'literary' }> = [
    { cat: 'Category:Mythological_ships', sub: 'myth' },
    { cat: 'Category:Ghost_ships', sub: 'ghost' },
    { cat: 'Category:Fictional_ships', sub: 'literary' },
    { cat: 'Category:Fictional_submarines', sub: 'literary' },
  ];

  const catTitles = new Map<string, 'myth' | 'ghost' | 'literary'>();
  for (const { cat, sub } of catSubMap) {
    const members = await fetchEnCategoryMembers(cat, 60);
    for (const m of members) {
      if (NON_MARITIME_SHIP_REGEX.test(m)) continue;
      if (!catTitles.has(m)) catTitles.set(m, sub);
    }
    await sleep(120);
  }

  const allTitles = Array.from(new Set([...seedMap.keys(), ...catTitles.keys()]));
  console.log(`  Queried ${allTitles.length} candidate ship articles (${seedMap.size} curated + ${catTitles.size} category)...`);

  const enPages = await fetchEnWikiPages(allTitles);
  const qids = Array.from(new Set(Array.from(enPages.values()).map((p) => p.qid).filter((q): q is string => Boolean(q))));
  const wdMap = await fetchWdEntities(qids);

  const zhTitlesToFetch: string[] = [];
  for (const p of enPages.values()) {
    const wd = p.qid ? wdMap.get(p.qid) : undefined;
    const zt = wd?.zhWikiTitle || p.zhTitle;
    if (zt) zhTitlesToFetch.push(zt);
  }
  const zhExtracts = await fetchZhWikiExtracts(zhTitlesToFetch);

  interface ShipCandidate {
    slug: string;
    qid: string;
    title: string;
    nameZh: string;
    nameEn: string;
    sub: 'myth' | 'ghost' | 'literary';
    era: NavalEra;
    faction: FactionId;
    shipType: string;
    year: number;
    fate: ShipFate;
    sitelinks: number;
    score: number;
    summary: string;
    quote: string;
    imgUrl: string;
    fallbackUrl?: string;
    isFairUse: boolean;
    sourceTitle: string;
    sourceUrl: string;
  }

  const candidates: ShipCandidate[] = [];
  const seenQidOrTitle = new Set<string>();
  const seenNormName = new Set<string>();

  for (const queryTitle of allTitles) {
    const page = enPages.get(queryTitle);
    if (!page) continue;
    const dedupKey = page.qid || page.title;
    if (seenQidOrTitle.has(dedupKey)) continue;

    const seed = seedMap.get(queryTitle) || seedMap.get(page.title);
    if (!seed && (SHIP_BLOCKLIST.has(page.title) || SHIP_BLOCKLIST.has(queryTitle))) continue;
    const enLabelClean = page.title.replace(/\s*\([^)]*\)$/, '').trim();
    const normKey = enLabelClean.toLowerCase();
    if (!seed && seenNormName.has(normKey)) continue;

    const wd = page.qid ? wdMap.get(page.qid) : undefined;
    const sub = seed?.sub || catTitles.get(queryTitle) || 'literary';

    // Reject non-maritime entries discovered from broad categories
    if (!seed) {
      const checkText = `${page.title} ${wd?.enDesc || ''} ${page.extract || ''}`;
      if (NON_MARITIME_SHIP_REGEX.test(checkText)) continue;
      if (!/\b(ship|vessel|boat|submarine|galleon|schooner|barque|brig|frigate|ark|yacht|steamship|liner|raft|vessel)\b/i.test(checkText)) {
        continue;
      }
    }

    // Choose best image URL (prefer Wikimedia Commons P18, else enwiki pageimage)
    let imgUrl = '';
    let fallbackUrl: string | undefined;
    let isFairUse = false;
    let sourceTitle = page.title;

    if (wd?.p18 && !BAD_FILE_REGEX.test(wd.p18)) {
      imgUrl = commonsThumbUrl(wd.p18, 500);
      fallbackUrl = commonsOrigUrl(wd.p18);
      sourceTitle = `Wikimedia Commons: ${wd.p18}`;
    } else if (page.thumbUrl && page.pageimage && !BAD_FILE_REGEX.test(page.pageimage)) {
      imgUrl = page.thumbUrl;
      isFairUse = page.thumbUrl.includes('/wikipedia/en/');
      sourceTitle = isFairUse ? `Wikipedia (en): ${page.pageimage}` : `Wikimedia Commons: ${page.pageimage}`;
    } else {
      continue; // Must have a clean real illustration!
    }

    seenQidOrTitle.add(dedupKey);
    seenNormName.add(normKey);
    const enLabel = enLabelClean;
    const zhLabel = seed?.zh || SHIP_ZH_FALLBACK[enLabel] || wd?.zhLabel || page.zhTitle || enLabel;
    const sl = wd?.sitelinks || (seed ? 25 : 4);
    const score = sl + (seed?.boost || 0);

    const zt = wd?.zhWikiTitle || page.zhTitle;
    const zhExt = zt ? zhExtracts.get(zt) : undefined;
    const summary =
      zhExt ||
      (wd?.zhDesc && hasCjk(wd.zhDesc) ? `${zhLabel}：${wd.zhDesc}。` : '') ||
      seed?.quote ||
      cleanWikiText(page.extract || `${enLabel} — legendary sea vessel.`, 130);

    const era: NavalEra = seed?.era || (sub === 'myth' ? 'ancient' : sub === 'ghost' ? 'sail' : 'ironclad');
    const faction: FactionId = seed?.faction || 'intl';
    const shipType =
      seed?.shipType ||
      (sub === 'myth' ? '神话传说之舟' : sub === 'ghost' ? '传奇幽灵船' : '文学经典名船');
    const year = seed?.year ?? (sub === 'myth' ? -800 : 1850);
    const fate: ShipFate = seed?.fate || 'lost';
    const quote = seed?.quote || summary;

    const slug = slugify(enLabel) || slugify(page.qid || `ship_${candidates.length}`);
    candidates.push({
      slug,
      qid: page.qid || '',
      title: page.title,
      nameZh: zhLabel.replace(/\s*\([^)]*\)$/, ''),
      nameEn: enLabel,
      sub,
      era,
      faction,
      shipType,
      year,
      fate,
      sitelinks: sl,
      score,
      summary,
      quote,
      imgUrl,
      fallbackUrl,
      isFairUse,
      sourceTitle,
      sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const selected = candidates.slice(0, TARGET_MYTH_SHIPS);
  console.log(`  Selected ${selected.length} illustrated myth/ghost/literary ships. Downloading/verifying WebPs...`);

  const rarityMap = assignTieredRarities(selected);
  const keptFiles = new Set<string>();
  const finalCards: NavalCard[] = [];
  const usedIds = new Set<string>();

  let cursor = 0;
  let downloaded = 0;
  let reused = 0;
  let failed = 0;

  async function worker() {
    while (cursor < selected.length) {
      const item = selected[cursor++];
      let idSlug = item.slug;
      let id = `leg:ship:${idSlug}`;
      if (usedIds.has(id)) {
        idSlug = `${idSlug}_${item.qid.toLowerCase() || cursor}`;
        id = `leg:ship:${idSlug}`;
      }
      usedIds.add(id);

      const relImg = `assets/cards/legend/ship/${idSlug}.webp`;
      const diskPath = path.join(ROOT, 'public', relImg);

      let ok = await fileValidWebp(diskPath);
      if (ok) {
        reused += 1;
      } else {
        const raw = await fetchImageBuffer(item.imgUrl, item.fallbackUrl);
        if (raw) {
          try {
            const webp = await compressArtworkToCardWebp(raw, {
              bgR: 18,
              bgG: 24,
              bgB: 38,
              maxBytes: 36 * 1024,
            });
            await fs.writeFile(diskPath, webp);
            ok = true;
            downloaded += 1;
          } catch {
            ok = false;
          }
        }
      }

      if (!ok) {
        failed += 1;
        continue;
      }

      keptFiles.add(relImg);
      const rarity = rarityMap.get(item) ?? 1;
      const base = 52 + rarity * 9;
      const radar: RadarStats = [
        clamp(base + (item.sub === 'literary' ? 6 : 2), 35, 99),
        clamp(base + (item.sub === 'myth' ? 12 : 4), 40, 99),
        clamp(base + (item.sub === 'ghost' ? 14 : 6), 40, 99),
        clamp(base + (item.sub === 'ghost' ? 18 : 8), 42, 99),
        clamp(base + 8, 42, 99),
        clamp(64 + rarity * 8 + Math.min(8, Math.floor(item.sitelinks / 15)), 55, 100),
      ];

      const traitIds: string[] = [];
      if (item.sub === 'myth') traitIds.push('leg:trait:myth_hull', 'leg:trait:literary_icon');
      else if (item.sub === 'ghost') traitIds.push('leg:trait:ghost_mist', 'leg:trait:literary_icon');
      else traitIds.push('leg:trait:literary_icon', item.era === 'sail' ? 'leg:trait:compass_chart' : 'leg:trait:myth_hull');

      const synergyTags = ['mod:legend-voyage', 'leg:myth_ship'];
      if (item.sub === 'ghost') synergyTags.push('leg:ghost_ship');

      const silId =
        /sub|nautilus/i.test(`${item.nameEn} ${item.shipType}`)
          ? 'ship_sub_ww2'
          : item.era === 'ancient'
            ? item.faction === 'cn'
              ? 'ship_junk'
              : 'ship_trireme'
            : item.era === 'ironclad' || item.era === 'dreadnought'
              ? 'ship_ironclad'
              : 'ship_galleon';

      const credit: MediaCredit = {
        license: item.isFairUse ? 'GAME_FAN_NONCOMMERCIAL' : 'CC-BY-SA',
        author: item.isFairUse ? 'Wikipedia / Copyright Holders (Non-commercial fan archive)' : 'Wikimedia Commons Contributors',
        sourceTitle: item.sourceTitle,
        sourceUrl: item.sourceUrl,
      };

      const card: NavalCard = {
        id,
        moduleId: 'legend-voyage',
        category: 'ship',
        name: item.nameZh,
        nameEn: item.nameEn,
        subtitle: item.shipType,
        era: item.era,
        faction: item.faction,
        rarity,
        yearStart: item.year,
        yearEnd: null,
        radar,
        traitIds,
        synergyTags,
        snapshots: [
          {
            year: item.year,
            title: item.sub === 'myth' ? '神话传说纪元' : item.sub === 'ghost' ? '迷雾海上传说' : '经典航海篇章',
            quote: item.quote,
          },
        ],
        summary: item.summary,
        media: {
          origin: 'historical_art',
          imagePath: relImg,
          silhouetteId: silId,
          accentColor: item.sub === 'ghost' ? '#7c3aed' : item.sub === 'myth' ? '#d97706' : '#0ea5e9',
          credit,
        },
        detail: {
          shipType: item.shipType,
          shipClassName: item.sub === 'myth' ? '神话传说名船' : item.sub === 'ghost' ? '幽灵船 / 海洋谜案' : '文学与航海传奇',
          mainArmament: item.sub === 'myth' ? '神话庇佑与史诗航力' : item.sub === 'ghost' ? '迷雾幻影与诅咒之风' : '传奇火炮 / 远洋风帆',
          fate: item.fate,
        },
      };
      finalCards.push(card);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  finalCards.sort((a, b) => b.rarity - a.rarity || a.id.localeCompare(b.id));
  console.log(`  Myth/Literary/Ghost Ships done: ${finalCards.length} cards (downloaded=${downloaded}, reused=${reused}, failed=${failed})`);
  return { cards: finalCards, keptFiles };
}

// ---------- Part B: Legendary Pirates & Great Maritime Explorers ----------

async function buildPiratesAndExplorers(): Promise<{ cards: NavalCard[]; keptFiles: Set<string> }> {
  console.log('\n[Legend-Voyage 2/2] Collecting Legendary Pirates & Great Maritime Explorers...');
  await fs.mkdir(OUT_FIG_IMG_DIR, { recursive: true });

  // Query 1: Pirates / Corsairs / Privateers with portraits
  const pirateSparql = `
    SELECT DISTINCT ?item ?sl WHERE {
      VALUES ?occ { wd:Q10729326 wd:Q201559 wd:Q1984395 }
      ?item wdt:P31 wd:Q5 ; wdt:P106 ?occ ; wdt:P18 ?img ; wikibase:sitelinks ?sl .
      FILTER(?sl >= 6)
    } ORDER BY DESC(?sl) LIMIT 120
  `;

  // Query 2: Maritime & Polar Explorers with portraits
  const explorerSparql = `
    SELECT DISTINCT ?item ?sl WHERE {
      VALUES ?sea { wd:Q45199 wd:Q10669499 wd:Q15980158 wd:Q16947657 }
      ?item wdt:P31 wd:Q5 ; wdt:P106 wd:Q11900058 ; wdt:P106 ?sea ; wdt:P18 ?img ; wikibase:sitelinks ?sl .
      FILTER(?sl >= 12)
    } ORDER BY DESC(?sl) LIMIT 140
  `;

  console.log('  Resolving curated Pirate & Explorer titles via enwiki + Wikidata SPARQL...');
  const curatedTitles = [
    ...CURATED_PIRATE_SEEDS.map((s) => s.title),
    ...CURATED_EXPLORER_SEEDS.map((s) => s.title),
  ];
  const [curatedPages, pirateRows, explorerRows] = await Promise.all([
    fetchEnWikiPages(curatedTitles),
    sparqlQuery(pirateSparql),
    sparqlQuery(explorerSparql),
  ]);
  console.log(
    `  Resolved ${curatedPages.size} curated titles; SPARQL returned ${pirateRows.length} pirates/corsairs, ${explorerRows.length} maritime explorers.`,
  );

  const pirateSeedMap = new Map<string, { zh: string; boost: number }>();
  const explorerSeedMap = new Map<string, { zh: string; boost: number }>();
  const pirateQids = new Set<string>();
  const explorerQids = new Set<string>();

  for (const s of CURATED_PIRATE_SEEDS) {
    const p = curatedPages.get(s.title);
    if (p?.qid) {
      pirateQids.add(p.qid);
      pirateSeedMap.set(p.qid, { zh: s.zh, boost: s.boost });
    }
  }
  for (const s of CURATED_EXPLORER_SEEDS) {
    const p = curatedPages.get(s.title);
    if (p?.qid && !pirateQids.has(p.qid)) {
      explorerQids.add(p.qid);
      explorerSeedMap.set(p.qid, { zh: s.zh, boost: s.boost });
    }
  }

  for (const r of pirateRows) {
    const q = r.item?.value?.split('/').pop();
    if (q && !explorerQids.has(q)) pirateQids.add(q);
  }
  for (const r of explorerRows) {
    const q = r.item?.value?.split('/').pop();
    if (q && !pirateQids.has(q)) explorerQids.add(q);
  }

  const allQids = Array.from(new Set([...pirateQids, ...explorerQids]));
  console.log(`  Hydrating ${allQids.length} figure entities from Wikidata...`);
  const wdMap = await fetchWdEntities(allQids);

  const zhWikiTitles: string[] = [];
  for (const ent of wdMap.values()) {
    if (ent.zhWikiTitle) zhWikiTitles.push(ent.zhWikiTitle);
  }
  const zhExtracts = await fetchZhWikiExtracts(zhWikiTitles);

  interface FigCandidate {
    qid: string;
    slug: string;
    nameZh: string;
    nameEn: string;
    kind: 'pirate' | 'explorer';
    isPolar: boolean;
    isPrivateer: boolean;
    era: NavalEra;
    faction: FactionId;
    yearStart: number;
    yearEnd: number | null;
    sitelinks: number;
    score: number;
    summary: string;
    p18: string;
    sourceUrl: string;
  }

  const pirates: FigCandidate[] = [];
  const explorers: FigCandidate[] = [];

  for (const qid of allQids) {
    const ent = wdMap.get(qid);
    if (!ent || !ent.p18 || BAD_FILE_REGEX.test(ent.p18)) continue;

    // Exclude purely fictional or non-maritime outliers if slipped into SPARQL
    const descAll = `${ent.zhDesc} ${ent.enDesc}`.toLowerCase();
    const isCurated = pirateSeedMap.has(qid) || explorerSeedMap.has(qid);
    if (
      !isCurated &&
      (FIGURE_BLOCKLIST_EN.has(ent.enLabel) ||
        /\b(astronaut|cosmonaut|fictional|character|mountaineer|alpinist|pilot|aviator|actor|singer|footballer|painter|science fiction|bishop|saint|architect|paleontologist|geologist|novelist|composer)\b/.test(
          descAll,
        ))
    ) {
      continue;
    }

    const isPirate = pirateQids.has(qid);
    const seed = isPirate ? pirateSeedMap.get(qid) : explorerSeedMap.get(qid);
    const rawZhLabel =
      seed?.zh ||
      FIGURE_ZH_OVERRIDE[ent.enLabel] ||
      (ent.zhLabel && !/[：:《》]/.test(ent.zhLabel) && ent.zhLabel.length <= 16 ? ent.zhLabel : '') ||
      ent.enLabel;
    const nameZh = rawZhLabel;
    const nameEn = ent.enLabel || nameZh;
    if (!nameEn || nameEn === qid) continue;

    // Require either Chinese label or high global sitelinks so cards stay crisp and recognizable
    if (!hasCjk(nameZh) && ent.sitelinks < 18 && !seed) continue;

    let faction: FactionId = 'intl';
    for (const cq of ent.countryQids) {
      if (COUNTRY_QID_TO_FACTION[cq]) {
        faction = COUNTRY_QID_TO_FACTION[cq];
        break;
      }
    }

    const activeYear = ent.birthYear
      ? ent.birthYear + 30
      : ent.deathYear
        ? ent.deathYear - 15
        : isPirate
          ? 1715
          : 1520;
    const era = inferEraFromYear(activeYear);
    const isPolar = /polar|arctic|antarctic|北极|南极|极地/i.test(`${ent.zhDesc} ${ent.enDesc} ${ent.zhWikiTitle ? zhExtracts.get(ent.zhWikiTitle) || '' : ''}`);
    const isPrivateer = ent.occupationQids.includes('Q201559') || /privateer|私掠|corsair/i.test(`${ent.zhDesc} ${ent.enDesc}`);

    const zhExt = ent.zhWikiTitle ? zhExtracts.get(ent.zhWikiTitle) : undefined;
    const summary =
      zhExt ||
      (ent.zhDesc && hasCjk(ent.zhDesc)
        ? `${nameZh}，${ent.zhDesc}。`
        : isPirate
          ? `${nameZh}（${nameEn}），大航海时代闻名七海的传奇海盗与私掠船长。`
          : `${nameZh}（${nameEn}），驰骋未知大洋、改写世界海图的著名航海探险家。`);

    const score = ent.sitelinks + (seed?.boost || 0);
    const slug = slugify(nameEn) || qid.toLowerCase();
    const sourceUrl = ent.zhWikiTitle
      ? `https://zh.wikipedia.org/wiki/${encodeURIComponent(ent.zhWikiTitle.replace(/ /g, '_'))}`
      : ent.enWikiTitle
        ? `https://en.wikipedia.org/wiki/${encodeURIComponent(ent.enWikiTitle.replace(/ /g, '_'))}`
        : `https://www.wikidata.org/wiki/${qid}`;

    const item: FigCandidate = {
      qid,
      slug,
      nameZh,
      nameEn,
      kind: isPirate ? 'pirate' : 'explorer',
      isPolar,
      isPrivateer,
      era,
      faction,
      yearStart: ent.birthYear ?? activeYear - 25,
      yearEnd: ent.deathYear ?? null,
      sitelinks: ent.sitelinks,
      score,
      summary,
      p18: ent.p18,
      sourceUrl,
    };
    if (isPirate) pirates.push(item);
    else explorers.push(item);
  }

  pirates.sort((a, b) => b.score - a.score);
  explorers.sort((a, b) => b.score - a.score);

  const selected = [...pirates.slice(0, TARGET_PIRATES), ...explorers.slice(0, TARGET_EXPLORERS)];
  console.log(
    `  Selected ${Math.min(pirates.length, TARGET_PIRATES)} pirates + ${Math.min(explorers.length, TARGET_EXPLORERS)} explorers = ${selected.length} figures. Downloading/verifying WebPs...`,
  );

  const rarityMap = assignTieredRarities(selected);
  const keptFiles = new Set<string>();
  const finalCards: NavalCard[] = [];
  const usedIds = new Set<string>();

  let cursor = 0;
  let downloaded = 0;
  let reused = 0;
  let failed = 0;

  async function worker() {
    while (cursor < selected.length) {
      const item = selected[cursor++];
      let idSlug = item.slug;
      let id = `leg:fig:${idSlug}`;
      if (usedIds.has(id)) {
        idSlug = `${idSlug}_${item.qid.toLowerCase()}`;
        id = `leg:fig:${idSlug}`;
      }
      usedIds.add(id);

      const relImg = `assets/cards/legend/figure/${idSlug}.webp`;
      const diskPath = path.join(ROOT, 'public', relImg);

      let ok = await fileValidWebp(diskPath);
      if (ok) {
        reused += 1;
      } else {
        const raw = await fetchImageBuffer(commonsThumbUrl(item.p18, 500), commonsOrigUrl(item.p18));
        if (raw) {
          try {
            const webp = await compressArtworkToCardWebp(raw, {
              bgR: 26,
              bgG: 20,
              bgB: 16,
              maxBytes: 34 * 1024,
            });
            await fs.writeFile(diskPath, webp);
            ok = true;
            downloaded += 1;
          } catch {
            ok = false;
          }
        }
      }

      if (!ok) {
        failed += 1;
        continue;
      }

      keptFiles.add(relImg);
      const rarity = rarityMap.get(item) ?? 1;
      const base = 52 + rarity * 9;
      const radar: RadarStats = [
        clamp(base + (item.kind === 'pirate' ? 12 : 4), 40, 99),
        clamp(base + (item.kind === 'explorer' ? 12 : 4), 40, 99),
        clamp(base + 8, 42, 99),
        clamp(base + (item.kind === 'pirate' || item.isPolar ? 14 : 8), 45, 99),
        clamp(base + 6, 40, 99),
        clamp(62 + rarity * 8 + Math.min(10, Math.floor(item.sitelinks / 20)), 52, 100),
      ];

      const traitIds: string[] = [];
      if (item.kind === 'pirate') {
        traitIds.push('leg:trait:jolly_roger');
        traitIds.push(item.isPrivateer ? 'leg:trait:privateer_letter' : 'leg:trait:compass_chart');
      } else {
        traitIds.push(item.isPolar ? 'leg:trait:polar_pioneer' : 'leg:trait:circumnavigate');
        traitIds.push('leg:trait:compass_chart');
      }

      const role: FigureRole = item.kind === 'pirate' ? 'corsair' : 'explorer';
      const rankTitle =
        item.kind === 'pirate'
          ? item.isPrivateer
            ? '皇家私掠船长 / 海盗传奇'
            : '七海传奇海盗船长'
          : item.isPolar
            ? '极地远洋探险家'
            : '大航海时代探险家';

      const silId =
        item.era === 'ancient'
          ? 'fig_ancient_commander'
          : item.era === 'sail' || item.era === 'ironclad'
            ? 'fig_admiral_sail'
            : 'fig_admiral_modern';

      const card: NavalCard = {
        id,
        moduleId: 'legend-voyage',
        category: 'figure',
        name: item.nameZh,
        nameEn: item.nameEn,
        subtitle: rankTitle,
        era: item.era,
        faction: item.faction,
        rarity,
        yearStart: item.yearStart,
        yearEnd: item.yearEnd,
        radar,
        traitIds,
        synergyTags: ['mod:legend-voyage', item.kind === 'pirate' ? 'leg:pirate' : 'leg:explorer'],
        snapshots: [
          {
            year: item.yearStart + 25,
            title: item.kind === 'pirate' ? '海盗黄金时代航迹' : '远洋大发现壮举',
            quote: item.summary,
          },
        ],
        summary: item.summary,
        media: {
          origin: 'historical_art',
          imagePath: relImg,
          silhouetteId: silId,
          accentColor: item.kind === 'pirate' ? '#b45309' : '#0284c7',
          credit: {
            license: 'PD',
            author: 'Wikimedia Commons Contributors',
            sourceTitle: `Wikimedia Commons: ${item.p18}`,
            sourceUrl: item.sourceUrl,
          },
        },
        detail: {
          role,
          rankTitle,
          flagships: item.kind === 'pirate' ? ['海盗劫掠舰队'] : ['远洋探险船队'],
          notableBattles: item.kind === 'pirate' ? ['加勒比与大西洋破交航线'] : ['未知大洋远航与海图测绘'],
        },
      };
      finalCards.push(card);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  finalCards.sort((a, b) => b.rarity - a.rarity || a.id.localeCompare(b.id));
  console.log(`  Pirates & Explorers done: ${finalCards.length} cards (downloaded=${downloaded}, reused=${reused}, failed=${failed})`);
  return { cards: finalCards, keptFiles };
}

async function pruneOrphans(dir: string, keptRelPaths: Set<string>): Promise<void> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      if (!e.isFile() || !e.name.endsWith('.webp')) continue;
      const full = path.join(dir, e.name);
      const rel = path.relative(path.join(ROOT, 'public'), full).replace(/\\/g, '/');
      if (!keptRelPaths.has(rel)) {
        await fs.unlink(full);
      }
    }
  } catch {
    // ignore
  }
}

async function main(): Promise<void> {
  const { cards: shipCards, keptFiles: shipFiles } = await buildMythShips();
  const { cards: figCards, keptFiles: figFiles } = await buildPiratesAndExplorers();

  await fs.mkdir(path.dirname(OUT_SHIP_JSON), { recursive: true });
  await fs.mkdir(path.dirname(OUT_FIG_JSON), { recursive: true });

  await fs.writeFile(OUT_SHIP_JSON, JSON.stringify(shipCards, null, 2), 'utf-8');
  await fs.writeFile(OUT_FIG_JSON, JSON.stringify(figCards, null, 2), 'utf-8');

  await pruneOrphans(OUT_SHIP_IMG_DIR, shipFiles);
  await pruneOrphans(OUT_FIG_IMG_DIR, figFiles);

  const all = [...shipCards, ...figCards];
  const byRarity = [0, 0, 0, 0, 0];
  for (const c of all) byRarity[c.rarity] += 1;

  console.log('\n=== legend-voyage Sync Complete ===');
  console.log(`  Myth/Ghost/Literary Ships : ${shipCards.length}`);
  console.log(`  Pirates & Explorers       : ${figCards.length}`);
  console.log(`  Total Cards               : ${all.length}`);
  console.log(`  Rarity N/R/SR/SSR/UR      : ${byRarity.join(' / ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
