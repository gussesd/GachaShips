# 内容索引（CONTENT-REGISTRY）

> 记录所有内容 JSON、矢量剪影、同域名 WebP 素材及离线加工脚本的归属、读取入口与校验规则。

## 内容数据包

| 路径 | 内容类型 | 所属模块 | 读取入口 | 版权/状态 | 修改注意 |
| --- | --- | --- | --- | --- | --- |
| `content/schema/card.schema.json` | 卡牌 JSON Schema | 全局 | `scripts/validate-content.ts` | MIT | 修改字段须同步 `src/data/types.ts` |
| `content/history-core/manifest.json` | 模块元信息与声明 | `history-core` | `src/modules/index.ts` | MIT | 保持 `kind: "core"` |
| `content/history-core/ships/*.json` | 历史舰船卡（6 个分片：含 `wiki-expanded.json`，共 816 艘） | `history-core` | `src/modules/index.ts` | MIT 数据 + PD/CC 图 | 新增后跑 `npm run validate` |
| `content/history-core/equipment/*.json` | 海战装备卡（2 个分片：`all.json` + `wiki-expanded.json`，共 112 件） | `history-core` | `src/modules/index.ts` | MIT 数据 + PD/CC 图 | 需匹配 `traits.json` |
| `content/history-core/figures/*.json` | 海战历史人物卡（2 个分片：`all.json` + `wiki-expanded.json`，共 173 人） | `history-core` | `src/modules/index.ts` | MIT 数据 + PD/CC 图 | 注意公元前负年份 |
| `content/history-core/battles/*.json` | 经典海战卡（2 个分片：`all.json` + `wiki-expanded.json`，共 139 场） | `history-core` | `src/modules/index.ts` | MIT 数据 + PD/CC 图 | 可作为羁绊核心锚点 |
| `content/history-core/traits.json` | 史实海战词条（30 个） | `history-core` | `src/modules/index.ts` | MIT | `scoreBonus` 影响评分 |
| `content/history-core/synergies.json` | 史实跨品类与阵营羁绊（18 条） | `history-core` | `src/modules/index.ts` | MIT | 支持指定卡与标签双模式 |
| `content/history-core/packs.json` | 史实卡包（17 个：综合 1 + 按 WoWS 系别国籍 8 + 时代 5 + 品类 3） | `history-core` | `src/modules/index.ts` | MIT | 过滤池不可为空 |
| `content/history-core/assets-credit.json` | 公有领域图片溯源清单（1,239 条） | `history-core` | `scripts/fetch-wikimedia.ts` / `scripts/sync-history-*.ts` | PD/CC0/CC-BY/CC-BY-SA | 由抓取与同步脚本自动维护 |
| `content/game-wows/NOTICE.md` | 游戏模块非商免责声明 | `game-wows` | 仓库文档 & 设置弹窗 | Wargaming 归属声明 | 不可删改免责声明 |
| `content/game-wows/ships/*.json` | WoWS 专题舰船卡（`wows-seed.json` 18 艘 + `wows-catalog.json` 791 艘，共 809 艘，150 对史实双向联动） | `game-wows` | `src/modules/index.ts` | 非商粉丝展示 | 可通过 `linkedCardId` 对照史实 |
| `content/game-wows/traits.json` | WoWS 消耗品与机制词条（10 个） | `game-wows` | `src/modules/index.ts` | 非商粉丝展示 | 仅 `wows:trait:*` 命名 |
| `content/game-wows/synergies.json` | WoWS 专题与跨界羁绊（8 条） | `game-wows` | `src/modules/index.ts` | 非商粉丝展示 | 支持跨模块联动与阵营标签 |
| `content/game-wows/packs.json` | WoWS 专题卡包（13 个：港湾综合 1 + 全部 12 个游戏内国籍：美/日/德/英/苏/法/意/泛亚/欧洲/荷兰/泛美/西班牙） | `game-wows` | `src/modules/index.ts` | 非商粉丝展示 | 停用模块时自动隐藏 |
| `content/game-azurlane/*` | 《碧蓝航线》模块（613 名全阵营舰娘、10 卡包、10 词条、6 羁绊，264 对史实联动，`NOTICE.md` 免责声明） | `game-azurlane` | `src/modules/index.ts` | 非商粉丝展示 | 支持「关于与模块」一键启停 |
| `content/game-kancolle/*` | 《舰队Collection (舰C)》模块（330 名镇守府与海外舰娘、7 卡包、8 词条、5 羁绊，145 对史实联动，`NOTICE.md`） | `game-kancolle` | `src/modules/index.ts` | 非商粉丝展示 | 支持「关于与模块」一键启停 |
| `content/game-wsg/*` | 《战舰少女R (舰R)》模块（658 名全港区舰娘、9 卡包、8 词条、6 羁绊，177 对史实联动，`NOTICE.md`） | `game-wsg` | `src/modules/index.ts` | 非商粉丝展示 | 支持「关于与模块」一键启停 |
| `content/legend-voyage/*` | 神话名船与大航海传奇模块（53 艘神话/文学/幽灵名船 + 161 名海盗王与大航海探险家 = 214 卡、3 卡包、8 词条、5 羁绊，`NOTICE.md`） | `legend-voyage` | `src/modules/index.ts` | PD/CC 档案 + 非商科普 | 独立货架 `legend`，支持一键启停 |
| `content/media-cinema/*` | 银幕航海与海战影史模块（180 部经典海战/潜艇/海盗/远洋与海难电影、4 卡包、8 词条、4 羁绊，`NOTICE.md`） | `media-cinema` | `src/modules/index.ts` | 非商影迷展示 | 独立货架 `cinema`，支持一键启停 |

## 静态视觉资产

| 路径 | 类型 | 规格 | 读取入口 | 说明 |
| --- | --- | --- | --- | --- |
| `public/catalog/manifest.json` & `public/catalog/shards/*.json` | 百万级分片扩展档案（14 个紧凑元组分片，**33,756 张**全船舶/海战有图档案，总分片仅 ~6.3 MB） | `history-core` | `src/modules/index.ts` (`loadExternalCatalogShards`) | Wikimedia Commons + 多语种 Wikipedia | 按需后台流式水合，不打入首屏 JS |
| `public/assets/silhouettes/*.svg` | 28 个海军识别手册剪影 | 矢量 `672×352` | `src/data/index.ts` (`resolveSilhouetteUrl`) | 兼任剪影模式与外图失效兜底 |
| `public/favicon.png`, `public/favicon-32.png` & `public/apple-touch-icon.png` | 网页标签页与主屏徽标（黄金三桅帆船 × 航海罗盘珐琅徽标） | 32×32 / 64×64 透明圆角 PNG + 180×180 主屏 PNG | `index.html`, `editor.html` | 适配 PC 浏览器浅/深色页签与移动端桌面图标 |
| `public/assets/cards/history/**/*.webp` | 1,239 张核心史实同域名原图（仅图纸 `H-44` 保留蓝图剪影） | `672×352` WebP (≤50 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 均含 PD/CC0/CC-BY/CC-BY-SA 溯源 |
| `public/assets/cards/wows/ship/*.webp` | 809 张同域名 WoWS 透明底船图（809/809） | `672×352` WebP (≤50 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 免 Key 从 WoWS Wiki 13 系别同步压缩 |
| `public/assets/cards/azurlane/ship/*.webp` | 613 张碧蓝航线全角色立绘（9.19 MB，均 15.3 KB） | `672×352` WebP (≤34 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 透明边缘裁剪 + 蓝海虚化氛围装裱，零裁头 |
| `public/assets/cards/kancolle/ship/*.webp` | 330 张舰C 全角色立绘（2.97 MB，均 9.2 KB） | `672×352` WebP (≤34 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 透明边缘裁剪 + 樱靛氛围装裱，零裁头 |
| `public/assets/cards/wsg/ship/*.webp` | 658 张战舰少女R 全角色立绘（~8.0 MB，均 12.4 KB） | `672×352` WebP (≤34 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 透明边缘裁剪 + 深海紫蓝氛围装裱，零裁头 |
| `public/assets/cards/legend/{ship,figure}/*.webp` | 214 张神话/文学/幽灵名船古典画作与海盗/大航海家肖像（3.80 MB，均 18.2 KB） | `672×352` WebP (≤36 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 横图满幅 + 竖版名画/肖像虚化装裱，零裁头 |
| `public/assets/cards/cinema/battle/*.webp` | 180 张经典航海/海战/潜艇/海盗电影原版海报（3.19 MB，均 18.2 KB） | `672×352` WebP (≤36 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 竖版电影海报虚化影院装裱，完整保留片名与人物 |
| `public/assets/cards/ext/**/*.webp` | 600 MB 稀有度优先本地 WebP 缓存区（首批已落盘全部 **153 张** 新增 UR/SSR，本地累计 **2,201** 张 / 58.30 MB；其余 33,603 张实时直连 Wikimedia/多 Wiki 500px CDN，可随时运行 `npm run assets:cache-local` 继续按 SR→R→N 填满 600 MB） | `672×352` WebP（UR/SSR ≤46 KB，SR ≤28 KB，R/N ≤22 KB） | `src/data/index.ts` (`resolveAssetUrl`) | 256 桶目录散列防单目录文件过多；支持断点续传 |
