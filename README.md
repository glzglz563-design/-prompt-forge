# PromptForge · 提示词锻造炉

开源提示词模板库 + 可视化拼装器：选模板、填变量、勾约束，一键生成**可直接交给 AI 编程助手、产出单文件网页**的完整提示词。

纯前端、无后端，可部署到 GitHub Pages；收藏与最近使用存在浏览器 localStorage，分享链接把模板 id 与变量值编码在 URL 参数里。

## 功能

- 首页：搜索、分类 / 标签 / 难度筛选、模板卡片网格、收藏与最近使用
- 模板详情 + 拼装器：按 `variables` 动态渲染表单（text / textarea / select / number / boolean），实时预览替换 `{{key}}` 后的完整提示词
- 追加约束勾选：模板自带约束 + 内置通用约束
- 一键复制、导出 `.md`、生成分享链接（`?t=模板id&v=变量&c=约束`，打开即还原）
- 暗色模式（切换 + 持久化 + 默认跟随系统）、移动端优先、不横向滚动
- AI 助手「小锻」（右下角）：默认本地免费问答（选模板/讲拼装/投稿指南，推荐卡可点击直达拼装器）；也可接入访客自己的 API Key（BYOK，OpenAI 兼容接口如 DeepSeek/OpenAI/通义千问，流式回答），Key 只存访客浏览器 localStorage，本站无后端、不经手
- 模板数据来自 `templates/*.json`，构建时用 `import.meta.glob` 自动收集；下划线开头（如 `_example.json`）不进列表

## 快速开始

需要 Node ≥ 20 与 pnpm 10（`package.json` 已声明 `packageManager`，可用 corepack 启用）。

```bash
pnpm install
pnpm dev                  # 本地开发
pnpm validate:templates   # 校验全部模板 JSON
pnpm lint                 # ESLint
pnpm typecheck            # TypeScript 类型检查
pnpm build                # 构建到 dist/（base './' 相对路径）
pnpm preview              # 预览构建产物
```

没有 pnpm 时可用 `npx -y pnpm@10 install`，或用 npm 等价命令（`npm install && npm run dev`）。

## 部署到 GitHub Pages

本站通过 GitHub Pages 从 `main` 分支的 `/docs` 目录发布（Settings → Pages → Deploy from a branch → main / docs）。更新站点时先 `pnpm build`，把构建产物同步到 `docs/` 后一起提交推送，Pages 会自动更新。`vite.config.ts` 中 `base: './'` 使用相对路径，部署到任意子路径都可直接打开。

## 模板格式

每个模板是 `templates/` 下一个 JSON 文件，结构见 [`templates/_example.json`](templates/_example.json)，字段定义在 [`src/lib/schema.ts`](src/lib/schema.ts)（Zod）。

| 字段 | 说明 |
| --- | --- |
| `id` | 全局唯一，小写字母/数字/连字符，建议与文件名一致 |
| `title` / `description` | 标题与一句话介绍 |
| `category` / `tags` / `difficulty` | 分类、标签、难度（入门/进阶/挑战） |
| `preview` | 预览图相对 `public/` 的路径，如 `previews/my-template.svg`（800×500 SVG，自绘勿外链） |
| `variables` | 变量数组：`key`、`label`、`type`、`default`，select 需 `options` |
| `prompt` | 提示词全文，用 `{{key}}` 占位，与 variables 一一对应 |
| `constraints` | 模板自带约束，拼装时可勾选 |
| `acceptance` | 验收标准，拼到提示词末尾 |

贡献新模板请看 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 技术栈

Vite + React + TypeScript + Tailwind CSS + Zod。

## 许可

[MIT](LICENSE)
