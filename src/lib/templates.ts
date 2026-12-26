import { templateSchema, type PromptTemplate } from './schema'

// 构建时自动收集 templates/*.json；下划线开头（如 _example.json）不进列表
const modules = import.meta.glob('../../templates/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>

function loadTemplates(): PromptTemplate[] {
  const list: PromptTemplate[] = []
  for (const [path, raw] of Object.entries(modules)) {
    const file = path.split('/').pop() ?? path
    if (file.startsWith('_')) continue
    const parsed = templateSchema.safeParse(raw)
    if (!parsed.success) {
      console.warn(`[PromptForge] 模板 ${file} 校验失败，已跳过`, parsed.error.issues)
      continue
    }
    list.push(parsed.data)
  }
  return list.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
}

export const templates: PromptTemplate[] = loadTemplates()

export const categories: string[] = [...new Set(templates.map((t) => t.category))]
export const allTags: string[] = [...new Set(templates.flatMap((t) => t.tags))].sort((a, b) =>
  a.localeCompare(b, 'zh-CN'),
)

/** 离线单文件演示版会注入 window.__PF_PREVIEWS__（文件名 -> data URI），优先用它 */
declare global {
  interface Window {
    __PF_PREVIEWS__?: Record<string, string>
  }
}

export function previewUrl(preview: string): string {
  const clean = preview.replace(/^\.?\//, '')
  const injected = typeof window !== 'undefined' ? window.__PF_PREVIEWS__ : undefined
  if (injected && injected[clean]) return injected[clean]
  return `${import.meta.env.BASE_URL}${clean}`
}
