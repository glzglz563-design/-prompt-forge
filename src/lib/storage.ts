const FAVORITES_KEY = 'pf-favorites'
const RECENT_KEY = 'pf-recent'
const THEME_KEY = 'pf-theme'
const RECENT_LIMIT = 8

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeList(key: string, list: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    // 隐私模式等场景下静默失败
  }
}

export const getFavorites = (): string[] => readList(FAVORITES_KEY)

export function toggleFavorite(id: string): string[] {
  const list = getFavorites()
  const next = list.includes(id) ? list.filter((x) => x !== id) : [id, ...list]
  writeList(FAVORITES_KEY, next)
  return next
}

export const getRecent = (): string[] => readList(RECENT_KEY)

export function pushRecent(id: string): string[] {
  const next = [id, ...getRecent().filter((x) => x !== id)].slice(0, RECENT_LIMIT)
  writeList(RECENT_KEY, next)
  return next
}

export type Theme = 'light' | 'dark'

export function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // ignore
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // ignore
  }
}
