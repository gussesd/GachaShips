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

## 静态视觉资产

| 路径 | 类型 | 规格 | 读取入口 | 说明 |
| --- | --- | --- | --- | --- |
| `public/assets/silhouettes/*.svg` | 28 个海军识别手册剪影 | 矢量 `672×352` | `src/data/index.ts` (`resolveSilhouetteUrl`) | 兼任剪影模式与原图兜底 |
| `public/assets/cards/history/**/*.webp` | 1,239 张同域名历史原图（1,239/1,240，仅未建成图纸方案 `H-44` 保留蓝图剪影） | `672×352` WebP (≤50 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 经 `sharp` 竖像虚化装裱 + 自适应压缩（含铜版画轻量柔化回退），全量含 PD/CC0/CC-BY/CC-BY-SA 溯源 |
| `public/assets/cards/wows/ship/*.webp` | 809 张同域名 WoWS 透明底船图（809/809） | `672×352` WebP (≤50 KB) | `src/data/index.ts` (`resolveAssetUrl`) | 免 Key 从 WoWS Wiki 13 系别页面同步压缩（与史实物理隔离；双轨 2,048 张 WebP 总计 54.01 MB，均约 27.0 KB） |
