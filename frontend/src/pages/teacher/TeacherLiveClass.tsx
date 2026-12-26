import {
  ArrowRight,
  AudioLines,
  CircleAlert,
  FileText,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  MonitorPlay,
  Presentation,
  Radio,
  RefreshCw,
  Square,
  Upload,
  Users,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { SlideViewer } from '../../components/SlideDeckViewer'
import type { TeacherOutletContext } from '../../components/teacher/TeacherShell'
import { Alert, Spinner } from '../../components/ui'
import { useLanguages } from '../../context/LanguageContext'
import { isUrduText } from '../../lib/format'
import { languageName } from '../../lib/languages'
import {
  SLIDE_ACCEPT,
  disposeSlideDeck,
  loadSlideDeck,
  slideKindLabel,
  slideMime,
  validateSlideFile,
} from '../../lib/slides'
import type { LoadedSlideDeck, SlideDeckSource } from '../../lib/slides'
import { LiveTranscriber, isEmbeddedBrowser, requestMicrophone, speechSupported } from '../../lib/speech'
import { teacherApi, teacherFetchBlob } from '../../lib/teacherApi'
import {
  VOICE_GENDERS,
  normalizeVoiceGender,
  readStoredVoiceGender,
  storeVoiceGender,
} from '../../lib/translationVoice'
import type { VoiceGender } from '../../lib/translationVoice'
import type { ClassTranslationSegment, ClassroomSession, TeacherSubject } from '../../lib/types'

interface ClassroomState {
  active: boolean
  session: ClassroomSession | null
  viewers: number
}

function defaultClassTitle(): string {
  return `Live class — ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

export default function TeacherLiveClass() {
  const { notify } = useOutletContext<TeacherOutletContext>()
  const { languages, speechLanguages, ready: languagesReady } = useLanguages()
  const [session, setSession] = useState<ClassroomSession | null>(null)
  const [viewers, setViewers] = useState(0)
  const [serverOnline, setServerOnline] = useState(true)
  const [initialLoading, setInitialLoading] = useState(true)
  const [restoring, setRestoring] = useState(false)
  const [deck, setDeck] = useState<LoadedSlideDeck | null>(null)
  const [slideIndex, setSlideIndex] = useState(0)
  const [title, setTitle] = useState(defaultClassTitle)
  const [subjectId, setSubjectId] = useState('')
  const [className, setClassName] = useState('')
  const [subjects, setSubjects] = useState<TeacherSubject[]>([])
  const [busy, setBusy] = useState<'start' | 'stop' | 'slide' | null>(null)
  const [error, setError] = useState('')
  const [pickerError, setPickerError] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [voiceOn, setVoiceOn] = useState(false)
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [voiceSource, setVoiceSource] = useState('ur-PK')
  const [voiceTarget, setVoiceTarget] = useState('en-US')
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(readStoredVoiceGender)
  const [micState, setMicState] = useState<'idle' | 'listening' | 'denied'>('idle')
  const [interim, setInterim] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const [voicePending, setVoicePending] = useState(0)
  const [sentCount, setSentCount] = useState(0)
  const [latestTranslation, setLatestTranslation] = useState<ClassTranslationSegment | null>(null)

  const deckRef = useRef<LoadedSlideDeck | null>(null)
  const sessionRef = useRef<ClassroomSession | null>(null)
  const slideIndexRef = useRef(0)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const mountedRef = useRef(true)
  const openingRef = useRef(0)
  const slideSeqRef = useRef(0)
  const knownSessionIdRef = useRef<number | null>(null)
  const transcriberRef = useRef<LiveTranscriber | null>(null)
  const voiceOnRef = useRef(false)
  const voiceSourceRef = useRef(voiceSource)
  const voiceTargetRef = useRef(voiceTarget)
  const voiceGenderRef = useRef<VoiceGender>(voiceGender)
  const speechChainRef = useRef<Promise<void>>(Promise.resolve())
  const recentFinalsRef = useRef<string[]>([])
  const warmAtRef = useRef(0)

  slideIndexRef.current = slideIndex
  voiceSourceRef.current = voiceSource
  voiceTargetRef.current = voiceTarget
  voiceGenderRef.current = voiceGender

  const warmVoice = useCallback(() => {
    if (!voiceOnRef.current || !sessionRef.current) return
    const now = Date.now()
    if (now - warmAtRef.current < 8000) return
    warmAtRef.current = now
    void teacherApi('/classroom/warm', {
      method: 'POST',
      body: JSON.stringify({
        target_lang: voiceTargetRef.current,
        voice_gender: voiceGenderRef.current,
      }),
    }).catch(() => undefined)
  }, [])

  const stopVoice = useCallback(() => {
    transcriberRef.current?.stop()
    transcriberRef.current = null
    voiceOnRef.current = false
    setVoiceOn(false)
    setVoiceBusy(false)
    setMicState('idle')
    setInterim('')
  }, [])

  const handleVoiceFinal = useCallback((text: string) => {
    const cleaned = text.replace(/\s+/g, ' ').trim()
    if (!cleaned || cleaned.length < 2) return
    const key = cleaned.toLowerCase()
    if (recentFinalsRef.current.includes(key)) return
    recentFinalsRef.current.push(key)
    if (recentFinalsRef.current.length > 8) recentFinalsRef.current.shift()

    const sourceLang = voiceSourceRef.current
    const targetLang = voiceTargetRef.current
    setVoicePending((count) => count + 1)
    speechChainRef.current = speechChainRef.current.then(async () => {
      try {
        if (!sessionRef.current || !voiceOnRef.current) return
        const result = await teacherApi<ClassTranslationSegment & { skipped?: boolean }>('/classroom/speech', {
          method: 'POST',
          body: JSON.stringify({
            text: cleaned,
            source_lang: sourceLang,
            target_lang: targetLang,
            voice_gender: voiceGenderRef.current,
          }),
        })
        if (!mountedRef.current || !voiceOnRef.current) return
        if (!result?.skipped && result?.translation) {
          setLatestTranslation(result)
          setSentCount((count) => count + 1)
        }
        setVoiceError('')
      } catch (err: any) {
        if (!mountedRef.current || !voiceOnRef.current) return
        setVoiceError(err?.message ?? 'Could not translate a sentence right now.')
      } finally {
        if (mountedRef.current) setVoicePending((count) => Math.max(0, count - 1))
      }
    })
  }, [])

  useEffect(() => {
    if (!languagesReady) return
    if (!speechLanguages.some((language) => language.code === voiceSource) && speechLanguages.length > 0) {
      setVoiceSource(speechLanguages[0].code)
    }
    if (!languages.some((language) => language.code === voiceTarget) && languages.length > 0) {
      setVoiceTarget(
        languages.find((language) => language.code === 'en-US')?.code ??
          languages.find((language) => language.code !== voiceSource)?.code ??
          languages[0].code,
      )
    }
  }, [languagesReady, languages, speechLanguages, voiceSource, voiceTarget])

  const startVoice = async () => {
    if (!sessionRef.current) {
      setVoiceError('Start the live class first, then turn on live voice translation.')
      return
    }
    if (!speechSupported() || isEmbeddedBrowser()) {
      setVoiceError(
        'Live voice capture needs Google Chrome or Microsoft Edge opened directly (not inside an in-app browser). Open the Teacher Panel there, allow the microphone, and press Start speaking.',
      )
      return
    }
    setVoiceBusy(true)
    setVoiceError('')
    setInterim('')
    recentFinalsRef.current = []
    setSentCount(0)
    setLatestTranslation(null)
    setVoicePending(0)
    try {
      await requestMicrophone()
    } catch (err: any) {
      if (mountedRef.current) {
        setVoiceBusy(false)
        setMicState('denied')
        setVoiceError(err?.message ?? 'Microphone access failed.')
      }
      return
    }
    if (!mountedRef.current || !sessionRef.current) {
      if (mountedRef.current) setVoiceBusy(false)
      return
    }
    const transcriber = new LiveTranscriber(voiceSourceRef.current, {
      onInterim: (text) => {
        setInterim(text)
        if (text) warmVoice()
      },
      onFinal: handleVoiceFinal,
      onError: (code, message) => {
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          setMicState('denied')
          setVoiceError(message)
          stopVoice()
        } else if (code === 'unsupported') {
          setVoiceError(message)
          stopVoice()
        } else {
          setVoiceError(message)
        }
      },
      onListeningChange: (listening) => setMicState(listening ? 'listening' : 'idle'),
    })
    transcriberRef.current = transcriber
    voiceOnRef.current = true
    setVoiceOn(true)
    setVoiceBusy(false)
    warmAtRef.current = 0
    transcriber.start()
    warmVoice()
  }

  const applyDeck = useCallback((next: LoadedSlideDeck | null) => {
    const previous = deckRef.current
    deckRef.current = next
    setDeck(next)
    if (previous && previous !== next) disposeSlideDeck(previous)
  }, [])

  useEffect(() => {
    let cancelled = false
    teacherApi<TeacherSubject[] | { subjects: TeacherSubject[] }>('/subjects')
      .then((data) => {
        if (cancelled) return
        setSubjects(Array.isArray(data) ? data : data.subjects ?? [])
      })
      .catch(() => {
        /* subject list is optional for going live */
      })
    return () => {
      cancelled = true
    }
  }, [])

  const restoreActiveSession = useCallback(
    async (active: ClassroomSession) => {
      const token = ++openingRef.current
      setRestoring(true)
      try {
        const blob = await teacherFetchBlob(`/classroom/deck?session_id=${active.id}`)
        const source: SlideDeckSource = {
          id: `teacher-session-${active.id}`,
          name: active.deck_name,
          size: blob.size,
          createdAt: Date.now(),
          file: blob,
        }
        const loaded = await loadSlideDeck(source, active.deck_kind)
        if (!mountedRef.current || token !== openingRef.current) {
          disposeSlideDeck(loaded)
          return
        }
        applyDeck(loaded)
        const restoredIndex = Math.min(Math.max(active.slide_index || 0, 0), Math.max(loaded.slideCount - 1, 0))
        setSlideIndex(restoredIndex)
        setTitle(active.title)
        setSubjectId(active.subject_id ? String(active.subject_id) : '')
        setClassName(active.class_name || '')
      } catch (err: any) {
        if (!mountedRef.current || token !== openingRef.current) return
        setError(err?.message ?? 'Could not restore the active class document. End the class and start again.')
      } finally {
        if (mountedRef.current && token === openingRef.current) setRestoring(false)
      }
    },
    [applyDeck],
  )

  const fetchState = useCallback(
    async (silent: boolean) => {
      try {
        const data = await teacherApi<ClassroomState>('/classroom')
        if (!mountedRef.current) return
        setServerOnline(true)
        setViewers(data.viewers ?? 0)
        const active = data.active && data.session ? data.session : null
        if (active) {
          setSession(active)
          sessionRef.current = active
          if (knownSessionIdRef.current !== active.id) {
            knownSessionIdRef.current = active.id
            await restoreActiveSession(active)
          } else {
            setTitle(active.title)
          }
        } else if (sessionRef.current) {
          stopVoice()
          setLatestTranslation(null)
          setVoiceError('')
          setVoicePending(0)
          sessionRef.current = null
          knownSessionIdRef.current = null
          setSession(null)
          setViewers(0)
          notify('The live class is no longer running.', 'warn')
        }
      } catch (err: any) {
        if (!mountedRef.current) return
        if (err?.status === 0) setServerOnline(false)
        if (!silent) setError(err?.message ?? 'Could not load the live class state.')
      } finally {
        if (mountedRef.current && !silent) setInitialLoading(false)
      }
    },
    [notify, restoreActiveSession, stopVoice],
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      openingRef.current += 1
      transcriberRef.current?.stop()
      transcriberRef.current = null
      voiceOnRef.current = false
      const current = deckRef.current
      deckRef.current = null
      if (current) disposeSlideDeck(current)
    }
  }, [])

  useEffect(() => {
    void fetchState(false)
  }, [fetchState])

  useEffect(() => {
    if (!session) return
    const id = window.setInterval(() => {
      if (!document.hidden) void fetchState(true)
    }, 4000)
    return () => window.clearInterval(id)
  }, [session, fetchState])

  const pickFile = () => {
    if (session || preparing) return
    fileInputRef.current?.click()
  }

  const handleFile = async (file: File | null | undefined) => {
    if (!file || preparing) return
    setPickerError('')
    setError('')
    setPreparing(true)
    try {
      const check = await validateSlideFile(file)
      if (!check.ok) {
        setPickerError(check.message)
        return
      }
      const source: SlideDeckSource = {
        id: `teacher-local-${Date.now()}`,
        name: file.name.slice(0, 160) || `Class document.${check.kind}`,
        size: file.size,
        createdAt: Date.now(),
        file,
      }
      const loaded = await loadSlideDeck(source, check.kind)
      if (!mountedRef.current) {
        disposeSlideDeck(loaded)
        return
      }
      applyDeck(loaded)
      setSlideIndex(0)
      slideIndexRef.current = 0
    } catch (err: any) {
      setPickerError(err?.message ?? 'Could not open this file. Please try another document.')
    } finally {
      if (mountedRef.current) setPreparing(false)
    }
  }

  const handleSlideChange = async (next: number) => {
    const currentDeck = deckRef.current
    if (!currentDeck || !session) return
    const clamped = Math.min(Math.max(0, next), Math.max(currentDeck.slideCount - 1, 0))
    const previous = slideIndexRef.current
    if (clamped === previous) return
    slideIndexRef.current = clamped
    setSlideIndex(clamped)
    const seq = ++slideSeqRef.current
    setError('')
    try {
      await teacherApi<ClassroomState>('/classroom/slide', {
        method: 'POST',
        body: JSON.stringify({ slide_index: clamped }),
      })
    } catch (err: any) {
      if (!mountedRef.current || seq !== slideSeqRef.current) return
      slideIndexRef.current = previous
      setSlideIndex(previous)
      setError(err?.message ?? 'Could not send the slide change to students.')
    }
  }

  const startClass = async () => {
    const currentDeck = deckRef.current
    if (!currentDeck) {
      setPickerError('Choose a PDF, PowerPoint, Word, Excel, text or image file from your computer first.')
      return
    }
    setBusy('start')
    setError('')
    stopVoice()
    setVoiceError('')
    setInterim('')
    setSentCount(0)
    setVoicePending(0)
    setLatestTranslation(null)
    recentFinalsRef.current = []
    try {
      const form = new FormData()
      form.append('file', new File([currentDeck.file], currentDeck.name, { type: slideMime(currentDeck.kind) }))
      form.append('title', title.trim() || defaultClassTitle())
      form.append('slide_index', String(slideIndexRef.current))
      form.append('total_slides', String(currentDeck.slideCount))
      if (subjectId) form.append('subject_id', subjectId)
      form.append('class_name', className.trim())
      const data = await teacherApi<ClassroomState & { audience_size?: number }>('/classroom/start', {
        method: 'POST',
        body: form,
      })
      if (!mountedRef.current) return
      const active = data.session ?? null
      sessionRef.current = active
      if (active) {
        knownSessionIdRef.current = active.id
        setSession(active)
        setTitle(active.title)
      }
      setViewers(data.viewers ?? 0)
      notify('Live class started — your enrolled students can now follow along.', 'ok')
    } catch (err: any) {
      if (mountedRef.current) setError(err?.message ?? 'Could not start the live class.')
    } finally {
      if (mountedRef.current) setBusy(null)
    }
  }

  const stopClass = async () => {
    setBusy('stop')
    setError('')
    stopVoice()
    setLatestTranslation(null)
    setVoicePending(0)
    try {
      await teacherApi('/classroom/stop', { method: 'POST' })
      if (!mountedRef.current) return
      sessionRef.current = null
      knownSessionIdRef.current = null
      setSession(null)
      setViewers(0)
      notify('Live class ended. Students are back to their own workspace.', 'ok')
    } catch (err: any) {
      if (mountedRef.current) setError(err?.message ?? 'Could not end the live class.')
    } finally {
      if (mountedRef.current) setBusy(null)
    }
  }

  const live = session !== null
  const pageWord = deck && deck.kind !== 'pdf' && deck.kind !== 'pptx' ? 'Page' : 'Slide'
  const canCaptureVoice = speechSupported() && !isEmbeddedBrowser()
  const voiceSourceRtl = isUrduText(voiceSource)
  const voiceTargetRtl = isUrduText(latestTranslation?.target_lang || voiceTarget)

  return (
    <div>
      <PageHeader
        title="Live class"
        subtitle="Open a presentation or document, share it with your class, and enlarge it fullscreen for the projector."
        actions={
          live ? (
            <span className="chip chip-ok">
              <Radio size={11} className="animate-pulse" /> Live now
            </span>
          ) : (
            <span className="chip chip-neutral">
              <WifiOff size={11} /> Not started
            </span>
          )
        }
      />

      <div className="space-y-5">
        {error && (
          <Alert tone="bad" onDismiss={() => setError('')}>
            {error}
          </Alert>
        )}
        {!serverOnline && (
          <Alert tone="warn">
            Cannot reach the EchoCare server right now. Live class controls will resume when the connection is back.
          </Alert>
        )}

        <div className="card relative overflow-hidden p-5">
          <div
            className="orb -right-12 -top-16 h-52 w-52 opacity-35"
            style={{ background: 'radial-gradient(circle, rgba(45,212,191,0.8) 0%, transparent 70%)' }}
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${
                  live ? 'bg-brand-r' : 'bg-primary-soft text-primary-dark'
                }`}
              >
                {live ? <Radio size={19} className="animate-pulse" /> : <MonitorPlay size={19} />}
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary-dark">Live classroom</p>
                <h2 className="mt-0.5 text-base font-extrabold tracking-tight text-ink">
                  {live ? session?.title || 'Live class is running' : 'Prepare your live class'}
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-6 text-muted">
                  Open a PDF, PowerPoint, Word, Excel, text, CSV or image file, preview it here, then press{' '}
                  <strong className="font-semibold text-ink">Start class</strong>. Every enrolled student in the class sees your
                  document and follows your pages automatically. Use{' '}
                  <strong className="font-semibold text-ink">Projector mode</strong> (or press{' '}
                  <kbd className="rounded border border-soft bg-surface2 px-1.5 py-0.5 text-[10px] font-semibold text-ink">F</kbd>)
                  to enlarge it edge-to-edge on a projector.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip chip-neutral">
                <Users size={11} /> {viewers} {viewers === 1 ? 'student' : 'students'} watching
              </span>
              {live && session && (
                <span className="chip chip-primary">
                  <Wifi size={11} /> {pageWord} {Math.min(slideIndex + 1, Math.max(deck?.slideCount ?? 1, 1))}
                  {deck ? ` / ${deck.slideCount}` : ''}
                </span>
              )}
              {live && session?.class_name && <span className="chip chip-neutral">{session.class_name}</span>}
            </div>
          </div>

          <div className="relative mt-5 grid gap-3 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <label className="label" htmlFor="class-title">
                Class title (shown to students)
              </label>
              <input
                id="class-title"
                className="input"
                value={title}
                maxLength={100}
                disabled={live || busy !== null}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Biology — Photosynthesis"
              />
            </div>
            <div>
              <label className="label" htmlFor="class-subject">
                Subject <span className="font-normal normal-case text-muted/70">(optional)</span>
              </label>
              <select
                id="class-subject"
                className="input"
                value={subjectId}
                disabled={live || busy !== null}
                onChange={(event) => setSubjectId(event.target.value)}
              >
                <option value="">No specific subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                    {subject.code ? ` (${subject.code})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="class-name">
                Class / section <span className="font-normal normal-case text-muted/70">(optional)</span>
              </label>
              <input
                id="class-name"
                className="input"
                value={className}
                maxLength={60}
                disabled={live || busy !== null}
                onChange={(event) => setClassName(event.target.value)}
                placeholder="e.g. Grade 10-A — only this class joins"
              />
            </div>
          </div>

          <div className="relative mt-4 flex flex-wrap gap-2">
            {!live && (
              <button type="button" className="btn-soft px-4 py-2.5 text-xs" onClick={pickFile} disabled={preparing || busy !== null}>
                {preparing ? <Spinner size={14} /> : <Upload size={14} />}
                {preparing ? 'Opening document…' : deck ? 'Choose another document' : 'Open document'}
              </button>
            )}
            {live ? (
              <button
                type="button"
                className="btn px-4 py-2.5 text-xs text-white"
                style={{ background: '#e11d48', boxShadow: '0 8px 22px -8px rgba(225,29,72,0.75)' }}
                onClick={stopClass}
                disabled={busy !== null}
              >
                {busy === 'stop' ? <Spinner size={14} /> : <Square size={14} />}
                {busy === 'stop' ? 'Ending…' : 'End class'}
              </button>
            ) : (
              <button
                type="button"
                className="btn px-4 py-2.5 text-xs text-white bg-brand-r shadow-brand"
                onClick={startClass}
                disabled={!deck || busy !== null || preparing || restoring}
              >
                {busy === 'start' ? <Spinner size={14} /> : <Radio size={14} />}
                {busy === 'start' ? 'Starting…' : 'Start class'}
              </button>
            )}
            {deck && live && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary-soft px-3 py-2 text-[11px] font-semibold text-primary-dark">
                <Maximize2 size={13} /> Press F or double-click the slide to project fullscreen
              </span>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept={SLIDE_ACCEPT}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void handleFile(file)
            }}
          />

          {pickerError && (
            <div className="relative mt-3">
              <Alert tone="bad" onDismiss={() => setPickerError('')}>
                {pickerError}
              </Alert>
            </div>
          )}

          {!live && deck && (
            <p className="relative mt-3 flex items-start gap-2 text-[11px] leading-5 text-muted">
              <FileText size={13} className="mt-0.5 shrink-0 text-primary" />
              <span>
                Ready to share: <strong className="font-semibold text-ink">{deck.name}</strong> ({slideKindLabel(deck.kind)},{' '}
                {deck.slideCount} {pageWord.toLowerCase()}
                {deck.slideCount === 1 ? '' : 's'}). Starting uploads this file to the server so your enrolled students can
                follow it.
              </span>
            </p>
          )}
        </div>

        <div className="card relative overflow-hidden p-5">
          <div
            className="orb -right-12 -top-16 h-52 w-52 opacity-35"
            style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.75) 0%, transparent 70%)' }}
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-md transition ${
                  voiceOn
                    ? 'bg-gradient-to-br from-violet-500 via-fuchsia-500 to-primary-400 text-white shadow-fuchsia-500/30'
                    : 'bg-violet-500/12 text-violet-600 dark:text-violet-300'
                }`}
              >
                <AudioLines size={19} className={voiceOn && micState === 'listening' ? 'animate-pulse' : ''} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-600 dark:text-violet-400">
                    Live voice translation
                  </p>
                  {voiceOn && (
                    <span className={`chip ${micState === 'listening' ? 'chip-ok' : 'chip-warn'}`}>
                      {micState === 'listening' ? (
                        <>
                          <Mic size={11} /> Listening
                        </>
                      ) : (
                        <>
                          <Loader2 size={11} className="animate-spin" /> Starting…
                        </>
                      )}
                    </span>
                  )}
                  {!live && <span className="chip chip-neutral">Available once class starts</span>}
                </div>
                <h2 className="mt-0.5 text-base font-extrabold tracking-tight text-ink">
                  Students hear your lecture translated live
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-6 text-muted">
                  Turn this on while the class is live and speak normally into your microphone. Every finished sentence is
                  translated and streamed only to the enrolled students in this class — their browser reads it aloud in a
                  natural human-like female or male voice while you keep teaching.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {live && !voiceOn && (
                <button
                  type="button"
                  className="btn px-4 py-2.5 text-xs text-white shadow-[0_8px_22px_-8px_rgba(124,58,237,0.85)] disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ background: 'linear-gradient(120deg, var(--grad-a), var(--grad-c))' }}
                  onClick={() => void startVoice()}
                  disabled={voiceBusy || !canCaptureVoice}
                >
                  {voiceBusy ? <Loader2 size={14} className="animate-spin" /> : <Mic size={14} />}
                  {voiceBusy ? 'Starting microphone…' : 'Start speaking'}
                </button>
              )}
              {voiceOn && (
                <button type="button" className="btn-soft px-4 py-2.5 text-xs" onClick={stopVoice}>
                  <Square size={13} /> Stop voice
                </button>
              )}
            </div>
          </div>

          <div className="relative mt-4 grid gap-3 lg:grid-cols-3">
            <div>
              <label className="label" htmlFor="voice-source">
                I speak
              </label>
              <select
                id="voice-source"
                className="input"
                value={voiceSource}
                disabled={voiceOn || voiceBusy || !languagesReady}
                onChange={(event) => setVoiceSource(event.target.value)}
              >
                {speechLanguages.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.name} ({language.native})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="voice-target">
                Students hear — translated and read aloud
              </label>
              <select
                id="voice-target"
                className="input"
                value={voiceTarget}
                disabled={voiceOn || voiceBusy || !languagesReady}
                onChange={(event) => setVoiceTarget(event.target.value)}
              >
                {languages.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.name} ({language.native})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="voice-gender">
                Voice style
              </label>
              <select
                id="voice-gender"
                className="input"
                value={voiceGender}
                disabled={!languagesReady}
                onChange={(event) => {
                  const next = normalizeVoiceGender(event.target.value)
                  setVoiceGender(next)
                  storeVoiceGender(next)
                }}
              >
                {VOICE_GENDERS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label} — natural
                  </option>
                ))}
              </select>
            </div>
          </div>

          {live && !canCaptureVoice && (
            <div className="relative mt-3">
              <Alert tone="warn">
                Live voice capture needs Google Chrome or Microsoft Edge opened directly (not inside an in-app browser).
                Students can still follow your slides, and you can enable voice from Chrome or Edge.
              </Alert>
            </div>
          )}

          {voiceError && (
            <div className="relative mt-3">
              <Alert tone="bad" onDismiss={() => setVoiceError('')}>
                {voiceError}
              </Alert>
            </div>
          )}

          {live && (
            <div className="relative mt-4 flex flex-wrap items-center gap-2">
              <span
                className={`chip ${
                  micState === 'listening' ? 'chip-ok' : voiceOn ? 'chip-warn' : 'chip-neutral'
                }`}
              >
                {micState === 'listening' ? <Mic size={11} /> : <MicOff size={11} />}
                {micState === 'listening'
                  ? 'Microphone listening'
                  : voiceOn
                    ? 'Connecting microphone…'
                    : micState === 'denied'
                      ? 'Microphone blocked'
                      : 'Voice translation off'}
              </span>
              {voiceOn && (
                <span className="chip chip-primary">
                  <Volume2 size={11} /> {languageName(voiceSource)}
                  <ArrowRight size={10} /> {languageName(voiceTarget)}
                </span>
              )}
              {voiceOn && voicePending > 0 && (
                <span className="chip chip-warn">
                  <Loader2 size={11} className="animate-spin" />
                  Translating{voicePending > 1 ? ` ${voicePending} sentences` : '…'}
                </span>
              )}
              {sentCount > 0 && (
                <span className="chip chip-ok">
                  <Volume2 size={11} /> {sentCount} {sentCount === 1 ? 'sentence' : 'sentences'} sent to students
                </span>
              )}
            </div>
          )}

          {voiceOn && (
            <div className="relative mt-4 grid gap-3 xl:grid-cols-2">
              <div className="rounded-xl border border-soft bg-surface2/60 px-3.5 py-3">
                <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <span className="live-dot h-1.5 w-1.5 rounded-full bg-violet-500" /> You are saying…
                </p>
                <p
                  dir={interim && voiceSourceRtl ? 'rtl' : undefined}
                  className={`${interim && voiceSourceRtl ? 'urdu text-right' : ''} mt-1 min-h-[1.75rem] text-sm leading-7 ${
                    interim ? 'text-ink' : 'text-muted'
                  }`}
                >
                  {interim || 'Speak clearly — your words appear here as you talk.'}
                </p>
              </div>
              <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-3.5 py-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">
                  <Volume2 size={11} /> Students hear ({languageName(latestTranslation?.target_lang || voiceTarget)})
                </p>
                {latestTranslation ? (
                  <>
                    <p
                      dir={voiceTargetRtl ? 'rtl' : undefined}
                      className={`${voiceTargetRtl ? 'urdu text-right' : ''} mt-1 text-sm font-semibold leading-7 text-ink`}
                    >
                      {latestTranslation.translation}
                    </p>
                    <p
                      dir={voiceSourceRtl ? 'rtl' : undefined}
                      className={`${voiceSourceRtl ? 'urdu text-right' : ''} mt-1 text-[11px] leading-5 text-muted`}
                    >
                      “{latestTranslation.original}”
                    </p>
                  </>
                ) : (
                  <div className="mt-2 space-y-2">
                    <div className="shimmer h-3 w-4/5 rounded" />
                    <div className="shimmer h-3 w-3/5 rounded" />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {initialLoading || restoring ? (
          <div className="card flex min-h-[300px] flex-col items-center justify-center gap-3 p-6 text-center">
            <Loader2 size={22} className="animate-spin text-primary" />
            <p className="text-sm font-semibold text-ink">
              {restoring ? 'Restoring the live document…' : 'Checking live class status…'}
            </p>
          </div>
        ) : deck ? (
          <SlideViewer
            deck={deck}
            slideIndex={slideIndex}
            onSlideChange={(next) => void handleSlideChange(next)}
            onChangeDeck={live ? undefined : pickFile}
            onClose={
              live
                ? undefined
                : () => {
                    openingRef.current += 1
                    applyDeck(null)
                    setSlideIndex(0)
                    setPickerError('')
                  }
            }
            onTextsUpdate={() => {}}
          />
        ) : (
          <div className="card flex flex-col items-center justify-center gap-3 p-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-dark">
              <Presentation size={26} />
            </span>
            <p className="text-sm font-bold text-ink">No presentation or document selected yet</p>
            <p className="max-w-md text-xs leading-6 text-muted">
              Click <strong className="font-semibold text-ink">Open document</strong> to pick a PDF, PowerPoint, Word, Excel,
              CSV, text or image file from your desktop. Preview every page here, then share it with your class or enlarge it
              fullscreen on the projector.
            </p>
            <button type="button" className="btn-primary px-4 py-2.5 text-xs" onClick={pickFile} disabled={preparing}>
              <Upload size={14} /> Open document
            </button>
            {pickerError && (
              <p className="max-w-md text-[11.5px] leading-5 text-bad">
                <CircleAlert size={12} className="mr-1 inline" />
                {pickerError}
              </p>
            )}
          </div>
        )}

        {live && session && (
          <div className="card flex flex-col gap-2 border-ok-border bg-ok-soft/40 p-4 text-[11.5px] leading-5 text-muted sm:flex-row sm:items-center sm:justify-between">
            <span>
              <strong className="font-semibold text-ink">{session.deck_name}</strong> is being shared with your students ·
              started {new Date(session.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Use the
              Previous / Next arrows — every change is sent to students immediately.
            </span>
            <button
              type="button"
              className="btn-ghost shrink-0 self-start px-3 py-1.5 text-[11px] sm:self-auto"
              onClick={() => void fetchState(true)}
            >
              <RefreshCw size={12} /> Refresh viewers
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
