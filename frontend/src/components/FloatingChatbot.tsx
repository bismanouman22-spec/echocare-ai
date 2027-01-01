import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Hand,
  Languages as LanguagesIcon,
  Maximize2,
  Mic,
  Minus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useEffectiveAssistantContext } from '../context/AssistantContext'
import type { AssistantPageContext } from '../context/AssistantContext'
import { useLanguages } from '../context/LanguageContext'
import { api } from '../lib/api'
import { useScrollDock } from '../hooks/useScrollDock'
import { useVoiceChat } from '../hooks/useVoiceChat'
import { Markdown } from './Markdown'
import { Alert, Spinner } from './ui'

interface FloatingMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
}

type ChatView = 'closed' | 'minimized' | 'open'

const STORAGE_PREFIX = 'echocare.chat.widget.'
const MAX_STORED_MESSAGES = 40
const MAX_MESSAGE_LENGTH = 4000

function summarizeContext(context: AssistantPageContext): {
  short: string
  detail: string
  suggestions: string[]
  canSeePage: boolean
} {
  const hasSlides = Boolean(context.slides)
  const hasTranscript = Boolean(context.transcript && context.transcript.length > 0)
  const hasContent = Boolean(context.summary)

  let short = context.pageName
  if (hasSlides && hasTranscript) short = 'Lecture slides + live lecture'
  else if (hasSlides && context.slides) short = `Slides · ${context.slides.current}/${context.slides.total}`
  else if (hasTranscript) short = `Live lecture · ${context.pageName}`
  else if (context.title) short = `${context.pageName} · ${context.title}`
  short = short.slice(0, 70)

  const suggestions: string[] = []
  if (hasSlides) {
    suggestions.push('Explain the current slide in simple words')
    suggestions.push('Summarize what these slides cover so far')
    if (hasTranscript) suggestions.push('How does this slide relate to what the teacher just said?')
    else suggestions.push('What are the key terms on this slide?')
  } else if (hasTranscript) {
    suggestions.push('What did the teacher just say? Explain it simply')
    suggestions.push('Summarize the lecture so far')
    suggestions.push('Explain the hardest term from the lecture')
  } else if (context.title && hasContent) {
    suggestions.push('Summarize this in simple words')
    suggestions.push('What are the key points I should remember?')
    suggestions.push('Explain the hardest concept here simply')
  } else {
    suggestions.push('Explain a difficult concept in simple words')
    suggestions.push('Summarize a topic I am studying')
    suggestions.push('Give me a quick study tip')
  }

  const seen: string[] = []
  if (hasSlides && context.slides) seen.push(`slide ${context.slides.current} of ${context.slides.total}`)
  if (hasTranscript) seen.push('the live lecture transcript')
  if (!seen.length && context.title && hasContent) seen.push('the content on this page')
  const detail = seen.length
    ? `Echo AI can see ${seen.join(' and ')} on this page.`
    : 'Ask about any concept, term or topic — Echo AI is your study assistant on every page.'

  return { short, detail, suggestions, canSeePage: hasSlides || hasTranscript || (Boolean(context.title) && hasContent) }
}

function compactContextForApi(context: AssistantPageContext): Record<string, unknown> {
  const payload: Record<string, unknown> = { page: context.page, pageName: context.pageName }
  const title = context.title?.trim()
  if (title) payload.title = title.slice(0, 160)
  const summary = context.summary?.trim()
  if (summary) payload.summary = summary.slice(0, 2600)
  if (context.slides) {
    payload.slides = {
      name: context.slides.name.slice(0, 120),
      current: context.slides.current,
      total: context.slides.total,
      currentText: (context.slides.currentText || '').slice(0, 4000),
      relatedText: (context.slides.relatedText || '').slice(0, 5000),
    }
  }
  if (context.transcript && context.transcript.length > 0) {
    payload.transcript = context.transcript.slice(-14).map((line) => line.slice(0, 450))
  }
  return payload
}

function isFloatingMessage(value: unknown): value is FloatingMessage {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<FloatingMessage>
  return (
    typeof item.id === 'number' &&
    (item.role === 'user' || item.role === 'assistant') &&
    typeof item.content === 'string' &&
    item.content.length > 0
  )
}

export function FloatingChatbot() {
  const { user } = useAuth()
  const { languages } = useLanguages()
  const pageContext = useEffectiveAssistantContext()
  const summary = useMemo(() => summarizeContext(pageContext), [pageContext])
  const storageKey = user ? `${STORAGE_PREFIX}${user.id}` : null
  const firstName = user?.name?.trim().split(/\s+/)[0] || 'there'

  const [view, setView] = useState<ChatView>('closed')
  const docked = useScrollDock(view !== 'open')
  const [greeting, setGreeting] = useState(false)
  const [messages, setMessages] = useState<FloatingMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [hydratedKey, setHydratedKey] = useState<string | null>(null)
  const [voiceIds, setVoiceIds] = useState<Set<number>>(() => new Set())

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const widgetRef = useRef<HTMLDivElement | null>(null)
  const fabRef = useRef<HTMLButtonElement | null>(null)
  const copyTimer = useRef<number | null>(null)
  const greetedRef = useRef(false)
  const sendVoiceRef = useRef<(text: string) => void>(() => {})
  const voice = useVoiceChat({ onTranscript: (text) => sendVoiceRef.current(text) })

  // Greet the visitor once per session, then fade away so it never blocks page content.
  useEffect(() => {
    const greetKey = `echocare.greeting.seen.${user?.id ?? 'guest'}`
    try {
      if (sessionStorage.getItem(greetKey)) {
        greetedRef.current = true
        return
      }
    } catch {
      /* storage unavailable */
    }
    const timer = window.setTimeout(() => {
      if (!greetedRef.current) {
        setGreeting(true)
        try {
          sessionStorage.setItem(greetKey, '1')
        } catch {
          /* storage unavailable */
        }
      }
    }, 1200)
    const hideTimer = window.setTimeout(() => {
      greetedRef.current = true
      setGreeting(false)
    }, 9500)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(hideTimer)
    }
  }, [user?.id])

  const openChat = useCallback(() => {
    greetedRef.current = true
    setGreeting(false)
    setView('open')
  }, [])

  const dismissGreeting = useCallback(() => {
    greetedRef.current = true
    setGreeting(false)
  }, [])

  // Load this user's widget conversation for the current browser tab.
  useEffect(() => {
    setMessages([])
    setInput('')
    setError('')
    setSending(false)
    setView('closed')
    setVoiceIds(new Set())
    voice.stopSpeaking()
    if (!storageKey) {
      setHydratedKey(null)
      return
    }
    try {
      const raw = sessionStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setMessages(parsed.filter(isFloatingMessage).slice(-MAX_STORED_MESSAGES))
        }
      }
    } catch {
      /* storage unavailable or corrupt */
    }
    setHydratedKey(storageKey)
  }, [storageKey])

  useEffect(() => {
    if (!storageKey || hydratedKey !== storageKey) return
    try {
      if (messages.length === 0) sessionStorage.removeItem(storageKey)
      else sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-MAX_STORED_MESSAGES)))
    } catch {
      /* storage unavailable or full */
    }
  }, [messages, storageKey, hydratedKey])

  useEffect(() => {
    if (view !== 'open') return
    const container = scrollRef.current
    if (container) container.scrollTop = container.scrollHeight
  }, [messages, sending, view])

  useEffect(() => {
    if (view !== 'open') return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80)
    return () => window.clearTimeout(timer)
  }, [view])

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
    },
    [],
  )

  const closeWidget = useCallback(() => {
    if (voice.recording) voice.cancelRecording()
    voice.stopSpeaking()
    setView('closed')
    window.setTimeout(() => fabRef.current?.focus(), 60)
  }, [voice])

  useEffect(() => {
    if (view === 'closed') return
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const active = document.activeElement
      if (widgetRef.current && active && widgetRef.current.contains(active)) {
        event.stopPropagation()
        closeWidget()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [view, closeWidget])

  const sendMessage = async (rawText?: string, options?: { voice?: boolean }) => {
    if (!user) return
    const content = (rawText ?? input).trim()
    if (!content || sending) return
    if (content.length > MAX_MESSAGE_LENGTH) {
      setError('Your message is too long. Please keep it under 4000 characters.')
      return
    }
    setError('')
    const baseId = Math.abs(Date.now())
    const tempId = -baseId
    const optimistic: FloatingMessage = { id: tempId, role: 'user', content }
    const history = [
      ...messages.map((message) => ({ role: message.role, content: message.content.slice(0, MAX_MESSAGE_LENGTH) })),
      { role: 'user' as const, content },
    ].slice(-12)

    setMessages((previous) => [...previous, optimistic])
    setInput('')
    setSending(true)

    try {
      const response = await api<{ reply: string }>('/assistant/quick', {
        method: 'POST',
        body: JSON.stringify({ messages: history, context: compactContextForApi(pageContext) }),
      })
      const reply =
        (response.reply || '').trim() || 'I could not produce an answer for that. Please try asking in a different way.'
      setMessages((previous) => {
        const withoutTemp = previous.filter((message) => message.id !== tempId)
        return [
          ...withoutTemp,
          { id: baseId, role: 'user', content },
          { id: baseId + 1, role: 'assistant', content: reply },
        ]
      })
      if (options?.voice) {
        setVoiceIds((previous) => new Set(previous).add(baseId))
        window.setTimeout(() => voice.toggleSpeak(reply, `float-${baseId + 1}`), 60)
      }
    } catch (err: any) {
      setMessages((previous) => previous.filter((message) => message.id !== tempId))
      setInput(content)
      setError(err?.message ?? 'Echo AI could not answer right now. Please try again.')
    } finally {
      setSending(false)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    }
  }

  const copyMessage = async (message: FloatingMessage) => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopiedId(message.id)
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopiedId(null), 1600)
    } catch {
      setError('Could not copy to clipboard — your browser blocked clipboard access.')
    }
  }

  sendVoiceRef.current = (text: string) => {
    void sendMessage(text, { voice: true })
  }

  const clearChat = () => {
    if (sending) return
    voice.stopSpeaking()
    setVoiceIds(new Set())
    setMessages([])
    setError('')
    setInput('')
    inputRef.current?.focus()
  }

  return (
    <>
      {view === 'closed' && greeting && (
        <div
          className={`chat-greeting-dock pointer-events-none fixed bottom-[5.75rem] right-4 z-30 hidden w-[min(290px,calc(100vw-2rem))] transition-[translate,opacity] duration-300 ease-out sm:bottom-[6.4rem] sm:right-6 sm:block ${
            docked ? 'translate-y-6 opacity-0' : 'translate-y-0 opacity-100'
          }`}
        >
        <div
          className="chat-greeting animate-greeting relative rounded-2xl border border-soft p-1"
          role="region"
          aria-label="Greeting from Echo AI"
        >
          <div className="flex items-start gap-2.5 p-2.5">
            <span className="bg-brand shadow-brand relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white">
              <Bot size={17} />
              <span
                className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--c-surface-solid)] bg-emerald-400"
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold text-ink">
                <span className="inline-flex items-center gap-1">
                  Hi {firstName}! I&apos;m Echo AI
                  <Hand size={13} className="inline-block animate-wiggle text-amber-500" aria-hidden="true" />
                </span>
              </p>
              <p className="mt-1 text-[11.5px] leading-5 text-muted">
                {user
                  ? 'Ask me anything about this page, a slide, or any topic you are studying.'
                  : 'Sign in and I will help you understand every lecture — translations, slides, notes and practice.'}
              </p>
              <button
                type="button"
                onClick={openChat}
                className="pointer-events-auto mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-lg text-[11px] font-bold text-primary transition hover:underline"
              >
                {user ? 'Tap to chat' : 'Tap to get started'} <ArrowRight size={11} />
              </button>
            </div>
            <button
              type="button"
              onClick={dismissGreeting}
              aria-label="Dismiss Echo AI greeting"
              title="Dismiss"
              className="pointer-events-auto flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-lavender hover:text-ink"
            >
              <X size={13} />
            </button>
          </div>
        </div>
        </div>
      )}

      {view === 'closed' && (
        <button
          ref={fabRef}
          type="button"
          onClick={openChat}
          aria-label="Open Echo AI chat"
          aria-haspopup="dialog"
          title="Ask Echo AI"
          className={`group bg-brand shadow-brand-lg fixed bottom-5 right-4 z-40 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full text-white transition duration-200 hover:scale-105 hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40 active:scale-95 sm:bottom-6 sm:right-6 ${
            greeting ? 'animate-fab-hint' : ''
          } ${docked ? 'pointer-events-none translate-y-24 opacity-0' : 'translate-y-0 opacity-100'}`}
        >
          <span className="chat-fab-ring pointer-events-none absolute inset-0 rounded-full" aria-hidden="true" />
          <Sparkles size={22} className="transition-transform duration-300 group-hover:rotate-12" />
        </button>
      )}

      {view === 'minimized' && (
        <div
          className={`animate-chat-mini fixed bottom-5 right-4 z-40 flex items-center gap-1 rounded-2xl border border-soft bg-surface-solid p-1.5 pr-1.5 shadow-[0_16px_40px_-14px_rgba(10,5,22,0.5)] transition-[translate] duration-300 ease-out sm:bottom-6 sm:right-6 ${
            docked ? 'pointer-events-none translate-y-24' : 'translate-y-0'
          }`}
          role="region"
          aria-label="Echo AI chat minimized"
        >
          <button
            type="button"
            onClick={() => setView('open')}
            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-lavender"
          >
            <span className="bg-brand shadow-brand flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <Bot size={17} />
            </span>
            <span>
              <span className="block text-xs font-bold text-ink">Echo AI</span>
              <span className="block text-[10px] font-medium text-muted">
                {sending ? 'Thinking…' : 'Minimized · click to reopen'}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setView('open')}
            className="btn-icon h-8 w-8"
            aria-label="Reopen Echo AI chat"
            title="Reopen chat"
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            onClick={closeWidget}
            className="btn-icon h-8 w-8"
            aria-label="Close Echo AI chat"
            title="Close chat"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {view === 'open' && (
        <div
          ref={widgetRef}
          role="dialog"
          aria-label="Echo AI chat assistant"
          className="animate-chat-in fixed bottom-4 left-3 right-3 z-50 flex h-[min(600px,calc(100dvh-2rem))] flex-col overflow-hidden rounded-3xl border border-soft bg-surface-solid shadow-[0_28px_70px_-20px_rgba(10,5,22,0.65)] sm:bottom-6 sm:left-auto sm:right-6 sm:h-[min(620px,calc(100dvh-3rem))] sm:w-[400px]"
        >
          <div className="hero-panel relative shrink-0 overflow-hidden border-b border-soft px-3.5 py-3 text-white">
            <div
              className="orb -right-8 -top-10 h-28 w-28 opacity-50"
              style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }}
            />
            <div className="relative flex items-center gap-2.5">
              <span className="bg-brand shadow-brand relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white">
                <Bot size={17} />
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--hero-via)] bg-emerald-400" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[13px] font-bold leading-tight">
                  Echo AI
                  <span className="hero-accent rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                    Study assistant
                  </span>
                </p>
                <p className="hero-accent mt-0.5 truncate text-[10.5px] opacity-85" title={summary.short}>
                  {user
                    ? `${summary.canSeePage ? 'Sees' : 'Page'}: ${summary.short}`
                    : 'Sign in to start chatting'}
                </p>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={clearChat}
                  disabled={sending || messages.length === 0}
                  aria-label="Start a new chat"
                  title="New chat"
                  className="hero-accent flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg opacity-80 transition hover:bg-white/10 hover:text-white hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setView('minimized')}
                  aria-label="Minimize chat"
                  title="Minimize"
                  className="hero-accent flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg opacity-80 transition hover:bg-white/10 hover:text-white hover:opacity-100"
                >
                  <Minus size={16} />
                </button>
                <button
                  type="button"
                  onClick={closeWidget}
                  aria-label="Close chat"
                  title="Close"
                  className="hero-accent flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg opacity-80 transition hover:bg-white/10 hover:text-white hover:opacity-100"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          </div>

          {!user ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 overflow-y-auto bg-app/40 px-6 py-8 text-center">
              <div className="bg-brand shadow-brand-lg animate-float flex h-14 w-14 items-center justify-center rounded-2xl text-white">
                <Sparkles size={24} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-ink">Chat with Echo AI</h3>
                <p className="mx-auto mt-1.5 max-w-[280px] text-[12px] leading-5 text-muted">
                  Sign in to ask about your lectures, slides and notes. Echo AI reads the page you are on and answers
                  in simple words.
                </p>
              </div>
              <div className="grid w-full max-w-[260px] gap-2">
                <Link to="/login" onClick={() => setView('closed')} className="btn-primary w-full py-2.5 text-sm">
                  Sign in <ArrowRight size={15} />
                </Link>
                <Link
                  to="/login?mode=register"
                  onClick={() => setView('closed')}
                  className="btn-ghost w-full py-2.5 text-sm"
                >
                  Create free account
                </Link>
              </div>
              <p className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-muted">
                <LanguagesIcon size={12} className="text-primary" /> {languages.length}+ languages supported
              </p>
            </div>
          ) : (
            <>
          <div ref={scrollRef} className="flex-1 space-y-3.5 overflow-y-auto bg-app/40 px-3.5 py-4">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-1 text-center">
                <div className="bg-brand shadow-brand-lg flex h-12 w-12 items-center justify-center rounded-2xl text-white">
                  <Sparkles size={21} />
                </div>
                <h3 className="mt-3 text-sm font-extrabold text-ink">How can Echo AI help?</h3>
                <p className="mt-1 max-w-[290px] text-[11.5px] leading-5 text-muted">{summary.detail}</p>
                <div className="mt-4 grid w-full gap-1.5">
                  {summary.suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void sendMessage(suggestion)}
                      className="cursor-pointer rounded-xl border border-soft bg-surface2/60 px-3 py-2 text-left text-[11.5px] font-medium leading-5 text-ink transition hover:border-lilac hover:bg-lavender"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((message) => {
                  const isUser = message.role === 'user'
                  return (
                    <div key={message.id} className={`flex items-start gap-2 ${isUser ? 'flex-row-reverse' : ''}`}>
                      {!isUser && (
                        <span className="bg-brand flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm">
                          <Bot size={14} />
                        </span>
                      )}
                      <div className={`min-w-0 max-w-[86%] ${isUser ? 'text-right' : ''}`}>
                        <div
                          className={`inline-block rounded-2xl px-3.5 py-2.5 text-left ${
                            isUser
                              ? 'bg-brand shadow-brand rounded-tr-md text-[13px] leading-6 text-white'
                              : 'rounded-tl-md border border-soft bg-surface-solid shadow-sm'
                          }`}
                        >
                          {isUser ? (
                            <p className="whitespace-pre-wrap break-words">{message.content}</p>
                          ) : (
                            <div className="chat-markdown">
                              <Markdown content={message.content} />
                            </div>
                          )}
                        </div>
                        {isUser && voiceIds.has(message.id) && (
                          <div className="mt-1 flex items-center justify-end gap-1 text-[10px] font-semibold text-muted">
                            <Mic size={10} /> Voice message
                          </div>
                        )}
                        {!isUser && message.id > 0 && (
                          <div className="mt-1 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void copyMessage(message)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-muted transition hover:bg-lavender hover:text-primary"
                            >
                              {copiedId === message.id ? (
                                <>
                                  <Check size={10} /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy size={10} /> Copy
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => voice.toggleSpeak(message.content, `float-${message.id}`)}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition hover:bg-lavender hover:text-primary ${
                                voice.speakingId === `float-${message.id}` ? 'text-primary-dark' : 'text-muted'
                              }`}
                              aria-label={voice.speakingId === `float-${message.id}` ? 'Stop reading reply' : 'Listen to reply'}
                            >
                              {voice.speakingId === `float-${message.id}` ? (
                                <>
                                  <Square size={9} /> Stop
                                </>
                              ) : (
                                <>
                                  <Volume2 size={10} /> Listen
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}

                {sending && (
                  <div className="flex items-start gap-2">
                    <span className="bg-brand flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm">
                      <Bot size={14} />
                    </span>
                    <div className="rounded-2xl rounded-tl-md border border-soft bg-surface-solid px-3.5 py-2.5 shadow-sm">
                      <div className="flex items-center gap-1.5 text-primary">
                        <span className="typing-dot" />
                        <span className="typing-dot" style={{ animationDelay: '0.15s' }} />
                        <span className="typing-dot" style={{ animationDelay: '0.3s' }} />
                        <span className="ml-1 text-[11px] font-medium text-muted">Echo AI is thinking…</span>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="shrink-0 border-t border-soft bg-surface-solid px-3 pb-3 pt-2.5">
            {error && (
              <Alert tone="bad" className="mb-2" onDismiss={() => setError('')}>
                {error}
              </Alert>
            )}
            {voice.voiceError && (
              <Alert tone="bad" className="mb-2" onDismiss={voice.clearVoiceError}>
                {voice.voiceError}
              </Alert>
            )}
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                className="input max-h-28 min-h-[42px] flex-1 resize-none py-2.5 text-[13px]"
                placeholder={
                  voice.recording
                    ? 'Recording… tap the red button to send'
                    : voice.transcribing
                      ? 'Transcribing your voice message…'
                      : 'Ask about this page or any study topic…'
                }
                aria-label="Message Echo AI"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void sendMessage()
                  }
                }}
                disabled={sending || voice.recording}
              />
              <button
                type="button"
                className={`h-[42px] w-[42px] shrink-0 rounded-xl px-0 ${
                  voice.recording
                    ? 'inline-flex cursor-pointer items-center justify-center bg-bad text-white shadow-md transition hover:opacity-90'
                    : 'btn-soft h-[42px] w-[42px] px-0'
                }`}
                onClick={voice.toggleRecording}
                disabled={!user || sending || voice.transcribing || !voice.recordingSupported}
                aria-label={voice.recording ? 'Stop recording and send voice message' : 'Record a voice message'}
                title={
                  voice.recordingSupported
                    ? voice.recording
                      ? 'Stop and send voice message'
                      : 'Speak a voice message'
                    : 'Voice recording is not supported in this browser'
                }
              >
                {voice.transcribing ? (
                  <Spinner size={15} />
                ) : voice.recording ? (
                  <Square size={13} />
                ) : (
                  <Mic size={15} />
                )}
              </button>
              <button
                type="button"
                className="btn-primary h-[42px] w-[42px] shrink-0 px-0"
                onClick={() => void sendMessage()}
                disabled={sending || voice.recording || !input.trim()}
                aria-label="Send message"
                title="Send message"
              >
                {sending ? <Spinner size={15} /> : <Send size={15} />}
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-muted">
              <span className="truncate">
                {voice.recording
                  ? `Recording ${String(Math.floor(voice.seconds / 60)).padStart(2, '0')}:${String(voice.seconds % 60).padStart(2, '0')} — tap the red button to send`
                  : voice.transcribing
                    ? 'Transcribing your voice message…'
                    : 'Enter to send · Tap the mic to speak'}
              </span>
              <Link
                to="/assistant"
                onClick={() => setView('closed')}
                className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-primary hover:text-primary-dark"
              >
                Full assistant <ArrowUpRight size={11} />
              </Link>
            </div>
          </div>
            </>
          )}
        </div>
      )}
    </>
  )
}
