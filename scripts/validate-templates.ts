/**
 * 校验 templates/*.json：
 * - Zod 校验必填字段与格式
 * - id 全局唯一（下划线开头的示例文件同样校验，但不参与唯一性冲突判定之外的列表逻辑）
 * - preview 文件在 public/ 下真实存在
 * - prompt 中的 {{key}} 与 variables 一一对应；select 变量必须有 options
 * 运行：pnpm validate:templates
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { templateSchema } from '../src/lib/schema'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const templatesDir = join(root, 'templates')
const publicDir = join(root, 'public')

const files = readdirSync(templatesDir)
  .filter((f) => f.endsWith('.json'))
  .sort()

let errors = 0
const seenIds = new Map<string, string>()

function fail(file: string, message: string): void {
  errors += 1
  console.error(`✗ ${file}: ${message}`)
}

if (files.length === 0) {
  console.error('✗ templates/ 下没有 JSON 文件')
  process.exit(1)
}

for (const file of files) {
  const isExample = file.startsWith('_')
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(join(templatesDir, file), 'utf-8'))
  } catch (e) {
    fail(file, `JSON 解析失败：${e instanceof Error ? e.message : String(e)}`)
    continue
  }

  const parsed = templateSchema.safeParse(raw)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      fail(file, `${issue.path.join('.') || '(root)'} — ${issue.message}`)
    }
    continue
  }
  const tpl = parsed.data

  const dup = seenIds.get(tpl.id)
  if (dup) {
    fail(file, `id "${tpl.id}" 与 ${dup} 重复`)
  } else {
    seenIds.set(tpl.id, file)
  }

  const previewPath = join(publicDir, tpl.preview.replace(/^\.?\//, ''))
  if (!existsSync(previewPath)) {
    fail(file, `preview 文件不存在：public/${tpl.preview}`)
  }

  const keys = new Set<string>()
  for (const v of tpl.variables) {
    if (keys.has(v.key)) fail(file, `变量 key "${v.key}" 重复`)
    keys.add(v.key)
    if (v.type === 'select' && (!v.options || v.options.length < 2)) {
      fail(file, `变量 "${v.key}" 是 select 类型，必须提供至少 2 个 options`)
    }
    if (v.type === 'select' && v.default && v.options && !v.options.includes(v.default)) {
      fail(file, `变量 "${v.key}" 的 default 不在 options 中`)
    }
  }

  const placeholders = new Set(
    [...tpl.prompt.matchAll(/\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g)].map((m) => m[1]),
  )
  for (const key of placeholders) {
    if (!keys.has(key)) fail(file, `prompt 中的 {{${key}}} 没有对应的 variables 定义`)
  }
  for (const key of keys) {
    if (!placeholders.has(key)) fail(file, `变量 "${key}" 定义了但 prompt 中没有 {{${key}}}`)
  }

  if (!isExample && file !== `${tpl.id}.json`) {
    console.warn(`⚠ ${file}: 建议文件名与 id 一致（${tpl.id}.json）`)
  }
  console.log(`✓ ${file} — ${tpl.title}${isExample ? '（示例，不进列表）' : ''}`)
}

if (errors > 0) {
  console.error(`\n校验失败：共 ${errors} 个错误`)
  process.exit(1)
}
console.log(`\n校验通过：${files.length} 个模板文件，${seenIds.size} 个唯一 id`)
