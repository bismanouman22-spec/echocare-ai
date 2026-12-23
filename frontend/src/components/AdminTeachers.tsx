import {
  BookOpen,
  ClipboardList,
  KeyRound,
  Mail,
  Power,
  RefreshCw,
  School,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminApi } from '../lib/adminApi'
import { formatShortDate, initials } from '../lib/format'
import type { AdminTeacher } from '../lib/types'
import { EmptyState } from './EmptyState'
import { Alert, ConfirmDialog, Modal, Skeleton, Spinner } from './ui'

export function AdminTeachers({
  notify,
  refreshKey = 0,
}: {
  notify: (message: string, tone?: 'ok' | 'bad' | 'warn') => void
  refreshKey?: number
}) {
  const [teachers, setTeachers] = useState<AdminTeacher[]>([])
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const [addOpen, setAddOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [school, setSchool] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [resetTarget, setResetTarget] = useState<AdminTeacher | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [resetting, setResetting] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<AdminTeacher | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadTeachers = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const data = await adminApi<AdminTeacher[]>('/teachers')
      setTeachers(data)
      setError('')
      setLoaded(true)
    } catch (err: any) {
      setError(err?.message ?? 'Could not load teachers.')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadTeachers(loaded)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return teachers
    return teachers.filter((teacher) =>
      [teacher.name, teacher.email, teacher.school].join(' ').toLowerCase().includes(needle),
    )
  }, [teachers, query])

  const openAdd = () => {
    setName('')
    setEmail('')
    setPassword('')
    setSchool('')
    setFormError('')
    setAddOpen(true)
  }

  const submitAdd = async (event: React.FormEvent) => {
    event.preventDefault()
    if (saving) return
    setFormError('')
    setSaving(true)
    try {
      const created = await adminApi<AdminTeacher>('/teachers', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, school }),
      })
      setTeachers((previous) => [created, ...previous])
      setAddOpen(false)
      notify(`Teacher account created for ${created.email}`)
    } catch (err: any) {
      setFormError(err?.message ?? 'Could not create the teacher account.')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (teacher: AdminTeacher) => {
    setBusyId(teacher.id)
    try {
      const updated = await adminApi<AdminTeacher>(`/teachers/${teacher.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !teacher.is_active }),
      })
      setTeachers((previous) => previous.map((item) => (item.id === updated.id ? updated : item)))
      notify(updated.is_active ? `${updated.name} can sign in again` : `${updated.name} was deactivated and signed out`)
    } catch (err: any) {
      notify(err?.message ?? 'Could not update this teacher.', 'bad')
    } finally {
      setBusyId(null)
    }
  }

  const submitReset = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!resetTarget || resetting) return
    setResetting(true)
    try {
      const updated = await adminApi<AdminTeacher>(`/teachers/${resetTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newPassword }),
      })
      setTeachers((previous) => previous.map((item) => (item.id === updated.id ? updated : item)))
      notify(`Password reset for ${updated.email} — their old sessions were signed out`)
      setResetTarget(null)
      setNewPassword('')
    } catch (err: any) {
      notify(err?.message ?? 'Could not reset the password.', 'bad')
    } finally {
      setResetting(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await adminApi(`/teachers/${deleteTarget.id}`, { method: 'DELETE' })
      setTeachers((previous) => previous.filter((item) => item.id !== deleteTarget.id))
      notify(`Teacher ${deleteTarget.email} removed`)
      setDeleteTarget(null)
    } catch (err: any) {
      notify(err?.message ?? 'Could not delete this teacher.', 'bad')
    } finally {
      setDeleting(false)
    }
  }

  const activeCount = teachers.filter((teacher) => teacher.is_active).length
  const studentCount = teachers.reduce((sum, teacher) => sum + teacher.student_count, 0)

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary-dark">
            <Users size={18} />
          </span>
          <div>
            <p className="text-xl font-extrabold text-ink">{teachers.length}</p>
            <p className="text-[11px] font-medium text-muted">Teacher accounts</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ok-soft text-ok">
            <Power size={18} />
          </span>
          <div>
            <p className="text-xl font-extrabold text-ink">{activeCount}</p>
            <p className="text-[11px] font-medium text-muted">Active teachers</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-primary-dark">
            <UserPlus size={18} />
          </span>
          <div>
            <p className="text-xl font-extrabold text-ink">{studentCount}</p>
            <p className="text-[11px] font-medium text-muted">Enrolled students</p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <School size={15} className="text-primary" /> Teacher accounts
            </h3>
            <p className="text-xs text-muted">Create teacher logins, deactivate access, reset passwords or remove accounts.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input h-9 w-full pl-8 text-xs sm:w-48"
                placeholder="Search teachers…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search teachers"
              />
            </div>
            <button type="button" className="btn-soft h-9 px-3 text-xs" onClick={() => void loadTeachers()} disabled={loading}>
              {loading ? <Spinner size={13} /> : <RefreshCw size={13} />} Refresh
            </button>
            <button type="button" className="btn-primary h-9 px-3 text-xs" onClick={openAdd}>
              <UserPlus size={14} /> Add teacher
            </button>
          </div>
        </div>

        {error && (
          <div className="p-5">
            <Alert tone="bad">
              {error}{' '}
              <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void loadTeachers()}>
                Try again
              </button>
            </Alert>
          </div>
        )}

        {loading && !loaded ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : !error && filtered.length === 0 ? (
          <EmptyState
            icon={School}
            title={query.trim() ? 'No teachers match your search' : 'No teacher accounts yet'}
            description={
              query.trim()
                ? 'Try a different name, email or school.'
                : 'Add a teacher account to give them their own classes, students, tests and live classroom.'
            }
          />
        ) : !error ? (
          <ul className="divide-y divide-soft/70">
            {filtered.map((teacher) => (
              <li key={teacher.id} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-lavender/30 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-xs font-bold text-white">
                    {initials(teacher.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-ink">{teacher.name}</p>
                      {teacher.is_active ? (
                        <span className="chip chip-ok px-2 py-0.5 text-[10px]">Active</span>
                      ) : (
                        <span className="chip chip-bad px-2 py-0.5 text-[10px]">Deactivated</span>
                      )}
                      {teacher.must_change_password && (
                        <span className="chip chip-warn px-2 py-0.5 text-[10px]">Must change password</span>
                      )}
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
                      <span className="inline-flex items-center gap-1"><Mail size={11} /> {teacher.email}</span>
                      {teacher.school && <span className="inline-flex items-center gap-1"><School size={11} /> {teacher.school}</span>}
                      <span>Added {formatShortDate(teacher.created_at)}</span>
                      {teacher.last_login_at && <span>Last login {formatShortDate(teacher.last_login_at)}</span>}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-muted">
                      <span className="chip chip-neutral px-2 py-0.5 text-[10px]"><Users size={10} /> {teacher.student_count} students</span>
                      <span className="chip chip-neutral px-2 py-0.5 text-[10px]"><BookOpen size={10} /> {teacher.subject_count} subjects</span>
                      <span className="chip chip-neutral px-2 py-0.5 text-[10px]"><ClipboardList size={10} /> {teacher.test_count} tests</span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                  <button
                    type="button"
                    className="btn-soft px-3 py-2 text-xs"
                    onClick={() => toggleActive(teacher)}
                    disabled={busyId === teacher.id}
                  >
                    {busyId === teacher.id ? <Spinner size={13} /> : <Power size={13} />}
                    {teacher.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="btn-soft px-3 py-2 text-xs"
                    onClick={() => {
                      setResetTarget(teacher)
                      setNewPassword('')
                    }}
                  >
                    <KeyRound size={13} /> Reset password
                  </button>
                  <button
                    type="button"
                    className="btn-icon h-9 w-9 text-muted hover:bg-bad-soft hover:text-bad"
                    onClick={() => setDeleteTarget(teacher)}
                    aria-label={`Delete teacher ${teacher.email}`}
                    title="Delete teacher"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <Modal
        open={addOpen}
        onClose={() => {
          if (!saving) setAddOpen(false)
        }}
        title="Add teacher"
        subtitle="The teacher can sign in at /teacher/login right away"
        icon={<UserPlus size={17} />}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setAddOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="admin-teacher-form" className="btn-primary" disabled={saving}>
              {saving ? <Spinner size={15} /> : <UserPlus size={15} />} Create teacher
            </button>
          </div>
        }
      >
        <form id="admin-teacher-form" onSubmit={submitAdd} className="space-y-4">
          <div>
            <label className="label" htmlFor="admin-teacher-name">Full name</label>
            <input
              id="admin-teacher-name"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Teacher name"
              maxLength={80}
              disabled={saving}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="admin-teacher-email">Email</label>
              <input
                id="admin-teacher-email"
                type="email"
                className="input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="teacher@school.edu"
                autoComplete="off"
                disabled={saving}
              />
            </div>
            <div>
              <label className="label" htmlFor="admin-teacher-school">School (optional)</label>
              <input
                id="admin-teacher-school"
                className="input"
                value={school}
                onChange={(event) => setSchool(event.target.value)}
                placeholder="School or institute"
                maxLength={120}
                disabled={saving}
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="admin-teacher-password">Temporary password</label>
            <input
              id="admin-teacher-password"
              type="password"
              className="input"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              disabled={saving}
            />
            <p className="mt-1 text-[10.5px] text-muted/70">The teacher must change this password when they first sign in.</p>
          </div>
          {formError && (
            <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{formError}</p>
          )}
        </form>
      </Modal>

      <Modal
        open={resetTarget !== null}
        onClose={() => {
          if (!resetting) setResetTarget(null)
        }}
        title="Reset teacher password"
        subtitle={resetTarget ? resetTarget.email : ''}
        icon={<KeyRound size={17} />}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setResetTarget(null)} disabled={resetting}>
              Cancel
            </button>
            <button type="submit" form="admin-teacher-reset-form" className="btn-primary" disabled={resetting || newPassword.length < 8}>
              {resetting ? <Spinner size={15} /> : <KeyRound size={15} />} Reset password
            </button>
          </div>
        }
      >
        <form id="admin-teacher-reset-form" onSubmit={submitReset} className="space-y-4">
          <div>
            <label className="label" htmlFor="admin-teacher-new-password">New temporary password</label>
            <input
              id="admin-teacher-new-password"
              type="password"
              className="input"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              disabled={resetting}
            />
            <p className="mt-1 text-[10.5px] text-muted/70">
              Resetting the password immediately signs the teacher out of every device and asks them to choose a new password.
            </p>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this teacher account?"
        message={
          deleteTarget
            ? `"${deleteTarget.name}" (${deleteTarget.email}) and their classes, subjects, tests and enrolled student links will be removed. Student accounts are kept. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete teacher"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
