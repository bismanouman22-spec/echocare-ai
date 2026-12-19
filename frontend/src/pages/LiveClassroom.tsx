import {
  ArrowRight,
  AudioLines,
  BookOpenCheck,
  CheckCircle2,
  CircleAlert,
  FileText,
  History as HistoryIcon,
  Languages as LanguagesIcon,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  Square,
  Timer,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useAuth } from '../context/AuthContext'
import { api, getToken, wsUrl } from '../lib/api'
import { formatClock, isUrduText, normalizeForDedupe } from '../lib/format'
import { canonicalLanguage, languageName, SPEECH_LANGUAGES, TARGET_LANGUAGES } from '../lib/languages'
import { LiveTranscriber, requestMicrophone, speechSupported, isEmbeddedBrowser } from '../lib/speech'
import type { LiveSegment, LiveSummary } from '../lib/types'

type Phase = 'idle' | 'connecting' | 'live' | 'stopping' | 'finished'
type Connection = 'offline' | 'connecting' | 'online'
type MicState = 'idle' | 'listening' | 'denied'

function defaultTitle(): string {
  return `Live lecture — ${new Date().toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })}`
}

function StatusRow({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: React.ReactNode
  tone?: 'neutral' | 'good' | 'warn' | 'bad'
}) {
  const tones: Record<string, string> = {
    good: 'text-emerald-600',
    warn: 'text-amber-600',
    bad: 'text-red-600',
    neutral: 'text-ink',
  }
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-xs text-muted">{label}</span>
      <span className={`flex items-center gap-1.5 text-xs font-semibold ${tones[tone]}`}>{value}</span>
    </div>
  )
}

export default function LiveClassroom() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const prefs = user?.preferences ?? {}

  const [title, setTitle] = useState(defaultTitle())
  const [sourceLang, setSourceLang] = useState(canonicalLanguage(prefs.sourceLang ?? 'ur-PK'))
  const [targetLang, setTargetLang] = useState(canonicalLanguage(prefs.targetLang ?? 'en-US'))
  const [phase, setPhase] = useState<Phase>('idle')
  const [connection, setConnection] = useState<Connection>('offline')
  const [server, setServer] = useState<'checking' | 'online' | 'offline'>('checking')
  const [healthGemini, setHealthGemini] = useState<boolean | null>(null)
  const [mic, setMic] = useState<MicState>('idle')
  const [segments, setSegments] = useState<LiveSegment[]>([])
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const [geminiReady, setGeminiReady] = useState<boolean | null>(null)
  const [summary, setSummary] = useState<LiveSummary | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [translationErrorShown, setTranslationErrorShown] = useState(false)
  const [generatingSummary, setGeneratingSummary] = useState(false)

  const wsRef = useRef<WebSocket | null>(null)
  const transcriberRef = useRef<LiveTranscriber | null>(null)
  const phaseRef = useRef<Phase>('idle')
  const activeRef = useRef(false)
  const stoppingRef = useRef(false)
  const startedRef = useRef(false)
  const startedAtRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const startGuardRef = useRef<number | null>(null)
  const summaryTimeoutRef = useRef<number | null>(null)
  const recentFinalsRef = useRef<string[]>([])
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const showExplanations = prefs.showExplanations !== false
  const fontClass =
    prefs.fontSize === 'sm' ? 'text-lg' : prefs.fontSize === 'lg' ? 'text-2xl' : 'text-xl'
  const sourceRtl = isUrduText(sourceLang)
  const targetRtl = isUrduText(targetLang)

  const updatePhase = (next: Phase) => {
    phaseRef.current = next
    setPhase(next)
  }

  const clearTimers = () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    if (startGuardRef.current) window.clearTimeout(startGuardRef.current)
    if (summaryTimeoutRef.current) window.clearTimeout(summaryTimeoutRef.current)
    timerRef.current = null
    startGuardRef.current = null
    summaryTimeoutRef.current = null
  }

  const teardown = () => {
    activeRef.current = false
    transcriberRef.current?.stop()
    transcriberRef.current = null
    const socket = wsRef.current
    wsRef.current = null
    if (socket) {
      try {
        socket.close()
      } catch {
        /* already closed */
      }
    }
    clearTimers()
  }

  useEffect(() => {
    return () => {
      const socket = wsRef.current
      if (socket && socket.readyState === WebSocket.OPEN && activeRef.current && !stoppingRef.current) {
        try {
          socket.send(JSON.stringify({ type: 'stop' }))
          window.setTimeout(() => socket.close(), 1500)
        } catch {
          /* ignore */
        }
      }
      activeRef.current = false
      transcriberRef.current?.stop()
      transcriberRef.current = null
      if (socket && socket.readyState !== WebSocket.CLOSED) socket.close()
      if (timerRef.current) window.clearInterval(timerRef.current)
      if (startGuardRef.current) window.clearTimeout(startGuardRef.current)
      if (summaryTimeoutRef.current) window.clearTimeout(summaryTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    const container = scrollRef.current
    if (container) container.scrollTop = container.scrollHeight
  }, [segments, interim])

  useEffect(() => {
    let cancelled = false
    const check = () => {
      api<{ status: string; gemini_configured: boolean; gemini_model: string }>('/health')
        .then((data) => {
          if (cancelled) return
          setServer('online')
          setHealthGemini(Boolean(data.gemini_configured))
        })
        .catch(() => {
          if (!cancelled) {
            setServer('offline')
            setHealthGemini(null)
          }
        })
    }
    check()
    const id = window.setInterval(check, 10_000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [])

  const startTimer = () => {
    startedAtRef.current = Date.now()
    setElapsed(0)
    timerRef.current = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000))
    }, 1000)
  }

  const startTranscriber = (lang: string) => {
    const transcriber = new LiveTranscriber(lang, {
      onInterim: (text) => setInterim(text),
      onFinal: (text) => {
        const normalized = normalizeForDedupe(text)
        if (!normalized || normalized.length < 2) return
        if (recentFinalsRef.current.includes(normalized)) return
        recentFinalsRef.current.push(normalized)
        if (recentFinalsRef.current.length > 6) recentFinalsRef.current.shift()

        const key = `seg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        setSegments((previous) => [
          ...previous,
          { key, seq: null, original: text, translation: '', explanation: '', pending: true },
        ])
        setInterim('')
        const socket = wsRef.current
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'segment', id: key, text }))
        }
      },
      onError: (code, message) => {
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          setMic('denied')
          setError(message)
          stopSessionRemoteOnly()
        } else if (code === 'network') {
          setError(message)
        }
      },
      onListeningChange: (listening) => setMic(listening ? 'listening' : 'idle'),
    })
    transcriberRef.current = transcriber
    transcriber.start()
  }

  const stopSessionRemoteOnly = () => {
    activeRef.current = false
    stoppingRef.current = true
    transcriberRef.current?.stop()
    transcriberRef.current = null
    setInterim('')
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
    const socket = wsRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify({ type: 'stop' }))
      } catch {
        /* ignore */
      }
    }
    window.setTimeout(() => {
      try {
        wsRef.current?.close()
      } catch {
        /* ignore */
      }
      updatePhase('finished')
      setConnection('offline')
    }, 1200)
  }

  const handleMessage = (message: any) => {
    switch (message.type) {
      case 'ready':
        setGeminiReady(Boolean(message.gemini_configured))
        break
      case 'started':
        startedRef.current = true
        if (startGuardRef.current) window.clearTimeout(startGuardRef.current)
        activeRef.current = true
        stoppingRef.current = false
        updatePhase('live')
        startTimer()
        startTranscriber(sourceLang)
        break
      case 'segment_result':
        setSegments((previous) =>
          previous.map((segment) =>
            segment.key === message.id
              ? {
                  ...segment,
                  seq: message.seq,
                  translation: message.translation || '',
                  explanation: message.explanation || '',
                  pending: false,
                }
              : segment,
          ),
        )
        break
      case 'segment_error':
        setSegments((previous) =>
          previous.map((segment) =>
            segment.key === message.id
              ? {
                  ...segment,
                  seq: message.seq,
                  pending: false,
                  failed: message.message || 'Translation unavailable',
                }
              : segment,
          ),
        )
        if (!translationErrorShown) {
          setTranslationErrorShown(true)
          setError(message.message || 'Translation failed for a segment.')
        }
        break
      case 'summary':
        setSummary(message as LiveSummary)
        break
      case 'done':
        if (summaryTimeoutRef.current) window.clearTimeout(summaryTimeoutRef.current)
        setGeneratingSummary(false)
        activeRef.current = false
        stoppingRef.current = false
        updatePhase('finished')
        setConnection('offline')
        try {
          wsRef.current?.close()
        } catch {
          /* ignore */
        }
        wsRef.current = null
        break
      case 'error':
        setError(message.message || 'The server reported an error.')
        if (phaseRef.current === 'connecting') {
          teardown()
          updatePhase('idle')
          setConnection('offline')
        }
        break
      default:
        break
    }
  }

  const startSession = async () => {
    if (phaseRef.current === 'connecting' || phaseRef.current === 'live' || phaseRef.current === 'stopping') {
      return
    }
    setError('')
    setSummary(null)
    setSegments([])
    setInterim('')
    setElapsed(0)
    setTranslationErrorShown(false)
    setGeneratingSummary(false)
    recentFinalsRef.current = []

    if (!speechSupported()) {
      setError(
        'Live speech recognition needs Google Chrome or Microsoft Edge. Please open EchoCare AI in Chrome or Edge.',
      )
      return
    }
    if (isEmbeddedBrowser()) {
      setError(
        'This in-app browser cannot capture speech. Open http://localhost:5173 in Microsoft Edge or Google Chrome, allow the microphone, then start the lecture there.',
      )
      return
    }
    const token = getToken()
    if (!token) {
      setError('Your session expired. Please sign in again.')
      return
    }

    updatePhase('connecting')
    setConnection('connecting')
    try {
      await requestMicrophone()
    } catch (err: any) {
      setError(err?.message ?? 'Microphone access failed.')
      setMic('denied')
      updatePhase('idle')
      setConnection('offline')
      return
    }

    let socket: WebSocket
    try {
      socket = new WebSocket(wsUrl(token))
    } catch {
      setError('Could not open the live connection. Is the backend running?')
      updatePhase('idle')
      setConnection('offline')
      return
    }
    wsRef.current = socket
    startedRef.current = false

    startGuardRef.current = window.setTimeout(() => {
      if (!startedRef.current && phaseRef.current === 'connecting') {
        setError('The server did not respond. Is the backend running on port 8000?')
        teardown()
        updatePhase('idle')
        setConnection('offline')
      }
    }, 12_000)

    socket.onopen = () => {
      setConnection('online')
      socket.send(
        JSON.stringify({
          type: 'start',
          title: title.trim(),
          source_lang: sourceLang,
          target_lang: targetLang,
        }),
      )
    }
    socket.onmessage = (event) => {
      try {
        handleMessage(JSON.parse(event.data))
      } catch {
        /* ignore malformed frames */
      }
    }
    socket.onerror = () => {
      if (phaseRef.current === 'connecting') {
        setError('Could not connect to the live server. Is the backend running on port 8000?')
      }
    }
    socket.onclose = () => {
      setConnection('offline')
      if (activeRef.current && !stoppingRef.current) {
        // Unexpected drop mid-lecture.
        activeRef.current = false
        transcriberRef.current?.stop()
        transcriberRef.current = null
        if (timerRef.current) window.clearInterval(timerRef.current)
        updatePhase('finished')
        setError('The live connection was lost. What was transcribed so far is saved in Lecture History.')
      }
    }
  }

  const stopSession = () => {
    if (phaseRef.current !== 'live' && phaseRef.current !== 'connecting') return
    stoppingRef.current = true
    updatePhase('stopping')
    setGeneratingSummary(true)
    transcriberRef.current?.stop()
    transcriberRef.current = null
    setInterim('')
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null

    const socket = wsRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'stop' }))
      summaryTimeoutRef.current = window.setTimeout(() => {
        setGeneratingSummary(false)
        setError('The summary is taking longer than usual. Your transcript is saved — check My Lecture Notes in a moment.')
        try {
          socket.close()
        } catch {
          /* ignore */
        }
        updatePhase('finished')
      }, 75_000)
    } else {
      setGeneratingSummary(false)
      updatePhase('finished')
      setSummary(null)
    }
  }

  const resetSession = () => {
    teardown()
    setSummary(null)
    setSegments([])
    setInterim('')
    setError('')
    setElapsed(0)
    setGeneratingSummary(false)
    setMic('idle')
    setConnection('offline')
    setTitle(defaultTitle())
    updatePhase('idle')
  }

  const running = phase === 'live' || phase === 'connecting' || phase === 'stopping'
  const aiReady = geminiReady ?? healthGemini
  const latestExplanation = [...segments].reverse().find((segment) => segment.explanation)
  const lastSegment = segments.length > 0 ? segments[segments.length - 1] : null

  return (
    <div>
      <PageHeader
        title="Live Classroom"
        subtitle="Speak or play your lecture — Urdu text, English translation and simple explanations appear live."
        actions={
          <span className="chip bg-white text-muted border border-soft">
            <LanguagesIcon size={12} /> {languageName(sourceLang)} → {languageName(targetLang)}
          </span>
        }
      />

      {isEmbeddedBrowser() && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">
          <CircleAlert size={16} className="mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold">Use Edge or Chrome for live transcription</p>
            <p className="mt-1 text-xs leading-5">
              This in-app browser cannot reach the browser speech engine, so the microphone produces no text
              here. Open <span className="font-semibold">http://localhost:5173</span> in Microsoft Edge or
              Google Chrome, allow the microphone, and start the lecture there.
            </p>
          </div>
        </div>
      )}

      <div className="card mb-5 p-4 sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_210px_170px_auto] lg:items-end">
          <div>
            <label className="label" htmlFor="lecture-title">
              Lecture title
            </label>
            <input
              id="lecture-title"
              className="input"
              value={title}
              disabled={running}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Physics — Rotational motion"
            />
          </div>
          <div>
            <label className="label" htmlFor="source-lang">
              Spoken language
            </label>
            <select
              id="source-lang"
              className="input"
              value={sourceLang}
              disabled={running}
              onChange={(event) => setSourceLang(event.target.value)}
            >
              {SPEECH_LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name} ({language.native})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="target-lang">
              Translate to
            </label>
            <select
              id="target-lang"
              className="input"
              value={targetLang}
              disabled={running}
              onChange={(event) => setTargetLang(event.target.value)}
            >
              {TARGET_LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            {phase === 'live' || phase === 'connecting' ? (
              <button
                onClick={stopSession}
                className="btn w-full bg-[#e11d48] text-white hover:bg-[#be123c] lg:w-auto"
                disabled={phase === 'connecting'}
              >
                <Square size={15} /> Stop lecture
              </button>
            ) : phase === 'stopping' ? (
              <button className="btn-ghost w-full lg:w-auto" disabled>
                <Loader2 size={15} className="animate-spin" /> Finishing…
              </button>
            ) : (
              <button onClick={startSession} className="btn-primary w-full lg:w-auto">
                <Mic size={16} /> Start live lecture
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className={`chip ${
              connection === 'online'
                ? 'bg-emerald-50 text-emerald-600'
                : connection === 'connecting'
                  ? 'bg-amber-50 text-amber-600'
                  : server === 'online'
                    ? 'bg-emerald-50 text-emerald-600'
                    : server === 'offline'
                      ? 'bg-red-50 text-red-600'
                      : 'bg-amber-50 text-amber-600'
            }`}
          >
            {connection === 'online' ? (
              <Wifi size={11} />
            ) : connection === 'connecting' || server === 'checking' ? (
              <Loader2 size={11} className="animate-spin" />
            ) : server === 'online' ? (
              <Wifi size={11} />
            ) : (
              <WifiOff size={11} />
            )}
            {connection === 'online'
              ? 'Live connection'
              : connection === 'connecting'
                ? 'Connecting…'
                : server === 'online'
                  ? 'Server online'
                  : server === 'checking'
                    ? 'Checking server…'
                    : 'Server offline'}
          </span>
          <span
            className={`chip ${
              mic === 'listening'
                ? 'bg-primary-soft text-primary-dark'
                : mic === 'denied'
                  ? 'bg-red-50 text-red-600'
                  : 'bg-lavender text-muted'
            }`}
          >
            {mic === 'listening' ? <Mic size={11} /> : mic === 'denied' ? <MicOff size={11} /> : <MicOff size={11} />}
            {mic === 'listening' ? 'Listening' : mic === 'denied' ? 'Microphone blocked' : 'Microphone idle'}
          </span>
          {(phase === 'live' || phase === 'stopping') && (
            <span className="chip bg-white text-ink border border-soft">
              <Timer size={11} className="text-primary" /> {formatClock(elapsed)}
            </span>
          )}
          {geminiReady === false && (
            <span className="chip bg-amber-50 text-amber-600">
              <CircleAlert size={11} /> Gemini key missing
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
          <CircleAlert size={16} className="mt-0.5 shrink-0" />
          <p className="flex-1">{error}</p>
          <button
            onClick={() => setError('')}
            className="text-xs font-semibold text-red-500 hover:text-red-700"
          >
            Dismiss
          </button>
        </div>
      )}

      {geminiReady === false && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          <CircleAlert size={16} className="mt-0.5 shrink-0" />
          <p>
            Live transcription works, but translations and explanations need a Gemini API key. Add{' '}
            <code className="rounded bg-white px-1 py-0.5 text-[11px] font-semibold">GEMINI_API_KEY</code> to{' '}
            <code className="rounded bg-white px-1 py-0.5 text-[11px] font-semibold">backend/.env</code>{' '}
            and restart the backend.{' '}
            <button
              className="font-semibold underline"
              onClick={() => navigate('/settings')}
            >
              Setup instructions
            </button>
          </p>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="card flex min-h-[520px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft px-5 py-3.5">
            <div className="flex items-center gap-2">
              <AudioLines size={17} className="text-primary" />
              <h2 className="text-sm font-bold text-ink">Live transcript</h2>
              {phase === 'live' && (
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
                  <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-500" /> LIVE
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-muted">
              <span>{languageName(sourceLang)} transcript</span>
              <ArrowRight size={11} />
              <span>{languageName(targetLang)} translation</span>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5" style={{ maxHeight: '62vh' }}>
            {segments.length === 0 && !interim && (
              <div className="flex h-full min-h-[380px] flex-col items-center justify-center px-6 text-center">
                <div className="relative mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <Mic size={26} />
                  {phase === 'live' && (
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500">
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-ink">
                  {phase === 'live'
                    ? 'Listening for your lecturer…'
                    : phase === 'connecting'
                      ? 'Connecting to the live classroom…'
                      : 'Your transcript will appear here'}
                </h3>
                <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted">
                  {phase === 'live'
                    ? 'Speak clearly near the microphone. Each finished sentence is translated to '
                    : 'Press "Start live lecture", allow the microphone, and begin speaking or playing your lecture. Finished sentences appear in '}
                  <span className="font-semibold text-ink">{languageName(targetLang)}</span> with a simple AI explanation.
                </p>
                {phase === 'idle' && (
                  <div className="mt-4 flex items-center gap-1.5 text-[#c4b5fd]">
                    {[10, 20, 32, 14, 26, 18, 30, 12, 22].map((height, index) => (
                      <span key={index} className="soundbar" style={{ height, animationDelay: `${index * 0.08}s` }} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {segments.map((segment) => (
              <article key={segment.key} className="animate-fade-up rounded-xl border border-soft/80 bg-white p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="chip bg-primary-soft text-primary-dark">
                    Sentence {segment.seq ?? '…'}
                  </span>
                  {segment.pending && (
                    <span className="chip bg-amber-50 text-amber-600">
                      <Loader2 size={11} className="animate-spin" /> Translating…
                    </span>
                  )}
                  {segment.failed && <span className="chip bg-red-50 text-red-500">Translation unavailable</span>}
                </div>

                <p className={`${sourceRtl ? 'urdu' : ''} ${fontClass} font-medium text-ink`}>
                  {segment.original}
                </p>

                <div className="my-2.5 flex items-center gap-2">
                  <span className="h-px flex-1 bg-soft" />
                  <ArrowRight size={13} className="text-lilac" />
                  <span className="h-px flex-1 bg-soft" />
                </div>

                {segment.pending ? (
                  <div className="space-y-2">
                    <div className="shimmer h-3.5 w-full rounded" />
                    <div className="shimmer h-3.5 w-3/4 rounded" />
                  </div>
                ) : (
                  <p className={`${targetRtl ? 'urdu' : ''} text-[15px] font-medium leading-relaxed text-primary-dark`}>
                    {segment.translation || '—'}
                  </p>
                )}

                {showExplanations && segment.explanation && (
                  <div className="mt-3 rounded-lg border border-soft bg-lavender/80 px-3.5 py-2.5">
                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                      <Sparkles size={11} /> AI explanation
                    </p>
                    <p className={`${targetRtl ? 'urdu' : ''} mt-1 text-[13px] leading-6 text-ink/75`}>
                      {segment.explanation}
                    </p>
                  </div>
                )}
                {segment.failed && <p className="mt-2 text-[11px] text-red-500">{segment.failed}</p>}
              </article>
            ))}

            {interim && phase === 'live' && (
              <div className="rounded-xl border border-dashed border-lilac/80 bg-white/70 px-4 py-3">
                <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-primary">
                  <span className="live-dot h-1.5 w-1.5 rounded-full bg-primary" /> Listening…
                </p>
                <p className={`${sourceRtl ? 'urdu' : ''} mt-1 text-lg text-ink/55`}>{interim}</p>
              </div>
            )}

            {generatingSummary && (
              <div className="flex items-center gap-3 rounded-xl border border-soft bg-lavender px-4 py-3 text-xs font-medium text-primary-dark">
                <Loader2 size={15} className="animate-spin" />
                Lecture stopped. Generating your summary and AI notes…
              </div>
            )}
          </div>
        </div>

        <div className="space-y-5">
          <div className="card p-5">
            <h2 className="text-sm font-bold text-ink">Session</h2>
            <div className="mt-1 divide-y divide-soft/60">
              <StatusRow
                label="Backend"
                tone={
                  connection === 'online'
                    ? 'good'
                    : connection === 'connecting'
                      ? 'warn'
                      : server === 'online'
                        ? 'good'
                        : server === 'offline'
                          ? 'bad'
                          : 'warn'
                }
                value={
                  connection === 'online'
                    ? 'Live'
                    : connection === 'connecting'
                      ? 'Connecting'
                      : server === 'online'
                        ? 'Online'
                        : server === 'checking'
                          ? 'Checking…'
                          : 'Offline'
                }
              />
              <StatusRow
                label="Microphone"
                tone={mic === 'listening' ? 'good' : mic === 'denied' ? 'bad' : 'neutral'}
                value={mic === 'listening' ? 'Listening' : mic === 'denied' ? 'Blocked' : 'Idle'}
              />
              <StatusRow
                label="AI engine"
                tone={aiReady ? 'good' : aiReady === false ? 'warn' : 'neutral'}
                value={aiReady ? 'Gemini ready' : aiReady === false ? 'Key missing' : '—'}
              />
              <StatusRow label="Duration" value={formatClock(elapsed)} />
              <StatusRow label="Segments" value={String(segments.length)} />
              <StatusRow label="Auto-save" tone="good" value="On" />
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-primary" />
              <h2 className="text-sm font-bold text-ink">Latest explanation</h2>
            </div>
            {latestExplanation ? (
              <>
                <p className="urdu mt-3 text-[15px] leading-8 text-ink">{latestExplanation.original}</p>
                <p className="mt-2 border-l-2 border-primary/30 pl-3 text-[13px] leading-6 text-ink/75">
                  {latestExplanation.explanation}
                </p>
              </>
            ) : (
              <p className="mt-2 text-xs leading-5 text-muted">
                As soon as the first sentence is understood, a plain-language explanation appears here.
              </p>
            )}
          </div>

          {phase === 'finished' && (
            <div className="card overflow-hidden">
              <div className="bg-gradient-to-br from-[#2b1750] to-[#1a0e31] px-5 py-4 text-white">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-300" />
                  <h2 className="text-sm font-bold">Lecture saved</h2>
                </div>
                <p className="mt-1 text-[11px] text-lilac/70">
                  {segments.length} segment{segments.length === 1 ? '' : 's'} · {formatClock(elapsed)} · saved to
                  your history
                </p>
              </div>
              <div className="space-y-3 p-5">
                {summary?.summary ? (
                  <>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Summary</p>
                    <p className="text-[13px] leading-6 text-ink/80">{summary.summary}</p>
                    {summary.warning && <p className="text-[11px] text-amber-600">{summary.warning}</p>}
                  </>
                ) : (
                  <p className="text-xs leading-5 text-muted">
                    {generatingSummary
                      ? 'Generating your summary and notes…'
                      : 'Your transcript is saved. Open My Lecture Notes to generate AI notes for this lecture.'}
                  </p>
                )}
                <div className="grid gap-2">
                  <button className="btn-primary w-full" onClick={() => navigate(`/notes?lecture=${summary?.lecture_id ?? ''}`)}>
                    <BookOpenCheck size={15} /> Open AI notes
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button className="btn-ghost" onClick={() => navigate('/history')}>
                      <HistoryIcon size={14} /> History
                    </button>
                    <button className="btn-ghost" onClick={resetSession}>
                      <RotateCcw size={14} /> New lecture
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {phase !== 'finished' && lastSegment && (
            <div className="card flex items-start gap-3 p-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <FileText size={14} />
              </div>
              <p className="text-[11px] leading-5 text-muted">
                Nothing is lost — every sentence and translation is saved automatically as the lecture runs.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}