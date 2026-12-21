import {
  CalendarCheck,
  CheckCircle2,
  Circle,
  Clock3,
  ListTodo,
  Plus,
  Tag,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Alert, ConfirmDialog, ProgressBar, Skeleton, Spinner, Toast } from '../components/ui'
import { api } from '../lib/api'
import type { PlannerData, PlannerSubject, PlannerTask } from '../lib/types'

const COLORS: { key: string; label: string; swatch: string; chip: string; dot: string }[] = [
  { key: 'violet', label: 'Violet', swatch: 'bg-violet-500', chip: 'border-violet-500/30 bg-violet-500/15 text-violet-500', dot: 'bg-violet-500' },
  { key: 'sky', label: 'Sky', swatch: 'bg-sky-500', chip: 'border-sky-500/30 bg-sky-500/15 text-sky-500', dot: 'bg-sky-500' },
  { key: 'emerald', label: 'Emerald', swatch: 'bg-emerald-500', chip: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-500', dot: 'bg-emerald-500' },
  { key: 'amber', label: 'Amber', swatch: 'bg-amber-500', chip: 'border-amber-500/30 bg-amber-500/15 text-amber-500', dot: 'bg-amber-500' },
  { key: 'rose', label: 'Rose', swatch: 'bg-rose-500', chip: 'border-rose-500/30 bg-rose-500/15 text-rose-500', dot: 'bg-rose-500' },
  { key: 'fuchsia', label: 'Fuchsia', swatch: 'bg-fuchsia-500', chip: 'border-fuchsia-500/30 bg-fuchsia-500/15 text-fuchsia-500', dot: 'bg-fuchsia-500' },
]

function colorOf(key: string | null | undefined) {
  return COLORS.find((color) => color.key === key) ?? COLORS[0]
}

function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function formatDue(date: string): string {
  if (!date) return 'No due date'
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return parsed.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

function dueMeta(task: PlannerTask, today: string): { label: string; tone: 'bad' | 'warn' | 'muted' } | null {
  if (task.completed || !task.due_date) return null
  if (task.due_date < today) return { label: 'Overdue', tone: 'bad' }
  if (task.due_date === today) return { label: 'Due today', tone: 'warn' }
  return { label: 'Upcoming', tone: 'muted' }
}

export default function Planner() {
  const [data, setData] = useState<PlannerData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)
  const [busyTask, setBusyTask] = useState<number | null>(null)

  const [subjectName, setSubjectName] = useState('')
  const [subjectColor, setSubjectColor] = useState('violet')
  const [addingSubject, setAddingSubject] = useState(false)

  const [taskTitle, setTaskTitle] = useState('')
  const [taskSubject, setTaskSubject] = useState('')
  const [taskDue, setTaskDue] = useState('')
  const [addingTask, setAddingTask] = useState(false)

  const [subjectToDelete, setSubjectToDelete] = useState<PlannerSubject | null>(null)
  const [deletingSubject, setDeletingSubject] = useState(false)

  const today = useMemo(todayIso, [])

  const showToast = useCallback((message: string, tone: 'ok' | 'bad' | 'warn' = 'ok') => {
    setToast({ message, tone })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3400)
    return () => window.clearTimeout(timer)
  }, [toast])

  const load = useCallback(async () => {
    try {
      const result = await api<PlannerData>('/planner')
      setData(result)
      setError('')
    } catch (err: any) {
      setError(err?.message ?? 'Could not load your study planner.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const addSubject = async (event: React.FormEvent) => {
    event.preventDefault()
    const name = subjectName.trim()
    if (!name) return
    setAddingSubject(true)
    try {
      const created = await api<PlannerSubject>('/planner/subjects', {
        method: 'POST',
        body: JSON.stringify({ name, color: subjectColor }),
      })
      setData((previous) =>
        previous ? { ...previous, subjects: [...previous.subjects, created] } : { subjects: [created], tasks: [] },
      )
      setSubjectName('')
      showToast(`Subject "${created.name}" added`)
    } catch (err: any) {
      showToast(err?.message ?? 'Could not add this subject.', 'bad')
    } finally {
      setAddingSubject(false)
    }
  }

  const deleteSubject = async () => {
    if (!subjectToDelete) return
    setDeletingSubject(true)
    try {
      await api(`/planner/subjects/${subjectToDelete.id}`, { method: 'DELETE' })
      setData((previous) =>
        previous
          ? {
              subjects: previous.subjects.filter((subject) => subject.id !== subjectToDelete.id),
              tasks: previous.tasks.map((task) =>
                task.subject_id === subjectToDelete.id
                  ? { ...task, subject_id: null, subject_name: null, subject_color: null }
                  : task,
              ),
            }
          : previous,
      )
      if (Number(taskSubject) === subjectToDelete.id) setTaskSubject('')
      showToast(`Subject "${subjectToDelete.name}" removed`)
      setSubjectToDelete(null)
    } catch (err: any) {
      showToast(err?.message ?? 'Could not delete this subject.', 'bad')
    } finally {
      setDeletingSubject(false)
    }
  }

  const addTask = async (event: React.FormEvent) => {
    event.preventDefault()
    const title = taskTitle.trim()
    if (!title) return
    setAddingTask(true)
    try {
      const created = await api<PlannerTask>('/planner/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title,
          subject_id: taskSubject ? Number(taskSubject) : null,
          due_date: taskDue || null,
        }),
      })
      setData((previous) =>
        previous ? { ...previous, tasks: [created, ...previous.tasks] } : { subjects: [], tasks: [created] },
      )
      setTaskTitle('')
      setTaskDue('')
      showToast('Task added to your planner')
    } catch (err: any) {
      showToast(err?.message ?? 'Could not add this task.', 'bad')
    } finally {
      setAddingTask(false)
    }
  }

  const toggleTask = async (task: PlannerTask) => {
    setBusyTask(task.id)
    try {
      const updated = await api<PlannerTask>(`/planner/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !task.completed }),
      })
      setData((previous) =>
        previous
          ? {
              ...previous,
              tasks: previous.tasks.map((item) =>
                item.id === task.id
                  ? {
                      ...item,
                      ...updated,
                      subject_name: updated.subject_name ?? item.subject_name,
                      subject_color: updated.subject_color ?? item.subject_color,
                    }
                  : item,
              ),
            }
          : previous,
      )
    } catch (err: any) {
      showToast(err?.message ?? 'Could not update this task.', 'bad')
    } finally {
      setBusyTask(null)
    }
  }

  const deleteTask = async (task: PlannerTask) => {
    setBusyTask(task.id)
    try {
      await api(`/planner/tasks/${task.id}`, { method: 'DELETE' })
      setData((previous) =>
        previous ? { ...previous, tasks: previous.tasks.filter((item) => item.id !== task.id) } : previous,
      )
      showToast('Task deleted')
    } catch (err: any) {
      showToast(err?.message ?? 'Could not delete this task.', 'bad')
    } finally {
      setBusyTask(null)
    }
  }

  const tasks = data?.tasks ?? []
  const subjects = data?.subjects ?? []
  const pendingTasks = useMemo(
    () =>
      tasks
        .filter((task) => !task.completed)
        .sort((a, b) => {
          const aDue = a.due_date || '9999-12-31'
          const bDue = b.due_date || '9999-12-31'
          if (aDue !== bDue) return aDue < bDue ? -1 : 1
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        }),
    [tasks],
  )
  const completedTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.completed)
        .sort((a, b) => new Date(b.completed_at ?? b.created_at).getTime() - new Date(a.completed_at ?? a.created_at).getTime()),
    [tasks],
  )
  const completedCount = completedTasks.length
  const totalCount = tasks.length
  const progress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0
  const dueToday = pendingTasks.filter((task) => task.due_date === today).length
  const overdue = pendingTasks.filter((task) => task.due_date && task.due_date < today).length

  return (
    <div>
      <PageHeader
        title="Study Planner"
        subtitle="Organize subjects, plan tasks with deadlines and track your progress — saved to your account."
      />

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      {error && (
        <Alert tone="bad" className="mb-5">
          {error}{' '}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={load}>
            Try again
          </button>
        </Alert>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          { label: 'Pending tasks', value: pendingTasks.length, icon: ListTodo, accent: 'from-[var(--grad-a)] to-[var(--grad-b)]' },
          { label: 'Completed', value: completedCount, icon: CheckCircle2, accent: 'from-[#059669] to-[#34d399]' },
          { label: 'Due today', value: dueToday, icon: Clock3, accent: 'from-[#d97706] to-[#fbbf24]' },
          { label: 'Overdue', value: overdue, icon: TriangleAlert, accent: 'from-[#e11d48] to-[#fb7185]' },
        ].map((stat) => (
          <div key={stat.label} className="card p-5">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${stat.accent} text-white shadow-lg`}>
              <stat.icon size={18} />
            </div>
            {loading ? (
              <>
                <Skeleton className="mt-4 h-7 w-12" />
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

      <div className="mt-6 grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left column: progress + subjects */}
        <div className="space-y-6">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <CheckCircle2 size={15} className="text-primary" /> Progress
              </h3>
              <span className="text-lg font-extrabold text-primary">{progress}%</span>
            </div>
            <ProgressBar className="mt-3" value={progress} tone="ok" />
            <p className="mt-2 text-xs text-muted">
              {totalCount === 0
                ? 'Add your first task to start tracking progress.'
                : `${completedCount} of ${totalCount} task${totalCount === 1 ? '' : 's'} completed.`}
            </p>
          </div>

          <div className="card p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Tag size={15} className="text-primary" /> Subjects
            </h3>
            <p className="mt-0.5 text-xs text-muted">Group tasks by course or topic.</p>

            <form onSubmit={addSubject} className="mt-4 space-y-3">
              <input
                className="input"
                placeholder="New subject, e.g. Biology"
                value={subjectName}
                onChange={(event) => setSubjectName(event.target.value)}
                disabled={addingSubject}
                aria-label="New subject name"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {COLORS.map((color) => (
                  <button
                    key={color.key}
                    type="button"
                    onClick={() => setSubjectColor(color.key)}
                    aria-label={`${color.label} color`}
                    title={color.label}
                    className={`h-7 w-7 cursor-pointer rounded-full transition ${color.swatch} ${
                      subjectColor === color.key ? 'ring-2 ring-primary ring-offset-2 ring-offset-[var(--c-surface-solid)]' : 'opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
                <button type="submit" className="btn-primary ml-auto px-3 py-2 text-xs" disabled={addingSubject || !subjectName.trim()}>
                  {addingSubject ? <Spinner size={13} /> : <Plus size={14} />} Add
                </button>
              </div>
            </form>

            <div className="mt-4 border-t border-soft pt-4">
              {loading ? (
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-8 w-20 rounded-full" />
                  ))}
                </div>
              ) : subjects.length === 0 ? (
                <p className="text-xs leading-5 text-muted">No subjects yet. Add one above to organize your tasks.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {subjects.map((subject) => {
                    const color = colorOf(subject.color)
                    const count = tasks.filter((task) => task.subject_id === subject.id).length
                    return (
                      <span key={subject.id} className={`chip border px-3 py-1.5 text-xs ${color.chip}`}>
                        <span className={`h-2 w-2 rounded-full ${color.dot}`} />
                        {subject.name}
                        <span className="opacity-60">({count})</span>
                        <button
                          type="button"
                          onClick={() => setSubjectToDelete(subject)}
                          className="ml-0.5 cursor-pointer rounded p-0.5 opacity-60 transition hover:bg-black/10 hover:opacity-100"
                          aria-label={`Delete subject ${subject.name}`}
                          title="Delete subject"
                        >
                          <Trash2 size={11} />
                        </button>
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right column: add task + lists */}
        <div className="space-y-6">
          <form onSubmit={addTask} className="card p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <CalendarCheck size={15} className="text-primary" /> Add a study task
            </h3>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-[1.6fr_1fr_1fr_auto]">
              <input
                className="input"
                placeholder="Task title, e.g. Revise chapter 4 notes"
                value={taskTitle}
                onChange={(event) => setTaskTitle(event.target.value)}
                disabled={addingTask}
                aria-label="Task title"
              />
              <select
                className="input"
                value={taskSubject}
                onChange={(event) => setTaskSubject(event.target.value)}
                disabled={addingTask}
                aria-label="Task subject"
              >
                <option value="">No subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                className="input"
                value={taskDue}
                onChange={(event) => setTaskDue(event.target.value)}
                disabled={addingTask}
                aria-label="Due date"
              />
              <button type="submit" className="btn-primary" disabled={addingTask || !taskTitle.trim()}>
                {addingTask ? <Spinner size={14} /> : <Plus size={15} />}
                Add task
              </button>
            </div>
          </form>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-soft px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-ink">Upcoming &amp; pending tasks</h3>
                <p className="text-xs text-muted">Sorted by due date. Tick a task when you finish it.</p>
              </div>
              <span className="chip chip-primary">{pendingTasks.length} pending</span>
            </div>
            {loading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-14 rounded-xl" />
                ))}
              </div>
            ) : pendingTasks.length === 0 ? (
              <EmptyState
                icon={ListTodo}
                title={totalCount > 0 ? 'All caught up!' : 'No tasks yet'}
                description={
                  totalCount > 0
                    ? 'You have completed every task in your planner. Add a new one when you are ready.'
                    : 'Add a task above — set a subject and deadline, then tick it off when done.'
                }
                compact
              />
            ) : (
              <ul className="divide-y divide-soft/70">
                {pendingTasks.map((task) => {
                  const color = colorOf(task.subject_color)
                  const meta = dueMeta(task, today)
                  return (
                    <li key={task.id} className="group flex items-start gap-3 px-5 py-3.5 transition hover:bg-lavender/50">
                      <button
                        type="button"
                        onClick={() => toggleTask(task)}
                        disabled={busyTask === task.id}
                        className="mt-0.5 shrink-0 cursor-pointer text-muted/60 transition hover:text-ok disabled:opacity-50"
                        aria-label={`Mark "${task.title}" as completed`}
                        title="Mark as completed"
                      >
                        {busyTask === task.id ? <Spinner size={18} /> : <Circle size={18} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold leading-5 text-ink">{task.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
                          {task.subject_name && (
                            <span className={`chip border px-2 py-0.5 text-[10px] ${color.chip}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
                              {task.subject_name}
                            </span>
                          )}
                          <span className={`inline-flex items-center gap-1 ${meta?.tone === 'bad' ? 'font-semibold text-bad' : meta?.tone === 'warn' ? 'font-semibold text-warn' : ''}`}>
                            <Clock3 size={11} /> {task.due_date ? formatDue(task.due_date) : 'No due date'}
                          </span>
                          {meta && meta.tone !== 'muted' && (
                            <span className={`chip ${meta.tone === 'bad' ? 'chip-bad' : 'chip-warn'} px-2 py-0.5 text-[10px]`}>
                              {meta.label}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteTask(task)}
                        disabled={busyTask === task.id}
                        className="btn-icon h-8 w-8 shrink-0 text-muted opacity-0 transition hover:border-bad-border hover:text-bad focus:opacity-100 group-hover:opacity-100"
                        aria-label={`Delete task "${task.title}"`}
                        title="Delete task"
                      >
                        <Trash2 size={13} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {completedTasks.length > 0 && (
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-soft px-5 py-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <CheckCircle2 size={15} className="text-ok" /> Completed
                </h3>
                <span className="chip chip-ok">{completedTasks.length} done</span>
              </div>
              <ul className="divide-y divide-soft/70">
                {completedTasks.map((task) => {
                  const color = colorOf(task.subject_color)
                  return (
                    <li key={task.id} className="group flex items-start gap-3 px-5 py-3 transition hover:bg-lavender/40">
                      <button
                        type="button"
                        onClick={() => toggleTask(task)}
                        disabled={busyTask === task.id}
                        className="mt-0.5 shrink-0 cursor-pointer text-ok transition hover:opacity-70 disabled:opacity-50"
                        aria-label={`Mark "${task.title}" as pending`}
                        title="Mark as pending"
                      >
                        {busyTask === task.id ? <Spinner size={18} /> : <CheckCircle2 size={18} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium leading-5 text-muted line-through">{task.title}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-muted/80">
                          {task.subject_name && (
                            <span className="inline-flex items-center gap-1">
                              <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
                              <span className="text-muted">{task.subject_name}</span>
                            </span>
                          )}
                          {task.due_date && <span>Due {formatDue(task.due_date)}</span>}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteTask(task)}
                        disabled={busyTask === task.id}
                        className="btn-icon h-8 w-8 shrink-0 text-muted opacity-0 transition hover:border-bad-border hover:text-bad focus:opacity-100 group-hover:opacity-100"
                        aria-label={`Delete task "${task.title}"`}
                        title="Delete task"
                      >
                        <Trash2 size={13} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={subjectToDelete !== null}
        title="Delete this subject?"
        message={
          subjectToDelete
            ? `"${subjectToDelete.name}" will be removed from your planner. Tasks linked to it stay in your list but become unassigned.`
            : ''
        }
        confirmLabel="Delete subject"
        busy={deletingSubject}
        onConfirm={deleteSubject}
        onCancel={() => setSubjectToDelete(null)}
      />
    </div>
  )
}
