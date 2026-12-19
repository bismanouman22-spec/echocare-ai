import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from '../lib/api'
import type { User } from '../lib/types'
import { useAuth } from './AuthContext'

export type Theme = 'dark' | 'light'

const THEME_KEY = 'echocare.theme'

function readStoredTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

function applyTheme(theme: Theme, animate: boolean) {
  const root = document.documentElement
  if (animate) {
    root.classList.add('theme-transition')
    window.setTimeout(() => root.classList.remove('theme-transition'), 450)
  }
  root.setAttribute('data-theme', theme)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a0516' : '#f5f2fc')
}

interface ThemeContextValue {
  theme: Theme
  setTheme: (theme: Theme, options?: { persist?: boolean }) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, updateUser } = useAuth()
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme() ?? 'dark')
  const themeRef = useRef(theme)
  const userRef = useRef(user)
  userRef.current = user

  useEffect(() => {
    applyTheme(theme, false)
    themeRef.current = theme
  }, [theme])

  const setTheme = useCallback(
    (next: Theme, options?: { persist?: boolean }) => {
      const persist = options?.persist !== false
      try {
        localStorage.setItem(THEME_KEY, next)
      } catch {
        /* storage unavailable */
      }
      if (themeRef.current === next) return
      themeRef.current = next
      setThemeState(next)
      applyTheme(next, true)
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
    const preferred: Theme = user.preferences.theme === 'light' ? 'light' : 'dark'
    setTheme(preferred, { persist: false })
  }, [user?.id, setTheme])

  const toggleTheme = useCallback(() => {
    setTheme(themeRef.current === 'dark' ? 'light' : 'dark')
  }, [setTheme])

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside ThemeProvider')
  return context
}
