import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  FileAudio,
  GraduationCap,
  Layers,
  Library,
  MessageSquareText,
  Mic,
  NotebookPen,
  Search,
  Sparkles,
  Upload,
  Waves,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { LanguagePair } from '../components/LanguagePair'
import { PageHeader } from '../components/PageHeader'
import { PictoIcon } from '../components/PictoIcon'
import { Alert, ProgressBar, Skeleton } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { formatDateOnly, formatDuration, formatMinutes, formatShortDate, greeting } from '../lib/format'
import { languageName } from '../lib/languages'
import type { Health, Stats } from '../lib/types'

const QUICK_ACTIONS = [
  {
    to: '/live',
    label: 'Live Classroom',
    text: 'Capture a lecture as it happens',
    picto: 'live' as const,
  },
  {
    to: '/library?upload=1',
    label: 'Upload Recording',
    text: 'Add an MP3 or WAV lecture',
    picto: 'audio' as const,
  },
  {
    to: '/assistant',
    label: 'Echo AI Assistant',
    text: 'Ask anything about your lectures',
    picto: 'assistant' as const,
  },
  {
    to: '/notes',
    label: 'AI Notes',
    text: 'Generate and polish study notes',
    picto: 'notes' as const,
  },
  {
    to: '/tools',
    label: 'Study Tools',
    text: 'MCQs, flashcards and revision',
    picto: 'tools' as const,
  },
  {
    to: '/planner',
    label: 'Study Planner',
    text: 'Plan tasks and deadlines',
    picto: 'planner' as const,
  },
  {
    to: '/diary',
    label: 'Study Diary',
    text: 'Quizzes, tasks and deadlines from lectures',
    picto: 'diary' as const,
  },
  {
    to: '/tracker',
    label: 'Student Tracker',
    text: 'Daily mood check-ins and private journal',
    picto: 'tracker' as const,
  },
  {
    to: '/search',
    label: 'Smart Search',
    text: 'Search transcripts and bookmarks',
    picto: 'search' as const,
  },
]

function StatCard({
  icon: Icon,
  value,
  label,
  hint,
  accent,
  loading,
}: {
  icon: typeof Mic
  value: string
  label: string
  hint: string
  accent: string
  loading: boolean
}) {
  return (
    <div className="card card-hover relative overflow-hidden p-5">
      <div className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br ${accent} opacity-[0.14] blur-2xl`} />
      <div className="relative flex items-start justify-between">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${accent} text-white shadow-lg`}>
          <Icon size={18} />
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted/80">{hint}</span>
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-4 h-7 w-20" />
          <Skeleton className="mt-2 h-3 w-28" />
        </>
      ) : (
        <>
          <p className="relative mt-4 text-2xl font-extrabold tracking-tight text-ink">{value}</p>
          <p className="mt-0.5 text-xs font-medium text-muted">{label}</p>
        </>
      )}
    </div>
  )
}

function ActivityChart({ days }: { days: { date: string; label: string; lectures: number; minutes: number }[] }) {
  const max = Math.max(1, ...days.map((day) => day.minutes))
  const hasData = days.some((day) => day.lectures > 0 || day.minutes > 0)

  return (
    <div>
      <div className="relative flex h-44 items-end justify-between gap-2 sm:gap-4">
        {[0.25, 0.5, 0.75, 1].map((line) => (
          <div
            key={line}
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-soft/70"
            style={{ bottom: `${line * 100}%` }}
          />
        ))}
        {days.map((day, index) => {
          const height = day.minutes > 0 ? Math.max(8, Math.round((day.minutes / max) * 100)) : 0
          return (
            <div key={day.date} className="relative flex h-full flex-1 flex-col items-center justify-end gap-2">
              <div className="group relative flex w-full max-w-[38px] flex-1 items-end justify-center" title={`${day.label}: ${day.lectures} lecture(s), ${formatMinutes(day.minutes)}`}>
                {height > 0 ? (
                  <div
                    className="w-full bar-brand shadow-brand origin-bottom animate-[grow-bar_0.7s_cubic-bezier(0.22,1,0.36,1)_both] rounded-t-lg transition group-hover:brightness-110"
                    style={{ height: `${height}%`, animationDelay: `${index * 60}ms` }}
                  />
                ) : (
                  <div className="h-1.5 w-full rounded-full bg-soft/60" />
                )}
                <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-deep px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                  {formatMinutes(day.minutes)} · {day.lectures} lec
                </span>
              </div>
              <span className="text-[10px] font-semibold text-muted">{day.label}</span>
            </div>
          )
        })}
      </div>
      {!hasData && (
        <p className="mt-3 text-center text-[11px] text-muted">
          No study activity in the last 7 days yet — start a lecture to see your week fill up.
        </p>
      )}
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState<Stats | null>(null)
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    Promise.all([api<Stats>('/stats'), api<Health>('/health').catch(() => null)])
      .then(([statsData, healthData]) => {
        if (cancelled) return
        setStats(statsData)
        setHealth(healthData)
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message ?? 'Could not load your dashboard.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const firstName = user?.name?.split(' ')[0] ?? 'Student'
  const today = useMemo(
    () => new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    [],
  )
  const words = stats?.word_count ?? 0

  const progress = useMemo(() => {
    if (!stats) return []
    const lectureCount = Math.max(1, stats.lecture_count)
    const notesPct = Math.round((stats.notes_ready / lectureCount) * 100)
    const plannerTotal = stats.planner.pending + stats.planner.completed
    const plannerPct = plannerTotal > 0 ? Math.round((stats.planner.completed / plannerTotal) * 100) : 0
    const cardsPct = stats.flashcard_total > 0 ? Math.round((stats.flashcards_learned / stats.flashcard_total) * 100) : 0
    return [
      {
        label: 'Lectures with AI notes',
        detail: `${stats.notes_ready} of ${stats.lecture_count}`,
        value: Math.min(100, notesPct),
        tone: 'primary' as const,
      },
      {
        label: 'Planner tasks completed',
        detail: plannerTotal > 0 ? `${stats.planner.completed} of ${plannerTotal}` : 'No tasks yet',
        value: plannerPct,
        tone: 'ok' as const,
      },
      {
        label: 'Flashcards learned',
        detail: stats.flashcard_total > 0 ? `${stats.flashcards_learned} of ${stats.flashcard_total}` : 'No flashcards yet',
        value: cardsPct,
        tone: 'warn' as const,
      },
    ]
  }, [stats])

  const activity = useMemo(() => {
    if (!stats) return []
    const lectures = stats.recent.map((lecture) => ({
      id: `lecture-${lecture.id}`,
      icon: lecture.kind === 'recorded' ? FileAudio : Mic,
      title: lecture.kind === 'recorded' ? 'Recorded lecture processed' : 'Live lecture captured',
      detail: lecture.title,
      date: lecture.created_at,
      to: `/library?lecture=${lecture.id}`,
    }))
    const notes = stats.recent_notes.map((note) => ({
      id: `note-${note.id}`,
      icon: BookOpenCheck,
      title: 'AI notes generated',
      detail: note.title,
      date: note.created_at,
      to: `/notes?lecture=${note.id}`,
    }))
    return [...lectures, ...notes]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6)
  }, [stats])

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle={today}
        actions={
          <>
            <Link to="/library?upload=1" className="btn-ghost">
              <PictoIcon name="audio" size={19} />
              Upload recording
            </Link>
            <Link to="/live" className="btn-primary">
              <PictoIcon name="live" size={19} />
              Start live lecture
            </Link>
          </>
        }
      />

      {error && (
        <Alert tone="bad" className="mb-5">
          {error}
        </Alert>
      )}

      {/* Hero */}
      <section className="hero-panel animated-border shadow-brand-lg calm-halo relative mb-6 overflow-hidden rounded-[30px] text-white">
        <div className="hero-mesh" aria-hidden="true" />
        <div className="hero-beam" aria-hidden="true" />
        <div
          className="animate-breathe pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full opacity-50 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--grad-c) 0%, transparent 70%)' }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--grad-a) 0%, transparent 70%)' }}
          aria-hidden="true"
        />
        <div className="animate-spin-slow pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full border border-dashed border-white/10" aria-hidden="true" />

        <div className="relative grid gap-7 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-center lg:gap-9 lg:p-9">
          <div className="max-w-2xl">
            <div className="hero-rise hero-d1 flex flex-wrap items-center gap-2">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3.5 py-1.5 text-[11px] font-semibold tracking-wide backdrop-blur-md">
                <Sparkles size={13} className="animate-sparkle text-[color:var(--hero-accent)]" />
                <span className="hero-accent">Your calm study space</span>
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-200">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-300" />
                </span>
                Ready to listen
              </span>
            </div>

            <h2 className="hero-rise hero-d2 mt-4 text-balance text-[28px] font-extrabold leading-[1.1] tracking-tight sm:text-[36px] lg:text-[40px]">
              Everything from today&apos;s lecture,
              <span className="text-gradient"> made simple.</span>
            </h2>
            <p className="hero-rise hero-d3 hero-accent mt-3.5 max-w-xl text-[13.5px] leading-7 opacity-80 sm:text-sm">
              Record a class or upload an audio file. EchoCare writes the transcript, translates it, explains the
              difficult parts and builds your notes and practice — automatically.
            </p>

            <div className="hero-rise hero-d4 mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/live"
                className="group inline-flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-[color:var(--hero-from)] shadow-[0_14px_34px_-12px_rgba(255,255,255,0.6)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-12px_rgba(255,255,255,0.8)]"
              >
                <PictoIcon name="live" size={24} className="transition-transform duration-300 group-hover:scale-110" />
                Start live lecture
                <ArrowRight size={15} className="transition-transform duration-300 group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/assistant"
                className="group inline-flex items-center gap-2.5 rounded-2xl border border-white/20 bg-white/[0.09] px-5 py-3 text-sm font-bold text-white backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/[0.16]"
              >
                <PictoIcon name="assistant" size={24} className="transition-transform duration-300 group-hover:scale-110" />
                Ask Echo AI
              </Link>
            </div>

            <div className="hero-rise hero-d5 hero-accent mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[11.5px] font-medium opacity-75">
              {['Live transcription & translation', 'Slides beside the transcript', 'Notes & flashcards automatically'].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-300" /> {item}
                </span>
              ))}
            </div>
          </div>

          <div className="hero-rise hero-d6">
          <div className="hero-visual relative overflow-hidden rounded-3xl border border-white/15">
            <img
              src="/images/hero-study.webp"
              alt=""
              className="hero-art absolute inset-0 h-full w-full object-cover object-center"
              loading="eager"
              decoding="async"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050316]/92 via-[#050316]/18 to-transparent" />
            <div className="hero-shine pointer-events-none absolute inset-0" aria-hidden="true" />
            <div className="relative flex min-h-[230px] flex-col justify-between gap-5 p-4 sm:min-h-[252px] sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/85 backdrop-blur-md">
                  <Layers size={12} className="text-[color:var(--hero-accent)]" /> Today at a glance
                </span>
                <span className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-[10.5px] font-semibold text-white/80 backdrop-blur-md sm:inline-flex">
                  <Sparkles size={12} className="text-[color:var(--hero-accent)]" /> AI powered
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {[
                  { label: 'Words heard', value: words >= 1000 ? `${(words / 1000).toFixed(1)}k` : String(words) },
                  { label: 'Sentences', value: String(stats?.segment_count ?? 0) },
                  { label: 'Subjects', value: String(stats?.subjects.length ?? 0) },
                ].map((item) => (
                  <div key={item.label} className="hero-stat rounded-2xl px-2.5 py-3 text-center sm:px-3 sm:py-3.5">
                    <p className="text-[22px] font-extrabold leading-none tracking-tight sm:text-2xl">{loading ? '—' : item.value}</p>
                    <p className="hero-accent mt-1.5 text-[9px] font-bold uppercase tracking-[0.12em] opacity-75 sm:text-[9.5px]">{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          </div>
        </div>
      </section>

      {/* Stat cards */}
      <div className="stagger grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          icon={Library}
          value={String(stats?.lecture_count ?? 0)}
          label="Total lectures"
          hint={`${stats?.live_count ?? 0} live · ${stats?.recorded_count ?? 0} recorded`}
          accent="from-[#7c3aed] to-[#9333ea]"
          loading={loading}
        />
        <StatCard
          icon={FileAudio}
          value={String(stats?.recorded_count ?? 0)}
          label="Recorded lectures"
          hint="Uploads"
          accent="from-[#2563eb] to-[#7c3aed]"
          loading={loading}
        />
        <StatCard
          icon={Clock3}
          value={formatDuration(stats?.study_seconds ?? 0)}
          label="Study hours"
          hint="Total time"
          accent="from-[#0d9488] to-[#2563eb]"
          loading={loading}
        />
        <StatCard
          icon={BookOpenCheck}
          value={String(stats?.notes_ready ?? 0)}
          label="AI notes generated"
          hint="Notes ready"
          accent="from-[var(--grad-b)] to-[var(--grad-c)]"
          loading={loading}
        />
      </div>

      {/* Chart + progress */}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card p-5 sm:p-6 xl:col-span-2">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <BarChart3 size={16} className="text-primary" /> Weekly learning activity
              </h3>
              <p className="mt-0.5 text-xs text-muted">Minutes of lectures captured or processed per day.</p>
            </div>
            <span className="chip chip-primary hidden sm:inline-flex">
              {formatMinutes(stats?.weekly_activity.reduce((sum, day) => sum + day.minutes, 0) ?? 0)} this week
            </span>
          </div>
          {loading || !stats ? (
            <div className="flex h-44 items-end gap-4">
              {Array.from({ length: 7 }).map((_, index) => (
                <Skeleton key={index} className="h-full flex-1" />
              ))}
            </div>
          ) : (
            <ActivityChart days={stats.weekly_activity} />
          )}
        </div>

        <div className="card p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Waves size={16} className="text-primary" /> Study progress
            </h3>
            <p className="mt-0.5 text-xs text-muted">A quick look at how complete your study material is.</p>
          </div>
          {loading || !stats ? (
            <div className="space-y-5">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index}>
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="mt-2 h-2 w-full" />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {progress.map((item) => (
                <div key={item.label}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">{item.label}</span>
                    <span className="font-semibold text-muted">{item.detail}</span>
                  </div>
                  <ProgressBar value={item.value} tone={item.tone} />
                  <p className="mt-1 text-right text-[10px] font-semibold text-muted">{item.value}%</p>
                </div>
              ))}
              <div className="grid grid-cols-3 gap-2 border-t border-soft pt-4 text-center">
                {[
                  { label: 'Bookmarks', value: stats.bookmark_count },
                  { label: 'Words saved', value: stats.vocabulary_count },
                  { label: 'Due today', value: stats.planner.due_today },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl bg-surface2 px-2 py-2.5">
                    <p className="text-base font-extrabold text-ink">{item.value}</p>
                    <p className="mt-0.5 text-[10px] font-medium text-muted">{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent lectures + notes */}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-soft px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-ink">Recent lectures</h2>
              <p className="text-xs text-muted">Transcripts and notes are saved automatically.</p>
            </div>
            <Link to="/library" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
              View library <ArrowUpRight size={13} />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : stats && stats.recent.length > 0 ? (
            <ul className="divide-y divide-soft/70">
              {stats.recent.map((lecture) => (
                <li key={lecture.id}>
                  <Link to={`/library?lecture=${lecture.id}`} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-lavender/60">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${
                        lecture.kind === 'recorded'
                          ? 'bg-gradient-to-br from-[var(--grad-a)] to-[var(--grad-c)]'
                          : 'bg-brand'
                      }`}
                    >
                      {lecture.kind === 'recorded' ? <FileAudio size={16} /> : <Mic size={16} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{lecture.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                        <span>{formatShortDate(lecture.created_at)}</span>
                        <span className="text-soft">·</span>
                        <LanguagePair source={languageName(lecture.source_lang)} target={languageName(lecture.target_lang)} />
                        <span className="text-soft">·</span>
                        <span>{lecture.segment_count} sentences</span>
                      </p>
                    </div>
                    <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                      {lecture.kind === 'recorded' && <span className="chip chip-neutral">Recorded</span>}
                      {lecture.has_notes && (
                        <span className="chip chip-ok">
                          <BookOpenCheck size={11} /> Notes
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Mic}
              title="No lectures yet"
              description="Open the Live Classroom and press Start, or upload a recording — your first transcript will appear here."
              action={
                <Link to="/live" className="btn-primary">
                  <Mic size={15} /> Start your first lecture
                </Link>
              }
            />
          )}
        </div>

        <div className="space-y-6">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-soft px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-ink">Recent notes</h2>
                <p className="text-xs text-muted">Freshly generated AI notes.</p>
              </div>
              <Link to="/notes" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
                All notes <ArrowUpRight size={13} />
              </Link>
            </div>
            {loading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 2 }).map((_, index) => (
                  <Skeleton key={index} className="h-14 rounded-xl" />
                ))}
              </div>
            ) : stats && stats.recent_notes.length > 0 ? (
              <ul className="divide-y divide-soft/70">
                {stats.recent_notes.map((note) => (
                  <li key={note.id}>
                    <Link to={`/notes?lecture=${note.id}`} className="block px-5 py-3.5 transition hover:bg-lavender/60">
                      <div className="flex items-center gap-2">
                        <BookOpenCheck size={14} className="shrink-0 text-primary" />
                        <p className="truncate text-[13px] font-semibold text-ink">{note.title}</p>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-muted">{note.notes_preview}</p>
                      <div className="mt-1.5 flex items-center gap-2 text-[10px] font-medium text-muted">
                        {note.subject && <span className="chip chip-primary">{note.subject}</span>}
                        <span>{formatDateOnly(note.created_at)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={BookOpenCheck}
                title="No AI notes yet"
                description="Notes are generated automatically when a lecture ends."
                compact
              />
            )}
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Sparkles size={15} className="text-primary" /> AI engine
              </h3>
              {health?.gemini_configured ? (
                <span className="chip chip-ok">
                  <CheckCircle2 size={11} /> Gemini connected
                </span>
              ) : (
                <span className="chip chip-warn">Setup needed</span>
              )}
            </div>
            <p className="mt-2 text-xs leading-5 text-muted">
              {health?.gemini_configured
                ? `Translation, explanations, notes and study tools are powered by ${health?.gemini_model ?? 'Gemini'}.`
                : 'Add your Gemini API key on the backend to enable translations, explanations and AI notes.'}
            </p>
            {!health?.gemini_configured && !loading && (
              <Link to="/settings" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
                View setup status <ArrowUpRight size={12} />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Quick actions + activity */}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
            <Layers size={15} className="text-primary" /> Quick actions
          </h3>
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {QUICK_ACTIONS.map((action) => (
              <Link key={action.to} to={action.to} className="card card-hover group flex items-center gap-3.5 p-4">
                <PictoIcon name={action.picto} size={44} className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-ink">{action.label}</p>
                  <p className="mt-0.5 truncate text-[11px] text-muted">{action.text}</p>
                </div>
                <ArrowRight size={15} className="shrink-0 text-muted/50 transition group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="mb-4 text-sm font-bold text-ink">Recent activity</h3>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-10 rounded-xl" />
              ))}
            </div>
          ) : activity.length > 0 ? (
            <ol className="relative space-y-4 border-l border-soft pl-4">
              {activity.map((item) => (
                <li key={item.id} className="relative">
                  <span className="absolute -left-[23px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-app bg-primary" />
                  <Link to={item.to} className="group block">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-ink group-hover:text-primary">
                      <item.icon size={12} /> {item.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted">{item.detail}</p>
                    <p className="mt-0.5 text-[10px] text-muted/70">{formatShortDate(item.date)}</p>
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-xl bg-surface2 px-4 py-6 text-center text-xs leading-5 text-muted">
              Your recent lectures and notes will show up here.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
