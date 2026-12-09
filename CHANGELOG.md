# Changelog

All notable milestones for **OpenCard · 全海战史抽卡图鉴** are recorded here.

## [v0.3.0] - 2026-12-09

### Added
- **双轨全图鉴扩充（2,049 卡）**：
  - `history-core` 扩充至 **1,240 张**（舰船 816、装备 112、人物 173、战役 139），覆盖 8 大时代与全部主要海军国家。
  - `game-wows` 同步《战舰世界》Wiki 全部 13 个系别页面，扩充至 **809 艘**全量舰船与 **13 个**卡包（1 港湾综合 + 12 国籍包）。
- **全量同域名合规原图**：补全 **2,048 / 2,049** 张 `672×352` WebP 原图（总计 54.01 MB，均 27.0 KB，全量 ≤50 KB），史实卡附带 1,239 条 PD/CC0/CC-BY/CC-BY-SA 版权溯源；仅纸面未建成方案 `H-44` 按规范保留蓝图剪影。
- **跨模块联动与羁绊**：自动建立 **150 对（300 张）** 史实 ↔ WoWS 舰船双向关联，羁绊扩展至 **26 条**（史实 18 + WoWS 8），奖杯追踪适配 2,000+ 收集档位。
- **离线自动化同步管线**：新增 `scripts/sync-wows-full.ts`、`scripts/sync-history-wikidata.ts`、`scripts/sync-history-equipment.ts`、`scripts/link-modules.ts`，升级并发增量压图与 16 并发内容校验。
- **前端图鉴与分包优化**：图鉴新增国籍筛选下拉与首/末页跳转；补齐意/荷/泛美/西/欧洲 3D 金属箔卡包主题；Vite 新增 `catalog-history` 与 `catalog-wows` 独立分包。

## [v0.2.0] - 2026-12-08

### Added
- 1:1 复刻 `eric-thy/100bcards` 暖白桌面与实体 1:2 印刷卡面 UI、WebGL 3D 铝箔卡包外壳（双面枕形网格、锯齿热封边、撕口卷曲飞出）与 PC/手机双端 5 列连开自适应总览。
- 移植 `ani.linxy.dev` SR/SSR/UR 分级开包与揭晓演出（光柱、悬念卡背、UR 黑屏语录 Cut-in 与全息锡箔溶解）。
- 按《战舰世界》国籍系别重组史实与游戏卡包，补齐旧存档无缝迁移映射与翻译插件转圈防护。

## [v0.1.0] - 2026-12-08

### Added
- 搭建 Vite + TypeScript 纯前端零后端多职责域架构（`data` / `modules` / `engine` / `render` / `ui` / `editor`）。
- 落地初始 99 卡（81 史实 + 18 WoWS）、28 个海军识别剪影、三层保底与评分系统、本地 `/editor.html` 可视化配卡预览器及 CI 校验管线。
