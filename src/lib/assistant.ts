import type { PromptTemplate } from './schema'

/**
 * 「小锻」助手逻辑层：
 * 1) 本地免费问答（规则匹配 + 模板推荐，无网络）
 * 2) BYOK 真 AI（访客自带 Key，OpenAI 兼容 /chat/completions，流式 SSE）
 * 本文件不含任何 Key；Key 只存在访客自己的浏览器 localStorage。
 */

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  /** 免费问答推荐的模板 id，渲染成可点击卡片 */
  templateIds?: string[]
}

export interface FaqReply {
  text: string
  templateIds: string[]
}

/** 每个模板的口语化关键词，让「想做个拍照的」也能命中 */
const TEMPLATE_KEYWORDS: Record<string, string[]> = {
  'mood-weather-station': ['情绪', '心情', '天气', '气象', '治愈', '难过', '开心', '焦虑', '播报'],
  'life-progress-museum': ['人生', '进度条', '生日', '年龄', '博物馆', '时间', '周末', '反思', '寿命'],
  'couple-sync-blindbox': ['情侣', '默契', '盲盒', '双人', '对象', '恋人', '答题', '测试', '游戏'],
  'city-scent-map': ['城市', '气味', '地图', '记忆', '家乡', '旅行', '桂林', '街道'],
  'particle-vortex': ['粒子', '旋涡', '漩涡', '特效', '壁纸', '光标', '沉浸', '炫酷'],
  'flocking-birds': ['鸟', '鸟群', '模拟', '算法', 'boids', '群集', '猛禽', '生态'],
  'relation-graph': ['关系', '图谱', '网络', '节点', '力导向', '人物', '家族', '可视化'],
  'photo-booth': ['拍照', '摄像头', '相机', '滤镜', '相框', '自拍', '照片', '画廊'],
  'fluid-ripple': ['流体', '涟漪', '水面', '水波', '波纹', '雨滴', '投石', '倒影', '池塘'],
  'solar-system': ['太阳系', '行星', '地球', '火星', '木星', '土星', '轨道', '天文', '宇宙', '彗星'],
  'vector-field': ['矢量场', '向量场', '方程', '微分方程', '流线', '箭头', '数学', '物理场'],
  'lucky-wheel': ['转盘', '抽奖', '幸运', '奖品', '年会', '聚会抽奖', '摇奖'],
  'birthday-card': ['生日贺卡', '贺卡', '祝福', '蜡烛', '蛋糕', '许愿', '寿星', '生日快乐'],
  'particle-christmas-tree': ['圣诞树', '圣诞节', '圣诞', '粒子树', '下雪', '雪花', '烟花', '礼物盒', '节日'],
  'new-year-fireworks': [
    '跨年',
    '跨年祝福',
    '新年祝福',
    '新年快乐',
    '元旦',
    '除夕',
    '烟花',
    '倒计时',
    '零点',
    '送给ta',
    '藏在代码里的浪漫',
    '2027',
  ],
}

export function recommendTemplates(
  query: string,
  templates: PromptTemplate[],
  limit = 3,
): PromptTemplate[] {
  const q = query.toLowerCase()
  const scored = templates
    .map((t) => {
      let score = 0
      if (q.includes(t.title.toLowerCase())) score += 10
      if (q.includes(t.category.toLowerCase())) score += 4
      for (const tag of t.tags) if (q.includes(tag.toLowerCase())) score += 3
      for (const kw of TEMPLATE_KEYWORDS[t.id] ?? []) {
        if (q.includes(kw.toLowerCase())) score += 5
      }
      // 描述里的实词命中（2 字以上片段粗匹配）
      for (const word of t.description.split(/[，。：、\s]/)) {
        if (word.length >= 3 && q.includes(word)) score += 1
      }
      if (/新手|入门|简单|第一次|零基础/.test(q) && t.difficulty === '入门') score += 3
      if (/挑战|复杂|高级|硬核/.test(q) && t.difficulty === '挑战') score += 3
      return { t, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((x) => x.t)
}

function templateLine(t: PromptTemplate): string {
  return `《${t.title}》（${t.category} · ${t.difficulty}）：${t.description}`
}

export const QUICK_QUESTIONS = [
  '帮我选模板',
  '怎么拼装和复制？',
  '变量怎么填？',
  '怎么投稿新模板？',
  '接入自己的 API Key',
] as const

export function answerFaq(rawQuestion: string, templates: PromptTemplate[]): FaqReply {
  const q = rawQuestion.trim()
  const lower = q.toLowerCase()
  const has = (...words: string[]) => words.some((w) => lower.includes(w))

  if (!q || has('你好', 'hi', 'hello', '在吗', '你是谁')) {
    return {
      text: '你好，我是小锻，锻造炉的学徒 🔨 我熟悉全部模板，可以帮你选模板、讲拼装，也能聊聊怎么投稿。想做个什么样的网页？',
      templateIds: [],
    }
  }

  if (has('api key', 'apikey', '接入', '真 ai', '真ai', '自己的 key', '设置')) {
    return {
      text: '点面板右上角的齿轮，就能填你自己的 API Key（支持 DeepSeek、OpenAI、通义千问等 OpenAI 兼容接口）。Key 只存在你自己的浏览器 localStorage 里，不会上传到本站服务器（本站纯前端、无后端）。填好后我就变成真 AI，能帮你推荐模板、填变量、润色提示词；不填也能用免费问答。',
      templateIds: [],
    }
  }

  if (has('投稿', '贡献', '新增模板', '加模板', '提交模板', 'json')) {
    return {
      text: '投稿很简单：模板就是 templates/ 目录下的一个 JSON 文件。复制 templates/_example.json 改名，填标题、变量、提示词、约束和验收标准，再放一张预览图到 public/previews/，然后到 GitHub 仓库提 Pull Request。仓库里有 CONTRIBUTING.md 写了完整格式，提交前跑 pnpm validate:templates 自查。',
      templateIds: [],
    }
  }

  if (has('分享', '链接', '发给朋友')) {
    return {
      text: '在拼装器里填好变量后，点「复制分享链接」。链接把模板 id 和变量值编码在 URL 里，对方打开就能还原你这套拼装，不用注册、不用后端。',
      templateIds: [],
    }
  }

  if (has('收藏', '最近')) {
    return {
      text: '点模板卡片右上角的星星就能收藏，顶部「我的收藏」只看收藏的；打开过的模板会出现在首页「最近使用」。收藏和最近都存在你浏览器本地，刷新不丢。',
      templateIds: [],
    }
  }

  if (has('导出', 'markdown', '.md', '下载')) {
    return {
      text: '拼装器下方有「导出 .md」按钮，会把拼装好的完整提示词下载成 Markdown 文件，方便存档或发给别人。',
      templateIds: [],
    }
  }

  if (has('变量', '填什么', '怎么填', '占位符')) {
    return {
      text: '变量就是模板里 {{这样}} 的占位符，比如应用名称、视觉风格。在拼装器表单里填，右侧预览会实时替换成完整提示词。拿不准就先用默认值，生成后再让 AI 微调；想让 AI 帮你想变量值，可以接入自己的 API Key 问我。',
      templateIds: [],
    }
  }

  if (has('拼装', '复制', '怎么用', '使用方法', '交给 ai', '交给ai')) {
    return {
      text: '三步：① 在首页选一个模板打开拼装器；② 填变量、勾选追加约束，右侧实时预览；③ 点「一键复制提示词」，粘贴给你的 AI 编程助手，它就会产出一个单文件网页。也可以导出 .md 或复制分享链接。',
      templateIds: [],
    }
  }

  if (has('开源', '协议', 'license', 'mit', '免费吗', '收费')) {
    return {
      text: 'PromptForge 是 MIT 开源协议，免费使用、可以改、可以商用，保留版权声明即可。网站纯前端无后端，收藏和变量都只存在你本地。',
      templateIds: [],
    }
  }

  if (has('离线', '断网', '本地运行', '部署')) {
    return {
      text: '网站是纯前端静态站。想离线用，可以克隆仓库后 pnpm install && pnpm dev 本地跑，或 pnpm build 后把 dist 丢到任意静态托管（含 GitHub Pages）。',
      templateIds: [],
    }
  }

  if (has('全部模板', '有哪些', '模板列表', '都有什么')) {
    return {
      text: `现在有 ${templates.length} 个模板：\n${templates.map((t) => `· ${templateLine(t)}`).join('\n')}\n点下面卡片可以直接打开拼装器。`,
      templateIds: templates.map((t) => t.id),
    }
  }

  // 提到某个具体模板名
  const mentioned = templates.find((t) => q.includes(t.title))
  if (mentioned) {
    return {
      text: `${templateLine(mentioned)}\n标签：${mentioned.tags.map((x) => `#${x}`).join(' ')}。点下面卡片打开拼装器，填几个变量就能复制完整提示词。`,
      templateIds: [mentioned.id],
    }
  }

  // 推荐意图或关键词命中
  const picks = recommendTemplates(q, templates)
  if (picks.length > 0) {
    const lead = has('选', '推荐', '适合', '想做', '想要', '有没有')
      ? '按你说的，我推荐这几个：'
      : '听起来这几个模板对路：'
    return {
      text: `${lead}\n${picks.map((t) => `· ${templateLine(t)}`).join('\n')}\n点卡片直接打开拼装器。`,
      templateIds: picks.map((t) => t.id),
    }
  }

  if (has('选', '推荐', '适合', '帮我')) {
    const easy = templates.filter((t) => t.difficulty === '入门')
    return {
      text: `告诉我你想做的题材就行，比如「想做个拍照的」「情侣玩的」「炫酷特效」。新手可以先从入门模板练手：${easy.map((t) => `《${t.title}》`).join('、')}。`,
      templateIds: easy.map((t) => t.id),
    }
  }

  return {
    text: '这个问题超出我的免费问答范围啦。我能帮你选模板、讲拼装/变量/分享/投稿；想聊开放问题，点右上角齿轮接入你自己的 API Key，我就能用真 AI 回答。',
    templateIds: [],
  }
}

/* ---------------- BYOK 真 AI ---------------- */

export interface AiPreset {
  id: string
  label: string
  baseUrl: string
  model: string
}

export const AI_PRESETS: AiPreset[] = [
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  {
    id: 'qwen',
    label: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  { id: 'custom', label: '自定义（OpenAI 兼容）', baseUrl: '', model: '' },
]

export function buildSystemPrompt(templates: PromptTemplate[]): string {
  const list = templates
    .map(
      (t) =>
        `- 《${t.title}》id=${t.id}，分类=${t.category}，难度=${t.difficulty}，标签=${t.tags.join('/')}，简介=${t.description}，变量=${t.variables.map((v) => v.label).join('/')}`,
    )
    .join('\n')
  return [
    '你是「小锻」，开源项目 PromptForge（提示词锻造炉）的 AI 助手，语气简短友好，像个锻造学徒。',
    'PromptForge 是开源提示词模板库 + 可视化拼装器：用户选模板、填变量、勾约束，一键复制完整提示词交给 AI 编程助手，产出单文件网页。',
    '你的任务：帮用户选模板（提到模板时用《标题》格式，方便界面渲染跳转）、帮填变量值、润色或改写提示词、解答使用问题（拼装/复制/分享链接/收藏/导出 Markdown/投稿 JSON 模板/MIT 开源）。',
    '不要编造不存在的模板或功能；不确定就明说。回答用中文，简洁分段。',
    `现有 ${templates.length} 个模板：\n${list}`,
  ].join('\n')
}

/** SSE 增量解析器：喂入任意分片，吐出文本增量。容忍 \r\n 与半行。 */
export class SseParser {
  private buffer = ''

  push(chunk: string): string[] {
    this.buffer += chunk
    const deltas: string[] = []
    let idx: number
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).replace(/\r$/, '')
      this.buffer = this.buffer.slice(idx + 1)
      const text = parseSseLine(line)
      if (text) deltas.push(text)
    }
    return deltas
  }

  flush(): string[] {
    const line = this.buffer.replace(/\r$/, '')
    this.buffer = ''
    const text = line ? parseSseLine(line) : null
    return text ? [text] : []
  }
}

function parseSseLine(line: string): string | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('data:')) return null
  const payload = trimmed.slice(5).trim()
  if (!payload || payload === '[DONE]') return null
  try {
    const json = JSON.parse(payload) as {
      choices?: Array<{
        delta?: { content?: string }
        message?: { content?: string }
        text?: string
      }>
    }
    const choice = json.choices?.[0]
    return choice?.delta?.content ?? choice?.message?.content ?? choice?.text ?? null
  } catch {
    return null
  }
}

export function friendlyAiError(status: number | null, detail = ''): string {
  if (status === 401 || status === 403) return 'API Key 无效或没有权限（401/403），检查一下 Key 和账户余额。'
  if (status === 404) return '接口或模型不存在（404），检查 Base URL 和模型名是否填对。'
  if (status === 429) return '请求太频繁或额度不足（429），稍等一会儿或检查账户额度。'
  if (status !== null && status >= 500) return `服务商那边出错了（${status}），稍后再试。`
  if (status !== null) return `请求失败（HTTP ${status}）${detail ? `：${detail}` : ''}`
  return '网络请求失败，可能是断网，或该接口不允许浏览器跨域调用（CORS）。可以换一个支持跨域的接口，或检查 Base URL。'
}

export interface AiSettings {
  preset: string
  baseUrl: string
  apiKey: string
  model: string
}

async function requestCompletion(
  settings: AiSettings,
  messages: Array<{ role: string; content: string }>,
  stream: boolean,
  signal: AbortSignal,
): Promise<Response> {
  const base = settings.baseUrl.replace(/\/+$/, '')
  return fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify({ model: settings.model, messages, stream }),
    signal,
  })
}

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text()
    const json = JSON.parse(text) as { error?: { message?: string } }
    return (json.error?.message ?? text).slice(0, 160)
  } catch {
    return ''
  }
}

/**
 * 流式调用；流式失败且尚未收到任何内容时自动降级非流式。
 * 返回完整回复文本，增量通过 onDelta 回调。
 */
export async function streamChatCompletion(options: {
  settings: AiSettings
  messages: Array<{ role: string; content: string }>
  signal: AbortSignal
  onDelta: (delta: string) => void
}): Promise<string> {
  const { settings, messages, signal, onDelta } = options
  let received = ''
  try {
    const res = await requestCompletion(settings, messages, true, signal)
    if (!res.ok) throw new Error(friendlyAiError(res.status, await readErrorDetail(res)))
    const contentType = res.headers.get('content-type') ?? ''
    if (!res.body || !contentType.includes('text/event-stream')) {
      // 服务商忽略 stream 直接返回 JSON
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      received = json.choices?.[0]?.message?.content ?? ''
      if (received) onDelta(received)
      return received
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    const parser = new SseParser()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      for (const delta of parser.push(decoder.decode(value, { stream: true }))) {
        received += delta
        onDelta(delta)
      }
    }
    for (const delta of parser.flush()) {
      received += delta
      onDelta(delta)
    }
    return received
  } catch (err) {
    if (signal.aborted) throw err
    if (received) throw err
    if (err instanceof Error && /401|403|404|429|HTTP/.test(err.message)) throw err
    // 流式通道问题：降级非流式再试一次
    try {
      const res = await requestCompletion(settings, messages, false, signal)
      if (!res.ok) throw new Error(friendlyAiError(res.status, await readErrorDetail(res)))
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      received = json.choices?.[0]?.message?.content ?? ''
      if (received) onDelta(received)
      return received
    } catch (fallbackErr) {
      if (signal.aborted) throw fallbackErr
      if (fallbackErr instanceof TypeError) throw new Error(friendlyAiError(null))
      throw fallbackErr
    }
  }
}
