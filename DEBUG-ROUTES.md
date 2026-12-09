# BUG 排查路线（DEBUG-ROUTES）

> 修改任何缺陷前，先按以下路线从职责域总接口进入定位第一个数据偏离点，禁止跨目录直连内部模块打补丁。

## 1. 症状：抽卡不出卡 / 报错卡池为空 / 保底不生效

- **入口链路**：`src/ui/index.ts` → `src/engine/index.ts` → `src/engine/gachaEngine.ts` → `src/engine/probability.ts`
- **优先检查**：
  1. `src/modules/index.ts` 中当前启用的模块 ID 与 `VITE_ENABLE_GAME_WOWS` 是否一致。
  2. `filterPackCards()` 返回的候选集是否为空（运行 `npm run validate` 可提前拦截）。
  3. `rollTierWithPity()` 返回的 `triggeredPity` 与 `save.pity` 重置逻辑（按实际抽得稀有度 `card.rarity` 归零）。
- **禁止优先修改**：
  - `src/render/`（表现层不参与抽卡概率）
  - `src/ui/`（视图层不应硬编码兜底卡）

## 2. 症状：原图裂图 / 剪影不显示 / GitHub Pages 子路径 404

- **入口链路**：`src/render/cardArt.ts` → `src/data/index.ts` (`resolveAssetUrl`, `resolveSilhouetteUrl`) → `public/assets/`
- **优先检查**：
  1. 是否通过 `resolveAssetUrl()` 拼接路径（严禁写死 `/assets/...` 导致仓库子路径部署 404）。
  2. `content/history-core/*.json` 中 `media.imagePath` 对应的 `.webp` 是否已在 `public/assets/cards/` 存在（运行 `npm run validate` 检查）。
  3. 原图加载失败时 `onerror` 回退至 `mode-silhouette` 是否正常触发。
- **禁止优先修改**：
  - `src/engine/`

## 3. 症状：3D 卡包白屏或无法撕开

- **入口链路**：`src/ui/index.ts` (`renderHomeView`) → `src/render/index.ts` → `src/render/pack3d.ts`
- **优先检查**：
  1. GLSL ES 1.00 中严禁对可能为负或接近 0 的底数调用 `pow(x, y)`（Windows ANGLE D3D11 下 `pow(负数, y)` 返回 `NaN` 导致整张卡包透明消失）。
  2. `#pack3dCanvas` 宽高是否不为 0（`.pack-canvas-wrap` 需保留明确宽度与最小高度），且 `renderHomeView` 每次重绘前必须调用 `destroyPackStage()`。
  3. 若浏览器禁用或丢失 WebGL，必须新建 `<canvas>` 节点替换旧节点后再获取 `2d` 上下文（同 canvas 不可切换上下文类型）。
  4. `pointerup` / `pointermove` 拖拽距离阈值及 `triggerTear()` 回调。
- **禁止优先修改**：
  - `src/engine/gachaEngine.ts`

## 4. 症状：分享图导出报错 Tainted Canvas / 无法下载 PNG

- **入口链路**：`src/ui/modals.ts` (`openShareModal`) → `src/render/index.ts` (`renderShareCardCanvas`)
- **优先检查**：
  1. 绘制到分享 Canvas 的图片是否全部来自同域名 `public/assets/`（严禁混入第三方未配置 CORS 的外部 URL）。
  2. 分享码校验和 `encodeShareCard` / `decodeShareCard` 是否一致。

## 5. 症状：Windows 下 `npm run dev` 访问报 `ERR_CONNECTION_REFUSED`

- **入口链路**：`vite.config.ts` (`server.host`) → 系统代理 / IPv4-IPv6 回环解析
- **根因与检查**：
  1. 本机 `localhost` DNS 优先解析为 IPv6 `::1`，若 Vite 仅监听 `[::1]:5173` 且系统代理绕过名单仅包含 `localhost;127.*`，浏览器访问易被拒绝。
  2. `vite.config.ts` 已显式固定 `server.host = '127.0.0.1'`、`preview.host = '127.0.0.1'`，请直接访问 `http://127.0.0.1:5173/`。

