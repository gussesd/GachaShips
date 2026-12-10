# 项目架构总览（OVERVIEW）

> 本文档定义 **OpenCard · 全海战史抽卡图鉴** 的职责域边界、总接口契约与数据流。  
> 详细游戏规则、配置流水线与数学公式见 [DESIGN.md](docs/DESIGN.md)。

## 1. 当前项目状态

- **当前版本**：`v0.4.0`（百万级分片底座 + `IndexedDB` 大容量存档 + `O(1)` 索引与抽卡 + **37,800 卡**七模块全图鉴 [核心史实 1,240 + 14 分片 33,756 + 神话名船与大航海传奇 214 + 银幕航海影史 180 + WoWS 809 + 碧蓝航线 613 + 舰C 330 + 战舰少女R 658] + 63 卡包 / 82 词条 / 52 羁绊 + 600 MB 稀有度优先本地 WebP 预算 + 自定义域名 `ship.maashiro.cloud` 部署）
- **开发模式**：完整模式（多职责域分层架构，支持 GitHub Pages 公开部署）
- **技术栈**：Vite + TypeScript + WebGL + Canvas 2D + Web Audio（零后端纯静态）

## 2. 职责域总接口表

| 职责域 | 总接口 | 外部是否可直连内部文件 | 对外能力 | 备注 |
| --- | --- | --- | --- | --- |
| `data` | `src/data/index.ts` | 否 | 领域类型定义、时代/阵营/品类常量、剪影清单、`resolveAssetUrl` | 纯只读契约层，无业务逻辑 |
| `modules` | `src/modules/index.ts` | 否 | `ModuleRegistry`、按配置与构建开关聚合 `history-core`、`legend-voyage`、`media-cinema` 与四大游戏模块 | 隔离史实、传奇、影史与游戏模块 |
| `engine` | `src/engine/index.ts` | 否 | `GachaEngine`、抽卡概率与三层保底、评分、羁绊/奖杯、星辰商店与定时刷新/兑换、存档读写与分享码 | 核心状态唯一来源，严禁依赖 DOM |
| `render` | `src/render/index.ts` | 否 | `PackStageRenderer` (WebGL 3D 撕包)、`getPackThumbDataUrl`、双模卡面、`renderRadarSvg`、`FxOverlay`、`FX_PALETTES`、`buildUrCutinView` / `formatUrCutinCopyHtml`（UR 剪影过场）、`SoundEngine`、`renderShareCardCanvas` | 纯表现层，禁止篡改业务状态 |
| `ui` | `src/ui/index.ts` | 否 | `mountAppUI`、`renderFullCardHtml`、`bindCardTilt`（开包台/市场/图鉴/奖杯/弹窗） | 仅读取 `engine` 状态并派发意图 |
| `app` | `src/app/main.ts` | — | 主应用启动装配与依赖注入 | 组合根 |
| `editor` | `src/editor/main.ts` | — | 本地可视化配卡预览器（`/editor.html`） | 仅调用各域总接口 |

## 3. 核心数据流

```text
content/<module>/*.json
  → src/modules/index.ts (注册与启停隔离)
  → src/engine/index.ts  (抽卡、保底、评分、存档、羁绊计算)
  → src/ui/index.ts      (渲染界面与交互转发)
  → src/render/index.ts  (驱动 WebGL 撕包、双模卡面、分享图与合成音效)
```
