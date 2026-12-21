import {
  AlarmClock,
  BookOpenCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  ListTodo,
  NotebookPen,
  Pencil,
  Plus,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Alert, ConfirmDialog, Modal, Skeleton, Spinner, Toast } from '../components/ui'
import { api } from '../lib/api'
import { DIARY_KINDS, addDaysIso, dueMeta, formatDueDate, kindMeta, todayIso } from '../lib/diary'
import type { DiaryData, DiaryEntry, DiaryKind, DiaryLectureOption } from '../lib/types'

function notifyRemindersChanged() {
  window.dispatchEvent(new Event('echocare:reminders-changed'))
}

interface FormState {
  kind: string
  title: string
  subject: string
  due_date: string
  details: string
  steps: string
}

const EMPTY_FORM: FormState = { kind: 'task', title: '', subject: '', due_date: '', details: '', steps: '' }

export default function Diary() {
  const [data, setData] = useState<DiaryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)

  const [kindFilter, setKindFilter] = useState('all')
  const [showCompleted, setShowCompleted] = useState(true)
  const [query, setQuery] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<DiaryEntry | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [scanOpen, setScanOpen] = useState(false)
  const [scanningId, setScanningId] = useState<number | null>(null)
  const [scanWarning, setScanWarning] = useState('')

  const [toDelete, setToDelete] = useState<DiaryEntry | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const result = await api<DiaryData>('/diary')
      setData(result)
      setError('')
    } catch (err: any) {
      setError(err?.message ?? 'Could not load your study diary.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const entries = data?.entries ?? []
  const summary = data?.summary
  const lectures = data?.lectures ?? []

  const reminders = useMemo(() => {
    return entries
      .filter((entry) => !entry.completed && entry.due_date)
      .map((entry) => ({ entry, due: dueMeta(entry.due_date, entry.completed) }))
      .filter((item) => item.due.tone === 'bad' || item.due.tone === 'warn')
      .sort((a, b) => (a.entry.due_date || '').localeCompare(b.entry.due_date || ''))
  }, [entries])

  const kindCounts = summary?.by_kind ?? {}
  const filterKinds = DIARY_KINDS.filter((kind) => (kindCounts[kind.value] ?? 0) > 0)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (kindFilter !== 'all' && entry.kind !== kindFilter) return false
      if (!showCompleted && entry.completed) return false
      if (!needle) return true
      return [entry.title, entry.details, entry.subject, entry.lecture_title, entry.mention, entry.kind]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [entries, kindFilter, showCompleted, query])

  const groups = useMemo(() => {
    const map = new Map<string, DiaryEntry[]>()
    for (const entry of filtered) {
      const key = entry.completed ? '__completed__' : entry.due_date || '__nodate__'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(entry)
    }
    const dated = Array.from(map.keys())
      .filter((key) => key !== '__completed__' && key !== '__nodate__')
      .sort()
    const ordered: { key: string; label: string; tone: 'bad' | 'warn' | 'primary' | 'muted' | 'ok'; items: DiaryEntry[] }[] = []
    for (const key of dated) {
      const due = dueMeta(key)
      ordered.push({ key, label: `${due.label} · ${formatDueDate(key)}`, tone: due.tone, items: map.get(key)! })
    }
    if (map.has('__nodate__')) {
      ordered.push({ key: '__nodate__', label: 'No date yet', tone: 'muted', items: map.get('__nodate__')! })
    }
    if (map.has('__completed__')) {
      ordered.push({ key: '__completed__', label: 'Completed', tone: 'ok', items: map.get('__completed__')! })
    }
    return ordered
  }, [filtered])

  const openAdd = (kind = 'task') => {
    setEditing(null)
    setForm({ ...EMPTY_FORM, kind })
    setFormOpen(true)
  }

  const openEdit = (entry: DiaryEntry) => {
    setEditing(entry)
    setForm({
      kind: entry.kind,
      title: entry.title,
      subject: entry.subject,
      due_date: entry.due_date,
      details: entry.details,
      steps: entry.steps.join('\n'),
    })
    setFormOpen(true)
  }

  const saveEntry = async (event: React.FormEvent) => {
    event.preventDefault()
    if (form.title.trim().length < 2) {
      setToast({ message: 'Please give this entry a title', tone: 'warn' })
      return
    }
    const steps = form.steps
      .split('\n')
      .map((line) => line.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean)
    const payload = JSON.stringify({
      kind: form.kind,
      title: form.title.trim(),
      subject: form.subject.trim(),
      due_date: form.due_date,
      details: form.details.trim(),
      steps,
    })
    setSaving(true)
    try {
      if (editing) {
        await api<DiaryEntry>(`/diary/${editing.id}`, { method: 'PATCH', body: payload })
        setToast({ message: 'Diary entry updated', tone: 'ok' })
      } else {
        await api<DiaryEntry>('/diary', { method: 'POST', body: payload })
        setToast({ message: 'Added to your study diary', tone: 'ok' })
      }
      setFormOpen(false)
      setEditing(null)
      await load(true)
      notifyRemindersChanged()
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not save this entry.', tone: 'bad' })
    } finally {
      setSaving(false)
    }
  }

  const toggleComplete = async (entry: DiaryEntry) => {
    setBusyId(entry.id)
    try {
      await api<DiaryEntry>(`/diary/${entry.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !entry.completed }),
      })
      setToast({ message: entry.completed ? 'Marked as open again' : 'Marked as done — nice work!', tone: 'ok' })
      await load(true)
      notifyRemindersChanged()
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not update this entry.', tone: 'bad' })
    } finally {
      setBusyId(null)
    }
  }

  const toggleStep = async (entry: DiaryEntry, index: number) => {
    const current = new Set(entry.done_steps ?? [])
    if (current.has(index)) current.delete(index)
    else current.add(index)
    const done = Array.from(current).sort((a, b) => a - b)
    setData((previous) =>
      previous
        ? {
            ...previous,
            entries: previous.entries.map((item) => (item.id === entry.id ? { ...item, done_steps: done } : item)),
          }
        : previous,
    )
    try {
      await api<DiaryEntry>(`/diary/${entry.id}`, { method: 'PATCH', body: JSON.stringify({ done_steps: done }) })
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not save your progress.', tone: 'bad' })
      await load(true)
    }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await api(`/diary/${toDelete.id}`, { method: 'DELETE' })
      setToast({ message: 'Diary entry deleted', tone: 'ok' })
      setToDelete(null)
      await load(true)
      notifyRemindersChanged()
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not delete this entry.', tone: 'bad' })
    } finally {
      setDeleting(false)
    }
  }

  const scanLecture = async (lecture: DiaryLectureOption) => {
    setScanningId(lecture.id)
    setScanWarning('')
    try {
      const result = await api<{ entries: DiaryEntry[]; warning?: string }>('/diary/scan', {
        method: 'POST',
        body: JSON.stringify({ lecture_id: lecture.id }),
      })
      const found = result.entries?.length ?? 0
      setToast({
        message: found
          ? `Found ${found} new item${found === 1 ? '' : 's'} in “${lecture.title}”`
          : `No new quizzes, tasks or deadlines found in “${lecture.title}”`,
        tone: found ? 'ok' : 'warn',
      })
      if (result.warning) setScanWarning(result.warning)
      await load(true)
      notifyRemindersChanged()
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not scan this lecture.', tone: 'bad' })
    } finally {
      setScanningId(null)
    }
  }

  const stats = [
    { label: 'Open items', value: String(summary?.open ?? 0), icon: ListTodo, accent: 'from-[var(--grad-a)] to-[var(--grad-b)]' },
    { label: 'Due in 1–2 days', value: String(summary?.upcoming ?? 0), icon: AlarmClock, accent: 'from-[#f59e0b] to-[#ef4444]' },
    { label: 'Completed', value: String(summary?.completed ?? 0), icon: CheckCircle2, accent: 'from-emerald-500 to-teal-500' },
    { label: 'Total in diary', value: String(summary?.total ?? 0), icon: NotebookPen, accent: 'from-[var(--grad-b)] to-[var(--grad-c)]' },
  ]

  return (
    <div>
      <PageHeader
        title="Study Diary"
        subtitle="EchoCare listens to your live and recorded lectures and automatically notes quizzes, assignments, projects, presentations and deadlines here — with dates and what to do next."
        badge={
          <span className="chip chip-primary">
            <Sparkles size={12} /> Auto from lectures
          </span>
        }
        actions={
          <>
            <button type="button" className="btn-soft px-3 py-2 text-xs" onClick={() => setScanOpen(true)}>
              <ScanLine size={14} /> Scan lectures
            </button>
            <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={() => openAdd('task')}>
              <Plus size={14} /> Add entry
            </button>
          </>
        }
      />

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      {error && (
        <Alert tone="bad" className="mb-5">
          {error}{' '}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={() => load()}>
            Try again
          </button>
        </Alert>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card p-5">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${stat.accent} text-white shadow-lg`}>
              <stat.icon size={18} />
            </div>
            {loading ? (
              <>
                <Skeleton className="mt-4 h-7 w-16" />
                <Skeleton className="mt-2 h-3 w-24" />
              </>
            ) : (
              <>
                <p className="mt-4 text-2xl font-extrabold tracking-tight text-ink">{stat.value}</p>
                <p className="mt-0.5 text-xs font-medium text-muted">{stat.label}</p>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Reminders */}
      {reminders.length > 0 && (
        <div className="card animated-border mt-6 overflow-hidden">
          <div className="hero-panel relative flex items-center gap-2.5 px-5 py-3 text-white">
            <div className="orb -right-10 -top-12 h-32 w-32 opacity-50" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }} />
            <AlarmClock size={16} className="relative animate-wiggle" />
            <p className="relative text-sm font-bold">Upcoming reminders</p>
            <span className="hero-accent relative ml-auto text-[11px] opacity-75">
              You’ll be reminded 2 days before, 1 day before and on the day
            </span>
          </div>
          <div className="stagger grid gap-2.5 p-4 sm:grid-cols-2">
            {reminders.map(({ entry, due }) => {
              const meta = kindMeta(entry.kind)
              const Icon = meta.icon
              return (
                <div
                  key={entry.id}
                  className={`flex items-start gap-3 rounded-2xl border p-3 ${
                    due.tone === 'bad' ? 'border-bad-border bg-bad-soft' : 'border-warn-border bg-warn-soft'
                  }`}
                >
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-solid shadow-sm ${meta.ring}`}>
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold leading-5 text-ink">
                      {meta.label} {due.daysLeft === 0 ? 'today' : due.daysLeft === 1 ? 'tomorrow' : due.daysLeft === 2 ? 'in 2 days' : due.daysLeft === -1 ? 'was yesterday' : `${Math.abs(due.daysLeft ?? 0)} days ago`}: {entry.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {formatDueDate(entry.due_date)}
                      {entry.subject ? ` · ${entry.subject}` : ''}
                      {entry.lecture_title ? ` · from ${entry.lecture_title}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleComplete(entry)}
                    disabled={busyId === entry.id}
                    className="btn-icon h-8 w-8 shrink-0"
                    title="Mark as done"
                    aria-label={`Mark ${entry.title} as done`}
                  >
                    {busyId === entry.id ? <Spinner size={13} /> : <Check size={14} />}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setKindFilter('all')}
            className={`cursor-pointer rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition ${
              kindFilter === 'all' ? 'border-transparent bg-brand text-white shadow-sm' : 'border-soft bg-surface2/60 text-muted hover:border-lilac hover:text-ink'
            }`}
          >
            All · {summary?.total ?? 0}
          </button>
          {filterKinds.map((kind) => {
            const Icon = kind.icon
            const active = kindFilter === kind.value
            return (
              <button
                key={kind.value}
                type="button"
                onClick={() => setKindFilter(active ? 'all' : kind.value)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition ${
                  active ? 'border-transparent bg-brand text-white shadow-sm' : `${kind.chip} hover:brightness-110`
                }`}
              >
                <Icon size={12} /> {kind.label} · {kindCounts[kind.value] ?? 0}
              </button>
            )
          })}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted/70" />
            <input
              className="input h-9 w-full pl-9 text-xs sm:w-56"
              placeholder="Search diary…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search diary entries"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowCompleted((value) => !value)}
            aria-pressed={showCompleted}
            className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
              showCompleted ? 'border-soft bg-surface2/70 text-ink' : 'border-soft bg-transparent text-muted hover:text-ink'
            }`}
          >
            {showCompleted ? <Check size={13} className="text-ok" /> : <X size={13} />}
            Show completed
          </button>
        </div>
      </div>

      {/* Timeline */}
      <div className="mt-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-40 rounded-2xl" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={NotebookPen}
              title="Your study diary is waiting"
              description="Start a Live Classroom session or upload a recorded lecture — EchoCare will automatically spot quizzes, assignments, projects, presentations and deadlines and write them here with dates and next steps."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link to="/live" className="btn-primary px-4 py-2.5 text-xs">
                    <Sparkles size={14} /> Start a live lecture
                  </Link>
                  <button type="button" className="btn-soft px-4 py-2.5 text-xs" onClick={() => setScanOpen(true)}>
                    <ScanLine size={14} /> Scan saved lectures
                  </button>
                  <button type="button" className="btn-ghost px-4 py-2.5 text-xs" onClick={() => openAdd('task')}>
                    <Plus size={14} /> Add manually
                  </button>
                </div>
              }
            />
          </div>
        ) : groups.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Search}
              title="No entries match your filters"
              description="Try a different keyword, pick another type, or clear the filters to see everything again."
              compact
            />
          </div>
        ) : (
          <div className="space-y-7">
            {groups.map((group) => (
              <section key={group.key}>
                <div className="mb-3 flex items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                      group.tone === 'bad'
                        ? 'bg-bad-soft text-bad'
                        : group.tone === 'warn'
                          ? 'bg-warn-soft text-warn'
                          : group.tone === 'ok'
                            ? 'bg-ok-soft text-ok'
                            : 'bg-primary-soft text-primary'
                    }`}
                  >
                    {group.key === '__completed__' ? <CheckCircle2 size={15} /> : <CalendarClock size={15} />}
                  </span>
                  <h2 className="text-sm font-extrabold tracking-tight text-ink">{group.label}</h2>
                  <span className="chip chip-neutral">{group.items.length}</span>
                  <span className="h-px flex-1 bg-soft" />
                </div>

                <div className="stagger space-y-3">
                  {group.items.map((entry) => {
                    const meta = kindMeta(entry.kind)
                    const Icon = meta.icon
                    const due = dueMeta(entry.due_date, entry.completed)
                    const doneSteps = new Set(entry.done_steps ?? [])
                    return (
                      <article
                        key={entry.id}
                        className={`card card-hover overflow-hidden transition ${entry.completed ? 'opacity-75' : ''}`}
                      >
                        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4 sm:p-5">
                          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${meta.solid} text-white shadow-md`}>
                            <Icon size={19} />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${meta.chip}`}>
                                <Icon size={10} /> {meta.label}
                              </span>
                              {entry.subject && <span className="chip chip-neutral">{entry.subject}</span>}
                              {entry.due_date && (
                                <span
                                  className={`chip ${
                                    entry.completed
                                      ? 'chip-ok'
                                      : due.tone === 'bad'
                                        ? 'chip-bad'
                                        : due.tone === 'warn'
                                          ? 'chip-warn'
                                          : 'chip-primary'
                                  }`}
                                >
                                  <CalendarClock size={11} /> {due.label}
                                </span>
                              )}
                              <span className={`chip ${entry.source === 'lecture' ? 'chip-primary' : 'chip-neutral'}`}>
                                {entry.source === 'lecture' ? 'From lecture' : 'Manual'}
                              </span>
                            </div>

                            <h3 className={`mt-2 text-[15px] font-bold leading-snug text-ink ${entry.completed ? 'line-through decoration-2 decoration-ok/60' : ''}`}>
                              {entry.title}
                            </h3>
                            {entry.details && entry.details !== entry.title && (
                              <p className="mt-1 text-[13px] leading-6 text-muted">{entry.details}</p>
                            )}

                            {entry.mention && entry.mention !== entry.details && (
                              <blockquote className="mt-2.5 rounded-r-xl border-l-2 border-primary/50 bg-primary-soft/50 py-1.5 pl-3 pr-2 text-xs italic leading-5 text-muted">
                                “{entry.mention}”
                              </blockquote>
                            )}

                            {(entry.lecture_title || entry.due_text) && (
                              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                                {entry.due_date && (
                                  <span className="inline-flex items-center gap-1">
                                    <CalendarClock size={11} className="text-primary" /> Due {formatDueDate(entry.due_date)}
                                    {entry.due_text ? ` (teacher said “${entry.due_text}”)` : ''}
                                  </span>
                                )}
                                {entry.lecture_title && entry.lecture_id && (
                                  <Link
                                    to={`/notes?lecture=${entry.lecture_id}`}
                                    className="inline-flex items-center gap-1 font-semibold text-primary transition hover:text-primary-dark"
                                  >
                                    <BookOpenCheck size={11} /> {entry.lecture_title} <ChevronRight size={11} />
                                  </Link>
                                )}
                                {entry.lecture_title && !entry.lecture_id && (
                                  <span className="inline-flex items-center gap-1">
                                    <BookOpenCheck size={11} /> {entry.lecture_title}
                                  </span>
                                )}
                              </div>
                            )}

                            {entry.steps.length > 0 && (
                              <div className="mt-3 rounded-2xl border border-soft bg-surface2/50 p-3">
                                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                                  <ClipboardList size={12} /> What to do next
                                </p>
                                <ul className="mt-2 space-y-1.5">
                                  {entry.steps.map((step, index) => {
                                    const done = doneSteps.has(index)
                                    return (
                                      <li key={index}>
                                        <button
                                          type="button"
                                          onClick={() => toggleStep(entry, index)}
                                          className="flex w-full cursor-pointer items-start gap-2 rounded-lg px-1 py-0.5 text-left text-xs leading-5 transition hover:bg-surface-solid/70"
                                          aria-pressed={done}
                                        >
                                          <span
                                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition ${
                                              done ? 'border-transparent bg-ok text-white' : 'border-lilac bg-surface-solid'
                                            }`}
                                          >
                                            {done && <Check size={10} strokeWidth={3} />}
                                          </span>
                                          <span className={done ? 'text-muted line-through' : 'text-ink/90'}>{step}</span>
                                        </button>
                                      </li>
                                    )
                                  })}
                                </ul>
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 sm:flex-col">
                            <button
                              type="button"
                              onClick={() => toggleComplete(entry)}
                              disabled={busyId === entry.id}
                              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-bold transition ${
                                entry.completed
                                  ? 'bg-ok-soft text-ok hover:brightness-95'
                                  : 'bg-brand text-white shadow-brand hover:opacity-90'
                              }`}
                              title={entry.completed ? 'Mark as open again' : 'Mark as done'}
                            >
                              {busyId === entry.id ? <Spinner size={13} /> : <Check size={14} />}
                              <span className="sm:hidden">{entry.completed ? 'Done' : 'Complete'}</span>
                            </button>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEdit(entry)}
                                className="btn-icon h-9 w-9"
                                aria-label={`Edit ${entry.title}`}
                                title="Edit entry"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setToDelete(entry)}
                                className="btn-icon h-9 w-9 hover:border-bad-border hover:text-bad"
                                aria-label={`Delete ${entry.title}`}
                                title="Delete entry"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* How it works */}
      <div className="card mt-8 flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-md">
          <Sparkles size={17} />
        </span>
        <p className="text-xs leading-6 text-muted">
          <span className="font-bold text-ink">How the diary fills itself:</span> while a live class runs — or when a recorded
          lecture finishes processing — EchoCare scans every sentence for keywords like <em>quiz, test, exam, assignment,
          homework, task, project, presentation, submit, deadline</em>, understands dates such as “tomorrow”, “Friday” or “next
          week”, and saves each item here with a checklist of what to do next. Reminders arrive 2 days before, 1 day before and
          on the due date for both you and your admin.
        </p>
      </div>

      {/* Add / edit modal */}
      <Modal
        open={formOpen}
        onClose={() => {
          if (!saving) {
            setFormOpen(false)
            setEditing(null)
          }
        }}
        title={editing ? 'Edit diary entry' : 'Add diary entry'}
        subtitle={editing ? 'Update the details, date or checklist.' : 'Add your own quiz, assignment, project, presentation or deadline.'}
        icon={<NotebookPen size={17} />}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setFormOpen(false)
                setEditing(null)
              }}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" form="diary-form" className="btn-primary" disabled={saving || form.title.trim().length < 2}>
              {saving ? <Spinner size={14} /> : <Check size={14} />}
              {editing ? 'Save changes' : 'Add to diary'}
            </button>
          </div>
        }
      >
        <form id="diary-form" onSubmit={saveEntry} className="space-y-4">
          <div>
            <label className="label">Type</label>
            <div className="grid grid-cols-3 gap-2">
              {DIARY_KINDS.map((kind) => {
                const Icon = kind.icon
                const active = form.kind === kind.value
                return (
                  <button
                    key={kind.value}
                    type="button"
                    onClick={() => setForm((previous) => ({ ...previous, kind: kind.value as DiaryKind }))}
                    aria-pressed={active}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? `border-transparent ring-2 ring-primary ${kind.chip}`
                        : 'border-soft bg-surface2/40 text-muted hover:border-lilac hover:text-ink'
                    }`}
                  >
                    <Icon size={14} className="shrink-0" />
                    <span className="truncate">{kind.label}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-muted">{kindMeta(form.kind).hint}</p>
          </div>

          <div>
            <label className="label" htmlFor="diary-title">
              Title
            </label>
            <input
              id="diary-title"
              className="input"
              placeholder="e.g. Chapter 4 quiz, Physics project report…"
              maxLength={200}
              value={form.title}
              onChange={(event) => setForm((previous) => ({ ...previous, title: event.target.value }))}
              disabled={saving}
              autoFocus
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="diary-subject">
                Subject (optional)
              </label>
              <input
                id="diary-subject"
                className="input"
                placeholder="e.g. Biology"
                maxLength={60}
                value={form.subject}
                onChange={(event) => setForm((previous) => ({ ...previous, subject: event.target.value }))}
                disabled={saving}
              />
            </div>
            <div>
              <label className="label" htmlFor="diary-due">
                Due date (optional)
              </label>
              <input
                id="diary-due"
                type="date"
                className="input"
                value={form.due_date}
                onChange={(event) => setForm((previous) => ({ ...previous, due_date: event.target.value }))}
                disabled={saving}
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  { label: 'Today', value: todayIso() },
                  { label: 'Tomorrow', value: addDaysIso(1) },
                  { label: 'In 2 days', value: addDaysIso(2) },
                  { label: 'Next week', value: addDaysIso(7) },
                ].map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setForm((previous) => ({ ...previous, due_date: option.value }))}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition ${
                      form.due_date === option.value
                        ? 'border-transparent bg-brand text-white'
                        : 'border-soft bg-surface2/60 text-muted hover:border-lilac hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
                {form.due_date && (
                  <button
                    type="button"
                    onClick={() => setForm((previous) => ({ ...previous, due_date: '' }))}
                    className="cursor-pointer rounded-full border border-soft px-2.5 py-1 text-[10.5px] font-semibold text-muted transition hover:text-bad"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="diary-details">
              Details (optional)
            </label>
            <textarea
              id="diary-details"
              className="input min-h-[70px] resize-y"
              placeholder="What exactly is required? Chapters, pages, format…"
              maxLength={2000}
              value={form.details}
              onChange={(event) => setForm((previous) => ({ ...previous, details: event.target.value }))}
              disabled={saving}
            />
          </div>

          <div>
            <label className="label" htmlFor="diary-steps">
              What to do next — one step per line (optional)
            </label>
            <textarea
              id="diary-steps"
              className="input min-h-[96px] resize-y leading-6"
              placeholder={'Revise chapter 4 notes\nSolve 10 practice questions\nDo a quick review the night before'}
              value={form.steps}
              onChange={(event) => setForm((previous) => ({ ...previous, steps: event.target.value }))}
              disabled={saving}
            />
            <p className="mt-1 text-[10.5px] text-muted/80">
              Leave empty and EchoCare fills in a smart checklist for this type of {kindMeta(form.kind).label.toLowerCase()}.
            </p>
          </div>
        </form>
      </Modal>

      {/* Scan lectures modal */}
      <Modal
        open={scanOpen}
        onClose={() => {
          if (!scanningId) setScanOpen(false)
        }}
        title="Scan saved lectures"
        subtitle="Re-read a lecture transcript to pull out quizzes, assignments, projects, presentations and deadlines."
        icon={<ScanLine size={17} />}
        size="lg"
        footer={
          <div className="flex justify-end">
            <button type="button" className="btn-ghost" onClick={() => setScanOpen(false)} disabled={scanningId !== null}>
              Close
            </button>
          </div>
        }
      >
        {scanWarning && (
          <Alert tone="warn" className="mb-3">
            {scanWarning}
          </Alert>
        )}
        {lectures.length === 0 ? (
          <EmptyState
            icon={BookOpenCheck}
            title="No lecture transcripts yet"
            description="Once a live or recorded lecture has a transcript, you can scan it here at any time."
            compact
          />
        ) : (
          <div className="space-y-2">
            {lectures.map((lecture) => (
              <div key={lecture.id} className="flex items-center gap-3 rounded-2xl border border-soft bg-surface2/40 p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <BookOpenCheck size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-ink">{lecture.title}</p>
                  <p className="text-[11px] text-muted">
                    {lecture.segment_count} sentence{lecture.segment_count === 1 ? '' : 's'} · {formatDueDate(lecture.created_at.slice(0, 10))} ·{' '}
                    {lecture.diary_count ? `${lecture.diary_count} diary item${lecture.diary_count === 1 ? '' : 's'}` : 'not scanned yet'}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-primary shrink-0 px-3 py-2 text-xs"
                  onClick={() => scanLecture(lecture)}
                  disabled={scanningId !== null}
                >
                  {scanningId === lecture.id ? <Spinner size={13} /> : <ScanLine size={13} />}
                  {lecture.diary_count ? 'Rescan' : 'Scan'}
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this diary entry?"
        message={toDelete ? `“${toDelete.title}” will be permanently removed from your study diary. This cannot be undone.` : ''}
        confirmLabel="Delete entry"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
