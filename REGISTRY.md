# 模块索引（REGISTRY）

> 所有文件、职责域总接口与离线脚本均在此登记。跨职责域调用仅允许引用对方 `src/<domain>/index.ts`。

## 文档与工程配置

| 文件路径 | 职责（一句话） | 对外接口 | 依赖 | 被谁调用 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `docs/DESIGN.md` | 全海战史抽卡图鉴的详细设计与配置流程蓝图 | 是 | 无 | 开发者 / 智能体 | 唯一业务与架构依据 |
| `OVERVIEW.md` | 项目职责域边界、总接口表与数据流总览 | 是 | `docs/DESIGN.md` | 开发者 / 智能体 | 架构变化同步更新 |
| `REGISTRY.md` | 全项目文件、模块职责与依赖索引 | 是 | 无 | 开发者 / 智能体 | 增删改文件必同步 |
| `CONTENT-REGISTRY.md` | 全部内容 JSON、SVG 剪影与 WebP 原图索引 | 是 | 无 | 开发者 / 智能体 | 内容变更必同步 |
| `DEBUG-ROUTES.md` | BUG 症状到总接口的排查路线文档 | 是 | 无 | 开发者 / 智能体 | 排障必查 |
| `GLOSSARY.md` | 核心术语与命名规范表 | 是 | 无 | 开发者 / 智能体 | 文案唯一口径 |
| `AI-MEMORY.md` | 里程碑版本记录与关键决策记忆 | 是 | 无 | 智能体新会话 | 里程碑交付更新 |
| `CHANGELOG.md` | 语义化版本变更日志（v0.1.0 ~ v0.3.0） | 是 | 无 | 开发者 / 发布流程 | 里程碑发版必更新 |
| `package.json` / `tsconfig.json` / `vite.config.ts` | 工程构建、TypeScript、多入口/模块开关与 `catalog-history`/`catalog-wows` 分包配置 | 否 | Node / Vite | npm / GitHub Actions | 支持 `VITE_ENABLE_GAME_WOWS` |
| `.github/workflows/deploy.yml` | CI 校验、测试、构建与 GitHub Pages 自动部署 | 否 | `package.json` | GitHub Actions | 含 `validate` 闸门 |

## 源码职责域与文件

| 文件路径 | 职责（一句话） | 对外接口 | 依赖 | 被谁调用 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `src/data/index.ts` | 数据域总接口，导出领域类型、常量与资源路径解析 | 是 | `src/data/*` | 全域 | 外部禁止直连内部文件 |
| `src/data/types.ts` | 卡牌、模块、卡包、存档与引擎契约 TypeScript 类型定义 | 否 | 无 | `src/data/index.ts` | 内部类型定义 |
| `src/data/constants.ts` | 稀有度、6维雷达轴名、时代/阵营枚举、剪影清单与保底常数 | 否 | `src/data/types.ts` | `src/data/index.ts` | 内部配置表 |
| `src/data/assets.ts` | 基于 `BASE_URL` 的本地/直连 Wikimedia CDN (`wm:`/`wmo:`)/多 Wiki HTTPS 混合资源解析与年份格式化 | 否 | `src/data/constants.ts` | `src/data/index.ts` | 兼容子路径与自定义域名 |
| `src/data/shardTypes.ts` | 百万级紧凑元组分片 (`CompactCardTuple`)、清单契约与 `inflateCompactCard` 实时水合器 | 否 | `src/data/constants.ts`, `src/data/types.ts` | `src/data/index.ts` | 单卡约 180B raw / 45B gzip |
| `src/modules/index.ts` | 模块域总接口，提供默认注册表、构建期 WoWS 开关与外部分片流式加载 (`loadExternalCatalogShards`) | 是 | `src/data/index.ts`, `src/modules/*` | `src/engine/index.ts`, `src/app/main.ts`, `src/editor/main.ts` | 物理隔离双轨道 |
| `src/modules/catalogLoader.ts` | 并发流式拉取 `public/catalog/manifest.json` 与分片 JSON 并水合至注册表 | 否 | `src/data/index.ts`, `src/modules/registry.ts` | `src/modules/index.ts` | 4 并发后台加载不阻塞首屏 |
| `src/modules/historyCore.ts` | 聚合 `content/history-core/` 核心史实档案 JSON 数据 | 否 | `@content/history-core/*`, `src/data/index.ts` | `src/modules/index.ts` | — |
| `src/modules/gameWows.ts` | 聚合 `content/game-wows/` WoWS 游戏专题 JSON 数据 | 否 | `@content/game-wows/*`, `src/data/index.ts` | `src/modules/index.ts` | — |
| `src/modules/gameAzurLane.ts` | 聚合 `content/game-azurlane/` 碧蓝航线模块 JSON 数据（613 卡 / 10 包） | 否 | `@content/game-azurlane/*`, `src/data/index.ts` | `src/modules/index.ts` | 独立分包 `catalog-azurlane` |
| `src/modules/gameKanColle.ts` | 聚合 `content/game-kancolle/` 舰队Collection 模块 JSON 数据（330 卡 / 7 包） | 否 | `@content/game-kancolle/*`, `src/data/index.ts` | `src/modules/index.ts` | 独立分包 `catalog-kancolle` |
| `src/modules/gameWsg.ts` | 聚合 `content/game-wsg/` 战舰少女R 模块 JSON 数据（658 卡 / 9 包） | 否 | `@content/game-wsg/*`, `src/data/index.ts` | `src/modules/index.ts` | 独立分包 `catalog-wsg` |
| `src/modules/legendVoyage.ts` | 聚合 `content/legend-voyage/` 神话名船、海盗与大航海家模块 JSON 数据（214 卡 / 3 包） | 否 | `@content/legend-voyage/*`, `src/data/index.ts` | `src/modules/index.ts` | 独立分包 `catalog-legend` |
| `src/modules/mediaCinema.ts` | 聚合 `content/media-cinema/` 航海与海战经典电影模块 JSON 数据（180 卡 / 4 包） | 否 | `@content/media-cinema/*`, `src/data/index.ts` | `src/modules/index.ts` | 独立分包 `catalog-cinema` |
| `src/modules/registry.ts` | 可插拔模块注册表、`Map` O(1) 卡片检索、版本化缓存、`WeakMap` 搜索索引与动态分片追加 | 否 | `src/data/index.ts` | `src/modules/index.ts` | 支持 10万–100万级图鉴 |
| `src/engine/index.ts` | 引擎域总接口，封装抽卡、评分、保底、羁绊、奖杯、星辰商店经济与 IndexedDB/localStorage 双层存档 | 是 | `src/data/index.ts`, `src/modules/index.ts`, `src/engine/*` | `src/app/main.ts`, `src/ui/index.ts`, `src/editor/main.ts` | 纯逻辑零 DOM |
| `src/engine/shop.ts` | 商店 Lv.1–10 等级成长、定时轮换、免费/星辰刷新、指定卡包与定向单卡兑换纯逻辑 | 否 | `src/data/index.ts`, `src/engine/probability.ts` | `src/engine/gachaEngine.ts`, `src/engine/storage.ts`, `src/engine/index.ts` | 零 DOM，O(1) 稀有度桶抽样 |
| `src/engine/idbStorage.ts` | 零依赖原生 `IndexedDB` 大容量存档持久化层 | 否 | 无 | `src/engine/storage.ts` | 突破 5MB 限制，支持百万收藏 |
| `src/engine/scoring.ts` | 卡牌 0–200 综合评分计算 | 否 | `src/data/index.ts` | `src/engine/index.ts` | — |
| `src/engine/probability.ts` | 等级成长概率插值、三层保底、防重复倾斜与卡包过滤 | 否 | `src/data/index.ts` | `src/engine/index.ts`, `scripts/validate-content.ts` | — |
| `src/engine/progression.ts` | 经验升级、升级宝箱、羁绊判定与 12 条奖杯计算 | 否 | `src/data/index.ts`, `src/engine/probability.ts` | `src/engine/index.ts` | — |
| `src/engine/storage.ts` | `localStorage` 存档读写、JSON 校验导入导出与 `OC1` 分享码编解码 | 否 | `src/data/index.ts` | `src/engine/index.ts` | — |
| `src/engine/gachaEngine.ts` | 抽卡核心类 `GachaEngine` 状态编排 | 否 | `src/data/index.ts`, `src/modules/index.ts`, `src/engine/*` | `src/engine/index.ts` | — |
| `src/render/index.ts` | 表现引擎域总接口，导出 3D 撕包、卡包缩略图、双模卡面、雷达、粒子演出 (`FxOverlay`/`FX_PALETTES`)、UR 主题剪影过场 (`buildUrCutinView`)、分享图与音效 | 是 | `src/data/index.ts`, `src/render/*` | `src/ui/index.ts` | 纯表现无状态 |
| `src/render/pack3d.ts` | WebGL 3D 金属箔撕包着色器、Canvas 封面、缩略图缓存与 2D 降级 | 否 | `src/data/index.ts` | `src/render/index.ts` | — |
| `src/render/cardArt.ts` | 原图优先 / 海军剪影双模卡面视口 HTML 生成（大卡 / 图鉴缩略 / 连开 5 列展板三规格） | 否 | `src/data/index.ts` | `src/render/index.ts` | — |
| `src/render/radarSvg.ts` | 暖纸深墨 6 维性能雷达图 SVG 与分级标注生成器 | 否 | `src/data/index.ts` | `src/render/index.ts` | — |
| `src/render/particles.ts` | 全屏 Canvas 揭晓粒子叠加层（极光流带、棱镜碎片、落樱/金瓣、上升气泡、冲击波与常驻漂浮钩子） | 否 | `src/data/index.ts` | `src/render/index.ts` | — |
| `src/render/audio.ts` | Web Audio API 撕包、翻牌、SSR 铺垫、UR 三段心跳蓄力/品类专属过场音效（汽笛/交锋/弦乐/雷达）/重低音坠落与舰钟和弦合成音效 | 否 | `src/data/index.ts` | `src/render/index.ts` | — |
| `src/render/urCutin.ts` | UR 黑屏语录过场的品类专属逆光剪影舞台生成器（舰船巡航/人物浮现/双剑交锋/装备火控） | 否 | `src/data/index.ts` | `src/render/index.ts` | 零外部图加载延迟 |
| `src/render/shareCanvas.ts` | 同域名 600×840 分享卡 PNG 合成与 12×12 码绘制 | 否 | `src/data/index.ts` | `src/render/index.ts` | 零跨域污染 |
| `src/ui/index.ts` | 界面域总接口，复刻 `100bcards` 单列布局、PC 兼容卡包槽、SR/SSR/UR 分级开包演出、连开 5 列翻牌展板、市场、图鉴与奖杯 | 是 | `src/data/index.ts`, `src/engine/index.ts`, `src/render/index.ts`, `src/ui/*` | `src/app/main.ts`, `src/editor/main.ts` | — |
| `src/ui/cardDetail.ts` | 实体 1:2 印刷卡面（纸边/麻布/金属/SSR星芒/UR全息锡箔溶解与流光）与 3D 倾斜交互 | 否 | `src/data/index.ts`, `src/render/index.ts` | `src/ui/index.ts` | — |
| `src/ui/modals.ts` | 暖纸弹窗（概率保底、关于与模块、存档、礼物兑换码、档案参数、分享图） | 否 | `src/data/index.ts`, `src/engine/index.ts`, `src/render/index.ts` | `src/ui/index.ts` | — |
| `src/ui/styles.css` | 1:1 复刻 `100bcards` 暖白桌面、实体印刷卡与紫金 Dock 样式表 | 否 | 无 | `src/app/main.ts`, `src/editor/main.ts` | — |
| `src/app/main.ts` | 主站启动组合根 | 否 | `src/modules/index.ts`, `src/engine/index.ts`, `src/ui/index.ts` | `index.html` | — |
| `src/editor/main.ts` | 本地可视化配卡预览器逻辑与 WebP 裁切导出 | 否 | 各域总接口 | `editor.html` | — |
| `scripts/*` | 离线数据与视觉管线：`harvest-encyclopedia.ts`（Wikidata 90+ 校对船型子类 + 6 语种 Wikipedia 抓取 3.3万+ 紧凑分片）、`rebalance-rarity.ts`（按 `sitelinks` 主序+并列加权细分重排 UR 1% / SSR 7.5% / SR 26.5% / R 34% / N 31%）、`cache-local-webp.ts`（600 MB 稀有度优先断点续传自适应限速压图器）、`download-images.bat`（一键双启动 UR/SSR/SR 独立 CMD 压图批处理）、`fetch-wikimedia.ts`、`sync-history-wikidata.ts`、`sync-history-equipment.ts`、`sync-wows.ts`、`sync-wows-full.ts`、`sync-azurlane.ts`、`sync-kancolle.ts`、`sync-wsg.ts`、`sync-legend-voyage.ts`（神话/文学/幽灵名船与海盗/大航海家抓取压图）、`sync-media-cinema.ts`（海战/潜艇/海盗/远洋电影与原版海报抓取压图）、`lib/portrait-webp.ts`（立绘透明裁边装裱、名画/竖版电影海报智能装裱与史实舰名匹配）、`link-modules.ts`、`compress-assets.ts`、`import-csv.ts`、`validate-content.ts`（16 并发全量核心+扩展模块+分片体检） | 否 | `src/data/*`, `src/engine/probability.ts` | npm scripts / CI | 不打入前端包 |
| `tests/engine.test.ts` | 核心抽卡、保底、评分、存档与分享码单元测试 | 否 | 各域总接口 | `vitest` | — |
