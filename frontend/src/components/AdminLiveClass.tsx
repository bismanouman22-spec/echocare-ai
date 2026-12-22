import {
  CircleAlert,
  FileText,
  Loader2,
  Presentation,
  Radio,
  RefreshCw,
  Square,
  Upload,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { adminApi, adminFetchBlob } from '../lib/adminApi'
import { disposeSlideDeck, loadSlideDeck, validateSlideFile } from '../lib/slides'
import type { LoadedSlideDeck, SlideDeckKind, SlideDeckSource } from '../lib/slides'
import type { ClassroomSession } from '../lib/types'
import { SlideViewer } from './SlideDeckViewer'
import { Alert, Spinner } from './ui'

interface ClassroomState {
  active: boolean
  session: ClassroomSession | null
  viewers: number
}

function defaultClassTitle(): string {
  return `Live class — ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

function deckMime(kind: SlideDeckKind): string {
  return kind === 'pdf'
    ? 'application/pdf'
    : 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
}

export function AdminLiveClass({
  notify,
  refreshKey = 0,
}: {
  notify: (message: string, tone?: 'ok' | 'bad' | 'warn') => void
  refreshKey?: number
}) {
  const [session, setSession] = useState<ClassroomSession | null>(null)
  const [viewers, setViewers] = useState(0)
  const [serverOnline, setServerOnline] = useState(true)
  const [initialLoading, setInitialLoading] = useState(true)
  const [restoring, setRestoring] = useState(false)
  const [deck, setDeck] = useState<LoadedSlideDeck | null>(null)
  const [slideIndex, setSlideIndex] = useState(0)
  const [title, setTitle] = useState(defaultClassTitle)
  const [busy, setBusy] = useState<'start' | 'stop' | 'slide' | null>(null)
  const [error, setError] = useState('')
  const [pickerError, setPickerError] = useState('')
  const [preparing, setPreparing] = useState(false)

  const deckRef = useRef<LoadedSlideDeck | null>(null)
  const sessionRef = useRef<ClassroomSession | null>(null)
  const slideIndexRef = useRef(0)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const mountedRef = useRef(true)
  const openingRef = useRef(0)
  const slideSeqRef = useRef(0)
  const knownSessionIdRef = useRef<number | null>(null)

  slideIndexRef.current = slideIndex

  const applyDeck = useCallback((next: LoadedSlideDeck | null) => {
    const previous = deckRef.current
    deckRef.current = next
    setDeck(next)
    if (previous && previous !== next) disposeSlideDeck(previous)
  }, [])

  const restoreActiveSession = useCallback(
    async (active: ClassroomSession) => {
      const token = ++openingRef.current
      setRestoring(true)
      try {
        const blob = await adminFetchBlob(`/classroom/deck?session_id=${active.id}`)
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
      } catch (err: any) {
        if (!mountedRef.current || token !== openingRef.current) return
        setError(err?.message ?? 'Could not restore the active class presentation. End the class and start again.')
      } finally {
        if (mountedRef.current && token === openingRef.current) setRestoring(false)
      }
    },
    [applyDeck],
  )

  const fetchState = useCallback(
    async (silent: boolean) => {
      try {
        const data = await adminApi<ClassroomState>('/classroom')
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
          // The class was ended elsewhere or from another tab.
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
    [notify, restoreActiveSession],
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      openingRef.current += 1
      const current = deckRef.current
      deckRef.current = null
      if (current) disposeSlideDeck(current)
    }
  }, [])

  useEffect(() => {
    void fetchState(false)
  }, [fetchState, refreshKey])

  useEffect(() => {
    if (!session) return
    const id = window.setInterval(() => void fetchState(true), 4000)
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
        name: file.name.slice(0, 160) || `Presentation.${check.kind}`,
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
      setPickerError(err?.message ?? 'Could not open this presentation. Please try another file.')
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
      await adminApi<ClassroomState>('/classroom/slide', {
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
      setPickerError('Choose a PDF or PowerPoint presentation from your computer first.')
      return
    }
    setBusy('start')
    setError('')
    try {
      const form = new FormData()
      form.append('file', new File([currentDeck.file], currentDeck.name, { type: deckMime(currentDeck.kind) }))
      form.append('title', title.trim() || defaultClassTitle())
      form.append('slide_index', String(slideIndexRef.current))
      form.append('total_slides', String(currentDeck.slideCount))
      const data = await adminApi<ClassroomState>('/classroom/start', { method: 'POST', body: form })
      if (!mountedRef.current) return
      const active = data.session ?? null
      sessionRef.current = active
      if (active) {
        knownSessionIdRef.current = active.id
        setSession(active)
        setTitle(active.title)
      }
      setViewers(data.viewers ?? 0)
      notify('Live class started — students now see your presentation.', 'ok')
    } catch (err: any) {
      if (mountedRef.current) setError(err?.message ?? 'Could not start the live class.')
    } finally {
      if (mountedRef.current) setBusy(null)
    }
  }

  const stopClass = async () => {
    setBusy('stop')
    setError('')
    try {
      await adminApi('/classroom/stop', { method: 'POST' })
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

  return (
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
        <div className="orb -right-12 -top-16 h-52 w-52 opacity-35" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }} aria-hidden="true" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${
                live ? 'bg-brand' : 'bg-surface2 text-primary'
              }`}
            >
              {live ? <Radio size={19} className="animate-pulse" /> : <Presentation size={19} />}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Teacher console</p>
              <h2 className="mt-0.5 text-base font-extrabold tracking-tight text-ink">
                {live ? 'Live class is running' : 'Start a live class'}
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-6 text-muted">
                Open a presentation from your desktop, press <strong className="font-semibold text-ink">Start class</strong>, and
                every student signed in to Live Classroom will be activated automatically. The deck is uploaded to them and your
                slide changes appear on their screens instantly.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`chip ${live ? 'chip-ok' : 'chip-neutral'}`}>
              {live ? (
                <>
                  <Radio size={11} className="animate-pulse" /> Live
                </>
              ) : (
                <>
                  <WifiOff size={11} /> Not started
                </>
              )}
            </span>
            <span className="chip chip-neutral">
              <Users size={11} /> {viewers} {viewers === 1 ? 'student' : 'students'} in classroom
            </span>
            {live && session && (
              <span className="chip chip-primary">
                <Wifi size={11} /> Slide {Math.min(slideIndex + 1, Math.max(deck?.slideCount ?? 1, 1))}
                {deck ? ` / ${deck.slideCount}` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="relative mt-5 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div>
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
          <div className="flex flex-wrap gap-2">
            {!live && (
              <button type="button" className="btn-soft px-4 py-2.5 text-xs" onClick={pickFile} disabled={preparing || busy !== null}>
                {preparing ? <Spinner size={14} /> : <Upload size={14} />}
                {preparing ? 'Opening presentation…' : deck ? 'Choose another presentation' : 'Open presentation'}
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
                className="btn-primary px-4 py-2.5 text-xs"
                onClick={startClass}
                disabled={!deck || busy !== null || preparing || restoring}
              >
                {busy === 'start' ? <Spinner size={14} /> : <Radio size={14} />}
                {busy === 'start' ? 'Starting…' : 'Start class'}
              </button>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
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
              Ready to share: <strong className="font-semibold text-ink">{deck.name}</strong> ({deck.slideCount}{' '}
              {deck.slideCount === 1 ? 'slide' : 'slides'}, {deck.kind.toUpperCase()}). Starting a new class replaces any previous
              session and uploads this file to the server for your students.
            </span>
          </p>
        )}
      </div>

      {initialLoading || restoring ? (
        <div className="card flex min-h-[300px] flex-col items-center justify-center gap-3 p-6 text-center">
          <Loader2 size={22} className="animate-spin text-primary" />
          <p className="text-sm font-semibold text-ink">{restoring ? 'Restoring the live presentation…' : 'Checking live class status…'}</p>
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
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Presentation size={26} />
          </span>
          <p className="text-sm font-bold text-ink">No presentation selected yet</p>
          <p className="max-w-md text-xs leading-6 text-muted">
            Click <strong className="font-semibold text-ink">Open presentation</strong> to pick a PDF or PowerPoint (.pptx) file
            from your desktop. You can preview every slide here before sharing it with the class.
          </p>
          <button type="button" className="btn-primary px-4 py-2.5 text-xs" onClick={pickFile} disabled={preparing}>
            <Upload size={14} /> Open presentation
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
            <strong className="font-semibold text-ink">{session.deck_name}</strong> is being shared with students · started{' '}
            {new Date(session.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Use the
            Previous / Next arrows above — every change is sent to students immediately.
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
  )
}
