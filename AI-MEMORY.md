# 项目记忆（AI-MEMORY）

## 项目概览

- **项目名**：OpenCard（全海战史抽卡图鉴）
- **仓库定位**：公开部署至 GitHub（GitHub Pages 静态站点），纯前端零后端，100% 独立干净重写。
- **核心设计**：史实档案主库 (`history-core`) 与游戏专题模块 (`game-wows`) 双轨隔离，四大独立品类（舰船、装备、人物、战役），WebGL 3D 金属箔撕包 + 同域名压缩 672×352 WebP 原图 / SVG 海军识别剪影双模切换 + 本地 `/editor.html` 可视化配卡预览器。

## 版本历史与里程碑

| 版本 | 日期 | 交付摘要 | 回退说明 |
| --- | --- | --- | --- |
| `v0.1.0` | 2026-12-08 | 完成全套 Vite+TS 多职责域工程落地：81 张史实卡 + 18 张 WoWS 专题卡（共 99 卡、20 包、40 词条、15 羁绊）、28 个矢量海军剪影、44 张实抓压缩同域名 PD/CC WebP 原图、WebGL 3D 撕包、双模卡面、本地 `/editor.html` 配卡预览器、完整离线脚本管线与单元测试 | 通过 Git 标签/提交回退即可，工程纯静态零数据库迁移 |
| `v0.2.0` | 2026-12-08 | 1:1 复刻 `eric-thy/100bcards` 暖白桌面与实体实体印刷卡面 UI（520px 单列居中布局、紫金底部导航 Dock、10 格绿条+珐琅宝箱、居中 3D 金属箔撕包与凹槽卡包托盘、1:2 纸边/麻布/金属/虹光印刷卡、叠卡逐张翻牌、3 列展柜市场、2 列实体缩略图鉴与彩虹奖杯墙），同步将 `/editor.html` 适配暖白纸感主题 | 通过 Git 提交回退 UI/Render 变更即可，存档结构与引擎逻辑零破坏 |
| `v0.3.0` | 2026-12-09 | 双轨全图鉴扩充至 **2,049 卡**（`history-core` 1,240 卡 + `game-wows` 809 全量舰船）、**2,048/2,049** 张合规同域名 672×352 WebP 原图（54.01 MB，均 27.0 KB）、**30** 卡包（WoWS 扩齐 12 国籍系别包）、**26** 羁绊、**150** 对史实↔游戏双向联动、图鉴国籍筛选+首末页跳转、Vite `catalog-history`/`catalog-wows` 分包与可复跑自动化同步管线 | 通过 Git 提交回退新增分片与 `public/assets/cards/` 增量资产即可，旧存档兼容 |
| `v0.4.0` | 2026-12-09 | 升级百万级分片底座（紧凑元组分片流式水合 + `O(1)` 索引与拒绝采样抽卡 + `IndexedDB` 大容量存档突破 5MB 上限 + 混合本地 WebP/直连多 Wiki CDN 图片解析 + 图鉴页码直跳与防抖搜索）；通过 Wikidata 100% 校对的 90+ 船型子类树与 6 语种 Wikipedia 扩充 **33,756** 张全船舶与海战档案，总图鉴达 **35,805 卡**（舰船 31,780 · 装备 732 · 人物 2,563 · 战役 730）；落地 600 MB 稀有度优先断点续传本地 WebP 压图器并首批完成全部新增 153 张 UR/SSR 本地化（本地累计 2,201 张 / 58.30 MB） | 回退至标签 `v0.3.0` 即可，旧 `localStorage` 存档与 `IndexedDB` 双向无损兼容 |

## 关键决策与踩坑记录

| 日期 | 决策/踩坑 | 结论 |
| --- | --- | --- |
| 2026-12-08 | Windows PowerShell 执行策略 | 本机 PowerShell 禁止运行 `npm.ps1` / `npx.ps1`，命令行统一使用 `npm.cmd` 与 `npx.cmd` |
| 2026-12-08 | Vite IPv4 回环绑定 | Windows 下 `localhost` 默认解析 `::1` 且代理不绕过 IPv6，已在 `vite.config.ts` 固定 `server.host = '127.0.0.1'` 彻底避免 `ERR_CONNECTION_REFUSED` |
| 2026-12-08 | WebGL 卡包空白修复 | ANGLE D3D11 下 GLSL `pow(负数, y)` 返回 `NaN` 导致卡包隐形；已 clamp 所有底数、改为 512×1024 POT 纹理并在 2D 降级时重建 `<canvas>` |
| 2026-12-08 | 技术栈与战役卡 | 采用 Vite + TypeScript 原生轻量模块；战役独立为第 4 大可抽品类 `battle`；新增本地 `/editor.html` 可视化配卡器 |
| 2026-12-08 | 同域名原图管线 | Wikimedia 实抓并压制 80 张合规 PD/CC 672×352 WebP（`history-core` 80/81，仅纯纸面未建成方案 `H-44` 因 Commons 无合规 PD 图而按规范保留 `silhouette_only` 蓝图剪影）；`sync:wows` 拉取 18 艘 WoWS 透明底船图；全部 98 张 WebP 总计 2.73 MB（均约 28.5 KB，全量 ≤50 KB），并通过竖像虚化装裱修复人物裁头、替换地图/模型/误图，且 `validate-content.ts` 已加固校验分辨率、格式、体积上限与孤立文件 |
| 2026-12-08 | UI 视觉定调 | 用户明确要求直接 1:1 复刻 `eric-thy/100bcards` 界面而非独立深色后台风格；后续 UI 迭代保持暖白纸桌 + 520px 单列 + 实体 1:2 印刷卡视觉体系 |
| 2026-12-08 | 3D 铝箔卡包外壳 1:1 复刻 | 完整移植 `100bcards` 双面鼓包枕形网格 (`44×72`)、上下锯齿热封边、竖向热压压痕法线、撕口卷曲飞出双 Pass、金属内衬反光、中心浮雕圆章 + 右上角白底张数胶囊 + 底部稀有度标签条排版，并用同款 WebGL 着色器离屏生成托盘与市场 3D 缩略图 |
| 2026-12-08 | PC 托盘横滑与连开 5 列总览 | 卡包槽新增 PC 滚轮横滑、鼠标左键拖拽滑动与左右箭头 `‹`/`›` 兼容；多卡连开自动切宽屏 (`wide-reveal`) 展示参考图风格顶部稀有度汇总卡片 + 每行 5 张（如 10 连展示 2 行×5 张，通过 `repeat(5, minmax(0, 1fr))` 与 `cqi` 容器缩放保证 PC/手机双端恒定 5 列），点卡查看完整 1:2 档案并支持一键返回本轮结果 |
| 2026-12-08 | 翻译插件转圈防护与 `ani.linxy.dev` SR/SSR/UR 演出移植 | 为纯数字/稀有度徽标加注 `<meta name="google" content="notranslate">` 与 `translate="no" class="notranslate"` 避免浏览器翻译扩展注入转圈图标；移植 `ani.linxy.dev` 分级出卡演出：连开含最高稀有度光柱、卡背飞入 5 列展板、逐张翻牌（SR 紫环炸裂、SSR/UR 震动悬念卡背待点揭晓 → 金/彩居中大特写与 UR 黑屏速度线语录 Cut-in → 飞回卡位炸裂与常驻扫光漂浮粒子）；单抽含暗场、极光流带、气泡、`SSR/UR` 冲击字样、UR 心跳脉冲 + 语录 Cut-in + 全息锡箔溶解揭晓，全程支持单击/空格/回车跳过与 `reducedMotion` 降级 |
| 2026-12-08 | 卡包按《战舰世界》国籍系别精简重组 | WoWS 专题卡包改组为「1 港湾综合 + 6 国籍舰队包（美/日/德/英/苏/法）」；史实卡包保留时代与品类包，将阵营包完善为「8 大《战舰世界》系别国籍包（美/英/日/德/泛亚[中+韩]/苏俄/法国/欧洲与地中海）」并移除 3 个额外稀有度包；同步更新升级宝箱掉落池、3D 国籍主题卡包外观及旧存档无缝迁移映射 |
| 2026-12-09 | 双轨 2,049 卡全图鉴扩充管线 | 新增 `sync-wows-full.ts`（抓取 WoWS Wiki 13 系别页面补全 809 艘全舰船与 12 国籍卡包）、`sync-history-wikidata.ts`（极简 SPARQL + `wbgetentities` 50 并发补全 + Commons 45 批量版权核验，规避 Blazegraph 超时）与 `sync-history-equipment.ts`、`link-modules.ts`（自动配对 150 对史实↔WoWS 舰船）；升级 `compress-assets.ts` 支持 10 并发增量跳过与高密铜版画轻柔化降体积，升级 `validate-content.ts` 16 并发全量体检；修正 Wikidata 仅填海军军种 `P137` 导致的 118 张阵营误判与 386 艘舰船入役年份；配置 Vite `manualChunks` 将双轨图鉴拆分（gzip 后分别 201 KB / 73 KB） |
| 2026-12-09 | 百万级分片底座 + 35,805 卡全船舶扩充 + 600MB 缓存策略 | 1) 实测 `Special:FilePath?width=640` 会触发 Wikimedia 403 限流，改用直连 `upload.wikimedia.org/wikipedia/commons/thumb/<md5>/500px-...`（返回 200 且自带 `ACAO: *` 支持 Canvas 分享图不污染），并用紧凑 `wm:` 缩写存储；2) 严禁盲猜 Wikidata QID，全部通过 `P279+ wd:Q11446` 实查校对 90+ 真实船型子类（零脏数据），叠加 6 语种 Wikipedia `pageimages` 共抓取 33,756 张分片卡；3) 新增 `IndexedDB` 主存 + `localStorage` (<3.5MB) 镜像，彻底突破 5MB 存档上限；4) `ModuleRegistry` 改为 `Map` O(1) 查找 + 预分桶 O(1) 拒绝采样抽卡 + `O(owned)` 统计/羁绊/奖杯（5万卡单测全流程仅 275ms）；5) 针对 Wikimedia 单 IP 约 1 img/s 限流实现全局自适应限速器 + 断点续传 |
| 2026-12-09 | 按 `sitelinks` 主排序 + 并列加权细分校准稀有度曲线 | 新增 `scripts/rebalance-rarity.ts`（`npm run rebalance:rarity`），严格以 Wikidata 全球维基词条数 `sitelinks` 降序为主键，仅在 `sitelinks` 并列时用舰种/品类权重 + 中文知名度 + 年代完整度细分，按分位数映射全库 35,805 卡为 **UR 1.00% (358) / SSR 7.50% (2,685) / SR 26.50% (9,488) / R 34.00% (12,174) / N 31.00% (11,100)** |
| 2026-12-09 | 新增三大舰娘游戏模块（碧蓝航线 / 舰C / 舰R） | 新增 `game-azurlane`（613 卡 / 10 包 / 9.19 MB）、`game-kancolle`（330 卡 / 7 包 / 2.97 MB）、`game-wsg`（658 卡 / 9 包 / ~8.0 MB）三个独立可插拔游戏模块，共增 1,601 名角色与 586 对史实联动（总图鉴达 37,406 张、56 卡包）；通过 `scripts/lib/portrait-webp.ts` 统一实现透明边距裁切 + 虚化上部立绘深海氛围装裱（零裁头、均 9–15 KB/张）；市场页升级为按游戏模块分组陈列；`storage.ts` 新增 `knownModules` 迁移机制确保老玩家升级自动解锁新游戏模块；`validate-content.ts` 改为动态发现全部 `content/game-*` 模块并新增 `--allow-inflight-ext` 兼容并行压图 |
| 2026-12-09 | 新增神话传奇与航海影史双模块（`legend-voyage` & `media-cinema`） | 严格按用户限定范围新增 2 个独立可插拔模块：① `legend-voyage`（214 卡：53 艘神话/文学/幽灵名船 + 161 名海盗王与大航海家，3 卡包、8 词条、5 羁绊，3.80 MB）；② `media-cinema`（180 部海战/潜艇/海盗/远洋经典电影，4 卡包、8 词条、4 羁绊，3.19 MB）。关键踩坑：严禁凭记忆手写 Wikidata QID（初版曾将 `Q928` 等误配至非人物条目），统一改由精确英文维基标题经 `enwiki pageprops` 自动反查 QID 并人工全量复核，达成 100% 精准；在 `scripts/lib/portrait-webp.ts` 扩展 `compressArtworkToCardWebp` 实现横图满幅 + 竖版名画/电影海报虚化影院装裱（零裁字、零裁头）；新增 `legend` / `cinema` 独立市场货架、3D 卡包定制外观、`catalog-legend` / `catalog-cinema` Vite 独立分包；全库现达 **37,800 卡 / 63 包 / 82 词条 / 52 羁绊** |
