import {
  ArrowUpRight,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  FileAudio,
  Languages as LanguagesIcon,
  Mic,
  Sparkles,
  Waves,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { formatDuration, formatShortDate, greeting } from '../lib/format'
import { languageName } from '../lib/languages'
import type { Stats } from '../lib/types'

interface Health {
  status: string
  gemini_configured: boolean
  gemini_model: string
}

function StatCard({
  icon: Icon,
  value,
  label,
  hint,
}: {
  icon: typeof Mic
  value: string
  label: string
  hint: string
}) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon size={17} />
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted/70">{hint}</span>
      </div>
      <p className="mt-4 text-2xl font-bold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs font-medium text-muted">{label}</p>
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
  const words = stats?.word_count ?? 0
  const formattedWords = words >= 1000 ? `${(words / 1000).toFixed(1)}k` : String(words)

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle="Here is how your learning is going. Start a lecture whenever you are ready."
        actions={
          <Link to="/live" className="btn-primary">
            <Mic size={16} />
            Start live lecture
          </Link>
        }
      />

      {error && (
        <div className="mb-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {loading || !stats ? (
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="card h-[132px] p-5">
              <div className="shimmer h-9 w-9 rounded-xl" />
              <div className="shimmer mt-4 h-6 w-16 rounded" />
              <div className="shimmer mt-2 h-3 w-24 rounded" />
            </div>
          ))
        ) : (
          <>
            <StatCard
              icon={FileAudio}
              value={String(stats.lecture_count)}
              label="Lectures recorded"
              hint="Total"
            />
            <StatCard
              icon={Waves}
              value={String(stats.segment_count)}
              label="Sentences translated"
              hint="Live"
            />
            <StatCard
              icon={Clock3}
              value={formatDuration(stats.study_seconds)}
              label="Time spent learning"
              hint="Study"
            />
            <StatCard
              icon={LanguagesIcon}
              value={String(stats.language_pairs)}
              label="Language pairs used"
              hint="Pairs"
            />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card xl:col-span-2">
          <div className="flex items-center justify-between border-b border-soft px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-ink">Recent lectures</h2>
              <p className="text-xs text-muted">Transcripts and notes are saved automatically.</p>
            </div>
            <Link
              to="/history"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark"
            >
              View all <ArrowUpRight size={13} />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="shimmer h-14 rounded-xl" />
              ))}
            </div>
          ) : stats && stats.recent.length > 0 ? (
            <ul className="divide-y divide-soft/70">
              {stats.recent.map((lecture) => (
                <li key={lecture.id}>
                  <Link
                    to={`/history?lecture=${lecture.id}`}
                    className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-lavender/60"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-lavender text-primary-dark">
                      <Mic size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{lecture.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                        <span>{formatShortDate(lecture.created_at)}</span>
                        <span className="text-soft">·</span>
                        <span>
                          {languageName(lecture.source_lang)} → {languageName(lecture.target_lang)}
                        </span>
                        <span className="text-soft">·</span>
                        <span>{lecture.segment_count} segments</span>
                      </p>
                    </div>
                    {lecture.has_notes && (
                      <span className="chip hidden bg-emerald-50 text-emerald-600 sm:inline-flex">
                        <BookOpenCheck size={11} /> Notes
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Mic}
              title="No lectures yet"
              description="Open the Live Classroom, press Start, and speak or play your lecture audio — your first transcript will appear here."
              action={
                <Link to="/live" className="btn-primary">
                  <Mic size={15} /> Start your first lecture
                </Link>
              }
            />
          )}
        </div>

        <div className="space-y-6">
          <div className="card overflow-hidden bg-gradient-to-br from-[#2b1750] via-[#221140] to-[#170c2b] p-5 text-white">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-lilac/60">
              <Sparkles size={13} className="text-[#c4b5fd]" />
              How EchoCare listens
            </div>
            <ol className="mt-4 space-y-4">
              {[
                ['Listen', 'Urdu speech is captured live from your microphone.'],
                ['Translate', 'Each finished sentence is translated to English immediately.'],
                ['Understand', 'Simple AI explanations appear as the lecture continues.'],
              ].map(([title, text], index) => (
                <li key={title} className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-[#d8c9ff]">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold">{title}</p>
                    <p className="mt-0.5 text-[12px] leading-5 text-lilac/65">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link to="/live" className="btn mt-5 w-full bg-white/10 text-white hover:bg-white/15">
              <Mic size={15} /> Open Live Classroom
            </Link>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">AI engine</h3>
              {health?.gemini_configured ? (
                <span className="chip bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={11} /> Gemini connected
                </span>
              ) : (
                <span className="chip bg-amber-50 text-amber-600">Setup needed</span>
              )}
            </div>
            <p className="mt-2 text-xs leading-5 text-muted">
              {health?.gemini_configured
                ? `Translations and explanations are powered by ${health?.gemini_model ?? 'Gemini'}. Notes are generated at the end of every lecture.`
                : 'Add your Gemini API key to enable translations, explanations and AI notes.'}
            </p>
            {!health?.gemini_configured && !loading && (
              <Link
                to="/settings"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark"
              >
                View setup instructions <ArrowUpRight size={12} />
              </Link>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-lavender px-2 py-2.5">
                <p className="text-lg font-bold text-ink">{formattedWords}</p>
                <p className="text-[10px] font-medium text-muted">words heard</p>
              </div>
              <div className="rounded-xl bg-lavender px-2 py-2.5">
                <p className="text-lg font-bold text-ink">{stats?.notes_ready ?? 0}</p>
                <p className="text-[10px] font-medium text-muted">note sets ready</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}