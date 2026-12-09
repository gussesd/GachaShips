# 项目架构总览（OVERVIEW）

> 本文档定义 **OpenCard · 全海战史抽卡图鉴** 的职责域边界、总接口契约与数据流。  
> 详细游戏规则、配置流水线与数学公式见 [DESIGN.md](docs/DESIGN.md)。

## 1. 当前项目状态

- **当前版本**：`v0.3.0`（1:1 复刻 `100bcards` 暖白纸桌与实体印刷卡 UI + `ani.linxy.dev` SR/SSR/UR 分级开包演出 + 双模块 **2,049 卡** [史实 1,240 + WoWS 全量 809] + **2,048** 张同域名 WebP 原图 + 28 个 SVG 海军剪影 + 30 卡包 / 26 羁绊 / 150 对跨模块联动 + 本地 `/editor.html` 可视化配卡预览器）
- **开发模式**：完整模式（多职责域分层架构，支持 GitHub Pages 公开部署）
- **技术栈**：Vite + TypeScript + WebGL + Canvas 2D + Web Audio（零后端纯静态）

## 2. 职责域总接口表

| 职责域 | 总接口 | 外部是否可直连内部文件 | 对外能力 | 备注 |
| --- | --- | --- | --- | --- |
| `data` | `src/data/index.ts` | 否 | 领域类型定义、时代/阵营/品类常量、剪影清单、`resolveAssetUrl` | 纯只读契约层，无业务逻辑 |
| `modules` | `src/modules/index.ts` | 否 | `ModuleRegistry`、按配置与构建开关聚合 `history-core` 与 `game-wows` | 隔离史实库与游戏模块 |
| `engine` | `src/engine/index.ts` | 否 | `GachaEngine`、抽卡概率与三层保底、评分、羁绊/奖杯、存档读写与分享码 | 核心状态唯一来源，严禁依赖 DOM |
| `render` | `src/render/index.ts` | 否 | `PackStageRenderer` (WebGL 3D 撕包)、`getPackThumbDataUrl`、双模卡面、`renderRadarSvg`、`FxOverlay`、`FX_PALETTES`、`SoundEngine`、`renderShareCardCanvas` | 纯表现层，禁止篡改业务状态 |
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
