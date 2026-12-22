export interface SubjectColorMeta {
  key: string
  label: string
  dot: string
  badge: string
  soft: string
  bar: string
}

export const SUBJECT_COLORS: SubjectColorMeta[] = [
  { key: 'violet', label: 'Violet', dot: 'bg-violet-500', badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30', soft: 'bg-violet-500/10', bar: 'bg-violet-500' },
  { key: 'sky', label: 'Sky', dot: 'bg-sky-500', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30', soft: 'bg-sky-500/10', bar: 'bg-sky-500' },
  { key: 'emerald', label: 'Emerald', dot: 'bg-emerald-500', badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30', soft: 'bg-emerald-500/10', bar: 'bg-emerald-500' },
  { key: 'amber', label: 'Amber', dot: 'bg-amber-500', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30', soft: 'bg-amber-500/10', bar: 'bg-amber-500' },
  { key: 'rose', label: 'Rose', dot: 'bg-rose-500', badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30', soft: 'bg-rose-500/10', bar: 'bg-rose-500' },
  { key: 'cyan', label: 'Cyan', dot: 'bg-cyan-500', badge: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30', soft: 'bg-cyan-500/10', bar: 'bg-cyan-500' },
  { key: 'indigo', label: 'Indigo', dot: 'bg-indigo-500', badge: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30', soft: 'bg-indigo-500/10', bar: 'bg-indigo-500' },
  { key: 'orange', label: 'Orange', dot: 'bg-orange-500', badge: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30', soft: 'bg-orange-500/10', bar: 'bg-orange-500' },
  { key: 'slate', label: 'Slate', dot: 'bg-slate-500', badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30', soft: 'bg-slate-500/10', bar: 'bg-slate-500' },
]

export function subjectColor(key: string | null | undefined): SubjectColorMeta {
  return SUBJECT_COLORS.find((item) => item.key === key) ?? SUBJECT_COLORS[0]
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters long.'
  if (password.length > 200) return 'Password is too long.'
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.'
  }
  return null
}

export function isGmailAddress(email: string): boolean {
  const lower = email.trim().toLowerCase()
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(lower)) return false
  const domain = lower.split('@')[1]
  return domain === 'gmail.com' || domain === 'googlemail.com'
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatDayTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · ${date.toLocaleTimeString(
    undefined,
    { hour: 'numeric', minute: '2-digit' },
  )}`
}

export function toDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromDateTimeLocal(value: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString()
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  const diff = Date.now() - date.getTime()
  if (Number.isNaN(diff)) return '—'
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export interface ParsedStudentRow {
  name: string
  email: string
  roll_no: string
  class_name: string
  error?: string
}

export function parseBulkStudents(
  raw: string,
  defaults: { class_name: string; withNames: boolean },
): ParsedStudentRow[] {
  const rows: ParsedStudentRow[] = []
  const seen = new Set<string>()
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const parts = trimmed.split(/\s*[|,;\t]\s*/).map((part) => part.trim()).filter(Boolean)
    let email = ''
    let name = ''
    let roll = ''
    const emailIndex = parts.findIndex((part) => part.includes('@'))
    if (emailIndex >= 0) {
      email = parts[emailIndex].toLowerCase()
      const before = parts.slice(0, emailIndex)
      const after = parts.slice(emailIndex + 1)
      if (defaults.withNames && before.length > 0) name = before.join(' ')
      else if (!defaults.withNames && before.length > 0) roll = before[0]
      if (after.length > 0) roll = after[0]
    } else if (parts.length === 1) {
      email = parts[0].toLowerCase()
    } else {
      email = parts[parts.length - 1].toLowerCase()
      name = parts[0]
    }
    let error = ''
    if (!isGmailAddress(email)) error = 'Not a valid Gmail address'
    else if (seen.has(email)) error = 'Duplicate in this list'
    seen.add(email)
    rows.push({ name: name || '', email, roll_no: roll || '', class_name: defaults.class_name, error })
  }
  return rows
}

export function testStatusMeta(status: string): { label: string; chip: string } {
  if (status === 'published') return { label: 'Published', chip: 'chip-ok' }
  if (status === 'closed') return { label: 'Closed', chip: 'chip-warn' }
  return { label: 'Draft', chip: 'chip-neutral' }
}
