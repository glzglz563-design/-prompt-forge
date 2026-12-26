import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PromptTemplate } from '../lib/schema'
import { previewUrl } from '../lib/templates'
import {
  AI_PRESETS,
  QUICK_QUESTIONS,
  answerFaq,
  buildSystemPrompt,
  streamChatCompletion,
  type AiSettings,
  type ChatMessage,
} from '../lib/assistant'

const HISTORY_KEY = 'pf-assistant-history'
const SETTINGS_KEY = 'pf-assistant-settings'
const HISTORY_LIMIT = 50

const WELCOME: ChatMessage = {
  role: 'assistant',
  content:
    '你好，我是小锻 🔨 懂全部模板的锻造学徒。问我选哪个模板、怎么拼装，或者点右上角齿轮接入你自己的 API Key，我就能用真 AI 帮你填变量、润色提示词。',
}

function loadHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return [WELCOME]
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return [WELCOME]
    const list = parsed.filter(
      (m): m is ChatMessage =>
        typeof m === 'object' &&
        m !== null &&
        ((m as ChatMessage).role === 'user' || (m as ChatMessage).role === 'assistant') &&
        typeof (m as ChatMessage).content === 'string',
    )
    return list.length > 0 ? list : [WELCOME]
  } catch {
    return [WELCOME]
  }
}

function loadSettings(): AiSettings {
  const fallback: AiSettings = {
    preset: AI_PRESETS[0].id,
    baseUrl: AI_PRESETS[0].baseUrl,
    apiKey: '',
    model: AI_PRESETS[0].model,
  }
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<AiSettings>
    return {
      preset: typeof parsed.preset === 'string' ? parsed.preset : fallback.preset,
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : fallback.baseUrl,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : fallback.model,
    }
  } catch {
    return fallback
  }
}

/** 像素风小锻图标：铁砧 + 火花，方块拼的 */
function PixelForgeIcon({ className = 'h-7 w-7' }: { className?: string }) {
  const px: Array<[number, number, string]> = [
    [7, 1, '#fbbf24'], [8, 0, '#f97316'], [9, 2, '#fbbf24'],
    [3, 4, '#e7e5e4'], [4, 4, '#e7e5e4'], [5, 4, '#e7e5e4'], [6, 4, '#e7e5e4'],
    [7, 4, '#e7e5e4'], [8, 4, '#e7e5e4'], [9, 4, '#e7e5e4'], [10, 4, '#e7e5e4'],
    [11, 4, '#e7e5e4'], [12, 4, '#d6d3d1'],
    [6, 5, '#a8a29e'], [7, 5, '#a8a29e'], [8, 5, '#a8a29e'], [9, 5, '#a8a29e'],
    [6, 6, '#78716c'], [7, 6, '#78716c'], [8, 6, '#78716c'], [9, 6, '#78716c'],
    [4, 7, '#57534e'], [5, 7, '#57534e'], [6, 7, '#57534e'], [7, 7, '#57534e'],
    [8, 7, '#57534e'], [9, 7, '#57534e'], [10, 7, '#57534e'], [11, 7, '#57534e'],
    [5, 9, '#f97316'], [7, 10, '#ea580c'], [9, 9, '#fbbf24'], [6, 11, '#f97316'], [8, 11, '#ea580c'],
  ]
  return (
    <svg viewBox="0 0 16 13" className={className} aria-hidden="true" shapeRendering="crispEdges">
      {px.map(([x, y, fill], i) => (
        <rect key={i} x={x} y={y} width="1" height="1" fill={fill} />
      ))}
    </svg>
  )
}

export default function Assistant({
  templates,
  onOpenTemplate,
}: {
  templates: PromptTemplate[]
  onOpenTemplate: (template: PromptTemplate) => void
}) {
  const [open, setOpen] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory())
  const [input, setInput] = useState('')
  const [generating, setGenerating] = useState(false)
  const [settings, setSettings] = useState<AiSettings>(() => loadSettings())
  const abortRef = useRef<AbortController | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  const aiReady = Boolean(settings.apiKey.trim() && settings.baseUrl.trim() && settings.model.trim())
  const byId = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates])

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-HISTORY_LIMIT)))
    } catch {
      // 隐私模式静默失败
    }
  }, [messages])

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {
      // ignore
    }
  }, [settings])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open, showSettings])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const openTemplateAndClose = useCallback(
    (template: PromptTemplate) => {
      setOpen(false)
      onOpenTemplate(template)
    },
    [onOpenTemplate],
  )

  const send = useCallback(
    async (rawText: string) => {
      const text = rawText.trim()
      if (!text || generating) return
      setInput('')
      const userMsg: ChatMessage = { role: 'user', content: text }

      if (!aiReady) {
        const reply = answerFaq(text, templates)
        setMessages((prev) => [
          ...prev,
          userMsg,
          { role: 'assistant', content: reply.text, templateIds: reply.templateIds },
        ])
        return
      }

      const history = [...messages, userMsg]
      setMessages([...history, { role: 'assistant', content: '' }])
      setGenerating(true)
      const controller = new AbortController()
      abortRef.current = controller
      const appendDelta = (delta: string) => {
        setMessages((prev) => {
          const next = [...prev]
          const last = next[next.length - 1]
          if (last && last.role === 'assistant') {
            next[next.length - 1] = { ...last, content: last.content + delta }
          }
          return next
        })
      }
      try {
        const full = await streamChatCompletion({
          settings,
          signal: controller.signal,
          onDelta: appendDelta,
          messages: [
            { role: 'system', content: buildSystemPrompt(templates) },
            ...history.slice(-12).map((m) => ({ role: m.role, content: m.content })),
          ],
        })
        if (!full) {
          appendDelta('（AI 没有返回内容，换个问法或检查模型名再试。）')
        }
      } catch (err) {
        const aborted = controller.signal.aborted
        setMessages((prev) => {
          const next = [...prev]
          const last = next[next.length - 1]
          if (last && last.role === 'assistant') {
            const note = aborted
              ? '（已停止生成）'
              : `出错了：${err instanceof Error ? err.message : '未知错误'}`
            next[next.length - 1] = {
              ...last,
              content: last.content ? `${last.content}\n${note}` : note,
            }
          }
          return next
        })
      } finally {
        setGenerating(false)
        abortRef.current = null
      }
    },
    [aiReady, generating, messages, settings, templates],
  )

  const clearChat = () => {
    abortRef.current?.abort()
    setMessages([WELCOME])
  }

  /** AI 回复里《模板名》渲染成可点击跳转 */
  const renderContent = (content: string) => {
    const titles = templates.map((t) => t.title).sort((a, b) => b.length - a.length)
    const pattern = new RegExp(`《(${titles.join('|')})》`, 'g')
    const parts: React.ReactNode[] = []
    let lastIndex = 0
    let match: RegExpExecArray | null
    let key = 0
    while ((match = pattern.exec(content)) !== null) {
      if (match.index > lastIndex) parts.push(content.slice(lastIndex, match.index))
      const template = templates.find((t) => t.title === match?.[1])
      if (template) {
        parts.push(
          <button
            key={key++}
            type="button"
            onClick={() => openTemplateAndClose(template)}
            className="mx-0.5 rounded bg-forge-500/15 px-1.5 py-0.5 font-semibold text-forge-700 underline decoration-dotted underline-offset-2 transition active:scale-95 dark:text-forge-300"
          >
            《{template.title}》
          </button>,
        )
      } else {
        parts.push(match[0])
      }
      lastIndex = match.index + match[0].length
    }
    if (lastIndex < content.length) parts.push(content.slice(lastIndex))
    return parts.length > 0 ? parts : content
  }

  const inputClass =
    'w-full min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition focus:border-forge-500 focus:ring-2 focus:ring-forge-500/30 dark:border-stone-700 dark:bg-coal-800 dark:text-stone-100'

  return (
    <>
      <button
        type="button"
        aria-label={open ? '关闭 AI 助手小锻' : '打开 AI 助手小锻'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-5 right-4 z-40 flex min-h-[56px] items-center gap-2 border-2 border-coal-900 bg-forge-500 px-4 font-bold text-white shadow-[4px_4px_0_0_rgba(12,10,9,0.9)] transition hover:bg-forge-600 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_0_rgba(12,10,9,0.9)] dark:border-forge-300"
        style={{ borderRadius: 4 }}
      >
        <PixelForgeIcon className="h-6 w-7" />
        小锻
      </button>

      {open && (
        <section
          aria-label="AI 助手小锻"
          className="fixed inset-x-2 bottom-2 z-40 flex h-[min(640px,88dvh)] flex-col overflow-hidden border-2 border-coal-900 bg-forge-50 shadow-[6px_6px_0_0_rgba(12,10,9,0.85)] dark:border-stone-700 dark:bg-coal-950 sm:inset-x-auto sm:bottom-5 sm:right-4 sm:w-[400px]"
          style={{ borderRadius: 6 }}
        >
          <header className="flex items-center gap-2.5 border-b-2 border-coal-900 bg-forge-500 px-4 py-3 text-white dark:border-stone-700">
            <PixelForgeIcon className="h-7 w-8 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-extrabold leading-tight">小锻 · AI 助手</p>
              <p className="truncate text-xs text-forge-100">
                {aiReady ? `真 AI 已接入（${settings.model}）` : '免费问答模式 · 可接入自己的 Key'}
              </p>
            </div>
            <button
              type="button"
              aria-label="AI 接入设置"
              aria-expanded={showSettings}
              onClick={() => setShowSettings((v) => !v)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md transition hover:bg-white/15 active:scale-95"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <path
                  d="M12 8.5A3.5 3.5 0 1 0 12 15.5 3.5 3.5 0 0 0 12 8.5zm8.9 2.1l2 1.2-2 3.4-2.3-.5a8 8 0 0 1-1.7 1l-.3 2.4h-4l-.3-2.4a8 8 0 0 1-1.7-1l-2.3.5-2-3.4 2-1.2a8 8 0 0 1 0-2L4.3 7.4l2-3.4 2.3.5a8 8 0 0 1 1.7-1L10.6.6h4l.3 2.4a8 8 0 0 1 1.7 1l2.3-.5 2 3.4-2 1.2a8 8 0 0 1 0 2z"
                  fill="currentColor"
                  transform="translate(0 1.4) scale(0.92)"
                />
              </svg>
            </button>
            <button
              type="button"
              aria-label="关闭助手面板"
              onClick={() => setOpen(false)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-xl font-bold transition hover:bg-white/15 active:scale-95"
            >
              ×
            </button>
          </header>

          {showSettings && (
            <div className="space-y-3 border-b border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-coal-900">
              <label className="block">
                <span className="mb-1 block text-xs font-bold">服务商预设</span>
                <select
                  className={inputClass}
                  value={settings.preset}
                  onChange={(e) => {
                    const preset = AI_PRESETS.find((p) => p.id === e.target.value)
                    if (!preset) return
                    setSettings((prev) => ({
                      ...prev,
                      preset: preset.id,
                      baseUrl: preset.id === 'custom' ? prev.baseUrl : preset.baseUrl,
                      model: preset.id === 'custom' ? prev.model : preset.model,
                    }))
                  }}
                >
                  {AI_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold">API Base URL</span>
                <input
                  type="url"
                  className={inputClass}
                  value={settings.baseUrl}
                  placeholder="https://api.deepseek.com/v1"
                  onChange={(e) => setSettings((prev) => ({ ...prev, baseUrl: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold">API Key</span>
                <input
                  type="password"
                  autoComplete="off"
                  className={inputClass}
                  value={settings.apiKey}
                  placeholder="sk-…（只存在你的浏览器）"
                  onChange={(e) => setSettings((prev) => ({ ...prev, apiKey: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold">模型名</span>
                <input
                  type="text"
                  className={inputClass}
                  value={settings.model}
                  placeholder="deepseek-chat"
                  onChange={(e) => setSettings((prev) => ({ ...prev, model: e.target.value }))}
                />
              </label>
              <p className="break-words rounded-lg bg-forge-100 px-3 py-2 text-xs leading-relaxed text-forge-700 dark:bg-forge-500/10 dark:text-forge-300">
                Key 只存在你的浏览器 localStorage，不会上传到本站服务器（本站纯前端、无后端）；请求由你的浏览器直接发给服务商。共用电脑请用完清除。
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, apiKey: '' }))}
                  className="min-h-[40px] flex-1 rounded-lg border border-stone-300 px-3 text-sm font-medium transition active:scale-95 dark:border-stone-700"
                >
                  清除 Key
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="min-h-[40px] flex-1 rounded-lg bg-forge-500 px-3 text-sm font-bold text-white transition active:scale-95"
                >
                  {aiReady ? '已接入，开始聊' : '先用免费问答'}
                </button>
              </div>
            </div>
          )}

          <div ref={listRef} className="min-w-0 flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5">
            {messages.map((msg, i) => (
              <div key={i} className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <div
                  className={`min-w-0 max-w-[88%] break-words px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-forge-500 text-white'
                      : 'border border-stone-200 bg-white text-stone-800 dark:border-stone-800 dark:bg-coal-900 dark:text-stone-100'
                  }`}
                  style={{ borderRadius: 4 }}
                >
                  <p className="whitespace-pre-wrap">
                    {msg.content ? renderContent(msg.content) : generating ? '锻造中…' : ''}
                  </p>
                  {msg.templateIds && msg.templateIds.length > 0 && (
                    <div className="mt-2.5 space-y-2">
                      {msg.templateIds.map((id) => {
                        const t = byId.get(id)
                        if (!t) return null
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => openTemplateAndClose(t)}
                            className="flex w-full min-w-0 items-center gap-2.5 border border-stone-200 bg-forge-50 p-2 text-left transition hover:border-forge-400 active:scale-[0.98] dark:border-stone-700 dark:bg-coal-800"
                            style={{ borderRadius: 4 }}
                          >
                            <img
                              src={previewUrl(t.preview)}
                              alt=""
                              className="h-10 w-16 shrink-0 object-cover"
                              style={{ borderRadius: 2 }}
                              loading="lazy"
                            />
                            <span className="min-w-0">
                              <span className="block truncate font-bold text-stone-900 dark:text-stone-100">
                                {t.title}
                              </span>
                              <span className="block truncate text-xs text-stone-500 dark:text-stone-400">
                                {t.category} · {t.difficulty} · 点开拼装
                              </span>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-stone-200 bg-white px-3.5 pb-3.5 pt-2.5 dark:border-stone-800 dark:bg-coal-900">
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void send(q === '接入自己的 API Key' ? q : q)}
                  className="min-h-[36px] rounded-full border border-forge-300 bg-forge-100 px-3 text-xs font-medium text-forge-700 transition active:scale-95 dark:border-forge-500/40 dark:bg-forge-500/10 dark:text-forge-300"
                >
                  {q}
                </button>
              ))}
              <button
                type="button"
                onClick={clearChat}
                className="min-h-[36px] rounded-full border border-stone-300 px-3 text-xs font-medium text-stone-500 transition active:scale-95 dark:border-stone-700 dark:text-stone-400"
              >
                清空对话
              </button>
            </div>
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                rows={1}
                aria-label="向小锻提问"
                placeholder={aiReady ? '问小锻：帮我选模板 / 润色提示词…' : '问小锻：想做个什么样的网页？'}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void send(input)
                  }
                }}
                className="max-h-28 min-h-[48px] min-w-0 flex-1 resize-none rounded-lg border border-stone-300 bg-forge-50 px-3.5 py-3 text-base outline-none transition focus:border-forge-500 focus:ring-2 focus:ring-forge-500/30 dark:border-stone-700 dark:bg-coal-800"
              />
              {generating ? (
                <button
                  type="button"
                  aria-label="停止生成"
                  onClick={() => abortRef.current?.abort()}
                  className="min-h-[48px] shrink-0 rounded-lg border-2 border-forge-500 px-4 font-bold text-forge-600 transition active:scale-95 dark:text-forge-300"
                >
                  停止
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="发送"
                  onClick={() => void send(input)}
                  disabled={!input.trim()}
                  className="min-h-[48px] shrink-0 rounded-lg bg-forge-500 px-5 font-bold text-white transition enabled:hover:bg-forge-600 enabled:active:scale-95 disabled:opacity-40"
                >
                  发送
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </>
  )
}
