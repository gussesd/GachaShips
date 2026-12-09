# 贡献与加卡指南（CONTRIBUTING）

欢迎为 **OpenCard · 全海战史抽卡图鉴** 补充新的历史舰船、海战装备、名将、经典战役或校准考据资料！

## 加卡前必读

1. **版权合规底线**：`history-core` 模块仅接受 **Public Domain (PD)**、**CC0**、**CC-BY** 或 **CC-BY-SA** 协议的真实历史照片、公有领域油画/版画或线图，严禁上传版权不明或商业游戏图到 `history-core`。
2. **命名规范**：全局卡片 ID 必须遵循 `<module>:<category>:<slug>`，例如 `hist:ship:yamato`、`hist:equip:type93_torpedo`。
3. **术语口径**：请参考 [GLOSSARY.md](GLOSSARY.md) 与 [docs/DESIGN.md](docs/DESIGN.md)。

## 推荐加卡步骤

1. 启动本地开发服务器 `npm run dev`，打开 `http://localhost:5173/editor.html` 使用可视化配卡预览器编辑并检验。
2. 如需配原图，将高清原始图片放入本地 `raw-assets/history/<category>/<slug>.png`（该目录已被 `.gitignore` 忽略），运行 `npm run assets:build` 自动生成 `public/assets/cards/history/<category>/<slug>.webp`（672×352）。
3. 将导出的卡片 JSON 合并入 `content/history-core/` 对应分片文件，并在 `media.credit` 中完整填写作者、协议与出处链接。
4. 提交 PR 前请确保以下命令全部通过：
   ```bash
   npm run validate
   npm run typecheck
   npm test
   npm run build
   ```
