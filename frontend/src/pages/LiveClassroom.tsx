import {
  ArrowRight,
  AudioLines,
  BookOpenCheck,
  CheckCircle2,
  CircleAlert,
  FileText,
  Languages as LanguagesIcon,
  Library as LibraryIcon,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  NotebookPen,
  Pause,
  Play,
  Presentation,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Timer,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LanguagePair } from '../components/LanguagePair'
import { LiveTranslationAudio } from '../components/LiveTranslationAudio'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/PageHeader'
import { SlideSourcePicker, SlideViewer } from '../components/SlideDeckViewer'
import { Alert, Modal } from '../components/ui'
import { usePageAssistantContext } from '../context/AssistantContext'
import { useAuth } from '../context/AuthContext'
import { useLanguages } from '../context/LanguageContext'
import { useTranslationVoice } from '../hooks/useTranslationVoice'
import { api, classroomWsUrl, fetchBlob, getToken, wsUrl } from '../lib/api'
import { dueMeta, kindMeta } from '../lib/diary'
import { formatClock, isUrduText, normalizeForDedupe } from '../lib/format'
import { canonicalLanguage, languageName } from '../lib/languages'
import { disposeSlideDeck, loadSlideDeck, slideKindForName } from '../lib/slides'
import type { LoadedSlideDeck, SlideDeckSource } from '../lib/slides'
import {
  getDeckPosition,
  getRememberedDeckId,
  getStoredDeck,
  rememberDeckPosition,
  rememberLastDeck,
} from '../lib/slideStore'
import { LiveTranscriber, requestMicrophone, speechSupported, isEmbeddedBrowser } from '../lib/speech'
import type { ClassTranslationSegment, ClassroomSession, LiveSegment, LiveSummary } from '../lib/types'

type Phase = 'idle' | 'connecting' | 'live' | 'paused' | 'stopping' | 'finished'
type Connection = 'offline' | 'connecting' | 'online'
type MicState = 'idle' | 'listening' | 'denied'

const SPLIT_KEY = 'echocare.slides.split'
const SPLIT_MIN = 30
const SPLIT_MAX = 72

/* Runs its own 1-second tick so the whole 1,900-line classroom never re-renders just to update the clock. */
function ElapsedClock({ base, startedAt }: { base: number; startedAt: number }) {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!startedAt) return
    const id = window.setInterval(() => setTick((n) => (n + 1) % 100000), 1000)
    return () => window.clearInterval(id)
  }, [startedAt])
  const seconds = startedAt ? base + Math.floor((Date.now() - startedAt) / 1000) : base
  return <>{formatClock(seconds)}</>
}

function clampSplit(value: number): number {
  return Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, Math.round(value * 10) / 10))
}

function initialSplitPct(): number {
  try {
    const raw = localStorage.getItem(SPLIT_KEY)
    const value = raw ? Number(raw) : NaN
    return Number.isFinite(value) ? clampSplit(value) : 50
  } catch {
    return 50
  }
}

function defaultTitle(): string {
  return `Live lecture — ${new Date().toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })}`
}

function normalizeClassSegments(raw: unknown, sessionId: number): ClassTranslationSegment[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item) => item && typeof item === 'object')
    .map((item: any) => ({
      session_id: Number(item.session_id ?? sessionId),
      seq: Number(item.seq) || 0,
      original: String(item.original ?? ''),
      translation: String(item.translation ?? ''),
      explanation: String(item.explanation ?? ''),
      source_lang: String(item.source_lang ?? ''),
      target_lang: String(item.target_lang ?? ''),
      created_at: String(item.created_at ?? ''),
    }))
    .filter((item) => item.original || item.translation)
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
    good: 'text-ok',
    warn: 'text-warn',
    bad: 'text-bad',
    neutral: 'text-ink',
  }
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-xs text-muted">{label}</span>
      <span className={`flex items-center gap-1.5 text-xs font-semibold ${tones[tone]}`}>{value}</span>
    </div>
  )
}

function Waveform({ active, bars = 26, className = '' }: { active: boolean; bars?: number; className?: string }) {
  const heights = Array.from({ length: bars }, (_, index) => 28 + Math.round(72 * Math.abs(Math.sin(index * 1.7 + 0.6))))
  return (
    <div className={`flex h-9 items-center gap-[3px] ${active ? 'wave-active' : ''} ${className}`} aria-hidden="true">
      {heights.map((height, index) => (
        <span
          key={index}
          className="wave-bar"
          style={{
            height: `${height}%`,
            animationDelay: `${(index % 7) * 0.09}s`,
            animationDuration: `${0.75 + (index % 5) * 0.12}s`,
            opacity: active ? 1 : 0.4,
          }}
        />
      ))}
    </div>
  )
}

export default function LiveClassroom() {
  const { user } = useAuth()
  const { languages, speechLanguages, ready: languagesReady } = useLanguages()
  const voice = useTranslationVoice()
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
  const [runStartedAt, setRunStartedAt] = useState(0)
  const [translationErrorShown, setTranslationErrorShown] = useState(false)
  const [generatingSummary, setGeneratingSummary] = useState(false)
  const [deck, setDeck] = useState<LoadedSlideDeck | null>(null)
  const [slideIndex, setSlideIndex] = useState(0)
  const [slideTexts, setSlideTexts] = useState<string[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [slidesLoading, setSlidesLoading] = useState(false)
  const [slidesError, setSlidesError] = useState('')
  const [splitPct, setSplitPct] = useState(initialSplitPct)
  const [draggingSplit, setDraggingSplit] = useState(false)
  const [classSession, setClassSession] = useState<ClassroomSession | null>(null)
  const [classroomConnected, setClassroomConnected] = useState(false)
  const [teacherDeck, setTeacherDeck] = useState<LoadedSlideDeck | null>(null)
  const [teacherSlide, setTeacherSlide] = useState(0)
  const [teacherSlideTexts, setTeacherSlideTexts] = useState<string[]>([])
  const [teacherDeckLoading, setTeacherDeckLoading] = useState(false)
  const [teacherDeckError, setTeacherDeckError] = useState('')
  const [classNotice, setClassNotice] = useState('')
  const [classSegments, setClassSegments] = useState<ClassTranslationSegment[]>([])

  const wsRef = useRef<WebSocket | null>(null)
  const transcriberRef = useRef<LiveTranscriber | null>(null)
  const phaseRef = useRef<Phase>('idle')
  const activeRef = useRef(false)
  const stoppingRef = useRef(false)
  const startedRef = useRef(false)
  const startedAtRef = useRef(0)
  const elapsedBaseRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const startGuardRef = useRef<number | null>(null)
  const summaryTimeoutRef = useRef<number | null>(null)
  const recentFinalsRef = useRef<string[]>([])
  const warmAtRef = useRef(0)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const deckRef = useRef<LoadedSlideDeck | null>(null)
  const openingRef = useRef(0)
  const mountedRef = useRef(true)
  const splitPctRef = useRef(splitPct)
  const splitContainerRef = useRef<HTMLDivElement | null>(null)
  const classSessionRef = useRef<ClassroomSession | null>(null)
  const teacherDeckRef = useRef<LoadedSlideDeck | null>(null)
  const teacherOpeningRef = useRef(0)
  const classNoticeTimerRef = useRef<number | null>(null)
  const classEventHandlerRef = useRef<((message: any) => void) | null>(null)
  const voiceGenderRef = useRef(voice.gender)
  voiceGenderRef.current = voice.gender

  const showExplanations = prefs.showExplanations !== false
  const fontClass =
    prefs.fontSize === 'sm' ? 'text-base md:text-lg' : prefs.fontSize === 'lg' ? 'text-xl md:text-2xl' : 'text-lg md:text-xl'
  const sourceRtl = isUrduText(sourceLang)
  const targetRtl = isUrduText(targetLang)

  useEffect(() => {
    if (!languagesReady) return
    if (!speechLanguages.some((language) => language.code === sourceLang) && speechLanguages.length > 0) {
      setSourceLang(speechLanguages[0].code)
    }
    if (!languages.some((language) => language.code === targetLang) && languages.length > 0) {
      setTargetLang(
        languages.find((language) => language.code === 'en-US')?.code ??
          languages.find((language) => language.code !== sourceLang)?.code ??
          languages[0].code,
      )
    }
  }, [languagesReady, languages, speechLanguages, sourceLang, targetLang])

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
    startedAtRef.current = 0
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
  }, [segments, interim, classSegments])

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

  const runTimer = () => {
    startedAtRef.current = Date.now()
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    setRunStartedAt(startedAtRef.current)
  }

  const startTimer = () => {
    elapsedBaseRef.current = 0
    setElapsed(0)
    runTimer()
  }

  const freezeTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (startedAtRef.current) {
      const current = elapsedBaseRef.current + Math.floor((Date.now() - startedAtRef.current) / 1000)
      elapsedBaseRef.current = current
      setElapsed(current)
      startedAtRef.current = 0
    }
    setRunStartedAt(0)
  }

  const startTranscriber = (lang: string) => {
    warmAtRef.current = 0
    const transcriber = new LiveTranscriber(lang, {
      onInterim: (text) => {
        setInterim(text)
        if (!text || phaseRef.current !== 'live') return
        const now = Date.now()
        if (now - warmAtRef.current < 8000) return
        warmAtRef.current = now
        const socket = wsRef.current
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({ type: 'warm', target_lang: targetLang, voice_gender: voiceGenderRef.current }),
          )
        }
      },
      onFinal: (text) => {
        if (phaseRef.current !== 'live') return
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
          socket.send(
            JSON.stringify({ type: 'segment', id: key, text, voice_gender: voiceGenderRef.current }),
          )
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
    freezeTimer()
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
        if (message.translation && !message.pending_audio) voice.speak(message.translation, targetLang, message)
        break
      case 'segment_explanation':
        if (message.explanation) {
          setSegments((previous) =>
            previous.map((segment) =>
              segment.key === message.id || (message.seq != null && segment.seq === message.seq)
                ? { ...segment, explanation: message.explanation }
                : segment,
            ),
          )
        }
        break
      case 'segment_audio':
        if (message.translation) {
          voice.speak(message.translation, message.target_lang || targetLang, message)
        }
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
    if (phaseRef.current === 'connecting' || phaseRef.current === 'live' || phaseRef.current === 'paused' || phaseRef.current === 'stopping') {
      return
    }
    setError('')
    setSummary(null)
    setSegments([])
    setInterim('')
    setElapsed(0)
    setRunStartedAt(0)
    elapsedBaseRef.current = 0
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
          voice_gender: voiceGenderRef.current,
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
        freezeTimer()
        updatePhase('finished')
        setError('The live connection was lost. What was transcribed so far is saved in your Lecture Library.')
      }
    }
  }

  const pauseSession = () => {
    if (phaseRef.current !== 'live') return
    freezeTimer()
    transcriberRef.current?.stop()
    transcriberRef.current = null
    setInterim('')
    setMic('idle')
    updatePhase('paused')
  }

  const resumeSession = () => {
    if (phaseRef.current !== 'paused') return
    if (!speechSupported()) {
      setError('Live speech recognition needs Google Chrome or Microsoft Edge.')
      return
    }
    setError('')
    updatePhase('live')
    runTimer()
    startTranscriber(sourceLang)
  }

  const stopSession = () => {
    if (phaseRef.current !== 'live' && phaseRef.current !== 'connecting' && phaseRef.current !== 'paused') return
    stoppingRef.current = true
    updatePhase('stopping')
    setGeneratingSummary(true)
    transcriberRef.current?.stop()
    transcriberRef.current = null
    setInterim('')
    freezeTimer()

    const socket = wsRef.current
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'stop' }))
      summaryTimeoutRef.current = window.setTimeout(() => {
        setGeneratingSummary(false)
        setError('The summary is taking longer than usual. Your transcript is saved — check your AI Notes in a moment.')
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
    elapsedBaseRef.current = 0
    setSummary(null)
    setSegments([])
    setInterim('')
    setError('')
    setElapsed(0)
    setRunStartedAt(0)
    setGeneratingSummary(false)
    setMic('idle')
    setConnection('offline')
    setTitle(defaultTitle())
    updatePhase('idle')
  }

  /* ------------------------------------------------------------ lecture slides */

  const closeDeck = useCallback(() => {
    openingRef.current += 1
    const current = deckRef.current
    deckRef.current = null
    setDeck(null)
    setSlideIndex(0)
    setSlideTexts([])
    setSlidesError('')
    setSlidesLoading(false)
    rememberLastDeck(null)
    if (current) disposeSlideDeck(current)
  }, [])

  const openDeckSource = useCallback(async (source: SlideDeckSource) => {
    const token = ++openingRef.current
    setSlidesError('')
    setSlidesLoading(true)
    try {
      const kind = slideKindForName(source.name)
      if (!kind) throw new Error('Unsupported file type. Choose a PDF, PowerPoint, Word, Excel, text, CSV or image file.')
      const loaded = await loadSlideDeck(source, kind)
      if (!mountedRef.current || token !== openingRef.current) {
        disposeSlideDeck(loaded)
        return
      }
      const previous = deckRef.current
      const startIndex = Math.min(getDeckPosition(source.id), Math.max(0, loaded.slideCount - 1))
      deckRef.current = loaded
      setDeck(loaded)
      setSlideIndex(startIndex)
      setSlideTexts(loaded.slideTexts)
      rememberLastDeck(source.id)
      rememberDeckPosition(source.id, startIndex)
      setPickerOpen(false)
      if (previous) disposeSlideDeck(previous)
    } catch (err: any) {
      if (token !== openingRef.current || !mountedRef.current) return
      setSlidesError(err?.message ?? 'Could not open these slides. Please try another file.')
    } finally {
      if (mountedRef.current && token === openingRef.current) setSlidesLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    mountedRef.current = true
    const rememberedId = getRememberedDeckId()
    if (rememberedId) {
      void (async () => {
        const record = await getStoredDeck(rememberedId)
        if (cancelled || !mountedRef.current) return
        if (record) await openDeckSource(record)
        else rememberLastDeck(null)
      })()
    }
    return () => {
      cancelled = true
      mountedRef.current = false
      openingRef.current += 1
      const current = deckRef.current
      deckRef.current = null
      if (current) disposeSlideDeck(current)
      const teacher = teacherDeckRef.current
      teacherDeckRef.current = null
      if (teacher) disposeSlideDeck(teacher)
      if (classNoticeTimerRef.current) window.clearTimeout(classNoticeTimerRef.current)
    }
  }, [openDeckSource])

  const handleSlideChange = useCallback((next: number) => {
    const current = deckRef.current
    if (!current) return
    const clamped = Math.min(Math.max(0, next), Math.max(0, current.slideCount - 1))
    setSlideIndex(clamped)
    rememberDeckPosition(current.id, clamped)
  }, [])

  const handleSlideTextsUpdate = useCallback((texts: string[]) => setSlideTexts(texts), [])
  const handleTeacherSlideTextsUpdate = useCallback((texts: string[]) => setTeacherSlideTexts(texts), [])

  /* ------------------------------------------------------ teacher-hosted live class */

  const clearTeacherClass = useCallback((noticeText: string) => {
    classSessionRef.current = null
    setClassSegments([])
    teacherOpeningRef.current += 1
    setClassSession(null)
    setTeacherSlide(0)
    setTeacherDeckError('')
    setTeacherDeckLoading(false)
    const previous = teacherDeckRef.current
    teacherDeckRef.current = null
    setTeacherDeck(null)
    setTeacherSlideTexts([])
    if (previous) disposeSlideDeck(previous)
    if (noticeText) {
      setClassNotice(noticeText)
      if (classNoticeTimerRef.current) window.clearTimeout(classNoticeTimerRef.current)
      classNoticeTimerRef.current = window.setTimeout(() => setClassNotice(''), 12000)
    }
  }, [])

  const loadTeacherDeck = useCallback(async (sessionId: number) => {
    const token = ++teacherOpeningRef.current
    setTeacherDeckLoading(true)
    setTeacherDeckError('')
    try {
      const meta = classSessionRef.current
      if (!meta || meta.id !== sessionId) return
      const blob = await fetchBlob(`/classroom/deck?session_id=${sessionId}`)
      const source: SlideDeckSource = {
        id: `classroom-${sessionId}`,
        name: meta.deck_name,
        size: blob.size,
        createdAt: Date.now(),
        file: blob,
      }
      const loaded = await loadSlideDeck(source, meta.deck_kind)
      if (!mountedRef.current || token !== teacherOpeningRef.current || classSessionRef.current?.id !== sessionId) {
        disposeSlideDeck(loaded)
        return
      }
      const previous = teacherDeckRef.current
      teacherDeckRef.current = loaded
      setTeacherDeck(loaded)
      setTeacherSlideTexts(loaded.slideTexts)
      const wanted = classSessionRef.current?.slide_index ?? 0
      setTeacherSlide(Math.min(Math.max(wanted, 0), Math.max(loaded.slideCount - 1, 0)))
      if (previous) disposeSlideDeck(previous)
    } catch (err: any) {
      if (token !== teacherOpeningRef.current || !mountedRef.current) return
      setTeacherDeckError(err?.message ?? 'Could not load the teacher presentation.')
    } finally {
      if (mountedRef.current && token === teacherOpeningRef.current) setTeacherDeckLoading(false)
    }
  }, [])

  const applyClassSession = useCallback(
    async (session: ClassroomSession) => {
      setClassNotice('')
      const current = classSessionRef.current
      if (current && current.id === session.id) {
        classSessionRef.current = session
        setClassSession(session)
        setTeacherSlide(Math.max(0, session.slide_index || 0))
        if (!teacherDeckRef.current) await loadTeacherDeck(session.id)
        return
      }
      classSessionRef.current = session
      setClassSession(session)
      setTeacherSlide(Math.max(0, session.slide_index || 0))
      setClassSegments([])
      voice.stop()
      const previous = teacherDeckRef.current
      teacherDeckRef.current = null
      setTeacherDeck(null)
      setTeacherSlideTexts([])
      if (previous) disposeSlideDeck(previous)
      await loadTeacherDeck(session.id)
    },
    [loadTeacherDeck, voice],
  )

  classEventHandlerRef.current = (message: any) => {
    if (!message || typeof message !== 'object') return
    if (message.type === 'class_state') {
      if (message.active && message.session) {
        const active = message.session as ClassroomSession
        void applyClassSession(active)
        setClassSegments(normalizeClassSegments(message.transcript, active.id))
      } else if (classSessionRef.current) {
        clearTeacherClass('')
        voice.stop()
      }
      return
    }
    if (message.type === 'class_started' && message.session) {
      void applyClassSession(message.session as ClassroomSession)
      return
    }
    if (message.type === 'class_translation') {
      const current = classSessionRef.current
      if (!current) return
      if (message.session_id != null && Number(message.session_id) !== current.id) return
      const segment: ClassTranslationSegment = {
        session_id: current.id,
        seq: Number(message.seq) || 0,
        original: String(message.original ?? ''),
        translation: String(message.translation ?? ''),
        explanation: String(message.explanation ?? ''),
        source_lang: String(message.source_lang ?? sourceLang),
        target_lang: String(message.target_lang ?? targetLang),
        created_at: String(message.created_at ?? ''),
      }
      if (!segment.original && !segment.translation) return
      setClassSegments((previous) =>
        previous.some((entry) => entry.seq === segment.seq) ? previous : [...previous, segment].slice(-60),
      )
      if (segment.translation && !message.pending_audio) voice.speak(segment.translation, segment.target_lang, message)
      return
    }
    if (message.type === 'class_explanation') {
      const current = classSessionRef.current
      if (!current) return
      if (message.session_id != null && Number(message.session_id) !== current.id) return
      const seq = Number(message.seq) || 0
      const explanation = String(message.explanation ?? '')
      if (!explanation) return
      setClassSegments((previous) =>
        previous.map((entry) => (entry.seq === seq && !entry.explanation ? { ...entry, explanation } : entry)),
      )
      return
    }
    if (message.type === 'class_translation_audio') {
      const current = classSessionRef.current
      if (!current) return
      if (message.session_id != null && Number(message.session_id) !== current.id) return
      const translation = String(message.translation ?? '')
      if (translation) {
        voice.speak(translation, String(message.target_lang ?? targetLang), message)
      }
      return
    }
    if (message.type === 'class_slide') {
      const current = classSessionRef.current
      if (!current) return
      if (message.session_id != null && Number(message.session_id) !== current.id) return
      const loaded = teacherDeckRef.current
      const maxIndex = Math.max((loaded ? loaded.slideCount : current.total_slides || 1) - 1, 0)
      const next = Math.min(Math.max(Number(message.slide_index) || 0, 0), maxIndex)
      const updated = { ...current, slide_index: next }
      classSessionRef.current = updated
      setClassSession(updated)
      setTeacherSlide(next)
      return
    }
    if (message.type === 'class_ended') {
      const current = classSessionRef.current
      if (!current) return
      if (message.session_id != null && Number(message.session_id) !== current.id) return
      clearTeacherClass('The live class has ended. Your own slides and transcript are back.')
      voice.stop()
    }
  }

  useEffect(() => {
    const token = getToken()
    if (!token) return
    let disposed = false
    let socket: WebSocket | null = null
    let retry: number | null = null
    const connect = () => {
      if (disposed) return
      try {
        socket = new WebSocket(classroomWsUrl(token))
      } catch {
        retry = window.setTimeout(connect, 4000)
        return
      }
      socket.onopen = () => {
        if (!disposed) setClassroomConnected(true)
      }
      socket.onmessage = (event) => {
        let message: any
        try {
          message = JSON.parse(event.data)
        } catch {
          return
        }
        classEventHandlerRef.current?.(message)
      }
      socket.onclose = () => {
        setClassroomConnected(false)
        socket = null
        if (!disposed) retry = window.setTimeout(connect, 4000)
      }
      socket.onerror = () => {
        try {
          socket?.close()
        } catch {
          /* already closed */
        }
      }
    }
    connect()
    return () => {
      disposed = true
      if (retry) window.clearTimeout(retry)
      const active = socket
      socket = null
      classEventHandlerRef.current = null
      if (active) {
        active.onmessage = null
        active.onclose = null
        active.onerror = null
        try {
          active.close()
        } catch {
          /* already closed */
        }
      }
    }
  }, [])

  const applySplit = useCallback((value: number) => {
    const clamped = clampSplit(value)
    splitPctRef.current = clamped
    setSplitPct(clamped)
    try {
      localStorage.setItem(SPLIT_KEY, String(clamped))
    } catch {
      /* storage unavailable */
    }
  }, [])

  const onSplitPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const container = splitContainerRef.current
    if (!container) return
    event.preventDefault()
    const handle = event.currentTarget
    try {
      handle.setPointerCapture(event.pointerId)
    } catch {
      /* capture unsupported */
    }
    setDraggingSplit(true)
    const update = (clientX: number) => {
      const rect = container.getBoundingClientRect()
      if (rect.width <= 0) return
      // Slides sit on the right, so a divider closer to the left edge means wider slides.
      applySplit(100 - ((clientX - rect.left) / rect.width) * 100)
    }
    update(event.clientX)
    const onMove = (moveEvent: PointerEvent) => update(moveEvent.clientX)
    const onEnd = () => {
      setDraggingSplit(false)
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onEnd)
      handle.removeEventListener('pointercancel', onEnd)
      try {
        handle.releasePointerCapture(event.pointerId)
      } catch {
        /* already released */
      }
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onEnd)
    handle.addEventListener('pointercancel', onEnd)
  }

  const onSplitKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      applySplit(splitPctRef.current + 2)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      applySplit(splitPctRef.current - 2)
    } else if (event.key === 'Home') {
      event.preventDefault()
      applySplit(SPLIT_MAX)
    } else if (event.key === 'End') {
      event.preventDefault()
      applySplit(SPLIT_MIN)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      applySplit(50)
    }
  }

  const classActive = Boolean(classSession)
  const showingTeacher = Boolean(classSession && teacherDeck)
  const activeDeck = showingTeacher ? teacherDeck : classActive ? null : deck
  const activeSlideIndex = showingTeacher ? teacherSlide : slideIndex
  const activeSlideTexts = showingTeacher ? teacherSlideTexts : slideTexts
  const latestClassSegment = classSegments.length > 0 ? classSegments[classSegments.length - 1] : null
  const classSourceLang = latestClassSegment?.source_lang || sourceLang
  const classTargetLang = latestClassSegment?.target_lang || targetLang
  const panelSourceLang = classActive ? classSourceLang : sourceLang
  const panelTargetLang = classActive ? classTargetLang : targetLang
  const panelSourceRtl = isUrduText(panelSourceLang)
  const panelTargetRtl = isUrduText(panelTargetLang)
  const voiceLive = phase === 'live'

  const assistantContext = useMemo(() => {
    const deck = activeDeck
    const slideIndex = activeSlideIndex
    const slideTexts = activeSlideTexts
    const transcriptSource: { original: string; translation: string }[] =
      classActive && classSegments.length > 0 ? classSegments : segments
    const transcriptLines = transcriptSource
      .filter((segment) => segment.original.trim())
      .slice(-12)
      .map((segment) => {
        const original = segment.original.trim().slice(0, 260)
        const translation =
          segment.translation && segment.translation.trim() && segment.translation.trim() !== original
            ? ` → ${segment.translation.trim().slice(0, 260)}`
            : ''
        return `${original}${translation}`
      })
    const phaseNote =
      phase === 'live'
        ? 'The lecture is being transcribed and translated live right now.'
        : phase === 'paused'
          ? 'The live lecture is currently paused.'
          : phase === 'connecting'
            ? 'The live lecture is connecting.'
            : phase === 'stopping'
              ? 'The live lecture has just ended and the transcript is being processed.'
              : phase === 'finished'
                ? 'The live lecture has ended.'
                : 'No live lecture is running yet.'
    const currentSlideText = deck ? (slideTexts[slideIndex] || '').trim() : ''
    let relatedText = ''
    if (deck) {
      const parts: string[] = []
      let total = 0
      for (let index = 0; index < slideTexts.length && total < 6000; index++) {
        if (index === slideIndex) continue
        const text = (slideTexts[index] || '').trim()
        if (!text) continue
        const part = `Slide ${index + 1}: ${text}`
        parts.push(part)
        total += part.length
      }
      relatedText = parts.join('\n\n').slice(0, 6000)
    }
    const classNote =
      classActive && classSession
        ? ` A live class hosted by ${classSession.teacher_name || 'the teacher'} ("${classSession.title}") is in progress; the teacher's presentation is synced to the student's screen automatically.`
        : ''
    const deckSummary = deck
      ? `Live Classroom with lecture slides open side by side with live translation. Slides: "${deck.name}" (${deck.slideCount} slides). The student is viewing slide ${slideIndex + 1} of ${deck.slideCount}. ${phaseNote}${classNote}`
      : `Live Classroom translation page. ${phaseNote}${classNote} The student can upload lecture slides to view them beside the live translation.`
    return {
      title: deck ? deck.name : title.trim() || 'Live Classroom',
      summary: deckSummary,
      slides: deck
        ? {
            name: deck.name,
            current: slideIndex + 1,
            total: deck.slideCount,
            currentText: currentSlideText || '(No selectable text on this slide.)',
            relatedText: relatedText || undefined,
          }
        : undefined,
      transcript: transcriptLines.length > 0 ? transcriptLines : undefined,
    }
  }, [activeDeck, activeSlideIndex, activeSlideTexts, segments, classSegments, phase, title, classActive, classSession])

  usePageAssistantContext(assistantContext)

  const running = phase === 'live' || phase === 'connecting' || phase === 'stopping' || phase === 'paused'
  const aiReady = geminiReady ?? healthGemini
  const latestExplanation = [...segments].reverse().find((segment) => segment.explanation)
  const lastSegment = segments.length > 0 ? segments[segments.length - 1] : null
  const savedId = summary?.lecture_id ?? null
  const waveformActive = phase === 'live' && mic === 'listening'

  const transcriptPanel = (
    <div className="card flex min-h-[520px] flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <AudioLines size={17} className="text-primary" />
          <h2 className="text-sm font-bold text-ink">{classActive ? 'Teacher live translation' : 'Live transcript'}</h2>
          {classActive ? (
            <span className="flex items-center gap-1.5 rounded-full border border-ok-border bg-ok-soft px-2 py-0.5 text-[10px] font-bold tracking-wider text-ok">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-ok" /> LIVE
            </span>
          ) : (
            <>
              {phase === 'live' && (
                <span className="flex items-center gap-1.5 rounded-full border border-bad-border bg-bad-soft px-2 py-0.5 text-[10px] font-bold tracking-wider text-bad">
                  <span className="rec-dot h-1.5 w-1.5 rounded-full bg-bad" /> REC
                </span>
              )}
              {phase === 'paused' && (
                <span className="chip chip-warn">
                  <Pause size={10} /> Paused
                </span>
              )}
            </>
          )}
          {classActive && voice.enabled && voice.speaking && (
            <span className="chip chip-primary">
              <Volume2 size={10} /> Reading aloud
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:block">
            <Waveform active={classActive ? voice.speaking : waveformActive} />
          </div>
          <div className="hidden items-center gap-1.5 text-[11px] text-muted md:flex">
            <span>{languageName(panelSourceLang)}</span>
            <ArrowRight size={11} />
            <span>{languageName(panelTargetLang)}</span>
          </div>
        </div>
      </div>

      <div ref={scrollRef} className="@container flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5" style={{ maxHeight: activeDeck || classActive ? '70vh' : '62vh' }}>
        {classActive ? (
          classSegments.length === 0 ? (
            <div className="flex h-full min-h-[380px] flex-col items-center justify-center px-6 text-center">
              <div className="relative mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <Volume2 size={26} />
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-ok">
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                </span>
              </div>
              <h3 className="text-sm font-semibold text-ink">Waiting for your teacher to speak…</h3>
              <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted">
                Your teacher&apos;s sentences will appear here in{' '}
                <span className="font-semibold text-ink">{languageName(panelSourceLang)}</span> and{' '}
                <span className="font-semibold text-ink">{languageName(panelTargetLang)}</span>.{' '}
                {voice.enabled
                  ? 'Each translation will also be read aloud automatically.'
                  : 'Turn on “Hear live translation” above to listen in a clear, natural voice.'}
              </p>
              <div className="mt-5">
                <Waveform active={voice.speaking} bars={36} className="justify-center" />
              </div>
            </div>
          ) : (
            classSegments.map((segment, index) => {
              const isLatest = index === classSegments.length - 1
              const sourceCode = segment.source_lang || classSourceLang
              const targetCode = segment.target_lang || classTargetLang
              const rtlSource = isUrduText(sourceCode)
              const rtlTarget = isUrduText(targetCode)
              return (
                <article
                  key={`${segment.session_id}-${segment.seq}-${index}`}
                  className="animate-fade-up rounded-2xl border border-soft bg-surface-solid/70 p-4"
                >
                  <div className="mb-2.5 flex flex-wrap items-center gap-2">
                    <span className="chip chip-primary">Sentence {segment.seq || index + 1}</span>
                    {isLatest && voice.enabled && voice.speaking && (
                      <span className="chip chip-ok">
                        <Volume2 size={11} className="animate-pulse" /> Speaking aloud
                      </span>
                    )}
                  </div>

                  <div className="grid gap-3 @lg:grid-cols-2">
                    <div className={`rounded-xl bg-surface2/70 px-3.5 py-3 ${rtlSource ? 'text-right' : ''}`}>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                        {languageName(sourceCode)}
                      </p>
                      <p className={`${rtlSource ? 'urdu' : ''} ${fontClass} font-medium leading-relaxed text-ink`}>
                        {segment.original}
                      </p>
                    </div>
                    <div className={`rounded-xl bg-primary-soft/50 px-3.5 py-3 ${rtlTarget ? 'text-right' : ''}`}>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-primary-dark/80">
                        {languageName(targetCode)}
                      </p>
                      <p className={`${rtlTarget ? 'urdu' : ''} text-[15px] font-medium leading-relaxed text-primary-dark md:text-base`}>
                        {segment.translation || '—'}
                      </p>
                    </div>
                  </div>

                  {showExplanations && segment.explanation && (
                    <div className="mt-3 rounded-xl border border-soft bg-lavender/80 px-3.5 py-2.5">
                      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                        <Sparkles size={11} /> AI explanation
                      </p>
                      <p className={`${rtlTarget ? 'urdu' : ''} mt-1 text-[13px] leading-6 text-ink/80`}>
                        {segment.explanation}
                      </p>
                    </div>
                  )}
                </article>
              )
            })
          )
        ) : (
          <>
        {segments.length === 0 && !interim && (
          <div className="flex h-full min-h-[380px] flex-col items-center justify-center px-6 text-center">
            <div className="relative mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <Mic size={26} />
              {phase === 'live' && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-bad">
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                </span>
              )}
            </div>
            <h3 className="text-sm font-semibold text-ink">
              {phase === 'live'
                ? 'Listening for your lecturer…'
                : phase === 'paused'
                  ? 'Lecture paused — press Resume to continue'
                  : phase === 'connecting'
                    ? 'Connecting to the live classroom…'
                    : 'Your transcript will appear here'}
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-5 text-muted">
              {phase === 'live' || phase === 'paused' ? (
                <>
                  Speak clearly near the microphone. Each finished sentence is translated to{' '}
                  <span className="font-semibold text-ink">{languageName(targetLang)}</span> with a simple AI
                  explanation.
                </>
              ) : (
                <>
                  Press &ldquo;Start live lecture&rdquo;, allow the microphone, and begin speaking or playing your
                  lecture. Finished sentences appear side by side in{' '}
                  <span className="font-semibold text-ink">{languageName(sourceLang)}</span> and{' '}
                  <span className="font-semibold text-ink">{languageName(targetLang)}</span>.
                </>
              )}
            </p>
            <div className="mt-5">
              {phase === 'live' || phase === 'paused' ? (
                <Waveform active={waveformActive} bars={36} className="justify-center" />
              ) : (
                <div className="hero-accent flex items-end gap-1.5">
                  {[10, 20, 32, 14, 26, 18, 30, 12, 22].map((height, index) => (
                    <span key={index} className="soundbar" style={{ height, animationDelay: `${index * 0.08}s` }} />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {segments.map((segment) => (
          <article key={segment.key} className="animate-fade-up rounded-2xl border border-soft bg-surface-solid/70 p-4">
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <span className="chip chip-primary">Sentence {segment.seq ?? '…'}</span>
              {segment.pending && (
                <span className="chip chip-warn">
                  <Loader2 size={11} className="animate-spin" /> Translating…
                </span>
              )}
              {segment.failed && (
                <span className="chip chip-bad">
                  <CircleAlert size={11} /> Translation unavailable
                </span>
              )}
            </div>

            <div className="grid gap-3 @lg:grid-cols-2">
              <div className={`rounded-xl bg-surface2/70 px-3.5 py-3 ${sourceRtl ? 'text-right' : ''}`}>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                  {languageName(sourceLang)}
                </p>
                <p className={`${sourceRtl ? 'urdu' : ''} ${fontClass} font-medium leading-relaxed text-ink`}>
                  {segment.original}
                </p>
              </div>
              <div className={`rounded-xl bg-primary-soft/50 px-3.5 py-3 ${targetRtl ? 'text-right' : ''}`}>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-primary-dark/80">
                  {languageName(targetLang)}
                </p>
                {segment.pending ? (
                  <div className="space-y-2 py-1">
                    <div className="shimmer h-3.5 w-full rounded" />
                    <div className="shimmer h-3.5 w-3/4 rounded" />
                  </div>
                ) : (
                  <p className={`${targetRtl ? 'urdu' : ''} text-[15px] font-medium leading-relaxed text-primary-dark md:text-base`}>
                    {segment.translation || '—'}
                  </p>
                )}
              </div>
            </div>

            {showExplanations && segment.explanation && (
              <div className="mt-3 rounded-xl border border-soft bg-lavender/80 px-3.5 py-2.5">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                  <Sparkles size={11} /> AI explanation
                </p>
                <p className={`${targetRtl ? 'urdu' : ''} mt-1 text-[13px] leading-6 text-ink/80`}>{segment.explanation}</p>
              </div>
            )}
            {segment.failed && <p className="mt-2 text-[11px] text-bad">{segment.failed}</p>}
          </article>
        ))}

        {interim && phase === 'live' && (
          <div className="rounded-2xl border border-dashed border-lilac/80 bg-surface-solid/50 px-4 py-3">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-primary">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-primary" /> Listening…
            </p>
            <p className={`${sourceRtl ? 'urdu text-right' : ''} mt-1 text-lg text-ink/60`}>{interim}</p>
          </div>
        )}

        {generatingSummary && (
          <div className="flex items-center gap-3 rounded-xl border border-soft bg-lavender px-4 py-3 text-xs font-medium text-primary-dark">
            <Loader2 size={15} className="animate-spin" />
            Lecture stopped. Generating your summary and AI notes…
          </div>
        )}
          </>
        )}
      </div>
    </div>
  )

  const sidePanels = (
    <>
      <div className="card p-5">
        <h2 className="text-sm font-bold text-ink">Session</h2>
        <div className="mt-1 divide-y divide-soft/60">
          <StatusRow
            label="State"
            tone={phase === 'live' ? 'good' : phase === 'paused' ? 'warn' : phase === 'stopping' ? 'warn' : 'neutral'}
            value={
              phase === 'live'
                ? 'Recording'
                : phase === 'paused'
                  ? 'Paused'
                  : phase === 'connecting'
                    ? 'Connecting'
                    : phase === 'stopping'
                      ? 'Finishing'
                      : phase === 'finished'
                        ? 'Saved'
                        : 'Idle'
            }
          />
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
            value={mic === 'listening' ? 'Listening' : mic === 'denied' ? 'Blocked' : phase === 'paused' ? 'Paused' : 'Idle'}
          />
          <StatusRow
            label="AI engine"
            tone={aiReady ? 'good' : aiReady === false ? 'warn' : 'neutral'}
            value={aiReady ? 'Gemini ready' : aiReady === false ? 'Key missing' : '—'}
          />
          <StatusRow label="Duration" value={<ElapsedClock base={elapsed} startedAt={runStartedAt} />} />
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
            <p className={`${sourceRtl ? 'urdu text-right' : ''} mt-3 text-[15px] leading-8 text-ink`}>
              {latestExplanation.original}
            </p>
            <p className="mt-2 border-l-2 border-primary/30 pl-3 text-[13px] leading-6 text-ink/80">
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
          <div className="hero-panel relative overflow-hidden px-5 py-4 text-white">
            <div className="orb -right-10 -top-12 h-36 w-36 opacity-50" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }} />
            <div className="relative flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-300" />
              <h2 className="text-sm font-bold">Lecture saved</h2>
            </div>
            <p className="hero-accent relative mt-1 text-[11px] opacity-75">
              {segments.length} sentence{segments.length === 1 ? '' : 's'} · <ElapsedClock base={elapsed} startedAt={runStartedAt} /> · saved to your
              library
            </p>
          </div>
          <div className="space-y-3 p-5">
            {summary?.summary ? (
              <>
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Summary</p>
                <div className="max-h-56 overflow-y-auto">
                  <Markdown text={summary.summary} />
                </div>
                {summary.warning && <p className="text-[11px] text-warn">{summary.warning}</p>}
              </>
            ) : (
              <p className="text-xs leading-5 text-muted">
                {generatingSummary
                  ? 'Generating your summary and notes…'
                  : 'Your transcript is saved. Open AI Notes to generate study notes for this lecture.'}
              </p>
            )}

            {summary?.diary && summary.diary.length > 0 && (
              <div className="rounded-2xl border border-primary/25 bg-primary-soft/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                    <NotebookPen size={13} /> Added to your Study Diary
                  </p>
                  <span className="chip chip-primary">{summary.diary.length} found</span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {summary.diary.map((item) => {
                    const meta = kindMeta(item.kind)
                    const Icon = meta.icon
                    const due = dueMeta(item.due_date, item.completed)
                    return (
                      <li key={item.id} className="flex items-start gap-2 rounded-xl bg-surface-solid/70 px-2.5 py-2">
                        <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${meta.ring}`}>
                          <Icon size={12} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold leading-5 text-ink">{item.title}</p>
                          <p className="text-[10.5px] text-muted">
                            {meta.label}
                            {item.due_date ? ` · ${due.label} (${item.due_date})` : ' · no date mentioned'}
                            {item.steps.length ? ` · ${item.steps.length} next steps` : ''}
                          </p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <Link to="/diary" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary transition hover:text-primary-dark">
                  Open Study Diary <ArrowRight size={12} />
                </Link>
                {summary.diary_warning && <p className="mt-1.5 text-[10.5px] text-warn">{summary.diary_warning}</p>}
              </div>
            )}
            <div className="grid gap-2">
              {savedId ? (
                <>
                  <Link to={`/notes?lecture=${savedId}`} className="btn-primary w-full">
                    <BookOpenCheck size={15} /> Open AI notes
                  </Link>
                  <div className="grid grid-cols-2 gap-2">
                    <Link to={`/assistant?lecture=${savedId}`} className="btn-ghost px-2 text-xs">
                      <MessageSquareText size={14} /> Ask Echo AI
                    </Link>
                    <Link to={`/library?lecture=${savedId}`} className="btn-ghost px-2 text-xs">
                      <LibraryIcon size={14} /> Open in Library
                    </Link>
                  </div>
                </>
              ) : (
                <Link to="/library" className="btn-primary w-full">
                  <LibraryIcon size={15} /> Open Lecture Library
                </Link>
              )}
              <button type="button" className="btn-soft w-full" onClick={resetSession}>
                <RotateCcw size={14} /> Start a new lecture
              </button>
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
            Nothing is lost — every sentence and translation is saved automatically as the lecture runs. Use Pause to
            take a break without ending the session.
          </p>
        </div>
      )}
    </>
  )

  return (
    <div>
      <PageHeader
        title="Live Classroom"
        subtitle="Speak or play your lecture — translated sentences appear live and can be read aloud in a clear, natural voice."
        badge={
          classActive ? (
            <span className="chip chip-ok">
              <Radio size={11} className="animate-pulse" /> Live class
            </span>
          ) : undefined
        }
        actions={
          <span className="chip chip-neutral">
            <LanguagesIcon size={12} /> <LanguagePair source={languageName(panelSourceLang)} target={languageName(panelTargetLang)} />
          </span>
        }
      />

      <LiveTranslationAudio
        voice={voice}
        language={panelTargetLang}
        sourceLanguage={panelSourceLang}
        context={classActive ? 'class' : 'own'}
        active={classActive || voiceLive}
      />

      {isEmbeddedBrowser() && (
        <div className="mb-5">
          <Alert tone="warn">
            <p className="font-semibold">Use Edge or Chrome for live transcription</p>
            <p className="mt-1 text-xs leading-5">
              This in-app browser cannot reach the browser speech engine, so the microphone produces no text here. Open{' '}
              <span className="font-semibold">http://localhost:5173</span> in Microsoft Edge or Google Chrome, allow the
              microphone, and start the lecture there.
            </p>
          </Alert>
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
              {speechLanguages.map((language) => (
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
              {languages.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            {phase === 'live' ? (
              <div className="flex gap-2">
                <button type="button" onClick={pauseSession} className="btn-ghost flex-1 lg:flex-none">
                  <Pause size={15} /> Pause
                </button>
                <button
                  type="button"
                  onClick={stopSession}
                  className="btn flex-1 bg-[#e11d48] text-white shadow-[0_8px_22px_-8px_rgba(225,29,72,0.75)] hover:bg-[#be123c] lg:flex-none"
                >
                  <Square size={15} /> Stop
                </button>
              </div>
            ) : phase === 'paused' ? (
              <div className="flex gap-2">
                <button type="button" onClick={resumeSession} className="btn-success flex-1 lg:flex-none">
                  <Play size={15} /> Resume
                </button>
                <button
                  type="button"
                  onClick={stopSession}
                  className="btn flex-1 bg-[#e11d48] text-white shadow-[0_8px_22px_-8px_rgba(225,29,72,0.75)] hover:bg-[#be123c] lg:flex-none"
                >
                  <Square size={15} /> Stop
                </button>
              </div>
            ) : phase === 'connecting' ? (
              <button onClick={stopSession} className="btn-ghost w-full lg:w-auto" disabled>
                <Loader2 size={15} className="animate-spin" /> Connecting…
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
                ? 'chip-ok'
                : connection === 'connecting'
                  ? 'chip-warn'
                  : server === 'online'
                    ? 'chip-ok'
                    : server === 'offline'
                      ? 'chip-bad'
                      : 'chip-warn'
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
              mic === 'listening' ? 'chip-primary' : mic === 'denied' ? 'chip-bad' : 'chip-neutral'
            }`}
          >
            {mic === 'listening' ? <Mic size={11} /> : <MicOff size={11} />}
            {mic === 'listening' ? 'Listening' : mic === 'denied' ? 'Microphone blocked' : phase === 'paused' ? 'Paused' : 'Microphone idle'}
          </span>
          {phase === 'live' && (
            <span className="chip chip-bad">
              <span className="rec-dot h-1.5 w-1.5 rounded-full bg-bad" /> REC <ElapsedClock base={elapsed} startedAt={runStartedAt} />
            </span>
          )}
          {phase === 'paused' && (
            <span className="chip chip-warn">
              <Pause size={11} /> Paused <ElapsedClock base={elapsed} startedAt={runStartedAt} />
            </span>
          )}
          {(phase === 'stopping' || phase === 'finished') && (
            <span className="chip chip-neutral">
              <Timer size={11} className="text-primary" /> <ElapsedClock base={elapsed} startedAt={runStartedAt} />
            </span>
          )}
          {geminiReady === false && (
            <span className="chip chip-warn">
              <CircleAlert size={11} /> Gemini key missing
            </span>
          )}
          {!classActive && (
            <button
              type="button"
              onClick={() => {
                setSlidesError('')
                setPickerOpen(true)
              }}
              className="btn-soft ml-auto px-3 py-1.5 text-xs"
              title="Open your lecture slides side by side with the live translation"
            >
              {slidesLoading ? <Loader2 size={13} className="animate-spin" /> : <Presentation size={13} />}
              {slidesLoading ? 'Opening slides…' : deck ? 'Change lecture slides' : 'Open Lecture Slides'}
            </button>
          )}
        </div>
      </div>

      {classActive && classSession && (
        <div className="card relative mb-5 overflow-hidden border-primary/30 p-4 sm:p-5">
          <div className="orb -right-10 -top-16 h-48 w-48 opacity-40" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }} aria-hidden="true" />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="live-dot mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-ok" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-ok">Live class in progress</p>
                <p className="mt-0.5 text-base font-extrabold tracking-tight text-ink">{classSession.title}</p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  Hosted by <strong className="font-semibold text-ink">{classSession.teacher_name || 'your teacher'}</strong> · the
                  teacher&apos;s presentation is shared with your classroom and the slides change automatically.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
              <span className="chip chip-ok">
                <Radio size={11} className="animate-pulse" />
                {teacherDeck
                  ? `Slide ${Math.min(teacherSlide + 1, Math.max(teacherDeck.slideCount, 1))} / ${teacherDeck.slideCount}`
                  : teacherDeckError
                    ? 'Slides unavailable'
                    : 'Loading teacher slides…'}
              </span>
              <span className={`chip ${classroomConnected ? 'chip-neutral' : 'chip-warn'}`}>
                {classroomConnected ? (
                  <>
                    <Wifi size={11} /> Synced
                  </>
                ) : (
                  <>
                    <Loader2 size={11} className="animate-spin" /> Reconnecting…
                  </>
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      {classNotice && (
        <div className="mb-5">
          <Alert tone="info" onDismiss={() => setClassNotice('')}>
            {classNotice}
          </Alert>
        </div>
      )}

      {error && (
        <div className="mb-5">
          <Alert tone="bad" onDismiss={() => setError('')}>
            {error}
          </Alert>
        </div>
      )}

      {geminiReady === false && (
        <div className="mb-5">
          <Alert tone="warn">
            Live transcription works, but translations and explanations need a Gemini API key. Add{' '}
            <code className="rounded bg-surface-solid px-1 py-0.5 text-[11px] font-semibold">GEMINI_API_KEY</code> to{' '}
            <code className="rounded bg-surface-solid px-1 py-0.5 text-[11px] font-semibold">backend/.env</code> and
            restart the backend.{' '}
            <Link to="/settings" className="font-semibold underline">
              Setup status
            </Link>
          </Alert>
        </div>
      )}

      {activeDeck || classActive ? (
        <div className="space-y-5">
          <div
            ref={splitContainerRef}
            className={`split-layout ${draggingSplit ? 'cursor-col-resize select-none' : ''}`}
            style={{ '--split-pct': splitPct } as React.CSSProperties}
          >
            <div className="split-transcript">{transcriptPanel}</div>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize live transcript and lecture slides panels"
              aria-valuemin={SPLIT_MIN}
              aria-valuemax={SPLIT_MAX}
              aria-valuenow={Math.round(splitPct)}
              tabIndex={0}
              data-dragging={draggingSplit ? 'true' : 'false'}
              onPointerDown={onSplitPointerDown}
              onKeyDown={onSplitKeyDown}
              onDoubleClick={() => applySplit(50)}
              title="Drag to resize · double-click to reset"
              className="split-handle hidden shrink-0 cursor-col-resize items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 md:flex"
            />
            <div className="split-slides">
              {showingTeacher && teacherDeck ? (
                <SlideViewer
                  deck={teacherDeck}
                  slideIndex={teacherSlide}
                  readOnly
                  onSlideChange={() => {}}
                  onTextsUpdate={handleTeacherSlideTextsUpdate}
                />
              ) : classActive && classSession ? (
                <section
                  className="card flex min-h-[420px] flex-1 flex-col items-center justify-center gap-3 p-6 text-center md:min-h-[560px]"
                  aria-live="polite"
                >
                  {teacherDeckError ? (
                    <>
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-bad-soft text-bad">
                        <CircleAlert size={22} />
                      </span>
                      <p className="text-sm font-bold text-ink">Could not load the teacher&apos;s slides</p>
                      <p className="max-w-sm text-xs leading-6 text-muted">{teacherDeckError}</p>
                      <button
                        type="button"
                        className="btn-primary px-4 py-2 text-xs"
                        onClick={() => void loadTeacherDeck(classSession.id)}
                      >
                        <RefreshCw size={13} /> Try again
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                        <Loader2 size={22} className="animate-spin" />
                      </span>
                      <p className="text-sm font-bold text-ink">Loading {classSession.deck_name}…</p>
                      <p className="max-w-sm text-xs leading-6 text-muted">
                        Your teacher started a live class. The presentation is being downloaded to your screen and will
                        follow your teacher&apos;s slides automatically.
                      </p>
                    </>
                  )}
                </section>
              ) : deck ? (
                <SlideViewer
                  deck={deck}
                  slideIndex={slideIndex}
                  onSlideChange={handleSlideChange}
                  onChangeDeck={() => {
                    setSlidesError('')
                    setPickerOpen(true)
                  }}
                  onClose={closeDeck}
                  onTextsUpdate={handleSlideTextsUpdate}
                />
              ) : null}
            </div>
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">{sidePanels}</div>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
          {transcriptPanel}
          <div className="space-y-5">{sidePanels}</div>
        </div>
      )}

      <Modal
        open={pickerOpen}
        onClose={() => {
          if (slidesLoading) return
          setPickerOpen(false)
        }}
        title="Lecture slides"
        subtitle="Open a presentation or document beside your live translation"
        icon={<Presentation size={18} />}
        size="lg"
      >
        {slidesError && (
          <div className="mb-3">
            <Alert tone="bad" onDismiss={() => setSlidesError('')}>
              {slidesError}
            </Alert>
          </div>
        )}
        <SlideSourcePicker
          onPick={(record) => void openDeckSource(record)}
          activeDeckId={deck?.id ?? null}
          busy={slidesLoading}
        />
      </Modal>
    </div>
  )
}
