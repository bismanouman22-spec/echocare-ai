import {
  AlarmClock,
  BookMarked,
  CalendarClock,
  ClipboardList,
  FolderKanban,
  HelpCircle,
  ListChecks,
  ListTodo,
  Presentation,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface DiaryKindMeta {
  value: string
  label: string
  plural: string
  icon: LucideIcon
  chip: string
  solid: string
  ring: string
  hint: string
}

export const DIARY_KINDS: DiaryKindMeta[] = [
  {
    value: 'quiz',
    label: 'Quiz',
    plural: 'Quizzes',
    icon: HelpCircle,
    chip: 'border-violet-400/40 bg-violet-400/15 text-violet-500',
    solid: 'from-violet-500 to-purple-500',
    ring: 'text-violet-500 bg-violet-400/15',
    hint: 'Short class quiz or surprise test',
  },
  {
    value: 'test',
    label: 'Test',
    plural: 'Tests',
    icon: ListChecks,
    chip: 'border-sky-400/40 bg-sky-400/15 text-sky-500',
    solid: 'from-sky-500 to-cyan-500',
    ring: 'text-sky-500 bg-sky-400/15',
    hint: 'Class test, monthly or unit test',
  },
  {
    value: 'exam',
    label: 'Exam',
    plural: 'Exams',
    icon: AlarmClock,
    chip: 'border-rose-400/40 bg-rose-400/15 text-rose-500',
    solid: 'from-rose-500 to-pink-500',
    ring: 'text-rose-500 bg-rose-400/15',
    hint: 'Midterm, final or board exam',
  },
  {
    value: 'assignment',
    label: 'Assignment',
    plural: 'Assignments',
    icon: ClipboardList,
    chip: 'border-amber-400/40 bg-amber-400/15 text-amber-600',
    solid: 'from-amber-500 to-orange-500',
    ring: 'text-amber-600 bg-amber-400/15',
    hint: 'Written assignment or worksheet',
  },
  {
    value: 'homework',
    label: 'Homework',
    plural: 'Homework',
    icon: BookMarked,
    chip: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-600',
    solid: 'from-emerald-500 to-teal-500',
    ring: 'text-emerald-600 bg-emerald-400/15',
    hint: 'Home tasks from today’s class',
  },
  {
    value: 'project',
    label: 'Project',
    plural: 'Projects',
    icon: FolderKanban,
    chip: 'border-blue-400/40 bg-blue-400/15 text-blue-500',
    solid: 'from-blue-500 to-indigo-500',
    ring: 'text-blue-500 bg-blue-400/15',
    hint: 'Project, model or report work',
  },
  {
    value: 'presentation',
    label: 'Presentation',
    plural: 'Presentations',
    icon: Presentation,
    chip: 'border-fuchsia-400/40 bg-fuchsia-400/15 text-fuchsia-500',
    solid: 'from-fuchsia-500 to-pink-500',
    ring: 'text-fuchsia-500 bg-fuchsia-400/15',
    hint: 'Presentation, speech, viva or seminar',
  },
  {
    value: 'submission',
    label: 'Submission',
    plural: 'Submissions',
    icon: CalendarClock,
    chip: 'border-orange-400/40 bg-orange-400/15 text-orange-500',
    solid: 'from-orange-500 to-red-500',
    ring: 'text-orange-500 bg-orange-400/15',
    hint: 'Submit or hand in work / deadline',
  },
  {
    value: 'task',
    label: 'Task',
    plural: 'Tasks',
    icon: ListTodo,
    chip: 'border-cyan-400/40 bg-cyan-400/15 text-cyan-600',
    solid: 'from-cyan-500 to-sky-500',
    ring: 'text-cyan-600 bg-cyan-400/15',
    hint: 'Any other class task or activity',
  },
]

const KIND_MAP: Record<string, DiaryKindMeta> = Object.fromEntries(DIARY_KINDS.map((kind) => [kind.value, kind]))

export function kindMeta(kind: string): DiaryKindMeta {
  return KIND_MAP[kind] ?? KIND_MAP.task
}

export function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function addDaysIso(offset: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function formatDueDate(iso: string): string {
  if (!iso) return ''
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return iso
  return parsed.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

export interface DueMeta {
  label: string
  tone: 'bad' | 'warn' | 'ok' | 'muted' | 'primary'
  daysLeft: number | null
}

export function dueMeta(dueDate: string, completed = false): DueMeta {
  if (!dueDate) return { label: 'No date', tone: 'muted', daysLeft: null }
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(due.getTime())) return { label: dueDate, tone: 'muted', daysLeft: null }
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const daysLeft = Math.round((due.getTime() - start.getTime()) / 86_400_000)
  if (completed) return { label: formatDueDate(dueDate), tone: 'ok', daysLeft }
  if (daysLeft < 0) return { label: daysLeft === -1 ? 'Overdue by 1 day' : `Overdue by ${-daysLeft} days`, tone: 'bad', daysLeft }
  if (daysLeft === 0) return { label: 'Due today', tone: 'bad', daysLeft }
  if (daysLeft === 1) return { label: 'Due tomorrow', tone: 'warn', daysLeft }
  if (daysLeft === 2) return { label: 'Due in 2 days', tone: 'warn', daysLeft }
  if (daysLeft <= 7) return { label: `Due in ${daysLeft} days`, tone: 'primary', daysLeft }
  return { label: `Due ${formatDueDate(dueDate)}`, tone: 'muted', daysLeft }
}
