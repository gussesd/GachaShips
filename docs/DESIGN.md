# OpenCard · 全海战史抽卡图鉴 — 详细设计文档（GDD & 技术架构规范 v1.0）

> **项目定位**：面向 GitHub 公开部署的纯前端、零后端、模块化 **全海战史抽卡与收藏图鉴 Web 应用**。  
> **核心理念**：借鉴《1 in 100 Billion》的 3D 金属箔撕包仪式感、6 维雷达图、服役/人生快照叙事、图鉴成就与离线 JSON 存档机制，**100% 独立干净重写**，将题材拓展为跨越 3,000+ 年的人类海战史全景合集（舰船、装备、名将、战役），并以**可插拔模块**方式接入游戏专题内容（首发《战舰世界 / WoWS》游戏舰船视觉模块）。

---

## 1. 产品范围与设计原则

### 1.1 内容全景（双轨道隔离设计）

项目采用 **「史实档案主库 + 可插拔游戏专题模块」** 的双轨道架构，在视觉、图鉴、卡包与版权协议上明确区分，避免史实考据与游戏设定混淆：

| 轨道 | 模块 ID | 涵盖内容 | 视觉素材来源 | 版权与部署策略 |
| --- | --- | --- | --- | --- |
| **史实档案主库** | `history-core` | 古代桨帆船、风帆战列舰、蒸汽铁甲舰、前无畏/无畏舰、二战主力舰、冷战核潜艇/导弹舰、现代蓝水舰、海战装备与科技、海战历史人物、经典海战 | 筛选公有领域（PD / CC0 / CC-BY-SA）历史实拍、名画与线图，**离线压缩为 WebP 部署在同域名下** + 本地 SVG 海军剪影 | 100% 开源合规，随主仓库公开部署 |
| **游戏专题模块** | `game-wows` | 《战舰世界》游戏体系舰船（真实舰的游戏 3D 渲染版、图纸船、超战、金币/特种船），**与真实历史照片明确区分** | 游戏内舰船渲染图/侧视图，经离线脚本整理压为 WebP 部署在同域名隔离目录 | 独立模块目录与 `NOTICE` 声明（非商粉丝工具、Wargaming 归属），支持编译期与运行期一键开关 |

### 1.2 核心非功能约束

- **公开开源部署**：代码层 100% 原创（Vite + TypeScript + Canvas 2D + WebGL + Web Audio），采用 **MIT License**；不直接复制 `100bcards.com` 源码或素材。
- **零后端静态托管**：构建产物为纯静态资源，直接部署至 **GitHub Pages**（或 Cloudflare Pages / 自建同域静态服务器）。
- **无像素画风**：彻底弃用像素风，全面采用 **「同域名压缩原图（WebP） + 海军识别手册矢量蓝图剪影（SVG）」** 双模视觉。
- **离线可用与无 CORS 污染**：所有展示图片位于同域名下，彻底消除外链失效、防盗链与 Canvas 导出分享卡时的跨域污染（Tainted Canvas）问题。

---

## 2. 系统总体架构与目录边界

### 2.1 严格单向分层架构

严格遵循「单向依赖 + 文件夹总接口（`index.ts`）」原则，禁止跨职责域直连内部文件：

```mermaid
flowchart TD
    APP["app/ 启动装配与状态协调"] --> UI["ui/ 视图与交互层"]
    APP --> RENDER["render/ 3D撕包·卡面·剪影·音效引擎"]
    APP --> ENGINE["engine/ 抽卡·评分·快照·保底·羁绊·存档引擎"]
    APP --> MODULES["modules/ 可插拔内容模块注册表"]
    UI -->|"只读查询/派发意图"| ENGINE
    UI -->|"调用绘制能力"| RENDER
    RENDER -->|"只读卡牌数据"| DATA["data/ 类型契约·基础配置·静态清单"]
    ENGINE --> MODULES
    MODULES --> DATA
    ENGINE --> DATA
```

### 2.2 职责域总接口约定

| 职责域目录 | 唯一对外总接口 | 核心职责 | 严禁事项 |
| --- | --- | --- | --- |
| `src/data/` | `src/data/index.ts` | 全部 TypeScript 领域类型、时代/阵营/品类常量、默认配置与资源路径解析 | 禁止依赖上层逻辑或 DOM |
| `src/modules/` | `src/modules/index.ts` | 模块注册表 `ModuleRegistry`，聚合已启用的内容包（`history-core`、`game-wows` 等） | 禁止承载抽卡/UI 业务逻辑 |
| `src/engine/` | `src/engine/index.ts` | 抽卡概率与保底、评分计算、服役快照生成、羁绊检测、等级与奖杯、存档导入导出 | 禁止依赖 DOM、Canvas、WebGL |
| `src/render/` | `src/render/index.ts` | WebGL 3D 撕包金属箔、双模卡面渲染（原图/剪影）、雷达图 SVG、分享码画布、粒子与 Web Audio 合成音效 | 禁止修改存档或抽卡状态 |
| `src/ui/` | `src/ui/index.ts` | 首页抽卡台、卡包市场、图鉴筛选、卡牌详情弹窗、奖杯墙、设置与存档管理 | 禁止直接计算概率或绕过 `engine` 改存档 |
| `src/app/` | `src/app/main.ts` | 应用生命周期、依赖注入、事件总线、语言与视图模式切换 | 不堆叠具体业务算法 |

### 2.3 仓库规划目录树

```text
OpenCard/
├── docs/
│   └── DESIGN.md                     # 本文档（详细设计蓝图）
├── public/
│   └── assets/
│       ├── cards/
│       │   ├── history/              # 史实公有领域 WebP 原图（按 ship/equipment/figure/battle 分目录）
│       │   └── wows/                 # 游戏模块 WebP 渲染图（独立目录，可按需构建排除）
│       ├── silhouettes/              # 海军识别手册风格 SVG 矢量剪影库
│       └── fonts/                    # 按需精简的静态字体（或系统字体栈优先）
├── content/
│   ├── history-core/                 # 史实主模块 JSON 数据包（按时代/品类拆分）
│   │   ├── manifest.json
│   │   ├── ships/*.json
│   │   ├── equipment/*.json
│   │   ├── figures/*.json
│   │   ├── battles/*.json
│   │   ├── packs.json
│   │   ├── traits.json
│   │   ├── synergies.json
│   │   └── assets-credit.json        # 逐张图片的版权协议、作者、原始链接清单
│   └── game-wows/                    # 战舰世界专题模块数据包（独立目录）
│       ├── NOTICE.md                 # Wargaming 非商粉丝工具声明
│       ├── manifest.json
│       ├── ships/*.json
│       ├── packs.json
│       ├── traits.json
│       └── synergies.json
├── scripts/                          # 离线构建与素材管线工具（不进入前端包）
│   ├── fetch-wikimedia.ts            # 从 Wikimedia Commons 拉取公有领域原图与版权元数据
│   ├── sync-wows.ts                  # 从 Wargaming API / 本地包同步游戏舰船数据与渲染图
│   ├── compress-assets.ts            # Sharp 批量裁剪缩放并压缩为 672×352 WebP
│   └── validate-content.ts           # CI 强校验：JSON Schema、ID 唯一性、图片存在性、版权字段完整性
├── src/
│   ├── data/
│   ├── modules/
│   ├── engine/
│   ├── render/
│   ├── ui/
│   └── app/
├── .github/workflows/deploy.yml      # 自动校验 + 类型检查 + 构建 + GitHub Pages 部署
├── AI-MEMORY.md
├── OVERVIEW.md
├── REGISTRY.md
└── GLOSSARY.md
```

---

## 3. 统一数据规范（Data Specification）

### 3.1 核心枚举体系

#### 1) 卡牌大类（`CardCategory`）
- `ship`：舰船（含古船、风帆、蒸汽铁甲、近代战舰、现代舰、图纸/游戏舰）
- `equipment`：海战装备与科技（舰炮、鱼雷、导弹、雷达声呐、动力装甲、舰载机、古海战武器）
- `figure`：海战历史人物（名将、舰长、航海家、总设计师、著名水兵）
- `battle`：经典海战与战术转折点（作为稀有事件卡与羁绊锚点）

#### 2) 海战时代分期（`NavalEra`）
| 枚举值 | 中文时代名 | 年代跨度 | 代表元素 |
| --- | --- | --- | --- |
| `ancient` | 古代桨帆时代 | 公元前 1200 – 1450 | 三列桨战船、楼船、龟船雏形、希腊火、撞角、提米斯托克利 |
| `sail` | 大航海与风帆时代 | 1451 – 1850 | 盖伦帆船、一级风帆战列舰、宝船/福船、卡隆炮、郑和、纳尔逊 |
| `ironclad` | 蒸汽与铁甲时代 | 1851 – 1905 | 铁甲舰、定远/致远、前无畏舰、白头鱼雷、邓世昌、东乡平八郎 |
| `dreadnought` | 无畏舰与一战时代 | 1906 – 1922 | 无畏号、战列巡洋舰、U 艇、日德兰海战、杰利科、希佩尔 |
| `ww2` | 钢铁巨兽·二战时代 | 1923 – 1945 | 大和、密苏里、俾斯麦、企业、九三式氧雷、链式雷达、尼米兹 |
| `cold_war` | 冷战导弹与核海时代 | 1946 – 1991 | 鹦鹉螺号、基洛夫、企业(CVN-65)、飞鱼导弹、宙斯盾、戈尔什科夫 |
| `modern` | 现代蓝水时代 | 1992 – 至今 | 055、伯克级、福特级、垂发相控阵、无人作战艇 |
| `blueprint` | 纸面幻影·方案时代 | 跨年代未完工/图纸 | H-44、A-150、蒙大拿、狮级、游戏原创超战方案 |

#### 3) 阵营 / 海军派系（`FactionId`）
`uk`（皇家海军）、`us`（美国海军）、`jp`（日本海军）、`de`（德国海军）、`cn`（中国海军）、`ru`（苏俄海军）、`fr`（法国海军）、`it`（意大利海军）、`es`（西班牙/无敌舰队）、`nl`（荷兰海军）、`kr`（朝鲜水师/韩国）、`med_ancient`（古地中海城邦/罗马/奥斯曼）、`nordic`（北欧/维京）、`pan_asia`（泛亚/其他）、`pan_america`（泛美）、`intl`（跨国/通用科技）。

#### 4) 视觉来源标识（`VisualOrigin`）
- `historical_photo`：真实历史照片
- `historical_art`：公有领域历史油画/版画/线图（用于无摄影术的古代与风帆时代）
- `game_render`：游戏内渲染图（如 WoWS 船只模型渲染，**前端必须显示独立徽标并区分边框配色**）
- `silhouette_only`：仅矢量海军识别剪影（适用于无可靠公有领域原图的冷门船/早期图纸）

### 3.2 统一卡牌信封与分类扩展（TypeScript Schema）

```ts
export type RarityTier = 0 | 1 | 2 | 3 | 4; // 0=N, 1=R, 2=SR, 3=SSR, 4=UR
export type CardCategory = 'ship' | 'equipment' | 'figure' | 'battle';
export type VisualOrigin = 'historical_photo' | 'historical_art' | 'game_render' | 'silhouette_only';

/** 6 维雷达数值：统一为 0~100 整数，轴标签由 category 动态映射 */
export type RadarStats = [number, number, number, number, number, number];

/** 历史/服役节点快照（还原 100bcards 的“抽到某一瞬间”叙事） */
export interface TimelineSnapshot {
  year: number;             // 节点年份（负数代表公元前，如 -480）
  month?: number;           // 1~12 可选
  title: string;            // 例：“丹麦海峡交火前夕” / “特拉法尔加升起旗语”
  quote: string;            // 该时刻的电报、舰员心愿、日志或名言
  rarityShift?: 0 | 1;      // 极少数传奇高光快照可触发 +1 评分加成（不破坏卡池基准）
  weight?: number;          // 抽到该快照的相对权重，默认 1
}

export interface MediaAsset {
  origin: VisualOrigin;
  /** 同域名相对路径，如 "assets/cards/history/ship/yamato.webp"；若无原图则为空 */
  imagePath?: string;
  /** 必填：矢量剪影 ID，如 "bb_ww2_yamato" 或通用型 "bb_generic" */
  silhouetteId: string;
  /** 剪影/卡片主色调提示（如 "#1e3a5f"） */
  accentColor?: string;
  /** 版权与溯源清单（CI 校验：有 imagePath 时必填） */
  credit?: {
    license: 'PD' | 'CC0' | 'CC-BY' | 'CC-BY-SA' | 'GAME_FAN_NONCOMMERCIAL';
    author: string;
    sourceTitle: string;
    sourceUrl?: string;
  };
}

export interface CardBase {
  /** 全局唯一 ID，命名规范: "<module>:<category>:<slug>"，如 "hist:ship:yamato" */
  id: string;
  moduleId: string;                 // "history-core" | "game-wows"
  category: CardCategory;
  name: string;                     // 中文名
  nameEn: string;                   // 英文/原名
  subtitle?: string;                // 副标题，如 “大和级一番舰” / “日德兰幽灵”
  era: NavalEra;
  faction: FactionId;
  rarity: RarityTier;               // 基础稀有度（N/R/SR/SSR/UR）
  yearStart: number;                // 下水/研制/出生年（负数=公元前）
  yearEnd: number | null;           // 战沉/退役/淘汰/逝世年；null 表示现役或未完工
  radar: RadarStats;                // 6 维数值（0~100）
  traitIds: string[];               // 词条/天赋 ID（1~4 个）
  synergyTags: string[];            // 羁绊标签，如 ["battle:midway", "class:yorktown"]
  snapshots: TimelineSnapshot[];    // 1~N 个可抽出的历史/服役快照
  summary: string;                  // 简短百科简介（≤120 字）
  media: MediaAsset;
  /** 可选跨模块互链：例如 WoWS 版大和链接到史实版大和，便于图鉴一键对照 */
  linkedCardId?: string;
}
```

#### 四大品类 6 维雷达轴映射 & 专属扩展字段

| 品类 | 6 维雷达轴标签（索引 0 → 5） | 专属扩展字段（`detail`） |
| --- | --- | --- |
| **`ship`（舰船）** | `火力 / 防护 / 机动 / 隐蔽侦测 / 远程投送 / 历史声望` | `shipType`（桨帆/风帆/铁甲/战列/航母/重巡/轻巡/驱逐/潜艇/现代驱护/特种）、`shipClassName`、`displacementTons?`、`speedKnots?`、`mainArmament`、`fate`（`sunk \| scrapped \| museum \| active \| cancelled \| blueprint`）、`gameMeta?`（仅游戏模块：`tier: 1..11`、`acquisition: 'tech' \| 'premium' \| 'coal' \| 'steel' \| 'research' \| 'supership'`、`consumables: string[]`） |
| **`equipment`（装备）** | `威力 / 射程 / 精度火控 / 可靠性 / 技术跨度 / 战局影响` | `equipType`（`gun \| torpedo \| missile \| sensor \| aircraft \| propulsion \| armor \| ancient_weapon`）、`specSummary`（如 `460mm L/45`）、`notableCarriers: string[]` |
| **`figure`（人物）** | `战术 / 战略 / 统御 / 胆略 / 运气 / 历史声望` | `role`（`admiral \| captain \| designer \| explorer \| corsair`）、`rankTitle`、`flagships: string[]`、`notableBattles: string[]` |
| **`battle`（战役）** | `规模 / 烈度 / 战术价值 / 历史转折 / 科技代差 / 知名度` | `theater`（海域）、`dateText`、`belligerents: string[]`、`outcome`、`keyParticipants: string[]` |

### 3.3 存档与分享码数据结构

```ts
export interface SaveDataV1 {
  schemaVersion: 1;
  updatedAt: number;
  settings: {
    visualMode: 'auto' | 'silhouette';   // auto=优先原图无图剪影，silhouette=纯海军剪影
    enabledModules: string[];            // 例: ["history-core", "game-wows"]
    soundEnabled: boolean;
    reducedMotion: boolean;
  };
  player: {
    level: number;
    expCells: number;                    // 0~9，满 10 格升级（沿用 100bcards 经典十格充能）
    pendingChests: number;               // 待领升级宝箱数
    totalDraws: number;
    streakDays: number;
    lastOpenDate: string;                // YYYY-MM-DD
  };
  pity: {
    sinceSR: number;                     // 距上次 SR+ 抽数
    sinceSSR: number;                    // 距上次 SSR+ 抽数
    sinceUR: number;                     // 距上次 UR 抽数
  };
  packs: Record<string, number>;         // 持有卡包数量，如 { "pack:all_eras": 10 }
  /** 已抽到的卡片实例：保留抽到的快照索引、首次获取时间、重复次数与最高分 */
  collection: Record<string, {
    cardId: string;
    bestScore: number;
    bestSnapshotIdx: number;
    count: number;
    firstObtainedAt: number;
    favorite: boolean;
  }>;
  unlockedSynergies: string[];
  trophyStats: Record<string, number>;
}
```

---

## 4. 同域名视觉资产管线与双模卡面设计

### 4.1 为什么同域名 WebP + SVG 剪影是最优解

1. **零 Canvas 跨域污染**：生成分享图（卡面 + 6 维雷达 + 12×12 分享位图码）时，`canvas.toDataURL()` 要求所有绘制图片满足同源或 CORS。同域名静态资源 100% 不触发跨域拦截。
2. **访问速度与稳定性**：部署在 GitHub Pages / 同域 CDN，彻底避免 Wikimedia 在部分网络环境下超时或 429 限流。
3. **史实图与游戏图一眼分清**：
   - **史实原图（`historical_photo` / `historical_art`）**：复古海图微颗粒滤镜 + 右上角 `[史实档案 · 1941]` 蚀刻章 + 底部小字可查看图片公有领域来源。
   - **游戏渲染图（`game_render` · WoWS）**：海港深蓝战术渐变底 + 金属徽章 `[游戏模块 · WoWS · X 级]`；若存在关联的史实卡（`linkedCardId`），详情页提供 **「对照历史实舰 ↔」** 一键跳转按钮。
   - **海军剪影模式（`silhouette`）**：深海军蓝/羊皮纸蓝图网格 + 动态雷达扫描线 + 纯净高对比度矢量侧视剪影（自动匹配该卡稀有度描边色）。

### 4.2 图片规格与仓库体积控制

| 资产类型 | 格式 | 标准分辨率 | 单张目标体积 | 500 张总计 | 1,500 张总计 |
| --- | --- | --- | --- | --- | --- |
| 卡面原图 / 游戏渲染图 | WebP (`q=80`, `effort=6`) | **672 × 352 px**（1.91:1，契合军舰修长轮廓） | 20 – 45 KB | ~17 MB | ~50 MB |
| 海军识别剪影 | 压缩 SVG（SVGO） | 矢量（viewBox `672 352`） | 1.5 – 4 KB | 约 45 种通用船型/装备/人物模板 + 专属名舰 ≈ **< 200 KB** | < 400 KB |

> **关键优化**：前端严格**按需懒加载**单张卡片 WebP（仅在开包揭晓或图鉴视口可见时请求），首屏 JS + CSS + 剪影总包体可控制在 **< 500 KB**，加载速度远快于原版 7.3 MB 单文件。

### 4.3 离线素材加工管线（`scripts/`）

1. `fetch-wikimedia.ts`：按配置清单读取 Wikimedia Commons API，仅筛选 `Public domain / CC0 / CC-BY / CC-BY-SA` 协议图片，自动写入 `assets-credit.json` 的作者、协议与原链接。
2. `sync-wows.ts`：面向游戏模块，支持从 Wargaming Encyclopedia API（或用户本地导出清单）拉取舰船元数据与船图，落地到隔离目录 `content/game-wows/` 与 `public/assets/cards/wows/`，不混入史实主库。
3. `compress-assets.ts`：使用 `sharp` 统一执行智能居中裁切（`672×352`）、去 EXIF、转 WebP 并输出体积报告。
4. `validate-content.ts`：作为 GitHub Actions 构建前强制闸门，若存在**缺失图片文件、缺版权字段、重复 ID、断裂羁绊引用**则直接阻断构建。

---

## 5. 抽卡数学模型、保底与评分公式

### 5.1 为什么重构原版概率引擎

原版 `100bcards` 面向 `100,000,000,000` 个程序化随机人物，采用大整数模运算映射排位；而全海战史大合集采用**「全实名精编卡池（每张卡都有真实史实/游戏考据价值）」**。因此采用**「两阶段抽卡模型」**：

$$\text{单抽流程} = \text{阶段 1（决定稀有度档位 } T \in \{0,1,2,3,4\}\text{）} \longrightarrow \text{阶段 2（在档位 } T \text{ 与卡包过滤池中按权重抽卡并抽取历史快照）}$$

### 5.2 五档稀有度与基础概率

| 档位 `T` | 标识 | 定位示例（史实 / 游戏模块） | 普通包初始权重（Lv.1） | 满级权重（Lv.100） |
| --- | --- | --- | --- | --- |
| `0` | **N（常见）** | 量产护卫艇、商船改武装船、常规火炮、基层名舰 / WoWS I–IV 级银币船 | 62.0% | 42.0% |
| `1` | **R（稀有）** | 知名驱逐/巡洋舰、经典舰载装备、著名舰长 / WoWS V–VII 级船 | 26.0% | 34.0% |
| `2` | **SR（超稀有）** | 主力战列舰/航母、改写战术的关键装备与名将 / WoWS VIII–IX 级与金币船 | 9.5% | 17.5% |
| `3` | **SSR（极稀有）** | 时代传奇名舰（俾斯麦/企业/胜利号/定远）、顶级名将 / WoWS X 级与钢铁研发船 | 2.2% | 5.5% |
| `4` | **UR（至臻）** | 海战史丰碑（大和/密苏里/无畏号/郑和宝船/纳尔逊/中途岛海战）/ WoWS 传奇超战 | 0.3% | 1.0% |

#### 等级成长插值公式（借鉴原版“越抽等级越高、出货越爽”的正反馈）

设玩家当前等级为 $L \in [1, 100]$，定义平滑成长进度 $p(L) = \left(\frac{\min(L, 100) - 1}{99}\right)^{0.85}$，各档位权重按起始值 $w_{\text{start}}[T]$ 到满级值 $w_{\text{full}}[T]$ 线性插值：

$$w(L, T) = w_{\text{start}}[T] + p(L) \cdot \left(w_{\text{full}}[T] - w_{\text{start}}[T]\right)$$

### 5.3 三层保底机制（透明可查）

1. **SR 必出保底（10 抽硬保底）**：当 `pity.sinceSR >= 9` 时，本次强制至少出 **SR（`T >= 2`）**，触发后 `sinceSR` 归零。
2. **SSR 软硬保底（50 抽起递增，70 抽必出）**：
   - 当 `pity.sinceSSR < 50`：按正常概率。
   - 当 $50 \le \text{sinceSSR} < 69$：每多 1 抽，SSR 额外概率 $+\Delta = 4.5\%$（从 N/R 池等比扣减）。
   - 当 `pity.sinceSSR >= 69`：本次强制至少出 **SSR（`T >= 3`）**。
3. **UR 保底（180 抽硬保底）**：当 `pity.sinceUR >= 179` 时，本次强制出 **UR（`T = 4`）**；黄金/至臻专包享有更高独立 UR 概率。

### 5.4 卡池内防重复软倾斜（提升全图鉴收集体验）

确定稀有度档位 $T$ 后，在满足当前卡包过滤条件（`era / faction / category / moduleId`）且属于档位 $T$ 的候选卡集合 $\mathcal{C}_T$ 中按权重抽样。若某卡已被收录，降低其重复权重以减轻“后期永远歪重复”的挫败感：

$$W(c) = W_{\text{base}}(c) \times \begin{cases} 1.0 & c \text{ 尚未收录} \\ \max(0.25,\; 0.55^{\text{count}(c)}) & c \text{ 已收录} \end{cases}$$

> **空桶兜底原则**：如果某个细分卡包（例如“古代桨帆包”）在某个档位（如 UR）暂时卡片较少或为空，则自动向相邻低一档（`T - 1`）或同卡包跨档回退，确保永不报错。

### 5.5 综合卡面评分公式（0–200 分，对齐经典视觉档位）

借鉴原版按分数区分视觉尊贵感（N `<100`、R `100–119`、SR `120–139`、SSR `140–159`、UR `160–200`），每张抽出的卡牌实例综合评分 $S$ 计算如下：

1. **6 维雷达加权均分**：$R_{\text{avg}} = \frac{1}{6} \sum_{i=0}^{5} r_i \in [0, 100]$
2. **稀有度基线**：$B(T) \in \{45, 72, 96, 118, 142\}$（对应 N / R / SR / SSR / UR）
3. **词条与高光快照加成**：$E = \min(18,\; \sum \text{traitBonus}) + 4 \cdot \text{snapshot.rarityShift}$
4. **最终得分**（钳制在对应稀有度合理区间内，既保留个体差异，又避免 N 卡分数倒挂 SSR）：

$$S = \operatorname{clamp}\Big(\lfloor B(T) + 0.42 \cdot R_{\text{avg}} + E \rfloor,\; S_{\min}(T),\; S_{\max}(T)\Big)$$

其中区间为：N `[40, 99]`、R `[100, 119]`、SR `[120, 139]`、SSR `[140, 159]`、UR `[160, 200]`。

### 5.6 卡包体系规划（`PackDefinition`）

- **全史综合包**：涵盖所有已启用模块与时代（按 舰船 55% / 装备 20% / 人物 20% / 战役 5% 的品类配比，可按包覆盖）。
- **时代主题包**：古代风帆包、蒸汽铁甲包、钢铁巨兽·二战包、冷战核海包、现代蓝水包、纸面幻影·图纸包。
- **海军阵营包**：皇家海军包、美国海军包、联合舰队包、德国海军包、中国海军包、苏俄海军包、地中海/欧陆包。
- **品类专包**：名舰图鉴包、传奇名将包、海战黑科技装备包。
- **游戏专题包（由 `game-wows` 模块动态注入）**：**「WoWS 港湾标准包」**、**「WoWS 钢铁与特种包」**、**「WoWS 图纸与超战包」**（关闭游戏模块时自动从市场隐藏）。
- **稀有度卡包**：稀有蓝包（保底 R+）、高级紫包（保底 SR+）、传奇黄金包（保底 SSR+）。

---

## 6. 可插拔模块接口契约（Module Interface）

所有内容模块（无论是史实本篇 `history-core`，还是游戏模块 `game-wows`，或未来新增的拓展包）均必须实现统一契约 `ContentModule`：

```ts
export interface ModuleManifest {
  id: string;                      // 如 "history-core" | "game-wows"
  name: string;                    // 显示名，如 "人类海战史档案" / "战舰世界专题"
  version: string;
  kind: 'core' | 'game_extension' | 'community_pack';
  description: string;
  defaultEnabled: boolean;
  /** 模块专属视觉徽标，用于图鉴与卡面区分真实海战与游戏内容 */
  badge: {
    label: string;                 // 如 "史实" / "WoWS"
    color: string;
  };
  /** 版权与免责声明文本（展示在关于页与模块开关弹窗） */
  licenseNotice: string;
}

export interface PackDefinition {
  id: string;
  moduleId: string;
  name: string;
  subtitle: string;
  shelf: 'featured' | 'era' | 'faction' | 'category' | 'game' | 'rare';
  cardsPerPack: number;            // 1 / 3 / 5
  foilStyle: 'paper' | 'steel' | 'cobalt' | 'amethyst' | 'gold' | 'prismatic';
  emblemId: string;                // 卡包封面矢量徽章
  weightsOverride?: [number, number, number, number, number];
  /** 可选品类配比控制，防止综合包全是同一品类 */
  categoryRatio?: Partial<Record<CardCategory, number>>;
  filter: {
    moduleIds?: string[];
    categories?: CardCategory[];
    eras?: NavalEra[];
    factions?: FactionId[];
    minRarity?: RarityTier;
    tagsAny?: string[];
  };
}

export interface TraitDefinition {
  id: string;
  name: string;
  tier: RarityTier;
  description: string;
  scoreBonus: number;
}

export interface SynergyDefinition {
  id: string;
  name: string;
  description: string;
  /** 满足条件：收录指定 cardIds 或集齐某 synergyTag 达到 count 张 */
  requirement:
    | { type: 'cards'; cardIds: string[] }
    | { type: 'tag_count'; tag: string; count: number };
  rewardExp: number;
}

export interface ContentModule {
  manifest: ModuleManifest;
  cards: CardBase[];
  packs: PackDefinition[];
  traits: TraitDefinition[];
  synergies: SynergyDefinition[];
}
```

### 6.1 核心引擎对外契约（`src/engine/index.ts`）

```ts
export interface DrawResultItem {
  card: CardBase;
  snapshotIndex: number;
  score: number;
  isNew: boolean;
  triggeredPity: 'none' | 'SR' | 'SSR' | 'UR';
}

export interface GachaEngineAPI {
  init(modules: ContentModule[], initialSave?: SaveDataV1): void;
  setEnabledModules(moduleIds: string[]): void;
  getAvailablePacks(): PackDefinition[];
  openPack(packId: string, count?: number): DrawResultItem[];  // 支持单抽与最多十连
  getCollectionProgress(filter?: CollectionFilter): CollectionStats;
  getUnlockedSynergies(): SynergyState[];
  getTrophyStates(): TrophyState[];
  exportSaveJson(): string;
  importSaveJson(raw: string): { ok: true } | { ok: false; error: string };
  encodeShareCard(cardId: string, snapshotIndex: number): string;
  decodeShareCard(code: string): { card: CardBase; snapshotIndex: number } | null;
}
```

---

## 7. 视觉、交互与听觉体验规划

1. **WebGL 3D 金属箔撕包体验**（完全自研轻量 Shader，零外部贴图）：
   - 依据卡包 `foilStyle`（海图羊皮纸、冷冽战舰钢、海军蓝箔、皇家紫、传奇金、全息棱镜）动态生成 Canvas 卡包封面贴图并上传 WebGL 网格，支持鼠标/触屏倾斜反光与横向拖拽撕开。
   - 撕开瞬间根据本包最高稀有度爆发对应光柱、海浪/星火粒子与 Web Audio 合成音效（纸箔撕裂声 + 舰钟声 / 主炮齐射低频混响 / 和弦揭晓）。
2. **双模卡面展示**：
   - 上半部 **672×352 宽幅视窗**：支持「自动（原图优先，无图剪影）」与「纯海军剪影」一键切换；悬浮/倾斜时呈现 3D 陀螺仪透视与高稀有度金属扫光。
   - 中部 **档案头 + 服役/人生进度条**：清晰展示年代、阵营、模块徽标（`史实` vs `WoWS`）、抽到时刻快照与电报/语录。
   - 下半部 **6 维 SVG 雷达图 + 词条徽章**：不同品类自动切换 6 维轴名，点击词条与羁绊可展开百科考据与关联卡片。
3. **无限制与原味双模式开关**：
   - 默认提供畅快体验（市场卡包自由领取 + 单抽/十连切换），并保留等级成长、升级宝箱与奖杯系统，让收藏有长期驱动力。

---

## 8. 公开部署、合规与分阶段里程碑

### 8.1 GitHub 公开部署与合规隔离方案

- **构建开关**：通过环境变量 `VITE_ENABLE_GAME_WOWS=true|false` 控制构建是否打入 `game-wows` 模块资源；默认开发与公开演示可清晰分离。
- **版权双轨声明**：
  - 根目录 `LICENSE`：MIT 仅覆盖源代码与自绘 SVG 剪影。
  - `content/history-core/assets-credit.json` + 页面底部「素材与版权」弹窗：自动汇总所有公有领域/CC 历史原图的作者与来源。
  - `content/game-wows/NOTICE.md`：明确声明游戏模块为非商业粉丝学习展示用途，相关舰船模型渲染图与名称版权归 Wargaming.net 所有，与官方无关。
- **GitHub Actions（`.github/workflows/deploy.yml`）**：
  - `validate-content`（Schema + 图片存在性 + 版权完整性校验）→ `tsc --noEmit` → `vite build` → 自动发布至 `gh-pages`。

### 8.2 分阶段实施路线

| 阶段 | 版本 | 核心交付目标 | 验收标准 |
| --- | --- | --- | --- |
| **Phase 1** | `v0.1` | 搭建 Vite + TS 工程骨架与各域总接口；实现抽卡引擎、WebGL 3D 撕包、双模卡面（剪影 + 同域 WebP 原图）、基础图鉴与设置；内置 **60–80 张跨时代种子卡**（涵盖 4 大品类 + `game-wows` 示例卡）与 ~20 种基础 SVG 剪影 | 本地与构建零报错；完整跑通撕包→出卡→切换原图/剪影→筛选史实/WoWS 图鉴闭环 |
| **Phase 2** | `v0.2` | 完善卡包市场、单抽/十连、等级十格充能与宝箱、跨品类羁绊系统、奖杯成就墙、Web Audio 合成音效、JSON 存档导入导出与同域 Canvas 分享卡图 | 全套玩法闭环可玩，存档导入导出与分享图导出无跨域报错 |
| **Phase 3** | `v0.3` | 落地 `scripts/` 离线管线（Wikimedia 公有领域抓取器、WoWS 数据/渲染图同步脚本、Sharp WebP 批量压缩、CI 强校验）；卡池扩充至 **300+ 张**（史实各时代 + WoWS 专题） | `validate-content` 100% 通过，总图片体积控制在 15 MB 以内 |
| **Phase 4** | `v0.4` | 移动端触摸手势与响应式打磨、GitHub Actions 自动部署至 GitHub Pages、编写 `README.md` 与 `CONTRIBUTING.md`（社区加卡指南） | 公开地址可稳定访问，文档与版权清单齐全 |

---

## 9. 已确认收口决策与卡片配置 5 步流水线

1. **技术栈**：**Vite + TypeScript**（原生轻量模块架构，无重型前端框架），纯静态零后端直出 GitHub Pages。
2. **四大独立品类**：保留 **`battle`（经典海战）** 作为独立第 4 类可抽取卡牌，与舰船、海战装备、历史人物共同构成跨品类羁绊网络。
3. **WoWS 模块隔离**：代码与 `scripts/sync-wows.ts` 同步脚本开源；支持运行期开关与构建期环境变量 `VITE_ENABLE_GAME_WOWS=false` 一键剥离，附带独立 `content/game-wows/NOTICE.md` 非商声明。
4. **卡片配置 5 步标准流水线**：
   - **Step 1 多入口录入**：`npm run fetch:wiki`（Wikimedia 公有领域抓取）、`npm run sync:wows`（WG API/解包同步）、`npm run import:csv`（表格转分片 JSON）以及 **`/editor.html` 本地可视化配卡预览器**（实时渲染卡面、雷达、算分、校验与卡包归属预览）。
   - **Step 2 素材标准化**：`raw-assets/` 放入原始图 → `npm run assets:build`（Sharp 压制为 `672×352` WebP 到 `public/assets/cards/`）；亦可直接在 `/editor.html` 上传图片并裁切导出 `672×352 .webp`。
   - **Step 3 自动入包与算分**：单卡无需手动登记到卡包，引擎依据卡包 `filter` 自动匹配，并自动计算 `0–200` 综合评分。
   - **Step 4 强校验闸门**：`npm run validate` 检查 Schema、ID 唯一性、词条/剪影/互链完整性、`imagePath` 文件存在性以及历史原图版权元数据。
   - **Step 5 自动构建发布**：CI 执行 `validate` → `typecheck` → `test` → `build` 并部署至 GitHub Pages。
