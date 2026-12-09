import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  FactionId,
  NavalCard,
  NavalEra,
  RadarStats,
  RarityTier,
} from '../src/data/types.ts';
import { compressArtworkToCardWebp } from './lib/portrait-webp.ts';

const UA = 'OpenCardNavalArchive/0.4 (https://ship.maashiro.cloud; non-commercial cinema encyclopedia)';
const ROOT = process.cwd();
const OUT_JSON = path.join(ROOT, 'content', 'media-cinema', 'battles', 'maritime-films.json');
const OUT_IMG_DIR = path.join(ROOT, 'public', 'assets', 'cards', 'cinema', 'battle');

const CONCURRENCY = 2;
const INITIAL_GAP_MS = 680;
const TARGET_NAVAL_WAR = 68;
const TARGET_PIRATE = 46;
const TARGET_VOYAGE = 66;

const BAD_FILE_REGEX =
  /\.(?:svg|pdf|tif|tiff|gif|djvu|ogv|webm|ogg|mp3|wav|flac|mid|xcf)$|(?:^|[_ -])(flag[_ ]of|coat[_ ]of[_ ]arms|map[_ ]of|locator|commons-logo|wiki[_ -]?logo|icon|symbol|disambig|question[_ ]book|dvd[_ ]cover[_ ]blank)/i;

type FilmSubgenre = 'naval_war' | 'pirate' | 'voyage';

interface FilmSeed {
  title: string;
  zh: string;
  sub: FilmSubgenre;
  isSubmarine?: boolean;
  isTrueStory?: boolean;
  isOscar?: boolean;
  era?: NavalEra;
  faction?: FactionId;
  boost: number;
  quote: string;
}

const CURATED_FILMS: FilmSeed[] = [
  // ---- Naval Warfare & Submarine Classics ----
  { title: 'Das Boot', zh: '从海底出击', sub: 'naval_war', isSubmarine: true, isOscar: true, era: 'ww2', faction: 'de', boost: 46, quote: 'U-96号潜艇在大西洋深海承受深水炸弹轰击的窒息史诗，影史潜艇片巅峰。' },
  { title: 'The Hunt for Red October (film)', zh: '猎杀红色十月', sub: 'naval_war', isSubmarine: true, isOscar: true, era: 'cold_war', faction: 'us', boost: 40, quote: '苏联静音战略核潜艇“红十月号”叛逃大西洋，冷战深海猫鼠博弈教科书。' },
  { title: 'Master and Commander: The Far Side of the World', zh: '怒海争锋：极地远征', sub: 'naval_war', isOscar: true, era: 'sail', faction: 'uk', boost: 44, quote: '拿破仑战争期间英国“惊奇号”横跨南美合恩角追击法舰的硬核风帆海战史诗。' },
  { title: 'Battleship Potemkin', zh: '战舰波将金号', sub: 'naval_war', isTrueStory: true, era: 'ironclad', faction: 'ru', boost: 44, quote: '爱森斯坦以敖德萨阶梯蒙太奇震撼世界影史的传奇战列舰起义默片。' },
  { title: 'Dunkirk (2017 film)', zh: '敦刻尔克', sub: 'naval_war', isTrueStory: true, isOscar: true, era: 'ww2', faction: 'uk', boost: 42, quote: '陆海空三条时间线交织，记录民间小船队跨越英吉利海峡营救四十万大军的奇迹。' },
  { title: 'Tora! Tora! Tora!', zh: '虎！虎！虎！', sub: 'naval_war', isTrueStory: true, isOscar: true, era: 'ww2', faction: 'jp', boost: 34, quote: '美日双视角客观复盘珍珠港偷袭始末，实拍航母舰载机群的经典海战巨片。' },
  { title: 'Midway (1976 film)', zh: '中途岛之战 (1976)', sub: 'naval_war', isTrueStory: true, era: 'ww2', faction: 'us', boost: 30, quote: '全明星阵容重现太平洋战争转折点，破译密电与俯冲轰炸机决胜五分钟。' },
  { title: 'Midway (2019 film)', zh: '决战中途岛 (2019)', sub: 'naval_war', isTrueStory: true, era: 'ww2', faction: 'us', boost: 30, quote: '以现代视觉特效全景再现企业号航母编队与南云机动部队决战太平洋。' },
  { title: 'Greyhound (film)', zh: '灰猎犬号', sub: 'naval_war', era: 'ww2', faction: 'us', boost: 34, quote: '汤姆·汉克斯指挥弗莱彻级驱逐舰在“大西洋黑洞”中护航商船队血战U艇狼群。' },
  { title: 'Crimson Tide (film)', zh: '红潮风暴', sub: 'naval_war', isSubmarine: true, era: 'cold_war', faction: 'us', boost: 32, quote: '阿拉巴马号核潜艇舰长与大副围绕核弹发射指令爆发的惊心动魄深海对峙。' },
  { title: 'U-571 (film)', zh: '猎杀U-571', sub: 'naval_war', isSubmarine: true, isOscar: true, era: 'ww2', faction: 'us', boost: 30, quote: '盟军潜艇官兵冒死登临受损德军U艇夺取恩尼格玛密码机，深海压迫感拉满。' },
  { title: 'K-19: The Widowmaker', zh: 'K-19：寡妇制造者', sub: 'naval_war', isSubmarine: true, isTrueStory: true, era: 'cold_war', faction: 'ru', boost: 28, quote: '取材苏联首艘弹道导弹核潜艇反应堆冷却故障真实危机，致敬直面辐射的水兵。' },
  { title: 'The Admiral: Roaring Currents', zh: '鸣梁海战', sub: 'naval_war', isTrueStory: true, era: 'sail', faction: 'kr', boost: 34, quote: '李舜臣凭借十二艘板屋船利用鸣梁海峡惊涛漩涡击破三百余艘敌舰的东亚海战大片。' },
  { title: 'Hansan: Rising Dragon', zh: '闲山：龙的出现', sub: 'naval_war', isTrueStory: true, era: 'sail', faction: 'kr', boost: 26, quote: '聚焦龟甲船与鹤翼阵战术推演，冷峻凌厉的古代东亚大规模海战复原。' },
  { title: 'Noryang: Deadly Sea', zh: '露梁：死亡之海', sub: 'naval_war', isTrueStory: true, era: 'sail', faction: 'kr', boost: 24, quote: '明朝水师与朝鲜水师联手在露梁海峡展开百分钟夜海决战，海战三部曲终章。' },
  { title: 'Sink the Bismarck!', zh: '击沉俾斯麦号', sub: 'naval_war', isTrueStory: true, era: 'ww2', faction: 'uk', boost: 28, quote: '真实再现皇家海军倾巢出动围猎德国战列舰俾斯麦号的北大西洋千里追逐。' },
  { title: 'The Cruel Sea (1953 film)', zh: '怒海孤舟', sub: 'naval_war', era: 'ww2', faction: 'uk', boost: 26, quote: '描绘二战护航轻巡洋舰在大西洋狂涛与德军潜艇威胁下艰难求生的英国经典。' },
  { title: 'The Caine Mutiny (film)', zh: '凯恩舰叛变', sub: 'naval_war', isOscar: true, era: 'ww2', faction: 'us', boost: 28, quote: '台风夜扫雷驱逐舰上的指挥权夺取与军事法庭交锋，亨弗莱·鲍嘉巅峰演技。' },
  { title: 'Run Silent, Run Deep', zh: '潜艇风暴', sub: 'naval_war', isSubmarine: true, era: 'ww2', faction: 'us', boost: 26, quote: '克拉克·盖博与伯特·兰开斯特联袂演绎太平洋潜艇复仇驱逐舰的硬汉对决。' },
  { title: 'The Enemy Below', zh: '海底喋血战', sub: 'naval_war', isSubmarine: true, isOscar: true, era: 'ww2', faction: 'us', boost: 26, quote: '美军护航驱逐舰舰长与德军U艇王牌艇长在大西洋上演高智商骑士对决。' },
  { title: 'Pearl Harbor (film)', zh: '珍珠港', sub: 'naval_war', isTrueStory: true, isOscar: true, era: 'ww2', faction: 'us', boost: 34, quote: '震撼再现战列舰列阵遇袭倾覆与杜立特空袭东京的宏大战争爱情巨制。' },
  { title: 'Yamato (film)', zh: '男人们的大和', sub: 'naval_war', isTrueStory: true, era: 'ww2', faction: 'jp', boost: 28, quote: '以等比例实景甲板重现史上最大战列舰大和号在坊之岬海战的末日航程。' },
  { title: 'Hunter Killer (film)', zh: '冰海陷落', sub: 'naval_war', isSubmarine: true, era: 'modern', faction: 'us', boost: 26, quote: '美军攻击核潜艇深入巴伦支海雷区与冰川峡谷，联手海豹突击队阻止核战爆发。' },
  { title: 'The Wolf\'s Call', zh: '狼嚎', sub: 'naval_war', isSubmarine: true, era: 'modern', faction: 'fr', boost: 28, quote: '法国海军“黄金之耳”声呐兵凭声纹分辨深海幽灵潜艇，现代海战音效神作。' },
  { title: 'Kursk (film)', zh: '库尔斯克', sub: 'naval_war', isSubmarine: true, isTrueStory: true, era: 'modern', faction: 'ru', boost: 24, quote: '直击2000年巴伦支海核潜艇爆炸沉没悲剧，冰冷深海中等待救援的悲壮群像。' },
  { title: 'In Which We Serve', zh: '效忠祖国', sub: 'naval_war', era: 'ww2', faction: 'uk', boost: 24, quote: '以驱逐舰“托林号”从下水到克里特岛战沉为线索，铭记二战水兵的荣光与牺牲。' },
  { title: 'The Battle of the River Plate (film)', zh: '血战拉普拉塔河', sub: 'naval_war', isTrueStory: true, era: 'ww2', faction: 'uk', boost: 22, quote: '皇家海军三艘巡洋舰在南大西洋围堵德国袖珍战列舰施佩伯爵海军上将号。' },
  { title: 'The Great War of Archimedes', zh: '阿基米德大战', sub: 'naval_war', era: 'ww2', faction: 'jp', boost: 24, quote: '天才数学家通过造舰预算账本揭开大和号战列舰建造背后惊天阴谋的别样海战片。' },
  { title: 'Down Periscope', zh: '潜艇总动员', sub: 'naval_war', isSubmarine: true, era: 'modern', faction: 'us', boost: 20, quote: '驾驶老旧二战柴油潜艇在海军演习中智胜现代核潜艇舰队的爆笑潜艇喜剧。' },
  { title: 'Operation Petticoat', zh: '粉红色潜艇', sub: 'naval_war', isSubmarine: true, era: 'ww2', faction: 'us', boost: 22, quote: '涂满粉红防锈漆的“海虎号”潜艇在太平洋闹出无数笑料的经典喜剧名作。' },
  { title: 'Battleship (film)', zh: '超级战舰', sub: 'naval_war', era: 'modern', faction: 'us', boost: 28, quote: '密苏里号老战列舰重启锅炉、漂移齐射对抗外星战舰的爽快商业海战大片。' },
  { title: 'The Final Countdown (film)', zh: '碧血长天', sub: 'naval_war', era: 'cold_war', faction: 'us', boost: 26, quote: '尼米兹号核航母穿越时空风暴回到珍珠港事件前夕，面临是否改写历史的抉择。' },
  { title: '20,000 Leagues Under the Sea (1954 film)', zh: '海底两万里 (1954)', sub: 'naval_war', isSubmarine: true, isOscar: true, era: 'ironclad', faction: 'us', boost: 34, quote: '迪士尼实景打造维多利亚蒸汽朋克鹦鹉螺号，大战深海巨型乌贼的永恒奇观。' },
  { title: 'Black Sea (film)', zh: '黑海夺金', sub: 'naval_war', isSubmarine: true, era: 'modern', faction: 'uk', boost: 24, quote: '失意老艇长招募英俄混编船员驾驶破旧潜艇深入黑海海底打捞纳粹黄金的贪婪困局。' },
  { title: 'Phantom (2013 film)', zh: '幽灵号潜艇', sub: 'naval_war', isSubmarine: true, era: 'cold_war', faction: 'ru', boost: 20, quote: '冷战末期苏联弹道导弹潜艇B-67号秘密巡航引发的密闭空间悬疑风暴。' },
  { title: 'The Naval War of 1894', zh: '甲午风云', sub: 'naval_war', isTrueStory: true, era: 'ironclad', faction: 'cn', boost: 26, quote: '邓世昌率致远舰全速撞向吉野号的经典银幕群像，铭刻黄海海战悲壮记忆。' },

  // ---- Pirate & Swashbuckler Classics ----
  { title: 'Pirates of the Caribbean: The Curse of the Black Pearl', zh: '加勒比海盗：黑珍珠号的诅咒', sub: 'pirate', isOscar: true, era: 'sail', faction: 'us', boost: 48, quote: '杰克·斯派罗船长乘沉船入港名场面封神，重燃全球风帆海盗奇幻热潮。' },
  { title: "Pirates of the Caribbean: Dead Man's Chest", zh: '加勒比海盗2：聚魂棺', sub: 'pirate', isOscar: true, era: 'sail', faction: 'us', boost: 38, quote: '戴维·琼斯携幽灵战舰飞翔的荷兰人号与深海巨怪克拉肯现身七海。' },
  { title: "Pirates of the Caribbean: At World's End", zh: '加勒比海盗3：世界的尽头', sub: 'pirate', isOscar: true, era: 'sail', faction: 'us', boost: 36, quote: '海盗大会集结九大海盗王，在惊天大漩涡中与东印度公司无敌舰队终极决战。' },
  { title: 'Pirates of the Caribbean: On Stranger Tides', zh: '加勒比海盗4：惊涛怪浪', sub: 'pirate', era: 'sail', faction: 'us', boost: 30, quote: '黑胡子驾安妮女王复仇号现身，与杰克船长竞逐传说中的不老泉。' },
  { title: 'Treasure Island (1950 film)', zh: '金银岛 (1950)', sub: 'pirate', era: 'sail', faction: 'uk', boost: 30, quote: '迪士尼首部全真人长片，罗伯特·牛顿塑造的独腿西尔弗奠定经典海盗口音。' },
  { title: 'Treasure Planet', zh: '星银岛', sub: 'pirate', isOscar: true, era: 'sail', faction: 'us', boost: 32, quote: '将《金银岛》风帆海盗传奇化作蒸汽朋克帆船远航，视觉浪漫与少年成长并重。' },
  { title: 'Hook (film)', zh: '铁钩船长', sub: 'pirate', era: 'sail', faction: 'us', boost: 32, quote: '斯皮尔伯格执导、达斯汀·霍夫曼演绎华丽诡谲的梦幻岛海盗船长胡克。' },
  { title: 'Captain Blood (1935 film)', zh: '铁血船长', sub: 'pirate', isOscar: true, era: 'sail', faction: 'us', boost: 28, quote: '埃罗尔·弗林一战成名的好莱坞黄金时代海盗剑侠片鼻祖。' },
  { title: 'The Sea Hawk (1940 film)', zh: '海鹰', sub: 'pirate', era: 'sail', faction: 'us', boost: 26, quote: '以德雷克为原型的伊丽莎白时代私掠船长纵横大西洋抗击西班牙无敌舰队。' },
  { title: 'Cutthroat Island', zh: '割喉岛', sub: 'pirate', era: 'sail', faction: 'us', boost: 24, quote: '实景海战爆破规模空前的女海盗寻宝大片，堪称90年代最宏大的传统海盗片。' },
  { title: 'Sinbad: Legend of the Seven Seas', zh: '辛巴达七海传奇', sub: 'pirate', era: 'ancient', faction: 'us', boost: 26, quote: '大盗辛巴达率船队对抗混乱女神与巨型海怪，驶向世界尽头夺回和平之书。' },
  { title: 'The Crimson Pirate', zh: '红海盗', sub: 'pirate', era: 'sail', faction: 'us', boost: 24, quote: '伯特·兰开斯特展现杂技级帆索飞跃，明快幽默的古典加勒比海盗冒险杰作。' },
  { title: 'Muppet Treasure Island', zh: '布偶金银岛', sub: 'pirate', era: 'sail', faction: 'us', boost: 22, quote: '蒂姆·克里演绎最风趣的独腿西尔弗，歌舞满溢的合家欢海盗宝岛奇遇。' },
  { title: 'The Pirates! In an Adventure with Scientists!', zh: '神奇海盗团', sub: 'pirate', isOscar: true, era: 'ironclad', faction: 'uk', boost: 24, quote: '阿德曼黏土定格动画打造脱线海盗船长携手达尔文勇闯维多利亚伦敦的爆笑冒险。' },
  { title: 'The Black Swan (film)', zh: '黑天鹅号', sub: 'pirate', isOscar: true, era: 'sail', faction: 'us', boost: 22, quote: '彩色宽银幕先驱之作，亨利·摩根出任牙买加总督清剿旧日海盗同伙。' },
  { title: 'The Goonies', zh: '七宝奇谋', sub: 'pirate', era: 'modern', faction: 'us', boost: 34, quote: '少年团循海盗藏宝图深入地下岩洞，最终发现满载宝藏的“独眼威利”幽灵海盗船。' },
  { title: 'The Princess Bride (film)', zh: '公主新娘', sub: 'pirate', era: 'sail', faction: 'us', boost: 34, quote: '“恐怖海盗罗伯茨”的浪漫传奇与剑术对决，影史最受欢迎的奇幻冒险经典。' },
  { title: 'Blackbeard the Pirate', zh: '黑胡子海盗', sub: 'pirate', era: 'sail', faction: 'us', boost: 20, quote: '将传奇海盗黑胡子的凶残与诡谲搬上彩色大银幕的古典航海冒险片。' },
  { title: 'The Pirate (1948 film)', zh: '海盗 (1948)', sub: 'pirate', era: 'sail', faction: 'us', boost: 22, quote: '吉恩·凯利与朱迪·嘉兰载歌载舞演绎加勒比小镇假海盗真恋爱的华丽歌舞经典。' },
  { title: 'One Piece Film: Red', zh: '航海王：红发歌姬', sub: 'pirate', era: 'modern', faction: 'jp', boost: 30, quote: '草帽一伙与红发海贼团齐聚音乐之岛，将现代海盗热血冒险推向全球票房高潮。' },

  // ---- Ocean Epics, Shipwrecks, Survival & Maritime Dramas ----
  { title: 'Titanic (1997 film)', zh: '泰坦尼克号', sub: 'voyage', isTrueStory: true, isOscar: true, era: 'dreadnought', faction: 'us', boost: 52, quote: '横扫11项奥斯卡大奖的世纪沉船史诗，船头迎风展臂与冰海绝唱永恒铭刻影史。' },
  { title: 'The Legend of 1900', zh: '海上钢琴师', sub: 'voyage', era: 'dreadnought', faction: 'it', boost: 44, quote: '生于弗吉尼亚号邮轮、一生未踏陆地的天才琴师1900，以八十八键奏响整片海洋。' },
  { title: 'Life of Pi (film)', zh: '少年派的奇幻漂流', sub: 'voyage', isOscar: true, era: 'modern', faction: 'us', boost: 44, quote: '李安以极致美学呈现少年与孟加拉虎在太平洋救生艇共度227天的哲思奇航。' },
  { title: 'Jaws (film)', zh: '大白鲨', sub: 'voyage', isOscar: true, era: 'cold_war', faction: 'us', boost: 46, quote: '“你需要一艘更大的船”，斯皮尔伯格开启现代暑期档大片的惊悚远海猎鲨经典。' },
  { title: 'A Night to Remember (1958 film)', zh: '冰海沉船 (1958)', sub: 'voyage', isTrueStory: true, era: 'dreadnought', faction: 'uk', boost: 30, quote: '克制而严谨地逐分逐秒还原泰坦尼克号沉没之夜，被历史学者誉为最忠实的沉船电影。' },
  { title: 'The Poseidon Adventure (1972 film)', zh: '海神号遇险记', sub: 'voyage', isOscar: true, era: 'cold_war', faction: 'us', boost: 32, quote: '跨年夜巨浪将豪华邮轮彻底掀翻，幸存者在倒置船舱中向上攀爬求生的灾难片鼻祖。' },
  { title: 'The Perfect Storm (film)', zh: '完美风暴', sub: 'voyage', isTrueStory: true, era: 'modern', faction: 'us', boost: 32, quote: '渔船“安德烈亚·盖尔号”驶入百年难遇的北大西洋飓风墙，令人屏息的滔天巨浪。' },
  { title: 'Captain Phillips (film)', zh: '菲利普斯船长', sub: 'voyage', isTrueStory: true, isOscar: true, era: 'modern', faction: 'us', boost: 34, quote: '取材2009年马士基亚拉巴马号货轮遭索马里海盗劫持及海豹突击队公海营救实录。' },
  { title: 'In the Heart of the Sea (film)', zh: '海洋深处', sub: 'voyage', isTrueStory: true, era: 'sail', faction: 'us', boost: 28, quote: '还原《白鲸记》灵感原型“埃塞克斯号”捕鲸船遭巨型抹香鲸撞沉后的远洋求生。' },
  { title: 'All Is Lost', zh: '一切尽失', sub: 'voyage', era: 'modern', faction: 'us', boost: 30, quote: '全片几乎零对白，罗伯特·雷德福孤身一人在印度洋破损帆船上对抗绝望与风暴。' },
  { title: 'Mutiny on the Bounty (1935 film)', zh: '叛舰喋血记 (1935)', sub: 'voyage', isTrueStory: true, isOscar: true, era: 'sail', faction: 'us', boost: 32, quote: '奥斯卡最佳影片，刻画邦蒂号严酷船长布莱与大副克里斯蒂安在南太平洋的宿命冲突。' },
  { title: 'Mutiny on the Bounty (1962 film)', zh: '叛舰喋血记 (1962)', sub: 'voyage', isTrueStory: true, era: 'sail', faction: 'us', boost: 28, quote: '马龙·白兰度主演的宽银幕豪华复排，实景打造全尺寸邦蒂号远赴大溪地拍摄。' },
  { title: 'Moby Dick (1956 film)', zh: '白鲸记 (1956)', sub: 'voyage', era: 'sail', faction: 'us', boost: 30, quote: '格里高利·派克饰演偏执疯狂的亚哈船长，驾佩科德号搏杀白色巨鲸莫比·迪克。' },
  { title: 'Kon-Tiki (2012 film)', zh: '孤筏重洋', sub: 'voyage', isTrueStory: true, isOscar: true, era: 'cold_war', faction: 'nordic', boost: 28, quote: '挪威探险家海尔达尔乘无动力木筏横渡太平洋八千公里的绝美冒险实录。' },
  { title: 'Waterworld', zh: '未来水世界', sub: 'voyage', era: 'modern', faction: 'us', boost: 32, quote: '两极冰盖消融后的末日蓝海世界，风帆三体船与海上堡垒的狂想奇观。' },
  { title: 'Ponyo', zh: '悬崖上的金鱼姬', sub: 'voyage', era: 'modern', faction: 'jp', boost: 36, quote: '宫崎骏纯手绘的浩瀚海浪与玩具蒸汽小船，献给所有人的纯真海洋童话。' },
  { title: 'Cast Away', zh: '荒岛余生', sub: 'voyage', isOscar: true, era: 'modern', faction: 'us', boost: 34, quote: '坠海漂流孤岛四载，自造木筏冲破惊涛骇浪重返人间的现代鲁滨逊传奇。' },
  { title: 'The Old Man and the Sea (1958 film)', zh: '老人与海 (1958)', sub: 'voyage', isOscar: true, era: 'cold_war', faction: 'us', boost: 30, quote: '斯宾塞·屈塞倾情演绎老渔夫圣地亚哥与巨型马林鱼在墨西哥湾流三天两夜的搏斗。' },
  { title: 'The Finest Hours (2016 film)', zh: '怒海救援', sub: 'voyage', isTrueStory: true, era: 'cold_war', faction: 'us', boost: 26, quote: '美国海岸警卫队四名勇士驾驶木制救生艇迎着二十米暴风雪巨浪营救断裂油轮船员。' },
  { title: 'Ghost Ship (2002 film)', zh: '幽灵船 (2002)', sub: 'voyage', era: 'modern', faction: 'us', boost: 26, quote: '打捞队在白令海发现失踪四十年的意大利豪华邮轮，开场钢丝名场面震撼影迷。' },
  { title: 'Triangle (2009 British film)', zh: '恐怖游轮', sub: 'voyage', era: 'modern', faction: 'uk', boost: 32, quote: '风暴后登上空无一人的神秘巨轮，陷入无限循环时间宿命的高能烧脑悬疑神作。' },
  { title: 'The Life Aquatic with Steve Zissou', zh: '水中生活', sub: 'voyage', era: 'modern', faction: 'us', boost: 28, quote: '韦斯·安德森以剖面模型船与童话配色致敬深海探险家库斯托的海洋喜剧诗篇。' },
  { title: 'The Abyss', zh: '深渊', sub: 'voyage', isOscar: true, era: 'cold_war', faction: 'us', boost: 34, quote: '詹姆斯·卡梅隆在巨型水箱实拍深海万米海沟救援与地外深海文明奇观。' },
  { title: 'Captains Courageous (1937 film)', zh: '怒海余生', sub: 'voyage', isOscar: true, era: 'dreadnought', faction: 'us', boost: 24, quote: '坠海富家少年被纽芬兰捕鱼纵帆船救起，在大海历练中学会尊严与勇气。' },
  { title: 'Dead Calm (film)', zh: '航越地平线', sub: 'voyage', era: 'cold_war', faction: 'uk', boost: 24, quote: '太平洋风平浪静之日，帆船夫妇救起一名诡异陌生人后陷入孤海密室危机。' },
  { title: 'White Squall (film)', zh: '巨浪', sub: 'voyage', isTrueStory: true, era: 'cold_war', faction: 'us', boost: 22, quote: '雷德利·斯科特执导，海校少年在双桅帆船“信天翁号”直面致命晴空骤风。' },
  { title: 'Adrift (2018 film)', zh: '惊涛飓浪', sub: 'voyage', isTrueStory: true, era: 'cold_war', faction: 'us', boost: 22, quote: '情侣帆船横渡太平洋遭遇四级飓风，在断桅孤舟中历经41天绝境生还。' },
  { title: 'The Bounty (1984 film)', zh: '叛舰喋血记 (1984)', sub: 'voyage', isTrueStory: true, era: 'sail', faction: 'uk', boost: 24, quote: '安东尼·霍普金斯与梅尔·吉布森双雄飙戏，重新审视邦蒂号兵变背后的人性裂痕。' },
  { title: '1492: Conquest of Paradise', zh: '1492：征服天堂', sub: 'voyage', isTrueStory: true, era: 'sail', faction: 'es', boost: 28, quote: '范吉利斯史诗配乐伴随哥伦布船队驶向新大陆，大航海时代最具仪式感的银幕篇章。' },
  { title: 'Amistad (film)', zh: '勇者无惧', sub: 'voyage', isTrueStory: true, era: 'sail', faction: 'us', boost: 26, quote: '围绕1839年“阿米斯塔德号”纵帆船海上起义展开的震撼人权历史史诗。' },
  { title: 'The Last Voyage of the Demeter', zh: '德米特号：最后的航程', sub: 'voyage', era: 'ironclad', faction: 'us', boost: 22, quote: '取材《德古拉》航海日志篇章，黑夜风暴中商船船员在公海绝望求生的哥特恐怖片。' },
  { title: 'Open Water (film)', zh: '颤栗汪洋', sub: 'voyage', isTrueStory: true, era: 'modern', faction: 'us', boost: 22, quote: '潜水船意外遗漏两名潜水员于鲨鱼环伺的浩瀚公海，极简实拍引发深海恐惧。' },
  { title: 'Moana (2016 film)', zh: '海洋奇缘', sub: 'voyage', isOscar: true, era: 'ancient', faction: 'us', boost: 34, quote: '波利尼西亚少女扬起双体独木舟风帆冲破暗礁，歌颂古老星象航海文明的勇气。' },
  { title: 'The Little Mermaid (1989 film)', zh: '小美人鱼', sub: 'voyage', isOscar: true, era: 'sail', faction: 'us', boost: 34, quote: '海难帆船、暴风海啸与深海王宫交织的迪士尼复兴时代经典海洋童话。' },
];

const COUNTRY_QID_TO_FACTION: Record<string, FactionId> = {
  Q30: 'us', Q145: 'uk', Q16: 'uk', Q408: 'uk', Q664: 'uk',
  Q17: 'jp', Q183: 'de', Q43287: 'de', Q148: 'cn', Q8646: 'cn', Q865: 'cn',
  Q159: 'ru', Q15180: 'ru', Q142: 'fr', Q38: 'it', Q29: 'es', Q55: 'nl',
  Q884: 'kr', Q20: 'nordic', Q34: 'nordic', Q35: 'nordic', Q189: 'nordic', Q33: 'nordic',
};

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
        await sleep(800 * (attempt + 1));
        continue;
      }
      return (await res.json()) as T;
    } catch {
      await sleep(900 * (attempt + 1));
    }
  }
  return null;
}

async function fetchImageBuffer(url: string): Promise<Buffer | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    await pacer.waitTurn();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'image/*,*/*;q=0.8' },
        signal: AbortSignal.timeout(22000),
      });
      if (res.status === 429 || res.status === 503) {
        const ra = Number(res.headers.get('retry-after')) || 6;
        pacer.onRateLimited(ra);
        continue;
      }
      if (res.status === 404 || res.status === 403) return null;
      if (!res.ok) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      const ct = res.headers.get('content-type') || '';
      if (!ct.startsWith('image/')) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1024) return null;
      pacer.onSuccess();
      return buf;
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

function inferEraFromYear(year: number): NavalEra {
  if (year < 1923) return 'dreadnought';
  if (year <= 1945) return 'ww2';
  if (year <= 1991) return 'cold_war';
  return 'modern';
}

async function fetchEnCategoryMembers(category: string, limit = 120): Promise<string[]> {
  const url =
    `https://en.wikipedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(category)}` +
    `&cmnamespace=0&cmlimit=${limit}&format=json`;
  const data = await fetchJson<{ query?: { categorymembers?: Array<{ title: string }> } }>(url);
  return (data?.query?.categorymembers || []).map((m) => m.title);
}

interface EnFilmPage {
  title: string;
  qid?: string;
  zhTitle?: string;
  thumbUrl?: string;
  pageimage?: string;
  extract?: string;
}

async function fetchEnFilmPages(titles: string[]): Promise<Map<string, EnFilmPage>> {
  const out = new Map<string, EnFilmPage>();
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
    const aliases = new Map<string, string[]>();
    for (const r of [...(data.query.normalized || []), ...(data.query.redirects || [])]) {
      const a = aliases.get(r.to) || [];
      a.push(r.from);
      if (aliases.has(r.from)) a.push(...(aliases.get(r.from) || []));
      aliases.set(r.to, a);
    }
    for (const p of Object.values(data.query.pages)) {
      if (!p.pageid) continue;
      const info: EnFilmPage = {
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
    await sleep(140);
  }
  return out;
}

interface WdFilmEntity {
  qid: string;
  zhLabel: string;
  enLabel: string;
  zhDesc: string;
  enDesc: string;
  sitelinks: number;
  releaseYear?: number;
  countryQids: string[];
  directorQids: string[];
  p18?: string;
  zhWikiTitle?: string;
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

function parseWdString(claim: unknown): string | undefined {
  try {
    return (claim as Array<{ mainsnak?: { datavalue?: { value?: string } } }>)[0]
      ?.mainsnak?.datavalue?.value;
  } catch {
    return undefined;
  }
}

async function fetchWdFilms(qids: string[]): Promise<Map<string, WdFilmEntity>> {
  const out = new Map<string, WdFilmEntity>();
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
      const claims = ent.claims || {};
      out.set(ent.id, {
        qid: ent.id,
        zhLabel:
          ent.labels?.['zh-hans']?.value ||
          ent.labels?.['zh-cn']?.value ||
          ent.labels?.zh?.value ||
          '',
        enLabel: ent.labels?.en?.value || ent.id,
        zhDesc:
          ent.descriptions?.['zh-hans']?.value ||
          ent.descriptions?.['zh-cn']?.value ||
          ent.descriptions?.zh?.value ||
          '',
        enDesc: ent.descriptions?.en?.value || '',
        sitelinks: ent.sitelinks ? Object.keys(ent.sitelinks).length : 0,
        releaseYear: parseWdYear(claims.P577),
        countryQids: parseWdItemIds(claims.P495),
        directorQids: parseWdItemIds(claims.P57),
        p18: parseWdString(claims.P18),
        zhWikiTitle: ent.sitelinks?.zhwiki?.title,
      });
    }
    await sleep(140);
  }
  return out;
}

async function fetchDirectorLabels(qids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const uniq = Array.from(new Set(qids.filter((q) => /^Q\d+$/.test(q))));
  for (let i = 0; i < uniq.length; i += 45) {
    const batch = uniq.slice(i, i + 45);
    const url =
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch.join('|')}` +
      `&props=labels&languages=zh-hans|zh-cn|zh|en&format=json`;
    const data = await fetchJson<{
      entities?: Record<string, { id: string; labels?: Record<string, { value: string }> }>;
    }>(url);
    if (!data?.entities) continue;
    for (const ent of Object.values(data.entities)) {
      const label =
        ent.labels?.['zh-hans']?.value ||
        ent.labels?.['zh-cn']?.value ||
        ent.labels?.zh?.value ||
        ent.labels?.en?.value ||
        '';
      if (label) out.set(ent.id, label);
    }
    await sleep(120);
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
    const rev = new Map<string, string[]>();
    for (const n of [...(data.query.normalized || []), ...(data.query.redirects || [])]) {
      const arr = rev.get(n.to) || [];
      arr.push(n.from);
      rev.set(n.to, arr);
    }
    for (const p of Object.values(data.query.pages)) {
      if (!p.title || !p.extract) continue;
      const cleaned = cleanWikiText(p.extract, 130);
      out.set(p.title, cleaned);
      for (const orig of rev.get(p.title) || []) out.set(orig, cleaned);
    }
    await sleep(130);
  }
  return out;
}

async function fileValidWebp(diskPath: string): Promise<boolean> {
  try {
    const st = await fs.stat(diskPath);
    return st.size >= 2048 && st.size <= 55 * 1024;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  console.log('\n[Media-Cinema] Collecting Classic Maritime, Naval Warfare, Submarine & Pirate Films...');
  await fs.mkdir(OUT_IMG_DIR, { recursive: true });

  const seedMap = new Map<string, FilmSeed>();
  for (const s of CURATED_FILMS) seedMap.set(s.title, s);

  const catSpec: Array<{ cat: string; sub: FilmSubgenre; isSub?: boolean; limit: number }> = [
    { cat: 'Category:World_War_II_naval_films', sub: 'naval_war', limit: 60 },
    { cat: 'Category:Submarine_films', sub: 'naval_war', isSub: true, limit: 80 },
    { cat: 'Category:Pirate_films', sub: 'pirate', limit: 110 },
    { cat: 'Category:Films_set_on_ships', sub: 'voyage', limit: 120 },
  ];

  const catMeta = new Map<string, { sub: FilmSubgenre; isSub: boolean }>();
  for (const cs of catSpec) {
    const members = await fetchEnCategoryMembers(cs.cat, cs.limit);
    for (const m of members) {
      if (/^List of |^Category:/i.test(m)) continue;
      if (!catMeta.has(m)) catMeta.set(m, { sub: cs.sub, isSub: Boolean(cs.isSub) });
    }
    await sleep(120);
  }

  const allTitles = Array.from(new Set([...seedMap.keys(), ...catMeta.keys()]));
  console.log(`  Querying ${allTitles.length} candidate films (${seedMap.size} curated + ${catMeta.size} category)...`);

  const enPages = await fetchEnFilmPages(allTitles);
  const qids = Array.from(
    new Set(Array.from(enPages.values()).map((p) => p.qid).filter((q): q is string => Boolean(q))),
  );
  console.log(`  Hydrating ${qids.length} film entities from Wikidata...`);
  const wdMap = await fetchWdFilms(qids);

  interface FilmCandidate {
    qid: string;
    slug: string;
    nameZh: string;
    nameEn: string;
    sub: FilmSubgenre;
    isSubmarine: boolean;
    isTrueStory: boolean;
    isOscar: boolean;
    era: NavalEra;
    faction: FactionId;
    year: number;
    sitelinks: number;
    score: number;
    directorQid?: string;
    zhWikiTitle?: string;
    enExtract: string;
    quoteSeed?: string;
    imgUrl: string;
    sourceTitle: string;
    sourceUrl: string;
  }

  const bySub: Record<FilmSubgenre, FilmCandidate[]> = {
    naval_war: [],
    pirate: [],
    voyage: [],
  };
  const seenKey = new Set<string>();

  for (const queryTitle of allTitles) {
    const page = enPages.get(queryTitle);
    if (!page) continue;
    const key = page.qid || page.title;
    if (seenKey.has(key)) continue;

    const seed = seedMap.get(queryTitle) || seedMap.get(page.title);
    const wd = page.qid ? wdMap.get(page.qid) : undefined;
    const cm = catMeta.get(queryTitle) || catMeta.get(page.title);
    const sub: FilmSubgenre = seed?.sub || cm?.sub || 'voyage';

    // Choose film poster (prefer enwiki pageimage theatrical poster, else Commons P18)
    let imgUrl = '';
    let sourceTitle = page.title;
    if (page.thumbUrl && page.pageimage && !BAD_FILE_REGEX.test(page.pageimage)) {
      imgUrl = page.thumbUrl;
      sourceTitle = `Wikipedia Film Poster: ${page.pageimage}`;
    } else if (wd?.p18 && !BAD_FILE_REGEX.test(wd.p18)) {
      imgUrl = commonsThumbUrl(wd.p18, 500);
      sourceTitle = `Wikimedia Commons: ${wd.p18}`;
    } else {
      continue;
    }

    const sl = wd?.sitelinks ?? (seed ? 25 : 2);
    // For non-curated category films, keep only notable illustrated films (sitelinks >= 7 or has Chinese title)
    const rawZh = seed?.zh || wd?.zhLabel || page.zhTitle || '';
    if (!seed && sl < 7 && !hasCjk(rawZh)) continue;

    seenKey.add(key);
    const year = wd?.releaseYear || Number(/\b(19\d\d|20[0-2]\d)\b/.exec(page.title)?.[1]) || 1985;
    const cleanEn = page.title.replace(/\s*\([^)]*film[^)]*\)$/i, '').trim();
    const nameZh = (rawZh || cleanEn).replace(/\s*\([^)]*电影[^)]*\)$/, '').trim();

    let faction: FactionId = seed?.faction || 'us';
    if (!seed?.faction && wd?.countryQids) {
      for (const cq of wd.countryQids) {
        if (COUNTRY_QID_TO_FACTION[cq]) {
          faction = COUNTRY_QID_TO_FACTION[cq];
          break;
        }
      }
    }

    const isSubmarine =
      Boolean(seed?.isSubmarine) ||
      Boolean(cm?.isSub) ||
      /\b(submarine|u-boat|u-\d+|sub|periscope|红十月|潜艇|海底)\b/i.test(`${page.title} ${page.extract || ''}`);

    const era: NavalEra =
      seed?.era ||
      (sub === 'pirate'
        ? 'sail'
        : /\b(world war ii|wwii|ww2|194\d|bismarck|midway|pearl harbor|dunkirk|u-boat)\b/i.test(page.extract || '')
          ? 'ww2'
          : inferEraFromYear(year));

    const score = sl + (seed?.boost || 0) + (hasCjk(nameZh) ? 4 : 0);
    const slug = `${slugify(cleanEn)}_${year}`.replace(/^_/, '');

    bySub[sub].push({
      qid: page.qid || '',
      slug,
      nameZh,
      nameEn: cleanEn,
      sub,
      isSubmarine,
      isTrueStory: Boolean(seed?.isTrueStory),
      isOscar: Boolean(seed?.isOscar),
      era,
      faction,
      year,
      sitelinks: sl,
      score,
      directorQid: wd?.directorQids[0],
      zhWikiTitle: wd?.zhWikiTitle || page.zhTitle,
      enExtract: page.extract || '',
      quoteSeed: seed?.quote,
      imgUrl,
      sourceTitle,
      sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    });
  }

  bySub.naval_war.sort((a, b) => b.score - a.score);
  bySub.pirate.sort((a, b) => b.score - a.score);
  bySub.voyage.sort((a, b) => b.score - a.score);

  const selected: FilmCandidate[] = [
    ...bySub.naval_war.slice(0, TARGET_NAVAL_WAR),
    ...bySub.pirate.slice(0, TARGET_PIRATE),
    ...bySub.voyage.slice(0, TARGET_VOYAGE),
  ];

  console.log(
    `  Selected ${Math.min(bySub.naval_war.length, TARGET_NAVAL_WAR)} naval_war + ${Math.min(bySub.pirate.length, TARGET_PIRATE)} pirate + ${Math.min(bySub.voyage.length, TARGET_VOYAGE)} voyage = ${selected.length} films.`,
  );

  // Hydrate Chinese director names & zhwiki summaries ONLY for selected films
  const dirQids = selected.map((f) => f.directorQid).filter((q): q is string => Boolean(q));
  const zhTitles = selected.map((f) => f.zhWikiTitle).filter((t): t is string => Boolean(t));
  const [dirLabels, zhExtracts] = await Promise.all([
    fetchDirectorLabels(dirQids),
    fetchZhWikiExtracts(zhTitles),
  ]);

  // Rank-based rarity assignment (UR ~2.8%, SSR ~9.5%, SR ~26.5%, R ~33%, N ~28%)
  const ranked = [...selected].sort((a, b) => b.score - a.score);
  const total = ranked.length;
  const urCut = Math.max(4, Math.round(total * 0.028));
  const ssrCut = urCut + Math.max(12, Math.round(total * 0.095));
  const srCut = ssrCut + Math.round(total * 0.265);
  const rCut = srCut + Math.round(total * 0.33);
  const rarityMap = new Map<FilmCandidate, RarityTier>();
  ranked.forEach((f, idx) => {
    let r: RarityTier = 0;
    if (idx < urCut) r = 4;
    else if (idx < ssrCut) r = 3;
    else if (idx < srCut) r = 2;
    else if (idx < rCut) r = 1;
    rarityMap.set(f, r);
  });

  const keptFiles = new Set<string>();
  const finalCards: NavalCard[] = [];
  const usedIds = new Set<string>();

  let cursor = 0;
  let downloaded = 0;
  let reused = 0;
  let failed = 0;

  async function worker() {
    while (cursor < selected.length) {
      const f = selected[cursor++];
      let idSlug = f.slug;
      let id = `cin:battle:${idSlug}`;
      if (usedIds.has(id)) {
        idSlug = `${idSlug}_${f.qid.toLowerCase() || cursor}`;
        id = `cin:battle:${idSlug}`;
      }
      usedIds.add(id);

      const relImg = `assets/cards/cinema/battle/${idSlug}.webp`;
      const diskPath = path.join(ROOT, 'public', relImg);

      let ok = await fileValidWebp(diskPath);
      if (ok) {
        reused += 1;
      } else {
        const raw = await fetchImageBuffer(f.imgUrl);
        if (raw) {
          try {
            const webp = await compressArtworkToCardWebp(raw, {
              bgR: 20,
              bgG: 14,
              bgB: 24,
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

      if ((downloaded + reused) % 25 === 0) {
        console.log(`    ... cinema poster progress: ${downloaded + reused}/${selected.length} (dl=${downloaded}, reused=${reused}, fail=${failed})`);
      }

      keptFiles.add(relImg);
      const rarity = rarityMap.get(f) ?? 1;
      const base = 52 + rarity * 9;
      const radar: RadarStats = [
        clamp(base + (f.sub === 'naval_war' ? 12 : 6), 40, 99),
        clamp(base + (f.isSubmarine ? 14 : 8), 40, 99),
        clamp(base + (f.isOscar ? 10 : 4), 42, 99),
        clamp(base + (rarity >= 3 ? 10 : 4), 42, 99),
        clamp(base + (f.isOscar ? 12 : 6), 44, 99),
        clamp(64 + rarity * 8 + Math.min(10, Math.floor(f.sitelinks / 15)), 54, 100),
      ];

      const traitIds: string[] = [];
      if (rarity >= 4) traitIds.push('cin:trait:silver_classic');
      if (f.sub === 'naval_war') {
        traitIds.push(f.isSubmarine ? 'cin:trait:sub_tension' : 'cin:trait:naval_epic');
      } else if (f.sub === 'pirate') {
        traitIds.push('cin:trait:pirate_swag');
      } else {
        traitIds.push(f.isTrueStory ? 'cin:trait:ocean_disaster' : 'cin:trait:poetic_sea');
      }
      if (f.isTrueStory && traitIds.length < 3) traitIds.push('cin:trait:true_story');
      else if (f.isOscar && traitIds.length < 3) traitIds.push('cin:trait:oscar_craft');
      else if (traitIds.length < 2) traitIds.push('cin:trait:poetic_sea');

      const genreLabel =
        f.sub === 'naval_war'
          ? f.isSubmarine
            ? '深海潜艇悬疑大片'
            : '银幕海战史诗'
          : f.sub === 'pirate'
            ? '海盗与奇幻航海冒险'
            : '远洋史诗与海难电影';

      const director = f.directorQid ? dirLabels.get(f.directorQid) : undefined;
      const zhExt = f.zhWikiTitle ? zhExtracts.get(f.zhWikiTitle) : undefined;
      const summary =
        zhExt ||
        f.quoteSeed ||
        cleanWikiText(f.enExtract || `《${f.nameZh}》（${f.year}），${genreLabel}经典电影作品。`, 132);
      const quote = f.quoteSeed || summary;

      const silId =
        f.sub === 'pirate'
          ? 'battle_sail_clash'
          : f.sub === 'naval_war'
            ? f.isSubmarine
              ? 'battle_fleet_line'
              : 'battle_carrier_air'
            : 'battle_sail_clash';

      const displayName = hasCjk(f.nameZh) ? `《${f.nameZh}》` : f.nameZh;

      const card: NavalCard = {
        id,
        moduleId: 'media-cinema',
        category: 'battle',
        name: displayName,
        nameEn: `${f.nameEn} (${f.year})`,
        subtitle: `${f.year} · ${genreLabel}`,
        era: f.era,
        faction: f.faction,
        rarity,
        yearStart: f.year,
        yearEnd: f.year,
        radar,
        traitIds,
        synergyTags: ['mod:media-cinema', `cin:${f.sub}`],
        snapshots: [
          {
            year: f.year,
            title: `${f.year} 银幕公映`,
            quote,
          },
        ],
        summary,
        media: {
          origin: 'historical_art',
          imagePath: relImg,
          silhouetteId: silId,
          accentColor: f.sub === 'naval_war' ? '#2563eb' : f.sub === 'pirate' ? '#d97706' : '#e11d48',
          credit: {
            license: 'GAME_FAN_NONCOMMERCIAL',
            author: director ? `Dir. ${director} / Film Studio (Non-commercial archive)` : 'Film Studio / Wikipedia (Non-commercial archive)',
            sourceTitle: f.sourceTitle,
            sourceUrl: f.sourceUrl,
          },
        },
        detail: {
          theater: `${genreLabel} · ${f.year}年`,
          dateText: `${f.year}年上映`,
          belligerents: [genreLabel, f.isTrueStory ? '真实历史/海难改编' : '银幕原创/名著改编'],
          outcome: f.isOscar ? '影史获奖经典航海电影' : '世界影史航海题材代表作',
          keyParticipants: [
            ...(director ? [`导演：${director}`] : []),
            `原名：${f.nameEn}`,
          ],
        },
      };
      finalCards.push(card);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  finalCards.sort((a, b) => b.rarity - a.rarity || b.yearStart - a.yearStart || a.id.localeCompare(b.id));

  await fs.mkdir(path.dirname(OUT_JSON), { recursive: true });
  await fs.writeFile(OUT_JSON, JSON.stringify(finalCards, null, 2), 'utf-8');

  // Prune orphan WebPs in cinema dir
  try {
    const entries = await fs.readdir(OUT_IMG_DIR, { withFileTypes: true });
    for (const e of entries) {
      if (!e.isFile() || !e.name.endsWith('.webp')) continue;
      const full = path.join(OUT_IMG_DIR, e.name);
      const rel = path.relative(path.join(ROOT, 'public'), full).replace(/\\/g, '/');
      if (!keptFiles.has(rel)) await fs.unlink(full);
    }
  } catch {
    // ignore
  }

  const byRarity = [0, 0, 0, 0, 0];
  const byTag = { naval_war: 0, pirate: 0, voyage: 0 };
  for (const c of finalCards) {
    byRarity[c.rarity] += 1;
    if (c.synergyTags.includes('cin:naval_war')) byTag.naval_war += 1;
    if (c.synergyTags.includes('cin:pirate')) byTag.pirate += 1;
    if (c.synergyTags.includes('cin:voyage')) byTag.voyage += 1;
  }

  console.log('\n=== media-cinema Sync Complete ===');
  console.log(`  Total Film Cards          : ${finalCards.length} (downloaded=${downloaded}, reused=${reused}, failed=${failed})`);
  console.log(`  Naval War / Pirate / Voy  : ${byTag.naval_war} / ${byTag.pirate} / ${byTag.voyage}`);
  console.log(`  Rarity N/R/SR/SSR/UR      : ${byRarity.join(' / ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
