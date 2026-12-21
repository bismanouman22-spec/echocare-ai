import {
  BarChart3,
  CalendarDays,
  Check,
  Flame,
  HeartPulse,
  History,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { EmptyState } from '../components/EmptyState'
import { MoodIcon } from '../components/MoodIcon'
import { Alert, Skeleton, Spinner, Toast } from '../components/ui'
import { api } from '../lib/api'
import { formatShortDate } from '../lib/format'
import { MOODS, moodOf } from '../lib/moods'
import type { MoodData, MoodEntry } from '../lib/types'

function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function formatLogged(key: string): string {
  const today = dateKey(new Date())
  const yesterdayDate = new Date()
  yesterdayDate.setDate(yesterdayDate.getDate() - 1)
  if (key === today) return 'Today'
  if (key === dateKey(yesterdayDate)) return 'Yesterday'
  const parsed = new Date(`${key}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return key
  return parsed.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

export function MoodTrackerView() {
  const [data, setData] = useState<MoodData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)
  const [selected, setSelected] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const result = await api<MoodData>('/moods')
      setData(result)
      setError('')
    } catch (err: any) {
      setError(err?.message ?? 'Could not load your mood tracker.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const logMood = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selected) {
      setToast({ message: 'Pick a mood first', tone: 'warn' })
      return
    }
    setSaving(true)
    try {
      await api<MoodEntry>('/moods', {
        method: 'POST',
        body: JSON.stringify({ mood: selected, note: note.trim() }),
      })
      setNote('')
      setSelected('')
      setToast({ message: 'Mood logged — take care of yourself today', tone: 'ok' })
      await load(true)
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not save your mood.', tone: 'bad' })
    } finally {
      setSaving(false)
    }
  }

  const removeEntry = async (entry: MoodEntry) => {
    setDeletingId(entry.id)
    try {
      await api(`/moods/${entry.id}`, { method: 'DELETE' })
      setToast({ message: 'Mood entry removed', tone: 'ok' })
      await load(true)
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not delete this entry.', tone: 'bad' })
    } finally {
      setDeletingId(null)
    }
  }

  const entries = data?.entries ?? []
  const summary = data?.summary

  const lastSevenDays = useMemo(() => {
    const days: { key: string; label: string; dayNumber: string; mood: string | null; isToday: boolean }[] = []
    const today = new Date()
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(today)
      day.setDate(today.getDate() - offset)
      const key = dateKey(day)
      const match = entries.find((entry) => entry.logged_at === key)
      days.push({
        key,
        label: day.toLocaleDateString(undefined, { weekday: 'short' }),
        dayNumber: String(day.getDate()),
        mood: match?.mood ?? null,
        isToday: offset === 0,
      })
    }
    return days
  }, [entries])

  const moodCounts = useMemo(() => {
    const counts: { key: string; label: string; icon: typeof HeartPulse; count: number; bar: string }[] = []
    for (const mood of MOODS) {
      const count = summary?.by_mood?.[mood.key] ?? 0
      if (count > 0) counts.push({ key: mood.key, label: mood.label, icon: mood.icon, count, bar: mood.bar })
    }
    return counts.sort((a, b) => b.count - a.count)
  }, [summary])

  const maxMoodCount = Math.max(1, ...moodCounts.map((item) => item.count))
  const todayMood = summary?.today ? moodOf(summary.today) : null

  const stats: { label: string; value: ReactNode; icon: typeof HeartPulse; accent: string }[] = [
    { label: 'Entries logged', value: String(summary?.total ?? 0), icon: HeartPulse, accent: 'from-[var(--grad-c)] to-[var(--grad-b)]' },
    { label: 'Average mood', value: summary && summary.total > 0 ? `${summary.average}/5` : '—', icon: BarChart3, accent: 'from-[var(--grad-a)] to-[var(--grad-b)]' },
    { label: 'Current streak', value: `${summary?.streak ?? 0} ${summary?.streak === 1 ? 'day' : 'days'}`, icon: Flame, accent: 'from-[var(--grad-b)] to-[var(--grad-c)]' },
    {
      label: "Today's mood",
      value: todayMood ? (
        <span className="inline-flex items-center gap-1.5">
          <MoodIcon mood={todayMood} size={20} className="shrink-0 text-primary" />
          {todayMood.label}
        </span>
      ) : (
        'Not logged'
      ),
      icon: CalendarDays,
      accent: 'from-[var(--grad-b)] to-[var(--grad-c)]',
    },
  ]

  return (
    <div>
      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      {error && (
        <Alert tone="bad" className="mb-5">
          {error}{' '}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={() => load()}>
            Try again
          </button>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card p-5">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${stat.accent} text-white shadow-lg`}>
              <stat.icon size={18} />
            </div>
            {loading ? (
              <>
                <Skeleton className="mt-4 h-7 w-20" />
                <Skeleton className="mt-2 h-3 w-24" />
              </>
            ) : (
              <>
                <p className="mt-4 truncate text-2xl font-extrabold tracking-tight text-ink">{stat.value}</p>
                <p className="mt-0.5 text-xs font-medium text-muted">{stat.label}</p>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Check-in */}
        <div className="space-y-6">
          <form onSubmit={logMood} className="card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-md">
                <Sparkles size={16} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-ink">How are you feeling today?</h3>
                <p className="text-xs text-muted">Choose the mood that fits best right now.</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {MOODS.map((mood) => {
                const active = selected === mood.key
                return (
                  <button
                    key={mood.key}
                    type="button"
                    onClick={() => setSelected(active ? '' : mood.key)}
                    aria-pressed={active}
                    className={`relative flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border px-2 py-3.5 transition-all duration-200 ${
                      active
                        ? `border-transparent bg-primary-soft shadow-sm ring-2 ${mood.ring}`
                        : 'border-soft bg-surface2/50 hover:-translate-y-0.5 hover:border-lilac hover:bg-surface2'
                    }`}
                  >
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-white">
                        <Check size={10} strokeWidth={3} />
                      </span>
                    )}
                    <MoodIcon mood={mood} size={26} className={active ? 'text-primary' : 'text-muted'} />
                    <span className={`text-[11px] font-semibold ${active ? 'text-primary-dark' : 'text-muted'}`}>{mood.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="mt-4">
              <label className="label" htmlFor="mood-note">
                Note (optional)
              </label>
              <textarea
                id="mood-note"
                className="input min-h-[88px] resize-y"
                placeholder="What shaped your mood today? A lecture, an exam, a small win…"
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                disabled={saving}
              />
              <p className="mt-1 text-right text-[10.5px] text-muted/70">{note.length}/500</p>
            </div>

            <button type="submit" className="btn-primary mt-2 w-full py-3" disabled={saving || !selected}>
              {saving ? <Spinner size={15} /> : <HeartPulse size={15} />}
              Log mood
            </button>
          </form>

          <div className="card p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <BarChart3 size={15} className="text-primary" /> Mood breakdown
            </h3>
            <p className="mt-0.5 text-xs text-muted">All the moods you have logged so far.</p>
            {loading ? (
              <div className="mt-4 space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-7 rounded-lg" />
                ))}
              </div>
            ) : moodCounts.length === 0 ? (
              <p className="mt-4 rounded-xl bg-surface2 px-4 py-5 text-center text-xs leading-5 text-muted">
                Log your first mood to see your personal breakdown here.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {moodCounts.map((item) => (
                  <div key={item.key}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-ink">
                        <item.icon size={13} className="text-primary" aria-hidden="true" /> {item.label}
                      </span>
                      <span className="text-muted">{item.count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface2">
                      <div
                        className="h-full rounded-full transition-[width] duration-500 ease-out"
                        style={{ width: `${Math.round((item.count / maxMoodCount) * 100)}%`, backgroundImage: item.bar }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Last 7 days + history */}
        <div className="space-y-6">
          <div className="card p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <CalendarDays size={15} className="text-primary" /> Last 7 days
            </h3>
            <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
              {lastSevenDays.map((day) => {
                const mood = day.mood ? moodOf(day.mood) : null
                return (
                  <div
                    key={day.key}
                    title={day.mood ? `${day.label} — ${mood?.label}` : `${day.label} — no mood logged`}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 text-center transition ${
                      day.isToday ? 'border-[#ec4899]/50 bg-primary-soft' : 'border-soft bg-surface2/40'
                    }`}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{day.label}</span>
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full bg-surface-solid shadow-sm ${mood ? `bg-gradient-to-br ${mood.blob} text-white` : ''}`}>
                      {mood ? <MoodIcon mood={mood} size={16} /> : <span className="h-1.5 w-1.5 rounded-full bg-soft" />}
                    </span>
                    <span className="text-[10px] font-medium text-muted/80">{day.dayNumber}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-soft px-5 py-4">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <History size={15} className="text-primary" /> Mood history
                </h3>
                <p className="text-xs text-muted">Your newest check-ins appear first.</p>
              </div>
              <span className="chip chip-primary">{entries.length} logged</span>
            </div>
            {loading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-16 rounded-xl" />
                ))}
              </div>
            ) : entries.length === 0 ? (
              <EmptyState
                icon={HeartPulse}
                title="No mood entries yet"
                description="Pick how you feel today and press “Log mood”. Your check-ins will build a timeline here."
                compact
              />
            ) : (
              <ul className="max-h-[520px] divide-y divide-soft/70 overflow-y-auto">
                {entries.map((entry) => {
                  const mood = moodOf(entry.mood)
                  return (
                    <li key={entry.id} className="group flex items-start gap-3 px-5 py-3.5 transition hover:bg-lavender/50">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${mood.blob} text-white shadow-sm`}>
                        <MoodIcon mood={mood} size={19} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13px] font-bold text-ink">{mood.label}</p>
                          <span className="text-[11px] font-medium text-muted">{formatLogged(entry.logged_at)}</span>
                          <span className="ml-auto flex items-center gap-0.5" title={`Mood score ${entry.score}/5`}>
                            {Array.from({ length: 5 }).map((_, index) => (
                              <span
                                key={index}
                                className={`h-1.5 w-1.5 rounded-full ${index < entry.score ? 'bg-primary' : 'bg-soft'}`}
                              />
                            ))}
                          </span>
                        </div>
                        {entry.note && <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-muted">{entry.note}</p>}
                        <p className="mt-1 text-[10px] text-muted/60">Logged {formatShortDate(entry.created_at)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry)}
                        disabled={deletingId === entry.id}
                        className="btn-icon h-8 w-8 shrink-0 text-muted opacity-0 transition hover:border-bad-border hover:text-bad focus:opacity-100 group-hover:opacity-100"
                        aria-label="Delete mood entry"
                        title="Delete entry"
                      >
                        {deletingId === entry.id ? <Spinner size={13} /> : <Trash2 size={13} />}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
