import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PromptTemplate, TemplateVariable } from './lib/schema'
import { allTags, categories, previewUrl, templates } from './lib/templates'
import {
  COMMON_CONSTRAINTS,
  assemblePrompt,
  buildShareUrl,
  defaultValues,
  parseShareState,
  toMarkdown,
  type VariableValues,
} from './lib/assemble'
import Assistant from './components/Assistant'
import {
  applyTheme,
  getFavorites,
  getRecent,
  initialTheme,
  pushRecent,
  toggleFavorite,
  type Theme,
} from './lib/storage'

const DIFFICULTIES = ['全部难度', '入门', '进阶', '挑战'] as const

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    document.body.removeChild(ta)
    return ok
  }
}

function FlameIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M32 6c4 11-9 15-9 26a11 11 0 0 0 22 0c0-6-3-9-6-13-1 4-3 7-5 8 1-8 0-15-2-21z"
        fill="currentColor"
      />
      <rect x="14" y="47" width="36" height="7" rx="3.5" fill="currentColor" opacity="0.55" />
    </svg>
  )
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[36px] shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition active:scale-95 ${
        active
          ? 'border-forge-500 bg-forge-500 font-semibold text-white'
          : 'border-stone-300 bg-white text-stone-700 hover:border-forge-400 dark:border-stone-700 dark:bg-coal-800 dark:text-stone-200'
      }`}
    >
      {children}
    </button>
  )
}

function TemplateCard({
  template,
  isFavorite,
  onOpen,
  onToggleFavorite,
}: {
  template: PromptTemplate
  isFavorite: boolean
  onOpen: () => void
  onToggleFavorite: () => void
}) {
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:shadow-md dark:border-stone-800 dark:bg-coal-900">
      <button type="button" onClick={onOpen} className="block text-left">
        <img
          src={previewUrl(template.preview)}
          alt={`${template.title} 预览图`}
          className="aspect-[8/5] w-full object-cover"
          loading="lazy"
        />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 break-words text-base font-bold leading-snug">{template.title}</h3>
          <button
            type="button"
            aria-label={isFavorite ? '取消收藏' : '收藏'}
            onClick={onToggleFavorite}
            className={`shrink-0 rounded-full p-1.5 transition active:scale-90 ${
              isFavorite ? 'text-forge-500' : 'text-stone-400 hover:text-forge-500'
            }`}
          >
            <StarIcon filled={isFavorite} />
          </button>
        </div>
        <p className="break-words text-sm leading-relaxed text-stone-600 dark:text-stone-300">
          {template.description}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
          <span className="rounded-md bg-forge-100 px-2 py-0.5 text-xs font-medium text-forge-700 dark:bg-forge-500/15 dark:text-forge-300">
            {template.category}
          </span>
          <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-300">
            {template.difficulty}
          </span>
          {template.tags.map((tag) => (
            <span key={tag} className="text-xs text-stone-500 dark:text-stone-400">
              #{tag}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="mt-2 min-h-[44px] w-full rounded-xl bg-forge-500 font-semibold text-white transition hover:bg-forge-600 active:scale-[0.98]"
        >
          打开拼装器
        </button>
      </div>
    </article>
  )
}

function VariableField({
  variable,
  value,
  onChange,
}: {
  variable: TemplateVariable
  value: string
  onChange: (value: string) => void
}) {
  const inputClass =
    'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 outline-none transition focus:border-forge-500 focus:ring-2 focus:ring-forge-500/30 dark:border-stone-700 dark:bg-coal-800 dark:text-stone-100'
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{variable.label}</span>
        <code className="text-xs text-forge-600 dark:text-forge-400">{`{{${variable.key}}}`}</code>
      </span>
      {variable.type === 'textarea' && (
        <textarea
          className={`${inputClass} min-h-[76px] resize-y`}
          value={value}
          placeholder={variable.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {variable.type === 'select' && (
        <select
          className={inputClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {(variable.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      )}
      {variable.type === 'number' && (
        <input
          type="number"
          inputMode="numeric"
          className={inputClass}
          value={value}
          min={variable.min}
          max={variable.max}
          placeholder={variable.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {variable.type === 'boolean' && (
        <span className="flex gap-2">
          {['是', '否'].map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              className={`min-h-[44px] flex-1 rounded-xl border font-medium transition active:scale-[0.98] ${
                value === option
                  ? 'border-forge-500 bg-forge-500 text-white'
                  : 'border-stone-300 bg-white text-stone-700 dark:border-stone-700 dark:bg-coal-800 dark:text-stone-200'
              }`}
            >
              {option}
            </button>
          ))}
        </span>
      )}
      {variable.type === 'text' && (
        <input
          type="text"
          className={inputClass}
          value={value}
          placeholder={variable.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {variable.description && (
        <span className="mt-1 block break-words text-xs text-stone-500 dark:text-stone-400">
          {variable.description}
        </span>
      )}
    </label>
  )
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => initialTheme())
  const [favorites, setFavorites] = useState<string[]>(() => getFavorites())
  const [recent, setRecent] = useState<string[]>(() => getRecent())
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | undefined>(undefined)

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('全部')
  const [tag, setTag] = useState('全部标签')
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>('全部难度')
  const [onlyFavorites, setOnlyFavorites] = useState(false)

  const [currentId, setCurrentId] = useState<string | null>(null)
  const [values, setValues] = useState<VariableValues>({})
  const [checkedConstraints, setCheckedConstraints] = useState<number[]>([])

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2400)
  }, [])

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const current = useMemo(
    () => templates.find((t) => t.id === currentId) ?? null,
    [currentId],
  )

  const openTemplate = useCallback(
    (template: PromptTemplate, preset?: { values: VariableValues; constraints: number[] }) => {
      const combined = [...template.constraints, ...COMMON_CONSTRAINTS]
      setCurrentId(template.id)
      setValues({ ...defaultValues(template), ...(preset?.values ?? {}) })
      setCheckedConstraints(
        preset
          ? preset.constraints.filter((i) => i < combined.length)
          : template.constraints.map((_, i) => i),
      )
      setRecent(pushRecent(template.id))
      window.history.replaceState(null, '', `?t=${encodeURIComponent(template.id)}`)
      window.scrollTo({ top: 0 })
    },
    [],
  )

  // 打开分享链接 / 直达链接时还原模板与变量
  useEffect(() => {
    const share = parseShareState(window.location.search)
    if (!share) return
    const template = templates.find((t) => t.id === share.templateId)
    if (template) {
      openTemplate(template, { values: share.values, constraints: share.constraintIndexes })
    }
    // 只在首次挂载时处理
  }, [])

  const goHome = useCallback(() => {
    setCurrentId(null)
    window.history.replaceState(null, '', window.location.pathname)
    window.scrollTo({ top: 0 })
  }, [])

  const handleToggleFavorite = useCallback(
    (id: string) => {
      setFavorites(toggleFavorite(id))
    },
    [],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return templates.filter((t) => {
      if (onlyFavorites && !favorites.includes(t.id)) return false
      if (category !== '全部' && t.category !== category) return false
      if (tag !== '全部标签' && !t.tags.includes(tag)) return false
      if (difficulty !== '全部难度' && t.difficulty !== difficulty) return false
      if (
        q &&
        !`${t.title} ${t.description} ${t.category} ${t.tags.join(' ')}`
          .toLowerCase()
          .includes(q)
      ) {
        return false
      }
      return true
    })
  }, [query, category, tag, difficulty, onlyFavorites, favorites])

  const recentTemplates = useMemo(
    () =>
      recent
        .map((id) => templates.find((t) => t.id === id))
        .filter((t): t is PromptTemplate => Boolean(t)),
    [recent],
  )

  const combinedConstraints = current ? [...current.constraints, ...COMMON_CONSTRAINTS] : []
  const assembled = current
    ? assemblePrompt(
        current,
        values,
        checkedConstraints
          .slice()
          .sort((a, b) => a - b)
          .map((i) => combinedConstraints[i])
          .filter(Boolean),
      )
    : ''

  const handleCopy = async () => {
    showToast((await copyText(assembled)) ? '已复制完整提示词，去粘贴给 AI 吧' : '复制失败，请长按文本手动复制')
  }

  const handleExport = () => {
    if (!current) return
    const blob = new Blob([toMarkdown(current, assembled)], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${current.id}-prompt.md`
    a.click()
    URL.revokeObjectURL(url)
    showToast('已导出 .md 文件')
  }

  const handleShare = async () => {
    if (!current) return
    const url = buildShareUrl({
      templateId: current.id,
      values,
      constraintIndexes: checkedConstraints,
    })
    showToast((await copyText(url)) ? '分享链接已复制，打开即可还原这套变量' : `分享链接：${url}`)
  }

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="sticky top-0 z-20 border-b border-stone-200/70 bg-forge-50/90 backdrop-blur dark:border-stone-800 dark:bg-coal-950/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <button type="button" onClick={goHome} className="flex min-w-0 items-center gap-2 text-left">
            <span className="shrink-0 text-forge-500">
              <FlameIcon />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-lg font-extrabold leading-tight">
                PromptForge
              </span>
              <span className="block text-xs text-stone-500 dark:text-stone-400">提示词锻造炉</span>
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                goHome()
                setOnlyFavorites((v) => !v)
              }}
              className={`min-h-[40px] rounded-full border px-3.5 text-sm font-medium transition active:scale-95 ${
                onlyFavorites
                  ? 'border-forge-500 bg-forge-500 text-white'
                  : 'border-stone-300 bg-white text-stone-700 dark:border-stone-700 dark:bg-coal-800 dark:text-stone-200'
              }`}
            >
              我的收藏{favorites.length > 0 ? ` (${favorites.length})` : ''}
            </button>
            <button
              type="button"
              aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到暗色模式'}
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-700 transition active:scale-95 dark:border-stone-700 dark:bg-coal-800 dark:text-forge-300"
            >
              {theme === 'dark' ? (
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                  <circle cx="12" cy="12" r="4.5" fill="currentColor" />
                  <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <line x1="12" y1="2.5" x2="12" y2="5" /><line x1="12" y1="19" x2="12" y2="21.5" />
                    <line x1="2.5" y1="12" x2="5" y2="12" /><line x1="19" y1="12" x2="21.5" y2="12" />
                    <line x1="5" y1="5" x2="6.8" y2="6.8" /><line x1="17.2" y1="17.2" x2="19" y2="19" />
                    <line x1="19" y1="5" x2="17.2" y2="6.8" /><line x1="6.8" y1="17.2" x2="5" y2="19" />
                  </g>
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                  <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" fill="currentColor" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-16">
        {!current && (
          <>
            <section className="py-8 text-center sm:py-12">
              <p className="text-sm font-semibold tracking-widest text-forge-600 dark:text-forge-400">
                开源提示词模板库 + 可视化拼装器
              </p>
              <h1 className="mx-auto mt-3 max-w-2xl break-words text-3xl font-extrabold leading-tight sm:text-4xl">
                选模板、填变量，
                <span className="text-forge-500">锻造</span>
                一条能直接交给 AI 的提示词
              </h1>
              <p className="mx-auto mt-3 max-w-xl break-words text-sm leading-relaxed text-stone-600 dark:text-stone-300 sm:text-base">
                每条模板都产出单文件网页：填好变量、勾上约束，一键复制给 AI 编程助手即可。
              </p>
              <div className="relative mx-auto mt-6 max-w-xl">
                <svg
                  viewBox="0 0 24 24"
                  className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                  <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索模板：情绪、情侣、进度条…"
                  aria-label="搜索模板"
                  className="min-h-[52px] w-full min-w-0 rounded-2xl border border-stone-300 bg-white pl-12 pr-4 text-base shadow-sm outline-none transition focus:border-forge-500 focus:ring-2 focus:ring-forge-500/30 dark:border-stone-700 dark:bg-coal-900"
                />
              </div>
            </section>

            <section aria-label="筛选" className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {['全部', ...categories].map((c) => (
                  <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
                    {c}
                  </Chip>
                ))}
                <span className="mx-1 hidden w-px bg-stone-300 dark:bg-stone-700 sm:block" />
                {DIFFICULTIES.map((d) => (
                  <Chip key={d} active={difficulty === d} onClick={() => setDifficulty(d)}>
                    {d}
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Chip active={tag === '全部标签'} onClick={() => setTag('全部标签')}>
                  全部标签
                </Chip>
                {allTags.map((t) => (
                  <Chip key={t} active={tag === t} onClick={() => setTag(t)}>
                    #{t}
                  </Chip>
                ))}
              </div>
            </section>

            {recentTemplates.length > 0 && !onlyFavorites && (
              <section className="mt-8" aria-label="最近使用">
                <h2 className="text-sm font-bold text-stone-500 dark:text-stone-400">最近使用</h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {recentTemplates.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openTemplate(t)}
                      className="min-h-[40px] rounded-full border border-forge-300 bg-forge-100 px-4 text-sm font-medium text-forge-700 transition active:scale-95 dark:border-forge-500/40 dark:bg-forge-500/10 dark:text-forge-300"
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="mt-8" aria-label="模板列表">
              <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">
                共 {filtered.length} 个模板{onlyFavorites ? '（仅收藏）' : ''}
              </p>
              {filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 px-4 py-14 text-center dark:border-stone-700">
                  <p className="font-semibold">没有符合条件的模板</p>
                  <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
                    {onlyFavorites ? '先去收藏几个模板吧，点卡片右上角的星星。' : '换个关键词或清掉筛选试试。'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('')
                      setCategory('全部')
                      setTag('全部标签')
                      setDifficulty('全部难度')
                      setOnlyFavorites(false)
                    }}
                    className="mt-4 min-h-[44px] rounded-xl bg-forge-500 px-5 font-semibold text-white transition active:scale-95"
                  >
                    清除全部筛选
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((t) => (
                    <TemplateCard
                      key={t.id}
                      template={t}
                      isFavorite={favorites.includes(t.id)}
                      onOpen={() => openTemplate(t)}
                      onToggleFavorite={() => handleToggleFavorite(t.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {current && (
          <section className="pt-5" aria-label="模板详情与拼装器">
            <button
              type="button"
              onClick={goHome}
              className="min-h-[44px] rounded-full border border-stone-300 bg-white px-4 text-sm font-medium transition active:scale-95 dark:border-stone-700 dark:bg-coal-800"
            >
              ← 返回模板库
            </button>

            <div className="mt-4 grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="min-w-0">
                <img
                  src={previewUrl(current.preview)}
                  alt={`${current.title} 预览图`}
                  className="aspect-[8/5] w-full rounded-2xl border border-stone-200 object-cover dark:border-stone-800"
                />
                <div className="mt-4 flex items-start justify-between gap-3">
                  <h1 className="min-w-0 break-words text-2xl font-extrabold leading-tight">
                    {current.title}
                  </h1>
                  <button
                    type="button"
                    aria-label={favorites.includes(current.id) ? '取消收藏' : '收藏'}
                    onClick={() => handleToggleFavorite(current.id)}
                    className={`shrink-0 rounded-full border p-2.5 transition active:scale-90 ${
                      favorites.includes(current.id)
                        ? 'border-forge-500 text-forge-500'
                        : 'border-stone-300 text-stone-400 dark:border-stone-700'
                    }`}
                  >
                    <StarIcon filled={favorites.includes(current.id)} />
                  </button>
                </div>
                <p className="mt-2 break-words leading-relaxed text-stone-600 dark:text-stone-300">
                  {current.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-forge-100 px-2 py-0.5 text-xs font-medium text-forge-700 dark:bg-forge-500/15 dark:text-forge-300">
                    {current.category}
                  </span>
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                    难度：{current.difficulty}
                  </span>
                  {current.tags.map((t) => (
                    <span key={t} className="px-1 py-0.5 text-xs text-stone-500 dark:text-stone-400">
                      #{t}
                    </span>
                  ))}
                </div>

                <h2 className="mt-7 text-lg font-bold">验收标准</h2>
                <ul className="mt-2 space-y-1.5">
                  {current.acceptance.map((item) => (
                    <li key={item} className="flex min-w-0 gap-2 text-sm leading-relaxed">
                      <span className="mt-0.5 shrink-0 text-forge-500">✓</span>
                      <span className="min-w-0 break-words">{item}</span>
                    </li>
                  ))}
                </ul>

                <details className="mt-6 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-coal-900">
                  <summary className="cursor-pointer font-semibold">查看原始提示词模板（含占位符）</summary>
                  <pre className="mt-3 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                    {current.prompt}
                  </pre>
                </details>
              </div>

              <div className="min-w-0">
                <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm dark:border-stone-800 dark:bg-coal-900 sm:p-5">
                  <h2 className="flex items-center gap-2 text-lg font-bold">
                    <span className="text-forge-500">
                      <FlameIcon className="h-5 w-5" />
                    </span>
                    拼装器
                  </h2>
                  <div className="mt-4 space-y-4">
                    {current.variables.map((variable) => (
                      <VariableField
                        key={variable.key}
                        variable={variable}
                        value={values[variable.key] ?? ''}
                        onChange={(value) =>
                          setValues((prev) => ({ ...prev, [variable.key]: value }))
                        }
                      />
                    ))}
                  </div>

                  <h3 className="mt-6 font-bold">追加约束（勾选后拼到提示词末尾）</h3>
                  <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                    前 {current.constraints.length} 条为本模板自带，其余为通用约束。
                  </p>
                  <ul className="mt-2 space-y-1">
                    {combinedConstraints.map((constraint, i) => (
                      <li key={`${i}-${constraint}`}>
                        <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl px-2 py-2 transition hover:bg-forge-50 dark:hover:bg-coal-800">
                          <input
                            type="checkbox"
                            checked={checkedConstraints.includes(i)}
                            onChange={(e) =>
                              setCheckedConstraints((prev) =>
                                e.target.checked
                                  ? [...prev, i]
                                  : prev.filter((x) => x !== i),
                              )
                            }
                            className="mt-1 h-5 w-5 shrink-0 accent-forge-500"
                          />
                          <span className="min-w-0 break-words text-sm leading-relaxed">
                            {constraint}
                            {i < current.constraints.length && (
                              <span className="ml-1.5 rounded bg-forge-100 px-1.5 py-0.5 text-[11px] font-medium text-forge-700 dark:bg-forge-500/15 dark:text-forge-300">
                                模板自带
                              </span>
                            )}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 rounded-2xl border border-stone-200 bg-coal-900 p-4 text-stone-100 shadow-sm dark:border-stone-800 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold">拼装结果（实时预览）</h3>
                    <span className="text-xs text-stone-400">{assembled.length} 字</span>
                  </div>
                  <pre className="mt-3 max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-stone-200">
                    {assembled}
                  </pre>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="min-h-[52px] rounded-xl bg-forge-500 px-4 font-bold text-white transition hover:bg-forge-600 active:scale-[0.98]"
                  >
                    一键复制提示词
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="min-h-[52px] rounded-xl border border-stone-300 bg-white px-4 font-semibold transition active:scale-[0.98] dark:border-stone-700 dark:bg-coal-800"
                  >
                    导出 .md
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="min-h-[52px] rounded-xl border border-stone-300 bg-white px-4 font-semibold transition active:scale-[0.98] dark:border-stone-700 dark:bg-coal-800"
                  >
                    复制分享链接
                  </button>
                </div>
                <p className="mt-2 break-words text-xs text-stone-500 dark:text-stone-400">
                  分享链接把模板与变量编码在 URL 里，无需后端；对方打开即可还原这套拼装。
                </p>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-500 dark:border-stone-800 dark:text-stone-400">
        PromptForge · 提示词锻造炉 — MIT 开源，模板在 templates/ 目录，欢迎贡献
      </footer>

      <Assistant templates={templates} onOpenTemplate={openTemplate} />

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-6 z-30 mx-auto max-w-md break-words rounded-2xl bg-coal-900 px-5 py-3.5 text-center text-sm font-medium text-white shadow-xl dark:bg-forge-500"
        >
          {toast}
        </div>
      )}
    </div>
  )
}
