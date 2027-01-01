import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ReactNode } from 'react'
import { api } from '../lib/api'
import type { User } from '../lib/types'
import { useAuth } from './AuthContext'

export type ThemeMode = 'dark' | 'light'

export interface ThemeOption {
  id: string
  label: string
  mode: ThemeMode
  hint: string
  /** [app background, surface, primary] used for compact previews */
  swatch: [string, string, string]
  /** Brand gradient pair used for previews */
  accent: [string, string]
  themeColor: string
}

export const THEMES: ThemeOption[] = [
  {
    id: 'dark',
    label: 'Midnight Violet',
    mode: 'dark',
    hint: 'The signature EchoCare look — deep purple with soft lilac highlights.',
    swatch: ['#0a0516', '#170d2c', '#a78bfa'],
    accent: ['#7c3aed', '#c026d3'],
    themeColor: '#0a0516',
  },
  {
    id: 'light',
    label: 'Soft Lavender',
    mode: 'light',
    hint: 'Airy lavender daylight — crisp and bright for daytime study.',
    swatch: ['#f5f2fc', '#ffffff', '#7c3aed'],
    accent: ['#7c3aed', '#a855f7'],
    themeColor: '#f5f2fc',
  },
  {
    id: 'midnight',
    label: 'Midnight Ocean',
    mode: 'dark',
    hint: 'Deep navy blues with cool sky-cyan accents.',
    swatch: ['#050b18', '#0b1930', '#38bdf8'],
    accent: ['#0284c7', '#22d3ee'],
    themeColor: '#050b18',
  },
  {
    id: 'emerald',
    label: 'Forest Emerald',
    mode: 'dark',
    hint: 'Calm forest greens with fresh mint highlights.',
    swatch: ['#03120d', '#0a2019', '#34d399'],
    accent: ['#059669', '#34d399'],
    themeColor: '#03120d',
  },
  {
    id: 'calm',
    label: 'Calm Lagoon',
    mode: 'dark',
    hint: 'Slow teal water and soft sea-glass tones for relaxed, focused study.',
    swatch: ['#06141b', '#0b222c', '#5eead4'],
    accent: ['#0d9488', '#22d3ee'],
    themeColor: '#06141b',
  },
  {
    id: 'sunset',
    label: 'Sunset Ember',
    mode: 'dark',
    hint: 'Warm dusk tones of amber, coral and rose.',
    swatch: ['#150a07', '#24130c', '#fb923c'],
    accent: ['#ea580c', '#f43f5e'],
    themeColor: '#150a07',
  },
  {
    id: 'cyber',
    label: 'Neon Cyber',
    mode: 'dark',
    hint: 'Electric magenta and cyan on a night-sky canvas.',
    swatch: ['#04060f', '#0b0e22', '#e879f9'],
    accent: ['#d946ef', '#22d3ee'],
    themeColor: '#04060f',
  },
  {
    id: 'rose',
    label: 'Rose Quartz',
    mode: 'light',
    hint: 'Soft blush pinks for a gentle, warm workspace.',
    swatch: ['#fdf2f7', '#ffffff', '#db2777'],
    accent: ['#db2777', '#f472b6'],
    themeColor: '#fdf2f7',
  },
  {
    id: 'ocean',
    label: 'Ocean Breeze',
    mode: 'light',
    hint: 'Fresh sky blues and sea-glass tones.',
    swatch: ['#eef6ff', '#ffffff', '#0284c7'],
    accent: ['#0284c7', '#0ea5e9'],
    themeColor: '#eef6ff',
  },
  {
    id: 'amber',
    label: 'Warm Paper',
    mode: 'light',
    hint: 'Creamy sepia pages like a favourite notebook.',
    swatch: ['#fbf4e8', '#fffdf8', '#b45309'],
    accent: ['#d97706', '#f59e0b'],
    themeColor: '#fbf4e8',
  },
  {
    id: 'aurora',
    label: 'Aurora Borealis',
    mode: 'dark',
    hint: 'Northern-lights greens and glacier cyan over a deep polar night.',
    swatch: ['#04121a', '#0b2230', '#34d399'],
    accent: ['#10b981', '#38bdf8'],
    themeColor: '#04121a',
  },
  {
    id: 'crimson',
    label: 'Crimson Velvet',
    mode: 'dark',
    hint: 'Rich wine reds with warm rose-gold highlights.',
    swatch: ['#180609', '#2b0c14', '#fb7185'],
    accent: ['#be123c', '#fb7185'],
    themeColor: '#180609',
  },
  {
    id: 'graphite',
    label: 'Graphite Ink',
    mode: 'dark',
    hint: 'Sleek monochrome slate with an electric blue accent.',
    swatch: ['#0b0d12', '#141824', '#60a5fa'],
    accent: ['#2563eb', '#38bdf8'],
    themeColor: '#0b0d12',
  },
  {
    id: 'matcha',
    label: 'Matcha Garden',
    mode: 'light',
    hint: 'Fresh sage and matcha greens for a calm, natural daylight study space.',
    swatch: ['#f1f7ee', '#ffffff', '#4d7c0f'],
    accent: ['#65a30d', '#22c55e'],
    themeColor: '#f1f7ee',
  },
  {
    id: 'sky',
    label: 'Morning Sky',
    mode: 'light',
    hint: 'Crisp indigo and sky blue — bright and clear like an early morning.',
    swatch: ['#eef4ff', '#ffffff', '#4f46e5'],
    accent: ['#4f46e5', '#38bdf8'],
    themeColor: '#eef4ff',
  },
  {
    id: 'coral',
    label: 'Coral Reef',
    mode: 'light',
    hint: 'Sunny peach and coral warmth with soft rose accents.',
    swatch: ['#fff3ee', '#ffffff', '#ea580c'],
    accent: ['#f97316', '#fb7185'],
    themeColor: '#fff3ee',
  },
  {
    id: 'mocha',
    label: 'Mocha Espresso',
    mode: 'dark',
    hint: 'Warm coffee-house browns with soft caramel glow — cozy late-night study.',
    swatch: ['#120c09', '#1d140e', '#e0a870'],
    accent: ['#b45309', '#eab676'],
    themeColor: '#120c09',
  },
  {
    id: 'blossom',
    label: 'Cherry Blossom',
    mode: 'light',
    hint: 'Soft orchid pinks with fresh magenta accents for a bright, playful workspace.',
    swatch: ['#fdf3f9', '#ffffff', '#a21caf'],
    accent: ['#a21caf', '#ec4899'],
    themeColor: '#fdf3f9',
  },
  {
    id: 'nordic',
    label: 'Arctic Frost',
    mode: 'light',
    hint: 'Cool glacier blues on crisp snow-white surfaces — calm, clean daylight.',
    swatch: ['#eef4f9', '#ffffff', '#1565a0'],
    accent: ['#1565a0', '#38bdf8'],
    themeColor: '#eef4f9',
  },
  {
    id: 'lime',
    label: 'Electric Lime',
    mode: 'dark',
    hint: 'Acid lime and deep forest black for a bold, high-energy night mode.',
    swatch: ['#070b04', '#111a0b', '#a3e635'],
    accent: ['#65a30d', '#a3e635'],
    themeColor: '#070b04',
  },
  {
    id: 'indigo',
    label: 'Royal Indigo',
    mode: 'dark',
    hint: 'Deep royal indigo nights with soft periwinkle light and a warm gold shimmer.',
    swatch: ['#070a1e', '#11183a', '#a5b4fc'],
    accent: ['#4338ca', '#f59e0b'],
    themeColor: '#070a1e',
  },
  {
    id: 'velvet',
    label: 'Velvet Plum',
    mode: 'dark',
    hint: 'Rich plum and orchid glow with a soft rose shimmer for late-night study.',
    swatch: ['#120817', '#241128', '#f0abfc'],
    accent: ['#a21caf', '#f472b6'],
    themeColor: '#120817',
  },
  {
    id: 'mint',
    label: 'Fresh Mint',
    mode: 'light',
    hint: 'Airy mint-white daylight with cool teal and emerald highlights.',
    swatch: ['#eefaf5', '#ffffff', '#0d9488'],
    accent: ['#0d9488', '#34d399'],
    themeColor: '#eefaf5',
  },
  {
    id: 'sand',
    label: 'Sunlit Sand',
    mode: 'light',
    hint: 'Warm sandstone and terracotta tones, like studying in golden afternoon light.',
    swatch: ['#faf4e8', '#fffdf8', '#b45309'],
    accent: ['#b45309', '#f59e0b'],
    themeColor: '#faf4e8',
  },
  {
    id: 'smoky-lavender',
    label: 'Smoky Lavender',
    mode: 'dark',
    hint: 'Dusky charcoal with soft smoky lavender and dusty lilac accents.',
    swatch: ['#17151c', '#292531', '#b6a8cc'],
    accent: ['#716879', '#aaa2b3'],
    themeColor: '#17151c',
  },
  {
    id: 'warm-mocha',
    label: 'Warm Mocha',
    mode: 'dark',
    hint: 'Roasted cocoa browns with creamy caramel latte highlights.',
    swatch: ['#211b1a', '#382a28', '#cfa595'],
    accent: ['#916b60', '#c1a094'],
    themeColor: '#211b1a',
  },
  {
    id: 'forest-olive',
    label: 'Forest & Olive',
    mode: 'dark',
    hint: 'Deep forest greens paired with muted olive and warm parchment gold.',
    swatch: ['#17251f', '#344b3a', '#cfc08e'],
    accent: ['#65745a', '#a6a078'],
    themeColor: '#17251f',
  },
  {
    id: 'midnight-slate',
    label: 'Midnight Slate',
    mode: 'dark',
    hint: 'Inky slate navy with cool steel-blue and soft frost accents.',
    swatch: ['#111522', '#1e263b', '#8fa6cc'],
    accent: ['#303d59', '#536684'],
    themeColor: '#111522',
  },
  {
    id: 'burgundy-rose',
    label: 'Burgundy Rose',
    mode: 'dark',
    hint: 'Rich burgundy wine with velvety rose and blush pink highlights.',
    swatch: ['#1d1015', '#421b29', '#d2879a'],
    accent: ['#702b40', '#a64c61'],
    themeColor: '#1d1015',
  },
]

export type Theme = (typeof THEMES)[number]['id']

const THEME_KEY = 'echocare.theme'
const DEFAULT_THEME: Theme = 'dark'

export function getThemeOption(id: string | null | undefined): ThemeOption | undefined {
  return THEMES.find((option) => option.id === id)
}

function isTheme(value: string | null | undefined): value is Theme {
  return Boolean(value && THEMES.some((option) => option.id === value))
}

function readStoredTheme(): Theme | null {
  try {
    const query = new URLSearchParams(window.location.search).get('theme')
    if (isTheme(query)) return query
    const value = localStorage.getItem(THEME_KEY)
    return isTheme(value) ? value : null
  } catch {
    return null
  }
}

export type ThemeOrigin = { x: number; y: number }

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => { finished: Promise<void> }
}

function applyThemeAttributes(theme: Theme) {
  const root = document.documentElement
  const option = getThemeOption(theme) ?? THEMES[0]
  root.setAttribute('data-theme', option.id)
  root.setAttribute('data-mode', option.mode)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', option.themeColor)
}

function applyTheme(theme: Theme, animate: boolean) {
  applyThemeAttributes(theme)
  if (!animate) return
  const root = document.documentElement
  root.classList.add('theme-transition')
  window.setTimeout(() => root.classList.remove('theme-transition'), 450)
}

function switchTheme(theme: Theme, animate: boolean, origin: ThemeOrigin | undefined, commit: () => void) {
  const root = document.documentElement
  if (!animate) {
    commit()
    applyThemeAttributes(theme)
    return
  }
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const startViewTransition = (document as ViewTransitionDocument).startViewTransition
  if (!reduce && typeof startViewTransition === 'function') {
    const width = window.innerWidth
    const height = window.innerHeight
    const x = origin ? Math.min(Math.max(origin.x, 0), width) : width / 2
    const y = origin ? Math.min(Math.max(origin.y, 0), height) : height / 2
    const radius = Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)))
    root.style.setProperty('--theme-origin-x', `${Math.round(x)}px`)
    root.style.setProperty('--theme-origin-y', `${Math.round(y)}px`)
    root.style.setProperty('--theme-reveal-radius', `${radius}px`)
    root.classList.add('theme-switching')
    const done = () => root.classList.remove('theme-switching')
    try {
      const transition = startViewTransition.call(document, () => {
        commit()
        applyThemeAttributes(theme)
      })
      transition.finished.then(done, done)
      return
    } catch {
      done()
    }
  }
  root.classList.add('theme-transition')
  window.setTimeout(() => root.classList.remove('theme-transition'), 450)
  commit()
  applyThemeAttributes(theme)
}

interface ThemeContextValue {
  theme: Theme
  mode: ThemeMode
  setTheme: (theme: Theme, options?: { persist?: boolean; origin?: ThemeOrigin }) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, updateUser } = useAuth()
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme() ?? DEFAULT_THEME)
  const themeRef = useRef(theme)
  const userRef = useRef(user)
  userRef.current = user

  useEffect(() => {
    applyTheme(theme, false)
    themeRef.current = theme
  }, [theme])

  const setTheme = useCallback(
    (next: Theme, options?: { persist?: boolean; origin?: ThemeOrigin }) => {
      if (!isTheme(next)) return
      const persist = options?.persist !== false
      try {
        localStorage.setItem(THEME_KEY, next)
      } catch {
        /* storage unavailable */
      }
      if (themeRef.current === next) return
      themeRef.current = next
      switchTheme(next, true, options?.origin, () => {
        flushSync(() => setThemeState(next))
      })
      const current = userRef.current
      if (persist && current) {
        api<User>('/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferences: { theme: next } }),
        })
          .then((updated) => {
            if (userRef.current?.id === updated.id) updateUser(updated)
          })
          .catch(() => {
            /* local preference still applies */
          })
      }
    },
    [updateUser],
  )

  // Apply the account's saved theme when the visitor has no local choice yet.
  useEffect(() => {
    if (!user) return
    if (readStoredTheme()) return
    const preferred = user.preferences.theme
    setTheme(isTheme(preferred) ? preferred : DEFAULT_THEME, { persist: false })
  }, [user?.id, setTheme])

  const toggleTheme = useCallback(() => {
    const next: Theme = getThemeOption(themeRef.current)?.mode === 'dark' ? 'light' : 'dark'
    setTheme(next)
  }, [setTheme])

  const mode: ThemeMode = getThemeOption(theme)?.mode ?? 'dark'
  const value = useMemo(() => ({ theme, mode, setTheme, toggleTheme }), [theme, mode, setTheme, toggleTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside ThemeProvider')
  return context
}
