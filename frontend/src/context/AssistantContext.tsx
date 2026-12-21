import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { useLocation } from 'react-router-dom'

export interface AssistantSlidesContext {
  name: string
  current: number
  total: number
  currentText: string
  relatedText?: string
}

export interface AssistantPageContext {
  page: string
  pageName: string
  title?: string
  summary?: string
  slides?: AssistantSlidesContext
  transcript?: string[]
}

export type PageContextInput = Omit<AssistantPageContext, 'page' | 'pageName'>

const ROUTES: { prefix: string; name: string; exact?: boolean }[] = [
  { prefix: '/', name: 'Dashboard', exact: true },
  { prefix: '/live', name: 'Live Classroom' },
  { prefix: '/library', name: 'Lecture Library' },
  { prefix: '/notes', name: 'AI Notes' },
  { prefix: '/assistant', name: 'Echo AI Assistant' },
  { prefix: '/tools', name: 'Study Tools' },
  { prefix: '/planner', name: 'Study Planner' },
  { prefix: '/diary', name: 'Study Diary' },
  { prefix: '/tracker', name: 'Student Tracker' },
  { prefix: '/mood', name: 'Student Tracker' },
  { prefix: '/journal', name: 'Student Tracker' },
  { prefix: '/search', name: 'Search & Bookmarks' },
  { prefix: '/languages', name: 'Languages' },
  { prefix: '/settings', name: 'Settings' },
  { prefix: '/about', name: 'About EchoCare AI' },
]

export function pageNameFor(pathname: string): string {
  const match = ROUTES.find((route) =>
    route.exact ? pathname === route.prefix : pathname === route.prefix || pathname.startsWith(`${route.prefix}/`),
  )
  return match?.name ?? 'EchoCare AI'
}

interface AssistantContextValue {
  override: AssistantPageContext | null
  setOverride: Dispatch<SetStateAction<AssistantPageContext | null>>
  pathname: string
}

const AssistantContext = createContext<AssistantContextValue | null>(null)

export function AssistantProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const [override, setOverride] = useState<AssistantPageContext | null>(null)
  const value = useMemo(
    () => ({ override, setOverride, pathname: location.pathname }),
    [override, location.pathname],
  )
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>
}

function useAssistantInternal(): AssistantContextValue {
  const context = useContext(AssistantContext)
  if (!context) throw new Error('Assistant context must be used inside AssistantProvider')
  return context
}

export function useEffectiveAssistantContext(): AssistantPageContext {
  const { override, pathname } = useAssistantInternal()
  return useMemo(() => {
    if (override && override.page === pathname) return override
    return { page: pathname, pageName: pageNameFor(pathname) }
  }, [override, pathname])
}

/**
 * Pages call this to publish a compact, sanitised description of what the student is
 * currently looking at so the floating Echo AI chatbot can answer context-aware questions.
 */
export function usePageAssistantContext(input: PageContextInput | null): void {
  const { setOverride, pathname } = useAssistantInternal()

  const serialized = useMemo(() => {
    if (!input) return ''
    const clean: PageContextInput = {}
    const title = input.title?.trim()
    if (title) clean.title = title.slice(0, 200)
    const summary = input.summary?.trim()
    if (summary) clean.summary = summary.slice(0, 4000)
    if (input.slides) {
      clean.slides = {
        name: (input.slides.name || 'Lecture slides').slice(0, 140),
        current: input.slides.current,
        total: input.slides.total,
        currentText: (input.slides.currentText || '').slice(0, 4000),
        relatedText: (input.slides.relatedText || '').slice(0, 6000),
      }
    }
    if (input.transcript && input.transcript.length > 0) {
      clean.transcript = input.transcript
        .map((line) => line.trim().slice(0, 500))
        .filter(Boolean)
        .slice(-16)
    }
    return JSON.stringify(clean)
  }, [input])

  useEffect(() => {
    if (!serialized) return
    let parsed: PageContextInput
    try {
      parsed = JSON.parse(serialized) as PageContextInput
    } catch {
      return
    }
    const context: AssistantPageContext = {
      page: pathname,
      pageName: pageNameFor(pathname),
      ...parsed,
    }
    setOverride(context)
    return () => {
      setOverride((current) => (current === context ? null : current))
    }
  }, [serialized, pathname, setOverride])
}
