# 贡献指南

欢迎贡献新模板、改进现有提示词、修 bug。

## 新增一个模板

1. 复制 `templates/_example.json` 为 `templates/<你的模板id>.json`（id 用小写字母、数字、连字符，与文件名一致）。
2. 填写全部字段。`prompt` 要写成**可直接交给 AI 编程助手**的完整提示词：说清产品定位、核心流程、视觉与技术要求，用 `{{key}}` 占位变量，不要留「……」省略。
3. 在 `public/previews/` 放一张自绘预览图（800×500 SVG，不要外链图片），`preview` 字段指向它。
4. 本地校验：

   ```bash
   pnpm install
   pnpm validate:templates   # Zod 字段校验 + id 唯一 + preview 存在 + 占位符对应
   pnpm lint && pnpm typecheck && pnpm build
   pnpm dev                  # 打开页面，亲自拼装一遍并复制试用
   ```

5. 提交 PR，说明模板用途，并附拼装后实际生成效果的截图（如有）。

## 模板质量要求

- 产出定位为**单文件网页**（自包含 HTML），提示词中明确约束零外部资源、移动端不横向滚动。
- 变量 3–6 个为宜，每个变量都要真实影响产出；`description` 写清填写方式。
- `acceptance` 写可逐条自查的标准，不要写空话。
- 文案中文、口语化；不包含侵权、冒犯或违规内容。

## 代码贡献

- 保持纯前端、无后端依赖；新增依赖需说明理由。
- 移动端优先：375px 宽度不横向滚动，触控目标 ≥44px。
- 提交前跑通 `pnpm lint && pnpm typecheck && pnpm validate:templates && pnpm build`（CI 会重复检查）。
