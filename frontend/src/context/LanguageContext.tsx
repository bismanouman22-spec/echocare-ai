import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import { getLanguages, setActiveLanguages, subscribeLanguages, type LanguageOption } from '../lib/languages'

interface LanguagesResponse {
  languages: LanguageOption[]
  defaults: { sourceLang: string; targetLang: string }
}

interface LanguageContextValue {
  languages: LanguageOption[]
  speechLanguages: LanguageOption[]
  ready: boolean
  refresh: () => Promise<void>
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

let inflight: Promise<LanguagesResponse> | null = null

function loadLanguages(force = false): Promise<LanguagesResponse> {
  if (force) inflight = null
  if (!inflight) {
    inflight = api<LanguagesResponse>('/languages').catch((error) => {
      inflight = null
      throw error
    })
  }
  return inflight
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [languages, setLanguages] = useState<LanguageOption[]>(() => getLanguages())
  const [ready, setReady] = useState(false)
  const cancelledRef = useRef(false)

  useEffect(() => {
    cancelledRef.current = false
    const unsubscribe = subscribeLanguages(() => setLanguages(getLanguages()))
    loadLanguages()
      .then((data) => {
        if (cancelledRef.current) return
        setActiveLanguages(data.languages)
        setReady(true)
      })
      .catch(() => {
        if (!cancelledRef.current) setReady(true)
      })
    return () => {
      cancelledRef.current = true
      unsubscribe()
    }
  }, [])

  const refresh = useCallback(async () => {
    const data = await loadLanguages(true)
    setActiveLanguages(data.languages)
    setReady(true)
  }, [])

  const value = useMemo<LanguageContextValue>(
    () => ({
      languages,
      speechLanguages: languages.filter((language) => language.speech),
      ready,
      refresh,
    }),
    [languages, ready, refresh],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguages(): LanguageContextValue {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguages must be used inside LanguageProvider')
  return context
}
