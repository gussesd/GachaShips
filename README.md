# OpenCard · 全海战史抽卡图鉴

> 横跨 3,000+ 年人类海战史的纯前端抽卡与收藏图鉴：涵盖古代桨帆、风帆战列、蒸汽铁甲、无畏舰、二战巨舰、冷战核海、现代蓝水、海战装备、传奇人物与经典战役，并内置可插拔《战舰世界 (WoWS)》游戏专题模块。

## 特性亮点

- **零后端静态部署**：纯 Vite + TypeScript + WebGL + Canvas 2D + Web Audio，构建产物可一键部署至 GitHub Pages。
- **WebGL 3D 金属箔撕包**：原创金属高光与撕口掀开着色器（支持鼠标/触屏倾斜与横向撕开，自动降级 2D Canvas），配合 Web Audio 合成舰钟与主炮音效。
- **双模视觉切换（无像素风）**：支持「原图优先（同域名压缩 672×352 WebP 公有领域历史实拍/名画）」与「海军识别手册矢量剪影（SVG）」一键切换。
- **四大品类 × 八大时代**：舰船（`ship`）、海战装备（`equipment`）、历史人物（`figure`）、经典战役（`battle`），按品类动态切换 6 维雷达轴名与服役时间快照。
- **史实与游戏双轨隔离**：`history-core` 与 `game-wows` 在视觉徽标、图鉴筛选、卡包货架与版权声明上物理隔离，并支持史实舰 ↔ 游戏版一键互链对照。
- **本地可视化配卡预览器**：启动开发服务后访问 `/editor.html`，实时编辑字段、拖动 6 维滑块、裁切导出 672×352 WebP 并预览卡包归属与评分。

## 快速开始

```bash
# 安装依赖（Windows PowerShell 禁止脚本时可使用 npm.cmd）
npm install

# 启动开发服务器（含主站与 /editor.html 配卡预览器）
npm run dev

# 校验全部内容 JSON、图片文件与版权清单
npm run validate

# 运行引擎单元测试与类型检查
npm run typecheck
npm test

# 构建静态站点（可用 VITE_ENABLE_GAME_WOWS=false 排除游戏模块）
npm run build
```

## 内容与素材管线

- 详细设计与配置流水线见 [docs/DESIGN.md](docs/DESIGN.md)
- 社区加卡与 PR 规范见 [CONTRIBUTING.md](CONTRIBUTING.md)
- 常用数据脚本（Windows **CMD** 可直接运行 `npm run ...`；PowerShell 禁止脚本时改用 `npm.cmd run ...`）：
  - `npm run fetch:wiki`：从 Wikimedia Commons 抓取合规公有领域/CC 原图并生成 `assets-credit.json`
  - `npm run sync:wows`：无 Key 时自动从 Wargaming 官方维基拉取现有 WoWS 船只渲染图；若配置 `WOWS_APP_ID` 或 `--input` 则走官方 API/本地解包同步
  - `npm run assets:build`：使用 `sharp` 将 `raw-assets/` 统一压制为同域名 `672×352` WebP
  - `npm run import:csv`：从 CSV 批量导入卡牌草稿
