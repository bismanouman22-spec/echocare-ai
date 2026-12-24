import {
  ArrowUpRight,
  BookA,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  GraduationCap,
  Layers,
  Lightbulb,
  ListChecks,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/PageHeader'
import { Alert, ProgressBar, Skeleton, Spinner, Toast } from '../components/ui'
import { usePageAssistantContext } from '../context/AssistantContext'
import { api } from '../lib/api'
import { formatShortDate } from '../lib/format'
import type { Flashcard, LectureSummary, McqQuestion, RevisionPack, VocabularyItem } from '../lib/types'

type TabKey = 'mcqs' | 'flashcards' | 'summary' | 'vocabulary' | 'revision'

const TABS: { key: TabKey; label: string; icon: typeof ListChecks }[] = [
  { key: 'mcqs', label: 'MCQs', icon: ListChecks },
  { key: 'flashcards', label: 'Flashcards', icon: Layers },
  { key: 'summary', label: 'Summarizer', icon: FileText },
  { key: 'vocabulary', label: 'Vocabulary', icon: BookA },
  { key: 'revision', label: 'Revision', icon: RefreshCw },
]

const OPTION_LETTERS = ['A', 'B', 'C', 'D']

export default function Tools() {
  const [searchParams] = useSearchParams()
  const [lectures, setLectures] = useState<LectureSummary[]>([])
  const [lecturesLoading, setLecturesLoading] = useState(true)
  const [lecturesError, setLecturesError] = useState('')
  const [lectureId, setLectureId] = useState<number | null>(null)
  const [tab, setTab] = useState<TabKey>(() => {
    const requested = searchParams.get('tab')
    return TABS.some((item) => item.key === requested) ? (requested as TabKey) : 'mcqs'
  })
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)
  const [copiedKey, setCopiedKey] = useState('')

  useEffect(() => {
    const requested = searchParams.get('tab')
    if (TABS.some((item) => item.key === requested)) setTab(requested as TabKey)
  }, [searchParams])

  const showToast = useCallback((message: string, tone: 'ok' | 'bad' | 'warn' = 'ok') => {
    setToast({ message, tone })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    api<LectureSummary[]>('/lectures')
      .then((data) => {
        const usable = data.filter((lecture) => lecture.segment_count > 0)
        setLectures(usable)
        const requested = Number(searchParams.get('lecture'))
        if (Number.isFinite(requested) && requested > 0 && usable.some((lecture) => lecture.id === requested)) {
          setLectureId(requested)
        } else if (usable.length > 0) {
          setLectureId((previous) => previous ?? usable[0].id)
        }
      })
      .catch((err: any) => setLecturesError(err?.message ?? 'Could not load your lectures.'))
      .finally(() => setLecturesLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const lecture = useMemo(() => lectures.find((item) => item.id === lectureId) ?? null, [lectures, lectureId])

  const assistantContext = useMemo(() => {
    if (!lecture) return null
    const tabLabel = TABS.find((item) => item.key === tab)?.label ?? tab
    const parts = [`Study Tools — ${tabLabel} view for this lecture.`]
    if (lecture.subject) parts.push(`Subject: ${lecture.subject}`)
    if (lecture.summary?.trim()) parts.push(`Lecture summary:\n${lecture.summary.trim()}`)
    return { title: lecture.title, summary: parts.join('\n\n').slice(0, 3000) }
  }, [lecture, tab])

  usePageAssistantContext(assistantContext)

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((current) => (current === key ? '' : current)), 1800)
    } catch {
      showToast('Could not copy — your browser blocked clipboard access.', 'warn')
    }
  }

  return (
    <div>
      <PageHeader
        title="AI Study Tools"
        subtitle="Turn any lecture transcript into MCQs, flashcards, summaries, vocabulary and a revision pack."
      />

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      {/* Lecture picker */}
      <div className="card mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-lg">
              <GraduationCap size={18} />
            </div>
            <div>
              <p className="text-sm font-bold text-ink">Choose a lecture</p>
              <p className="text-xs text-muted">All tools use the real transcript of the selected lecture.</p>
            </div>
          </div>
          <div className="w-full lg:max-w-md">
            {lecturesLoading ? (
              <Skeleton className="h-11 w-full rounded-xl" />
            ) : lectures.length === 0 ? (
              <p className="rounded-xl bg-surface2 px-3.5 py-2.5 text-xs text-muted">
                No lectures with transcripts yet.{' '}
                <Link to="/live" className="font-semibold text-primary hover:text-primary-dark">
                  Start a live lecture
                </Link>{' '}
                or{' '}
                <Link to="/library?upload=1" className="font-semibold text-primary hover:text-primary-dark">
                  upload a recording
                </Link>
                .
              </p>
            ) : (
              <select
                className="input"
                value={lectureId ?? ''}
                onChange={(event) => setLectureId(Number(event.target.value) || null)}
                aria-label="Select lecture"
              >
                {lectures.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {item.segment_count} sentences{item.subject ? ` · ${item.subject}` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        {lecture && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-soft pt-3 text-[11px] text-muted">
            <span className="chip chip-primary">{lecture.kind === 'recorded' ? 'Recorded' : 'Live'} lecture</span>
            {lecture.subject && <span className="chip chip-neutral">{lecture.subject}</span>}
            <span>{lecture.segment_count} sentences</span>
            <span>·</span>
            <span>{formatShortDate(lecture.created_at)}</span>
            <Link to={`/library?lecture=${lecture.id}`} className="ml-auto inline-flex items-center gap-1 font-semibold text-primary hover:text-primary-dark">
              Open in library <ArrowUpRight size={12} />
            </Link>
          </div>
        )}
      </div>

      {lecturesError && (
        <Alert tone="bad" className="mb-5">
          {lecturesError}
        </Alert>
      )}

      {/* Tabs */}
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-soft bg-surface2/70 p-1.5">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-[13px] ${
              tab === item.key
                ? 'bg-surface-solid text-ink shadow-sm ring-1 ring-soft'
                : 'text-muted hover:text-ink'
            }`}
          >
            <item.icon size={14} className={tab === item.key ? 'text-primary' : ''} /> {item.label}
          </button>
        ))}
      </div>

      {!lecture ? (
        <div className="card">
          <EmptyState
            icon={GraduationCap}
            title="No lecture selected"
            description="Study tools work from saved lecture transcripts. Capture a live lecture or upload a recording to get started."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/live" className="btn-primary">
                  Start live lecture
                </Link>
                <Link to="/library?upload=1" className="btn-ghost">
                  Upload recording
                </Link>
              </div>
            }
          />
        </div>
      ) : tab === 'mcqs' ? (
        <McqTool key={`mcq-${lecture.id}`} lectureId={lecture.id} showToast={showToast} />
      ) : tab === 'flashcards' ? (
        <FlashcardTool key={`cards-${lecture.id}`} lectureId={lecture.id} showToast={showToast} />
      ) : tab === 'summary' ? (
        <SummaryTool key={`summary-${lecture.id}`} lectureId={lecture.id} copied={copiedKey === 'summary'} onCopy={(text) => copyText(text, 'summary')} />
      ) : tab === 'vocabulary' ? (
        <VocabularyTool showToast={showToast} copiedKey={copiedKey} onCopy={copyText} />
      ) : (
        <RevisionTool key={`revision-${lecture.id}`} lectureId={lecture.id} copied={copiedKey === 'revision'} onCopy={(text) => copyText(text, 'revision')} />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ MCQs */

function McqTool({
  lectureId,
  showToast,
}: {
  lectureId: number
  showToast: (message: string, tone?: 'ok' | 'bad' | 'warn') => void
}) {
  const [count, setCount] = useState(5)
  const [questions, setQuestions] = useState<McqQuestion[] | null>(null)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const generate = async () => {
    setLoading(true)
    setError('')
    setAnswers({})
    try {
      const data = await api<{ questions: McqQuestion[] }>(`/lectures/${lectureId}/mcqs`, {
        method: 'POST',
        body: JSON.stringify({ count }),
      })
      const valid = (data.questions ?? []).filter(
        (question) => Array.isArray(question.options) && question.options.length >= 2 && typeof question.answer === 'number',
      )
      if (valid.length === 0) {
        setError('Echo AI could not create questions from this lecture. Please try again.')
        setQuestions(null)
      } else {
        setQuestions(valid)
        showToast(`${valid.length} MCQs generated from the lecture`)
      }
    } catch (err: any) {
      setError(err?.message ?? 'Could not generate MCQs.')
      setQuestions(null)
    } finally {
      setLoading(false)
    }
  }

  const answeredCount = Object.keys(answers).length
  const correctCount = questions
    ? questions.reduce((total, question, index) => total + (answers[index] === question.answer ? 1 : 0), 0)
    : 0

  return (
    <div className="space-y-5">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-sm font-bold text-ink">Multiple choice quiz</h2>
          <p className="mt-0.5 text-xs text-muted">Four options per question, with the correct answer and an explanation.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="mcq-count" className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Questions
          </label>
          <select
            id="mcq-count"
            className="input w-20 py-2 text-xs"
            value={count}
            onChange={(event) => setCount(Number(event.target.value))}
            disabled={loading}
          >
            {[3, 5, 8, 10].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <button type="button" className="btn-primary" onClick={generate} disabled={loading}>
            {loading ? <Spinner size={14} /> : questions ? <RefreshCw size={14} /> : <Sparkles size={14} />}
            {loading ? 'Generating…' : questions ? 'Regenerate' : 'Generate MCQs'}
          </button>
        </div>
      </div>

      {error && <Alert tone="bad">{error}</Alert>}

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="card p-5">
              <Skeleton className="h-4 w-3/4" />
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, optionIndex) => (
                  <Skeleton key={optionIndex} className="h-11 rounded-xl" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : !questions ? (
        <div className="card">
          <EmptyState
            icon={ListChecks}
            title="Test your understanding"
            description="Generate exam-style multiple choice questions from this lecture's transcript. Every question includes the correct answer and an explanation."
            action={
              <button type="button" className="btn-primary" onClick={generate}>
                <Sparkles size={15} /> Generate MCQs
              </button>
            }
            compact
          />
        </div>
      ) : (
        <>
          <div className="card flex flex-wrap items-center gap-4 p-4 sm:p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-white shadow-lg">
              <ListChecks size={19} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs font-semibold text-ink">
                <span>
                  Score: {correctCount} / {questions.length}
                </span>
                <span className="text-muted">
                  {answeredCount} of {questions.length} answered
                </span>
              </div>
              <ProgressBar className="mt-2" value={(answeredCount / questions.length) * 100} tone="primary" />
            </div>
            {answeredCount === questions.length && (
              <span className={`chip ${correctCount / questions.length >= 0.6 ? 'chip-ok' : 'chip-warn'}`}>
                {correctCount / questions.length >= 0.8 ? 'Excellent!' : correctCount / questions.length >= 0.6 ? 'Good job' : 'Keep reviewing'}
              </span>
            )}
          </div>

          <ol className="space-y-4">
            {questions.map((question, questionIndex) => {
              const selected = answers[questionIndex]
              const answered = selected !== undefined
              return (
                <li key={questionIndex} className="card p-5">
                  <div className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-dark">
                      {questionIndex + 1}
                    </span>
                    <p className="pt-0.5 text-sm font-semibold leading-6 text-ink">{question.question}</p>
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, optionIndex) => {
                      const isCorrect = optionIndex === question.answer
                      const isSelected = selected === optionIndex
                      let style = 'border-soft bg-surface2/50 text-ink hover:border-lilac hover:bg-lavender'
                      if (answered) {
                        if (isCorrect) style = 'border-ok-border bg-ok-soft text-ok'
                        else if (isSelected) style = 'border-bad-border bg-bad-soft text-bad'
                        else style = 'border-soft bg-surface2/30 text-muted opacity-70'
                      }
                      return (
                        <button
                          key={optionIndex}
                          type="button"
                          disabled={answered}
                          onClick={() => setAnswers((previous) => ({ ...previous, [questionIndex]: optionIndex }))}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[13px] font-medium leading-5 transition disabled:cursor-default ${style}`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
                              answered && isCorrect
                                ? 'bg-ok text-white'
                                : answered && isSelected
                                  ? 'bg-bad text-white'
                                  : 'bg-surface-solid text-muted'
                            }`}
                          >
                            {answered && isCorrect ? (
                              <Check size={11} />
                            ) : answered && isSelected ? (
                              <XCircle size={11} />
                            ) : (
                              OPTION_LETTERS[optionIndex] ?? optionIndex + 1
                            )}
                          </span>
                          <span className="break-words">{option}</span>
                        </button>
                      )
                    })}
                  </div>
                  {answered && (
                    <div
                      className={`mt-3 animate-fade-up rounded-xl border px-3.5 py-3 ${
                        selected === question.answer ? 'border-ok-border bg-ok-soft/60' : 'border-bad-border bg-bad-soft/50'
                      }`}
                    >
                      <p className={`flex items-center gap-1.5 text-xs font-bold ${selected === question.answer ? 'text-ok' : 'text-bad'}`}>
                        {selected === question.answer ? (
                          <>
                            <CheckCircle2 size={13} /> Correct!
                          </>
                        ) : (
                          <>
                            <XCircle size={13} /> Not quite — the correct answer is {OPTION_LETTERS[question.answer] ?? question.answer + 1}.
                          </>
                        )}
                      </p>
                      {question.explanation && (
                        <p className="mt-1.5 flex items-start gap-2 text-xs leading-5 text-ink/80">
                          <Lightbulb size={13} className="mt-0.5 shrink-0 text-primary" />
                          <span>{question.explanation}</span>
                        </p>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>

          {answeredCount > 0 && answeredCount < questions.length && (
            <div className="flex justify-end">
              <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => setAnswers({})}>
                <RotateCcw size={13} /> Reset answers
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/* -------------------------------------------------------------- Flashcards */

function FlashcardTool({
  lectureId,
  showToast,
}: {
  lectureId: number
  showToast: (message: string, tone?: 'ok' | 'bad' | 'warn') => void
}) {
  const [cards, setCards] = useState<Flashcard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [generating, setGenerating] = useState(false)
  const [count, setCount] = useState(8)
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [busyCard, setBusyCard] = useState<number | null>(null)

  const loadCards = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api<{ cards: Flashcard[] }>(`/lectures/${lectureId}/flashcards`)
      setCards(data.cards ?? [])
      setIndex(0)
      setFlipped(false)
    } catch (err: any) {
      setError(err?.message ?? 'Could not load flashcards.')
    } finally {
      setLoading(false)
    }
  }, [lectureId])

  useEffect(() => {
    loadCards()
  }, [loadCards])

  const generate = async () => {
    setGenerating(true)
    setError('')
    try {
      const data = await api<{ cards: Flashcard[] }>(`/lectures/${lectureId}/flashcards`, {
        method: 'POST',
        body: JSON.stringify({ count }),
      })
      setCards(data.cards ?? [])
      setIndex(0)
      setFlipped(false)
      showToast(`${(data.cards ?? []).length} flashcards generated`)
    } catch (err: any) {
      setError(err?.message ?? 'Could not generate flashcards.')
    } finally {
      setGenerating(false)
    }
  }

  const toggleLearned = async (card: Flashcard) => {
    setBusyCard(card.id)
    try {
      const updated = await api<Flashcard>(`/flashcards/${card.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ learned: !card.learned }),
      })
      setCards((previous) => previous.map((item) => (item.id === card.id ? updated : item)))
    } catch (err: any) {
      showToast(err?.message ?? 'Could not update this flashcard.', 'bad')
    } finally {
      setBusyCard(null)
    }
  }

  const removeCard = async (card: Flashcard) => {
    setBusyCard(card.id)
    try {
      await api(`/flashcards/${card.id}`, { method: 'DELETE' })
      setCards((previous) => {
        const next = previous.filter((item) => item.id !== card.id)
        setIndex((current) => Math.max(0, Math.min(current, next.length - 1)))
        return next
      })
      setFlipped(false)
      showToast('Flashcard removed')
    } catch (err: any) {
      showToast(err?.message ?? 'Could not delete this flashcard.', 'bad')
    } finally {
      setBusyCard(null)
    }
  }

  const go = (delta: number) => {
    if (cards.length === 0) return
    setFlipped(false)
    setIndex((current) => (current + delta + cards.length) % cards.length)
  }

  const card = cards[index] ?? null
  const learnedCount = cards.filter((item) => item.learned).length
  const learnedPercent = cards.length > 0 ? Math.round((learnedCount / cards.length) * 100) : 0

  return (
    <div className="space-y-5">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-sm font-bold text-ink">Flashcards</h2>
          <p className="mt-0.5 text-xs text-muted">Click a card to flip it, then mark it as learned once you know it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="flashcard-count" className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Cards
          </label>
          <select
            id="flashcard-count"
            className="input w-20 py-2 text-xs"
            value={count}
            onChange={(event) => setCount(Number(event.target.value))}
            disabled={generating}
          >
            {[4, 6, 8, 10, 12].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <button type="button" className="btn-primary" onClick={generate} disabled={generating}>
            {generating ? <Spinner size={14} /> : cards.length > 0 ? <RefreshCw size={14} /> : <Sparkles size={14} />}
            {generating ? 'Generating…' : cards.length > 0 ? 'Regenerate' : 'Generate flashcards'}
          </button>
        </div>
      </div>

      {error && <Alert tone="bad">{error}</Alert>}

      {loading ? (
        <div className="card p-5">
          <Skeleton className="mx-auto h-64 w-full max-w-xl rounded-2xl" />
          <Skeleton className="mx-auto mt-4 h-4 w-40" />
        </div>
      ) : cards.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Layers}
            title="No flashcards yet"
            description="Generate a deck of question-and-answer flashcards from this lecture. Flip each card to reveal the answer and mark the ones you have learned."
            action={
              <button type="button" className="btn-primary" onClick={generate} disabled={generating}>
                {generating ? <Spinner size={15} /> : <Sparkles size={15} />}
                {generating ? 'Generating…' : 'Generate flashcards'}
              </button>
            }
            compact
          />
        </div>
      ) : (
        <>
          <div className="card p-4 sm:p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ink">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-ok" /> {learnedCount} of {cards.length} learned
              </span>
              <span className="text-muted">{learnedPercent}%</span>
            </div>
            <ProgressBar value={learnedPercent} tone="ok" />
          </div>

          {card && (
            <div className="mx-auto w-full max-w-2xl">
              <div className="flip-scene h-72 sm:h-80">
                <div
                  className={`flip-card ${flipped ? 'flipped' : ''}`}
                  onClick={() => setFlipped((value) => !value)}
                  role="button"
                  tabIndex={0}
                  aria-label="Flip flashcard"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setFlipped((value) => !value)
                    }
                  }}
                >
                  <div className="flip-face border border-soft bg-surface-solid p-6 shadow-[var(--card-shadow)] sm:p-8">
                    <div className="flex items-center justify-between">
                      <span className="chip chip-primary">
                        <Sparkles size={11} /> Question
                      </span>
                      <span className="text-[11px] font-semibold text-muted">
                        Card {index + 1} / {cards.length}
                      </span>
                    </div>
                    <div className="flex flex-1 items-center justify-center py-4 text-center">
                      <p className="text-lg font-bold leading-8 text-ink sm:text-xl">{card.question}</p>
                    </div>
                    <p className="text-center text-[11px] font-medium text-muted">Click the card to reveal the answer</p>
                  </div>
                  <div className="flip-face flip-back hero-panel shadow-brand-lg border border-white/15 p-6 text-white sm:p-8">
                    <div className="flex items-center justify-between">
                      <span className="hero-accent chip border border-white/15 bg-white/10">
                        <Lightbulb size={11} /> Answer
                      </span>
                      {card.learned ? (
                        <span className="chip border border-ok-border bg-ok-soft text-ok">
                          <CheckCircle2 size={11} /> Learned
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-1 items-center justify-center overflow-y-auto py-4 text-center">
                      <p className="whitespace-pre-wrap text-base font-medium leading-8 text-[#f1eaff] sm:text-lg">{card.answer}</p>
                    </div>
                    <p className="hero-accent text-center text-[11px] font-medium opacity-70">Click to flip back</p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => go(-1)}>
                  <ChevronLeft size={15} /> Previous
                </button>
                <button
                  type="button"
                  className={card.learned ? 'btn-success px-4 py-2 text-xs' : 'btn-soft px-4 py-2 text-xs'}
                  onClick={() => toggleLearned(card)}
                  disabled={busyCard === card.id}
                >
                  {busyCard === card.id ? <Spinner size={13} /> : card.learned ? <CheckCircle2 size={14} /> : <Check size={14} />}
                  {card.learned ? 'Learned' : 'Mark as learned'}
                </button>
                <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => go(1)}>
                  Next <ChevronRight size={15} />
                </button>
                <button
                  type="button"
                  className="btn-icon h-9 w-9 text-bad hover:border-bad-border"
                  onClick={() => removeCard(card)}
                  disabled={busyCard === card.id}
                  aria-label="Delete this flashcard"
                  title="Delete this flashcard"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="mt-5 flex flex-wrap justify-center gap-1.5">
                {cards.map((item, cardIndex) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setFlipped(false)
                      setIndex(cardIndex)
                    }}
                    aria-label={`Go to flashcard ${cardIndex + 1}`}
                    className={`h-2.5 rounded-full transition-all ${
                      cardIndex === index
                        ? 'w-7 bg-primary'
                        : item.learned
                          ? 'w-2.5 bg-ok'
                          : 'w-2.5 bg-soft hover:bg-lilac'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/* --------------------------------------------------------------- Summarizer */

function SummaryTool({
  lectureId,
  copied,
  onCopy,
}: {
  lectureId: number
  copied: boolean
  onCopy: (text: string) => void
}) {
  const [mode, setMode] = useState<'short' | 'detailed'>('short')
  const [summary, setSummary] = useState('')
  const [generatedMode, setGeneratedMode] = useState<'short' | 'detailed' | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const generate = async (nextMode: 'short' | 'detailed' = mode) => {
    setLoading(true)
    setError('')
    try {
      const data = await api<{ mode: 'short' | 'detailed'; summary: string }>(`/lectures/${lectureId}/summary`, {
        method: 'POST',
        body: JSON.stringify({ mode: nextMode }),
      })
      setSummary(data.summary)
      setGeneratedMode(data.mode ?? nextMode)
    } catch (err: any) {
      setError(err?.message ?? 'Could not summarize this lecture.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-sm font-bold text-ink">Lecture summarizer</h2>
          <p className="mt-0.5 text-xs text-muted">Get a quick recap or a detailed, structured summary of the transcript.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-surface2 p-1">
            {(['short', 'detailed'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setMode(item)}
                disabled={loading}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  mode === item ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary" onClick={() => generate(mode)} disabled={loading}>
            {loading ? <Spinner size={14} /> : summary ? <RefreshCw size={14} /> : <Sparkles size={14} />}
            {loading ? 'Summarizing…' : summary ? 'Regenerate' : 'Summarize'}
          </button>
        </div>
      </div>

      {error && <Alert tone="bad">{error}</Alert>}

      {loading ? (
        <div className="card space-y-3 p-5">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-4/5" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ) : !summary ? (
        <div className="card">
          <EmptyState
            icon={FileText}
            title="Summarize this lecture"
            description="Choose a short recap or a detailed breakdown, then let Echo AI condense the transcript into clear study material."
            action={
              <button type="button" className="btn-primary" onClick={() => generate(mode)}>
                <Sparkles size={15} /> Summarize lecture
              </button>
            }
            compact
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <FileText size={15} />
              </span>
              <div>
                <p className="text-[13px] font-bold text-ink">{generatedMode === 'detailed' ? 'Detailed summary' : 'Short summary'}</p>
                <p className="text-[10.5px] text-muted">Generated from the lecture transcript</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {generatedMode !== mode && (
                <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => generate(mode)} disabled={loading}>
                  Switch to {mode}
                </button>
              )}
              <button type="button" className="btn-soft px-3 py-1.5 text-xs" onClick={() => onCopy(summary)}>
                {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
          <div className="p-5 sm:p-6">
            <Markdown content={summary} />
          </div>
        </div>
      )}
    </div>
  )
}

/* --------------------------------------------------------------- Vocabulary */

function VocabularyTool({
  showToast,
  copiedKey,
  onCopy,
}: {
  showToast: (message: string, tone?: 'ok' | 'bad' | 'warn') => void
  copiedKey: string
  onCopy: (text: string, key: string) => void
}) {
  const [items, setItems] = useState<VocabularyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [word, setWord] = useState('')
  const [context, setContext] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [query, setQuery] = useState('')
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    api<VocabularyItem[]>('/vocabulary')
      .then((data) => setItems(data))
      .catch((err: any) => setError(err?.message ?? 'Could not load your vocabulary.'))
      .finally(() => setLoading(false))
  }, [])

  const addWord = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = word.trim()
    if (!trimmed) {
      setAddError('Enter a word or phrase to look up.')
      return
    }
    setAdding(true)
    setAddError('')
    try {
      const item = await api<VocabularyItem>('/vocabulary', {
        method: 'POST',
        body: JSON.stringify({ word: trimmed, context: context.trim() }),
      })
      setItems((previous) => [
        item,
        ...previous.filter((existing) => existing.id !== item.id && existing.word.toLowerCase() !== item.word.toLowerCase()),
      ])
      setWord('')
      setContext('')
      showToast(`"${item.word}" saved to your vocabulary`)
    } catch (err: any) {
      setAddError(err?.message ?? 'Could not look up this word.')
    } finally {
      setAdding(false)
    }
  }

  const removeItem = async (id: number) => {
    setDeletingId(id)
    try {
      await api(`/vocabulary/${id}`, { method: 'DELETE' })
      setItems((previous) => previous.filter((item) => item.id !== id))
    } catch (err: any) {
      showToast(err?.message ?? 'Could not remove this word.', 'bad')
    } finally {
      setDeletingId(null)
    }
  }

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return items
    return items.filter((item) =>
      [item.word, item.meaning, item.translation, item.example].some((field) => (field ?? '').toLowerCase().includes(needle)),
    )
  }, [items, query])

  return (
    <div className="space-y-5">
      <form onSubmit={addWord} className="card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0d9488] to-[#2563eb] text-white shadow-lg">
            <BookA size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-ink">Vocabulary builder</h2>
            <p className="mt-0.5 text-xs text-muted">
              Type any word or phrase from your lecture — Echo AI gives the meaning, Urdu translation and an example sentence.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                className="input"
                placeholder="Word or phrase, e.g. precipitation"
                value={word}
                onChange={(event) => setWord(event.target.value)}
                disabled={adding}
                aria-label="Word or phrase"
              />
              <input
                className="input"
                placeholder="Context sentence (optional)"
                value={context}
                onChange={(event) => setContext(event.target.value)}
                disabled={adding}
                aria-label="Context sentence"
              />
              <button type="submit" className="btn-primary" disabled={adding || !word.trim()}>
                {adding ? <Spinner size={14} /> : <Plus size={15} />}
                {adding ? 'Looking up…' : 'Add word'}
              </button>
            </div>
            {addError && (
              <div className="mt-3">
                <Alert tone="bad" onDismiss={() => setAddError('')}>
                  {addError}
                </Alert>
              </div>
            )}
          </div>
        </div>
      </form>

      {error && <Alert tone="bad">{error}</Alert>}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-sm font-bold text-ink">
          Saved words <span className="ml-1 text-xs font-semibold text-muted">({items.length})</span>
        </h3>
        {items.length > 0 && (
          <div className="relative w-full sm:max-w-xs">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted/70" />
            <input
              className="input py-2 pl-9 text-xs"
              placeholder="Filter saved words…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Filter vocabulary"
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={BookA}
            title="Your vocabulary list is empty"
            description="Add a word above to get its meaning, Urdu translation and an example sentence. Saved words stay in your account."
            compact
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-5 py-10 text-center text-xs text-muted">No saved words match &ldquo;{query}&rdquo;.</div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {filtered.map((item) => {
            const copyKey = `vocab-${item.id}`
            return (
              <li key={item.id} className="card card-hover flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-base font-extrabold tracking-tight text-ink">{item.word}</h4>
                    {item.translation && <span className="urdu text-lg font-bold text-primary">{item.translation}</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      className="btn-icon h-8 w-8"
                      onClick={() => onCopy(`${item.word} — ${item.meaning}${item.translation ? ` (${item.translation})` : ''}`, copyKey)}
                      aria-label={`Copy entry for ${item.word}`}
                      title="Copy"
                    >
                      {copiedKey === copyKey ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                    <button
                      type="button"
                      className="btn-icon h-8 w-8 text-bad hover:border-bad-border"
                      onClick={() => removeItem(item.id)}
                      disabled={deletingId === item.id}
                      aria-label={`Delete ${item.word}`}
                      title="Delete"
                    >
                      {deletingId === item.id ? <Spinner size={13} /> : <Trash2 size={13} />}
                    </button>
                  </div>
                </div>
                {item.meaning && <p className="mt-2 text-[13px] leading-6 text-ink/85">{item.meaning}</p>}
                {item.example && (
                  <p className="mt-2.5 rounded-xl bg-surface2/70 px-3 py-2 text-xs italic leading-5 text-muted">
                    &ldquo;{item.example}&rdquo;
                  </p>
                )}
                <p className="mt-2.5 text-[10px] font-medium text-muted/80">Saved {formatShortDate(item.created_at)}</p>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/* ----------------------------------------------------------------- Revision */

function RevisionTool({
  lectureId,
  copied,
  onCopy,
}: {
  lectureId: number
  copied: boolean
  onCopy: (text: string) => void
}) {
  const [pack, setPack] = useState<RevisionPack | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const generate = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api<RevisionPack>(`/lectures/${lectureId}/revision`, { method: 'POST' })
      setPack(data)
    } catch (err: any) {
      setError(err?.message ?? 'Could not build a revision pack.')
    } finally {
      setLoading(false)
    }
  }

  const packText = pack
    ? [
        'Quick summary',
        pack.quick_summary,
        '',
        'Important topics',
        ...pack.topics.map((topic) => `- ${topic}`),
        '',
        'Revision questions',
        ...pack.questions.map((question, index) => `${index + 1}. ${question}`),
      ].join('\n')
    : ''

  return (
    <div className="space-y-5">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-sm font-bold text-ink">Revision assistant</h2>
          <p className="mt-0.5 text-xs text-muted">Important topics, likely exam questions and a quick summary — ready for revision.</p>
        </div>
        <button type="button" className="btn-primary self-start" onClick={generate} disabled={loading}>
          {loading ? <Spinner size={14} /> : pack ? <RefreshCw size={14} /> : <Sparkles size={14} />}
          {loading ? 'Building…' : pack ? 'Regenerate' : 'Build revision pack'}
        </button>
      </div>

      {error && <Alert tone="bad">{error}</Alert>}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="card p-5">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="mt-3 h-3 w-full" />
              <Skeleton className="mt-2 h-3 w-5/6" />
            </div>
          ))}
        </div>
      ) : !pack ? (
        <div className="card">
          <EmptyState
            icon={RefreshCw}
            title="Build your revision pack"
            description="Echo AI reads the lecture transcript and prepares important topics, revision questions and a quick summary for exam prep."
            action={
              <button type="button" className="btn-primary" onClick={generate}>
                <Sparkles size={15} /> Build revision pack
              </button>
            }
            compact
          />
        </div>
      ) : (
        <>
          <div className="flex justify-end">
            <button type="button" className="btn-soft px-3 py-1.5 text-xs" onClick={() => onCopy(packText)}>
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy revision pack'}
            </button>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card border-primary/30 lg:col-span-2 p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Lightbulb size={15} className="text-primary" /> Quick summary
              </h3>
              <div className="mt-2">
                {pack.quick_summary ? (
                  <Markdown content={pack.quick_summary} />
                ) : (
                  <p className="text-xs text-muted">No summary returned.</p>
                )}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <GraduationCap size={15} className="text-primary" /> Important topics
              </h3>
              {pack.topics.length === 0 ? (
                <p className="mt-2 text-xs text-muted">No topics returned.</p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {pack.topics.map((topic) => (
                    <span key={topic} className="chip chip-primary px-3 py-1.5 text-xs">
                      {topic}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="card p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <ListChecks size={15} className="text-primary" /> Revision questions
              </h3>
              {pack.questions.length === 0 ? (
                <p className="mt-2 text-xs text-muted">No questions returned.</p>
              ) : (
                <ol className="mt-3 space-y-2.5">
                  {pack.questions.map((question, index) => (
                    <li key={index} className="flex gap-2.5 text-[13px] leading-6 text-ink/90">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[10px] font-bold text-primary-dark">
                        {index + 1}
                      </span>
                      <span>{question}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
