import type { PromptTemplate } from './schema'

export type VariableValues = Record<string, string>

/** 内置通用约束，拼装器里可勾选追加 */
export const COMMON_CONSTRAINTS: string[] = [
  '产出单个自包含 HTML 文件：CSS 与 JS 全部内联，不引用任何外部 CDN、字体、图片或接口，断网双击也能打开',
  '移动端优先：375px 宽度下不横向滚动，触控目标不小于 44px',
  '不使用 emoji 作为图标或装饰，用 CSS / SVG / 文字排版代替',
  '所有交互有即时反馈（按下态、过渡动画），动画尊重 prefers-reduced-motion',
  '中文界面，文案口语化、不说教，不出现 Lorem ipsum 占位文',
  '代码加简短中文注释，结构清晰，方便我后续自己改',
]

export function defaultValues(template: PromptTemplate): VariableValues {
  const values: VariableValues = {}
  for (const v of template.variables) {
    values[v.key] = v.default ?? (v.type === 'boolean' ? '否' : (v.options?.[0] ?? ''))
  }
  return values
}

/** 把 {{key}} 替换成变量值；空值保留占位并标注待填写 */
export function renderPrompt(template: PromptTemplate, values: VariableValues): string {
  return template.prompt.replace(/\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g, (_m, key: string) => {
    const value = values[key]?.trim()
    return value ? value : `{{${key}}}`
  })
}

/** 组装最终可复制的完整提示词：正文 + 勾选的约束 + 验收标准 */
export function assemblePrompt(
  template: PromptTemplate,
  values: VariableValues,
  extraConstraints: string[],
): string {
  const parts: string[] = [renderPrompt(template, values).trim()]
  if (extraConstraints.length > 0) {
    parts.push(
      ['## 追加约束（必须遵守）', ...extraConstraints.map((c, i) => `${i + 1}. ${c}`)].join('\n'),
    )
  }
  if (template.acceptance.length > 0) {
    parts.push(
      ['## 验收标准（交付前逐条自查）', ...template.acceptance.map((a) => `- [ ] ${a}`)].join('\n'),
    )
  }
  return parts.join('\n\n')
}

export function toMarkdown(template: PromptTemplate, assembled: string): string {
  return [
    `# ${template.title} — 提示词`,
    '',
    `> 由 PromptForge（提示词锻造炉）拼装生成 · 模板 \`${template.id}\``,
    '',
    assembled,
    '',
  ].join('\n')
}

// ---------- 分享链接：URL 参数编码，无后端 ----------
// ?t=<模板id>&v=<base64url(JSON 变量值)>&c=<勾选约束下标,逗号分隔>

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decodeBase64Url(encoded: string): string {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export interface ShareState {
  templateId: string
  values: VariableValues
  constraintIndexes: number[]
}

export function buildShareUrl(state: ShareState): string {
  const params = new URLSearchParams()
  params.set('t', state.templateId)
  const nonEmpty = Object.fromEntries(
    Object.entries(state.values).filter(([, v]) => v.trim() !== ''),
  )
  if (Object.keys(nonEmpty).length > 0) {
    params.set('v', encodeBase64Url(JSON.stringify(nonEmpty)))
  }
  if (state.constraintIndexes.length > 0) {
    params.set('c', state.constraintIndexes.join(','))
  }
  const { origin, pathname } = window.location
  // file:// 下 origin 为 "null"，直接用 href 去掉已有参数
  const base =
    origin && origin !== 'null' ? `${origin}${pathname}` : window.location.href.split(/[?#]/)[0]
  return `${base}?${params.toString()}`
}

export function parseShareState(search: string): ShareState | null {
  const params = new URLSearchParams(search)
  const templateId = params.get('t')
  if (!templateId) return null
  let values: VariableValues = {}
  const v = params.get('v')
  if (v) {
    try {
      const parsed: unknown = JSON.parse(decodeBase64Url(v))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        values = Object.fromEntries(
          Object.entries(parsed as Record<string, unknown>).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        )
      }
    } catch {
      values = {}
    }
  }
  const c = params.get('c')
  const constraintIndexes = c
    ? c
        .split(',')
        .map((x) => Number.parseInt(x, 10))
        .filter((x) => Number.isInteger(x) && x >= 0)
    : []
  return { templateId, values, constraintIndexes }
}
