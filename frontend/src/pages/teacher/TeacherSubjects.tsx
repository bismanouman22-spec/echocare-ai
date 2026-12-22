import {
  BookMarked,
  Check,
  ClipboardList,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import type { TeacherOutletContext } from '../../components/teacher/TeacherShell'
import { Alert, ConfirmDialog, Modal, Skeleton, Spinner } from '../../components/ui'
import { SUBJECT_COLORS, formatDateTime, subjectColor } from '../../lib/teacher'
import { teacherApi } from '../../lib/teacherApi'
import type { TeacherSubject } from '../../lib/types'

export default function TeacherSubjects() {
  const { notify } = useOutletContext<TeacherOutletContext>()
  const [subjects, setSubjects] = useState<TeacherSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<TeacherSubject | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [color, setColor] = useState('violet')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  const [deleting, setDeleting] = useState<TeacherSubject | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    try {
      const data = await teacherApi<TeacherSubject[]>('/subjects')
      setSubjects(Array.isArray(data) ? data : [])
      setError('')
    } catch (err: any) {
      if (!silent) setError(err?.message ?? 'Could not load your subjects.')
      else notify(err?.message ?? 'Could not refresh subjects.', 'bad')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [notify])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setName('')
    setCode('')
    setColor(SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length]?.key ?? 'violet')
    setDescription('')
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (subject: TeacherSubject) => {
    setEditing(subject)
    setName(subject.name)
    setCode(subject.code)
    setColor(subject.color)
    setDescription(subject.description)
    setFormError('')
    setModalOpen(true)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setFormError('')
    if (name.trim().length < 2) {
      setFormError('Subject name must be at least 2 characters.')
      return
    }
    setBusy(true)
    try {
      const payload = JSON.stringify({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        color,
        description: description.trim(),
      })
      if (editing) {
        const updated = await teacherApi<TeacherSubject>(`/subjects/${editing.id}`, { method: 'PATCH', body: payload })
        setSubjects((previous) => previous.map((item) => (item.id === updated.id ? updated : item)))
        notify('Subject updated.', 'ok')
      } else {
        const created = await teacherApi<TeacherSubject>('/subjects', { method: 'POST', body: payload })
        setSubjects((previous) => [...previous, { ...created, student_count: 0, test_count: 0 }].sort((a, b) => a.name.localeCompare(b.name)))
        notify('Subject created.', 'ok')
      }
      setModalOpen(false)
    } catch (err: any) {
      setFormError(err?.message ?? 'Could not save this subject.')
    } finally {
      setBusy(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await teacherApi(`/subjects/${deleting.id}`, { method: 'DELETE' })
      setSubjects((previous) => previous.filter((item) => item.id !== deleting.id))
      notify(`${deleting.name} was deleted.`, 'ok')
      setDeleting(null)
    } catch (err: any) {
      notify(err?.message ?? 'Could not delete this subject.', 'bad')
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Subjects"
        subtitle="Organise the classes you teach. Subjects colour-code students and tests so everything is easy to find."
        actions={
          <>
            <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => void load(true)} disabled={refreshing}>
              {refreshing ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh
            </button>
            <button
              type="button"
              className="btn px-4 py-2 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
              style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
              onClick={openCreate}
            >
              <Plus size={14} /> New subject
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="bad" onDismiss={() => setError('')}>
            {error}
          </Alert>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="card p-5">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="mt-3 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-2/3" />
              <Skeleton className="mt-5 h-8 w-24" />
            </div>
          ))}
        </div>
      ) : subjects.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={BookMarked}
            title="Create your first subject"
            description="Subjects group your students and tests — for example Mathematics, Biology or Grade 10 English. Give each one a colour so it stands out at a glance."
            action={
              <button
                type="button"
                className="btn px-4 py-2 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
                style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
                onClick={openCreate}
              >
                <Plus size={14} /> New subject
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.map((subject) => {
            const meta = subjectColor(subject.color)
            return (
              <div key={subject.id} className="card card-hover relative flex flex-col overflow-hidden p-5">
                <span className={`absolute inset-x-0 top-0 h-1 ${meta.bar}`} aria-hidden="true" />
                <div className="flex items-start gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white shadow-sm ${meta.bar}`}>
                    {(subject.code || subject.name).slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[15px] font-extrabold tracking-tight text-ink">{subject.name}</h2>
                    <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {subject.code ? subject.code : 'No code'}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className="btn-icon h-8 w-8"
                      onClick={() => openEdit(subject)}
                      title="Edit subject"
                      aria-label={`Edit ${subject.name}`}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon h-8 w-8 text-bad hover:bg-bad-soft"
                      onClick={() => setDeleting(subject)}
                      title="Delete subject"
                      aria-label={`Delete ${subject.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <p className="mt-3 min-h-[40px] flex-1 text-xs leading-5 text-muted">
                  {subject.description || 'No description added yet.'}
                </p>
                <div className="mt-4 flex items-center gap-2">
                  <span className={`chip ${meta.badge} py-1 text-[10.5px]`}>
                    <Users size={11} /> {subject.student_count ?? 0} student{(subject.student_count ?? 0) === 1 ? '' : 's'}
                  </span>
                  <span className="chip chip-neutral py-1 text-[10.5px]">
                    <ClipboardList size={11} /> {subject.test_count ?? 0} test{(subject.test_count ?? 0) === 1 ? '' : 's'}
                  </span>
                </div>
                <p className="mt-3 text-[10px] text-muted">Created {formatDateTime(subject.created_at)}</p>
              </div>
            )
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!busy) setModalOpen(false)
        }}
        title={editing ? 'Edit subject' : 'New subject'}
        subtitle="Subjects colour-code your students and tests."
        icon={<BookMarked size={17} />}
        size="md"
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
            <div>
              <label className="label" htmlFor="subject-name">
                Subject name
              </label>
              <input
                id="subject-name"
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Biology"
                maxLength={80}
                disabled={busy}
                autoFocus
              />
            </div>
            <div>
              <label className="label" htmlFor="subject-code">
                Short code
              </label>
              <input
                id="subject-code"
                className="input uppercase"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="BIO"
                maxLength={20}
                disabled={busy}
              />
            </div>
          </div>
          <div>
            <span className="label">Colour</span>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLORS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setColor(option.key)}
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-white shadow-sm ring-offset-2 ring-offset-surface-solid transition ${
                    color === option.key ? 'ring-2 ring-ink/50' : 'hover:scale-105'
                  } ${option.bar}`}
                  title={option.label}
                  aria-label={option.label}
                  aria-pressed={color === option.key}
                >
                  {color === option.key && <Check size={15} />}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="subject-description">
              Description <span className="font-normal normal-case text-muted/70">(optional)</span>
            </label>
            <textarea
              id="subject-description"
              className="input min-h-[80px] resize-y"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What does this subject cover?"
              maxLength={240}
              disabled={busy}
            />
          </div>
          {formError && (
            <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{formError}</p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-ghost px-4 py-2.5 text-xs" onClick={() => setModalOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn px-4 py-2.5 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
              style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
              disabled={busy}
            >
              {busy ? <Spinner size={14} /> : <Check size={14} />}
              {editing ? 'Save changes' : 'Create subject'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this subject?"
        message={
          deleting
            ? `${deleting.name} will be removed. Students and tests stay in place but are no longer linked to this subject.`
            : ''
        }
        confirmLabel="Delete subject"
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
