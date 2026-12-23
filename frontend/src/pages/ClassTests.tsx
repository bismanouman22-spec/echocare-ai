import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  ListChecks,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Shuffle,
  Trophy,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Alert, ConfirmDialog, Modal, ProgressBar, Skeleton, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { formatDateTime, formatDayTime, subjectColor } from '../lib/teacher'
import type { StudentTest, StudentTestResult, StudentTestSession } from '../lib/types'

type FilterKey = 'all' | 'available' | 'upcoming' | 'completed'

interface AttemptDraft {
  answers?: Record<string, string>
  tabSwitches?: number
  questionIndex?: number
}

const LETTERS = 'ABCDEF'

function draftKey(attemptId: number): string {
  return `echocare.class_test_${attemptId}`
}

function readDraft(attemptId: number): AttemptDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(attemptId))
    return raw ? (JSON.parse(raw) as AttemptDraft) : null
  } catch {
    return null
  }
}

function clearDraft(attemptId: number): void {
  try {
    localStorage.removeItem(draftKey(attemptId))
  } catch {
    /* storage unavailable */
  }
}

function formatCountdown(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}

function availabilityMeta(test: StudentTest): { label: string; chip: string } {
  if (test.in_progress_attempt_id) return { label: 'In progress', chip: 'chip-warn' }
  if (test.availability === 'open') {
    return test.can_attempt ? { label: 'Open now', chip: 'chip-ok' } : { label: 'Attempts used', chip: 'chip-neutral' }
  }
  if (test.availability === 'upcoming') return { label: 'Upcoming', chip: 'chip-warn' }
  if (test.availability === 'expired') return { label: 'Deadline passed', chip: 'chip-neutral' }
  if (test.availability === 'closed') return { label: 'Closed', chip: 'chip-neutral' }
  return { label: test.availability, chip: 'chip-neutral' }
}

function isAvailableNow(test: StudentTest): boolean {
  return test.in_progress_attempt_id !== null || (test.availability === 'open' && test.can_attempt)
}

function answerText(kind: string, options: string[], value: string): string {
  if (!value) return 'Not answered'
  if (kind === 'true_false') return value
  const index = Number(value)
  return Number.isInteger(index) && options[index] !== undefined ? options[index] : value
}

export default function ClassTests() {
  const [tests, setTests] = useState<StudentTest[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<FilterKey>('all')

  const [startTarget, setStartTarget] = useState<StudentTest | null>(null)
  const [accessCode, setAccessCode] = useState('')
  const [startError, setStartError] = useState('')
  const [startingId, setStartingId] = useState<number | null>(null)

  const [attempt, setAttempt] = useState<StudentTestSession | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [questionIndex, setQuestionIndex] = useState(0)
  const [tabSwitches, setTabSwitches] = useState(0)
  const [deadlineClientMs, setDeadlineClientMs] = useState<number | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [confirmSubmit, setConfirmSubmit] = useState(false)

  const [result, setResult] = useState<StudentTestResult | null>(null)
  const [resultLoadingId, setResultLoadingId] = useState<number | null>(null)

  const answersRef = useRef<Record<string, string>>({})
  const tabSwitchesRef = useRef(0)
  const submittingRef = useRef(false)
  const autoSubmitFiredRef = useRef(false)

  const loadTests = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    try {
      const data = await api<{ tests: StudentTest[]; total: number }>('/tests')
      setTests(Array.isArray(data.tests) ? data.tests : [])
      setError('')
    } catch (err: any) {
      setError(err?.message ?? 'Could not load your class tests.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadTests()
  }, [loadTests])

  useEffect(() => {
    answersRef.current = answers
  }, [answers])

  const overlayOpen = Boolean(attempt || result)
  useEffect(() => {
    if (!overlayOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [overlayOpen])

  useEffect(() => {
    if (!attempt) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [attempt])

  useEffect(() => {
    if (!attempt) return
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        tabSwitchesRef.current += 1
        setTabSwitches(tabSwitchesRef.current)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [attempt])

  useEffect(() => {
    if (!attempt || deadlineClientMs === null) return
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [attempt, deadlineClientMs])

  useEffect(() => {
    if (!attempt) return
    try {
      localStorage.setItem(
        draftKey(attempt.attempt.id),
        JSON.stringify({ answers, tabSwitches, questionIndex } satisfies AttemptDraft),
      )
    } catch {
      /* storage unavailable */
    }
  }, [attempt, answers, tabSwitches, questionIndex])

  const remainingSeconds = deadlineClientMs === null ? null : Math.max(0, Math.ceil((deadlineClientMs - nowMs) / 1000))
  const expired = remainingSeconds !== null && remainingSeconds <= 0

  async function submitAttempt(auto: boolean) {
    if (!attempt || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError('')
    try {
      const payload = {
        attempt_id: attempt.attempt.id,
        answers: answersRef.current,
        tab_switches: tabSwitchesRef.current,
        auto_submitted: auto,
      }
      const data = await api<StudentTestResult>(`/tests/${attempt.test.id}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      clearDraft(attempt.attempt.id)
      setConfirmSubmit(false)
      setAttempt(null)
      setResult(data)
      void loadTests(true)
    } catch (err: any) {
      setSubmitError(err?.message ?? 'Could not submit your test. Check your connection and try again.')
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  useEffect(() => {
    if (!attempt || remainingSeconds === null) return
    if (remainingSeconds <= 0 && !autoSubmitFiredRef.current && !submittingRef.current) {
      autoSubmitFiredRef.current = true
      void submitAttempt(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, remainingSeconds])

  const beginAttempt = async (test: StudentTest, code: string, source: 'modal' | 'resume') => {
    setStartingId(test.id)
    setStartError('')
    setError('')
    try {
      const session = await api<StudentTestSession>(`/tests/${test.id}/start`, {
        method: 'POST',
        body: JSON.stringify({ access_code: code }),
      })
      const draft = readDraft(session.attempt.id)
      const merged: Record<string, string> = {
        ...(session.attempt.saved_answers || {}),
        ...(draft?.answers || {}),
      }
      const offset = Date.parse(session.server_now) - Date.now()
      const parsedDeadline = session.attempt.expires_at ? Date.parse(session.attempt.expires_at) - offset : NaN
      const deadline = Number.isFinite(parsedDeadline) ? parsedDeadline : null
      const maxIndex = Math.max(0, session.test.questions.length - 1)
      const startQuestion = Math.min(Math.max(0, draft?.questionIndex ?? 0), maxIndex)
      const startTabSwitches = Math.max(0, draft?.tabSwitches ?? 0)

      answersRef.current = merged
      tabSwitchesRef.current = startTabSwitches
      submittingRef.current = false
      autoSubmitFiredRef.current = false

      setAnswers(merged)
      setTabSwitches(startTabSwitches)
      setQuestionIndex(startQuestion)
      setDeadlineClientMs(deadline)
      setNowMs(Date.now())
      setSubmitError('')
      setConfirmSubmit(false)
      setResult(null)
      setAttempt(session)
      setStartTarget(null)
      setAccessCode('')
    } catch (err: any) {
      const message = err?.message ?? 'Could not start this test.'
      if (source === 'modal') setStartError(message)
      else setError(message)
    } finally {
      setStartingId(null)
    }
  }

  const openStartModal = (test: StudentTest) => {
    setAccessCode('')
    setStartError('')
    setStartTarget(test)
  }

  const openResult = async (testId: number, attemptId: number) => {
    setResultLoadingId(attemptId)
    setError('')
    try {
      const data = await api<StudentTestResult>(`/tests/${testId}/result/${attemptId}`)
      setResult(data)
    } catch (err: any) {
      setError(err?.message ?? 'Could not load this result.')
    } finally {
      setResultLoadingId(null)
    }
  }

  const counts = {
    all: tests.length,
    available: tests.filter(isAvailableNow).length,
    upcoming: tests.filter((test) => test.availability === 'upcoming' && !test.in_progress_attempt_id).length,
    completed: tests.filter((test) => !isAvailableNow(test) && test.availability !== 'upcoming').length,
  }

  const visibleTests = tests.filter((test) => {
    if (filter === 'all') return true
    if (filter === 'available') return isAvailableNow(test)
    if (filter === 'upcoming') return test.availability === 'upcoming' && !test.in_progress_attempt_id
    return !isAvailableNow(test) && test.availability !== 'upcoming'
  })

  const currentQuestion = attempt ? attempt.test.questions[questionIndex] : undefined
  const answeredCount = attempt
    ? attempt.test.questions.filter((question) => Boolean(answers[String(question.id)])).length
    : 0
  const totalQuestions = attempt ? attempt.test.questions.length : 0

  const goToQuestion = (next: number) => {
    if (!attempt) return
    const maxIndex = Math.max(0, attempt.test.questions.length - 1)
    setQuestionIndex(Math.min(Math.max(0, next), maxIndex))
  }

  const selectAnswer = (questionId: number, value: string) => {
    if (submitting) return
    setAnswers((previous) => ({ ...previous, [String(questionId)]: value }))
  }

  const startRemaining = startTarget ? Math.max(0, startTarget.max_attempts - startTarget.attempts_used) : 0

  return (
    <div>
      <PageHeader
        title="Class Tests"
        subtitle="Tests and quizzes published by your teachers. Your answers are graded automatically once you submit."
        actions={
          <button
            type="button"
            className="btn-ghost px-3 py-2 text-xs"
            onClick={() => void loadTests(true)}
            disabled={refreshing}
          >
            {refreshing ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh
          </button>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="bad" onDismiss={() => setError('')}>
            {error}
          </Alert>
        </div>
      )}

      {!loading && tests.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {(
            [
              ['all', 'All', counts.all],
              ['available', 'Available now', counts.available],
              ['upcoming', 'Upcoming', counts.upcoming],
              ['completed', 'Completed', counts.completed],
            ] as [FilterKey, string, number][]
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? 'border-primary bg-primary-soft text-primary-dark'
                  : 'border-soft bg-surface-solid/70 text-muted hover:border-lilac hover:text-ink'
              }`}
            >
              {label} <span className="ml-1 opacity-70">{count}</span>
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((item) => (
            <div key={item} className="card p-5">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="mt-3 h-6 w-2/3" />
              <Skeleton className="mt-3 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-4/5" />
              <Skeleton className="mt-5 h-9 w-36" />
            </div>
          ))}
        </div>
      ) : tests.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="No class tests yet"
            description="When your teacher publishes a test for your class, it will appear here. Ask your teacher to enroll your Gmail address and share your invite link so you can receive live classes and tests."
          />
        </div>
      ) : visibleTests.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="Nothing in this view"
            description="Try another filter to see your other class tests."
            action={
              <button type="button" className="btn-soft px-4 py-2 text-xs" onClick={() => setFilter('all')}>
                Show all tests
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visibleTests.map((test) => {
            const color = subjectColor(test.subject_color)
            const availability = availabilityMeta(test)
            const submitted = test.attempts.filter((item) => item.status === 'submitted')
            const bestAttempt = submitted.length
              ? submitted.reduce((best, current) => (current.percent > best.percent ? current : best), submitted[0])
              : null
            const remainingAttempts = Math.max(0, test.max_attempts - test.attempts_used)
            return (
              <div key={test.id} className="card card-hover relative flex flex-col overflow-hidden p-5">
                <span className={`absolute inset-x-0 top-0 h-1 ${color.bar}`} aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-2">
                  {test.subject_name ? (
                    <span className={`chip py-1 text-[10.5px] ${color.badge}`}>{test.subject_name}</span>
                  ) : (
                    <span className="chip chip-neutral py-1 text-[10.5px]">General</span>
                  )}
                  {test.class_name && <span className="chip chip-neutral py-1 text-[10.5px]">{test.class_name}</span>}
                  <span className={`chip ml-auto py-1 text-[10.5px] ${availability.chip}`}>{availability.label}</span>
                </div>

                <h2 className="mt-3 text-[17px] font-extrabold leading-snug tracking-tight text-ink">{test.title}</h2>
                <p className="mt-1 text-[11.5px] font-medium text-muted">By {test.teacher_name}</p>
                {test.description && <p className="mt-2 text-xs leading-5 text-muted">{test.description}</p>}

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="chip chip-neutral py-1 text-[10.5px]">
                    <ListChecks size={11} /> {test.question_count} question{test.question_count === 1 ? '' : 's'}
                  </span>
                  {(test.questions_per_attempt ?? 0) > 0 && (
                    <span className="chip chip-primary py-1 text-[10.5px]">
                      <Shuffle size={11} /> {test.questions_per_attempt} random
                    </span>
                  )}
                  <span className="chip chip-neutral py-1 text-[10.5px]">{test.total_points} pts</span>
                  <span className="chip chip-neutral py-1 text-[10.5px]">
                    <Clock size={11} /> {test.duration_minutes > 0 ? `${test.duration_minutes} min` : 'No time limit'}
                  </span>
                  <span className="chip chip-neutral py-1 text-[10.5px]">
                    Attempt {Math.min(test.attempts_used + (test.attempts_used < test.max_attempts ? 1 : 0), test.max_attempts)} of{' '}
                    {test.max_attempts}
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-[11px] text-muted">
                  {test.opens_at && (
                    <p className="flex items-center gap-1.5">
                      <CalendarClock size={12} className="shrink-0" /> Opens {formatDayTime(test.opens_at)}
                    </p>
                  )}
                  {test.due_at && (
                    <p className="flex items-center gap-1.5">
                      <CalendarClock size={12} className="shrink-0" /> Due {formatDayTime(test.due_at)}
                    </p>
                  )}
                </div>

                {test.best_percent !== null && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-soft bg-surface2/60 px-3 py-2">
                    <Trophy size={14} className="shrink-0 text-primary" />
                    <span className="text-xs font-semibold text-ink">Best score: {test.best_percent}%</span>
                    <span className="ml-auto text-[10.5px] text-muted">
                      {test.submissions} submission{test.submissions === 1 ? '' : 's'}
                    </span>
                  </div>
                )}

                {!test.can_attempt && !test.in_progress_attempt_id && test.availability_reason && (
                  <p className="mt-3 text-[11.5px] leading-5 text-muted">{test.availability_reason}</p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
                  {test.in_progress_attempt_id ? (
                    <button
                      type="button"
                      className="btn-primary px-4 py-2 text-xs"
                      onClick={() => void beginAttempt(test, '', 'resume')}
                      disabled={startingId !== null}
                    >
                      {startingId === test.id ? <Spinner size={14} /> : <RotateCcw size={14} />} Resume attempt
                    </button>
                  ) : test.availability === 'open' && test.can_attempt ? (
                    <button
                      type="button"
                      className="btn-primary px-4 py-2 text-xs"
                      onClick={() => openStartModal(test)}
                      disabled={startingId !== null}
                    >
                      {startingId === test.id ? <Spinner size={14} /> : <Play size={14} />} Start test
                    </button>
                  ) : null}
                  {bestAttempt && (
                    <button
                      type="button"
                      className="btn-soft px-4 py-2 text-xs"
                      onClick={() => void openResult(test.id, bestAttempt.id)}
                      disabled={resultLoadingId !== null}
                    >
                      {resultLoadingId === bestAttempt.id ? <Spinner size={14} /> : <Eye size={14} />} View result
                    </button>
                  )}
                  {!test.in_progress_attempt_id && test.availability === 'open' && test.can_attempt && remainingAttempts > 0 && (
                    <span className="text-[11px] text-muted">
                      {remainingAttempts} attempt{remainingAttempts === 1 ? '' : 's'} left
                      {test.access_code_required ? ' · access code required' : ''}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Start test dialog */}
      <Modal
        open={Boolean(startTarget)}
        onClose={() => {
          if (startingId === null) {
            setStartTarget(null)
            setStartError('')
          }
        }}
        title={startTarget ? `Start: ${startTarget.title}` : 'Start test'}
        subtitle={
          startTarget
            ? `${startTarget.teacher_name}${startTarget.subject_name ? ` · ${startTarget.subject_name}` : ''}`
            : undefined
        }
        icon={<ClipboardList size={17} />}
        size="md"
        footer={
          startTarget ? (
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setStartTarget(null)
                  setStartError('')
                }}
                disabled={startingId !== null}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void beginAttempt(startTarget, accessCode, 'modal')}
                disabled={startingId !== null || (startTarget.access_code_required && !accessCode.trim())}
              >
                {startingId !== null ? <Spinner size={14} /> : <Play size={14} />} Start test
              </button>
            </div>
          ) : undefined
        }
      >
        {startTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <span className="chip chip-neutral py-1 text-[10.5px]">
                <ListChecks size={11} /> {startTarget.question_count} question{startTarget.question_count === 1 ? '' : 's'}
              </span>
              {(startTarget.questions_per_attempt ?? 0) > 0 && (
                <span className="chip chip-primary py-1 text-[10.5px]">
                  <Shuffle size={11} /> {startTarget.questions_per_attempt} random for you
                </span>
              )}
              <span className="chip chip-neutral py-1 text-[10.5px]">{startTarget.total_points} pts</span>
              <span className="chip chip-neutral py-1 text-[10.5px]">
                <Clock size={11} /> {startTarget.duration_minutes > 0 ? `${startTarget.duration_minutes} minutes` : 'No time limit'}
              </span>
              <span className="chip chip-neutral py-1 text-[10.5px]">
                {startRemaining} attempt{startRemaining === 1 ? '' : 's'} remaining
              </span>
            </div>

            {startTarget.instructions && (
              <div className="rounded-xl border border-soft bg-surface2/60 p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Instructions</p>
                <p className="mt-1.5 whitespace-pre-line text-xs leading-5 text-ink">{startTarget.instructions}</p>
              </div>
            )}

            <ul className="space-y-1.5 text-xs leading-5 text-muted">
              <li>• The timer starts as soon as you press Start and keeps running even if you leave this page.</li>
              <li>• Your test submits automatically when the timer reaches zero.</li>
              <li>• Switching tabs or windows is recorded and shared with your teacher.</li>
            </ul>

            {startTarget.access_code_required && (
              <div>
                <label className="label" htmlFor="test-access-code">
                  Access code
                </label>
                <div className="relative">
                  <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                  <input
                    id="test-access-code"
                    className="input pl-10 uppercase tracking-wider"
                    value={accessCode}
                    onChange={(event) => setAccessCode(event.target.value.toUpperCase())}
                    placeholder="Ask your teacher for the code"
                    autoComplete="off"
                    disabled={startingId !== null}
                  />
                </div>
              </div>
            )}

            {startError && (
              <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{startError}</p>
            )}
          </div>
        )}
      </Modal>

      {/* Test attempt overlay */}
      {attempt && currentQuestion && (
        <div className="fixed inset-0 z-[45] flex flex-col bg-app text-ink">
          <header className="flex items-center gap-3 border-b border-soft bg-surface-solid/95 px-4 py-3 backdrop-blur sm:px-6">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink">{attempt.test.title}</p>
              <p className="truncate text-[11px] text-muted">
                {attempt.test.teacher_name} · Question {questionIndex + 1} of {totalQuestions} · {answeredCount} answered
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {tabSwitches > 0 && (
                <span className="chip chip-warn hidden py-1 text-[10.5px] sm:inline-flex">
                  <ShieldAlert size={11} /> {tabSwitches} tab switch{tabSwitches === 1 ? '' : 'es'}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-extrabold tabular-nums ${
                  remainingSeconds === null
                    ? 'border-soft bg-surface2/60 text-muted'
                    : expired
                      ? 'border-bad-border bg-bad-soft text-bad'
                      : remainingSeconds <= 300
                        ? 'border-warn-border bg-warn-soft text-warn'
                        : 'border-ok-border bg-ok-soft text-ok'
                }`}
              >
                <Clock size={14} />
                {remainingSeconds === null ? 'No limit' : formatCountdown(remainingSeconds)}
              </span>
              <button
                type="button"
                className="btn-primary px-3.5 py-2 text-xs"
                onClick={() => {
                  if (expired) void submitAttempt(true)
                  else setConfirmSubmit(true)
                }}
                disabled={submitting}
              >
                {submitting ? <Spinner size={14} /> : <Send size={14} />} Submit
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-4">
              {submitError && (
                <Alert tone="bad" onDismiss={() => setSubmitError('')}>
                  {submitError}
                </Alert>
              )}
              {expired && !submitting && !submitError && (
                <Alert tone="warn">Time is up — your test is being submitted automatically.</Alert>
              )}
              {attempt.test.instructions && (
                <div className="rounded-xl border border-soft bg-surface-solid/80 p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Instructions</p>
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-5 text-muted">{attempt.test.instructions}</p>
                </div>
              )}

              <ProgressBar value={totalQuestions ? (answeredCount / totalQuestions) * 100 : 0} />

              <div className="card p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip chip-primary py-1 text-[10.5px]">Question {questionIndex + 1}</span>
                  <span className="chip chip-neutral py-1 text-[10.5px]">{currentQuestion.points} pts</span>
                  <span className="chip chip-neutral py-1 text-[10.5px]">
                    {currentQuestion.kind === 'true_false' ? 'True / False' : 'Multiple choice'}
                  </span>
                </div>
                <h2 className="mt-3 text-lg font-bold leading-7 text-ink">{currentQuestion.prompt}</h2>

                <div className="mt-4 space-y-2.5">
                  {currentQuestion.options.map((option, index) => {
                    const value = currentQuestion.kind === 'true_false' ? String(option) : String(index)
                    const selected = answers[String(currentQuestion.id)] === value
                    return (
                      <button
                        key={`${currentQuestion.id}-${index}`}
                        type="button"
                        onClick={() => selectAnswer(currentQuestion.id, value)}
                        disabled={submitting}
                        aria-pressed={selected}
                        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition disabled:cursor-not-allowed ${
                          selected
                            ? 'border-primary bg-primary-soft text-ink shadow-sm'
                            : 'border-soft bg-surface-solid/70 text-ink hover:border-lilac hover:bg-surface2/70'
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                            selected ? 'border-primary bg-primary text-white' : 'border-soft text-muted'
                          }`}
                        >
                          {currentQuestion.kind === 'true_false' ? (selected ? <Check size={15} strokeWidth={3} /> : null) : (LETTERS[index] ?? index + 1)}
                        </span>
                        <span className="min-w-0 flex-1 leading-6">{option}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="mt-5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    className="btn-ghost px-3.5 py-2 text-xs"
                    onClick={() => goToQuestion(questionIndex - 1)}
                    disabled={questionIndex <= 0 || submitting}
                  >
                    <ArrowLeft size={14} /> Previous
                  </button>
                  {questionIndex < totalQuestions - 1 ? (
                    <button
                      type="button"
                      className="btn-soft px-3.5 py-2 text-xs"
                      onClick={() => goToQuestion(questionIndex + 1)}
                      disabled={submitting}
                    >
                      Next <ArrowRight size={14} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-soft px-3.5 py-2 text-xs"
                      onClick={() => (expired ? void submitAttempt(true) : setConfirmSubmit(true))}
                      disabled={submitting}
                    >
                      Review &amp; submit <Send size={14} />
                    </button>
                  )}
                </div>
              </div>

              <div className="card p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Questions</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {attempt.test.questions.map((question, index) => {
                    const answered = Boolean(answers[String(question.id)])
                    const active = index === questionIndex
                    return (
                      <button
                        key={question.id}
                        type="button"
                        onClick={() => goToQuestion(index)}
                        className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border text-xs font-bold transition ${
                          active
                            ? 'border-primary bg-primary text-white'
                            : answered
                              ? 'border-ok-border bg-ok-soft text-ok'
                              : 'border-soft bg-surface-solid/70 text-muted hover:border-lilac hover:text-ink'
                        }`}
                        aria-label={`Go to question ${index + 1}${answered ? ' (answered)' : ''}`}
                      >
                        {index + 1}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-3 text-[11px] text-muted">
                  {answeredCount} of {totalQuestions} answered · green numbers are answered
                </p>
              </div>
            </div>
          </div>

          <ConfirmDialog
            open={confirmSubmit}
            title="Submit this test?"
            message={`You have answered ${answeredCount} of ${totalQuestions} questions. Unanswered questions score zero and you cannot change your answers after submitting.`}
            confirmLabel="Submit test"
            onConfirm={() => {
              setConfirmSubmit(false)
              void submitAttempt(false)
            }}
            onCancel={() => {
              if (!submitting) setConfirmSubmit(false)
            }}
          />
        </div>
      )}

      {/* Result overlay */}
      {result && (
        <div className="fixed inset-0 z-[45] flex flex-col bg-app text-ink">
          <header className="flex items-center gap-3 border-b border-soft bg-surface-solid/95 px-4 py-3 backdrop-blur sm:px-6">
            <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => setResult(null)}>
              <ArrowLeft size={14} /> Back to tests
            </button>
            <div className="min-w-0 flex-1 text-right sm:text-left">
              <p className="truncate text-sm font-bold text-ink">{result.title}</p>
              <p className="text-[11px] text-muted">Submitted {formatDateTime(result.submitted_at)}</p>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="card p-6 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <Trophy size={26} />
                </div>
                <p
                  className={`mt-3 text-4xl font-extrabold tracking-tight ${
                    result.percent >= 80 ? 'text-ok' : result.percent >= 50 ? 'text-primary' : 'text-bad'
                  }`}
                >
                  {result.percent}%
                </p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  You scored {result.score} out of {result.max_score} points
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {result.auto_submitted && <span className="chip chip-warn py-1 text-[10.5px]">Auto-submitted when time ran out</span>}
                  <span className="chip chip-neutral py-1 text-[10.5px]">
                    <ShieldAlert size={11} /> {result.tab_switches} tab switch{result.tab_switches === 1 ? '' : 'es'}
                  </span>
                </div>
                {!result.show_results && (
                  <p className="mt-4 text-xs leading-5 text-muted">
                    Your teacher chose not to show question-by-question answers for this test. Your score above is final.
                  </p>
                )}
              </div>

              {result.review && result.review.length > 0 && (
                <div className="space-y-3">
                  <h3 className="px-1 text-sm font-bold text-ink">Answer review</h3>
                  {result.review.map((item, index) => (
                    <div key={item.question_id} className="card p-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="chip chip-neutral py-1 text-[10.5px]">Question {index + 1}</span>
                        <span
                          className={`chip py-1 text-[10.5px] ${item.is_correct ? 'chip-ok' : 'chip-bad'}`}
                        >
                          {item.is_correct ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                          {item.is_correct ? 'Correct' : 'Incorrect'}
                        </span>
                        <span className="ml-auto text-[11px] font-semibold text-muted">
                          {item.earned} / {item.points} pts
                        </span>
                      </div>
                      <p className="mt-2.5 text-sm font-bold leading-6 text-ink">{item.prompt}</p>
                      <div className="mt-3 space-y-1.5">
                        {item.options.map((option, optionIndex) => {
                          const value = item.kind === 'true_false' ? String(option) : String(optionIndex)
                          const isCorrectOption = value === item.correct_answer
                          const isGiven = value === item.given
                          return (
                            <div
                              key={`${item.question_id}-${optionIndex}`}
                              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs leading-5 ${
                                isCorrectOption
                                  ? 'border-ok-border bg-ok-soft text-ok'
                                  : isGiven
                                    ? 'border-bad-border bg-bad-soft text-bad'
                                    : 'border-soft bg-surface2/50 text-muted'
                              }`}
                            >
                              <span className="font-semibold">
                                {item.kind === 'true_false' ? '' : `${LETTERS[optionIndex] ?? optionIndex + 1}.`}
                              </span>
                              <span className="min-w-0 flex-1">{option}</span>
                              {isCorrectOption && <span className="shrink-0 text-[10px] font-bold uppercase">Correct</span>}
                              {isGiven && !isCorrectOption && <span className="shrink-0 text-[10px] font-bold uppercase">Your answer</span>}
                            </div>
                          )
                        })}
                      </div>
                      <p className="mt-3 text-xs leading-5 text-muted">
                        Your answer:{' '}
                        <span className="font-semibold text-ink">{answerText(item.kind, item.options, item.given)}</span>
                        {!item.is_correct && (
                          <>
                            {' '}
                            · Correct answer:{' '}
                            <span className="font-semibold text-ok">{answerText(item.kind, item.options, item.correct_answer)}</span>
                          </>
                        )}
                      </p>
                      {item.explanation && (
                        <p className="mt-2 rounded-xl border border-soft bg-surface2/60 px-3.5 py-2.5 text-xs leading-5 text-muted">
                          <span className="font-semibold text-ink">Explanation: </span>
                          {item.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-center pb-4">
                <button type="button" className="btn-soft px-5 py-2.5 text-xs" onClick={() => setResult(null)}>
                  <ArrowLeft size={14} /> Back to class tests
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
