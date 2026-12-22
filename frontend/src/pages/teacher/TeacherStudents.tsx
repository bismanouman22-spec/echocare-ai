import {
  Check,
  Copy,
  Link2,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import type { TeacherOutletContext } from '../../components/teacher/TeacherShell'
import { Alert, ConfirmDialog, Modal, Skeleton, Spinner, Toggle } from '../../components/ui'
import { useTeacherAuth } from '../../context/TeacherAuthContext'
import {
  formatDayTime,
  isGmailAddress,
  parseBulkStudents,
  relativeTime,
  subjectColor,
} from '../../lib/teacher'
import { gmailComposeUrl, inviteLinkFor, inviteMessage, teacherApi } from '../../lib/teacherApi'
import type {
  BulkEnrollmentResult,
  InviteEmailResult,
  TeacherStudent,
  TeacherSubject,
} from '../../lib/types'

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through to legacy copy */
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

function SubjectChecks({
  subjects,
  selected,
  onChange,
}: {
  subjects: TeacherSubject[]
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  if (subjects.length === 0) {
    return (
      <p className="rounded-xl border border-soft bg-surface2/40 px-3.5 py-2.5 text-[11.5px] leading-5 text-muted">
        You have not created any subjects yet. Students can still be enrolled without a subject.
      </p>
    )
  }
  const toggle = (id: number) => {
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  }
  return (
    <div className="flex flex-wrap gap-2">
      {subjects.map((subject) => {
        const meta = subjectColor(subject.color)
        const active = selected.includes(subject.id)
        return (
          <button
            key={subject.id}
            type="button"
            onClick={() => toggle(subject.id)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition ${
              active ? meta.badge : 'border-soft bg-surface2/50 text-muted hover:border-lilac hover:text-ink'
            }`}
            aria-pressed={active}
          >
            <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
            {subject.name}
            {active && <Check size={12} />}
          </button>
        )
      })}
    </div>
  )
}

export default function TeacherStudents() {
  const { teacher } = useTeacherAuth()
  const { notify } = useOutletContext<TeacherOutletContext>()
  const [students, setStudents] = useState<TeacherStudent[]>([])
  const [subjects, setSubjects] = useState<TeacherSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string; skipped?: { email: string; reason: string }[] } | null>(null)

  // Enroll modal
  const [enrollOpen, setEnrollOpen] = useState(false)
  const [enrollTab, setEnrollTab] = useState<'single' | 'bulk'>('single')
  const [defaultClass, setDefaultClass] = useState('')
  const [defaultSubjects, setDefaultSubjects] = useState<number[]>([])
  const [singleName, setSingleName] = useState('')
  const [singleEmail, setSingleEmail] = useState('')
  const [singleRoll, setSingleRoll] = useState('')
  const [bulkRaw, setBulkRaw] = useState('')
  const [withNames, setWithNames] = useState(true)
  const [enrollBusy, setEnrollBusy] = useState(false)
  const [enrollError, setEnrollError] = useState('')

  // Edit modal
  const [editing, setEditing] = useState<TeacherStudent | null>(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editRoll, setEditRoll] = useState('')
  const [editClass, setEditClass] = useState('')
  const [editSubjects, setEditSubjects] = useState<number[]>([])
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState('')
  const [regenerating, setRegenerating] = useState(false)

  // Delete
  const [deleting, setDeleting] = useState<TeacherStudent | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  // Invites
  const [sendingId, setSendingId] = useState<number | null>(null)
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [inviteFallback, setInviteFallback] = useState<{ student: TeacherStudent; result: InviteEmailResult } | null>(null)
  const [inviteCopied, setInviteCopied] = useState(false)

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    try {
      const [studentData, subjectData] = await Promise.all([
        teacherApi<{ students: TeacherStudent[]; total: number }>('/students'),
        teacherApi<TeacherSubject[]>('/subjects'),
      ])
      setStudents(studentData.students ?? [])
      setSubjects(Array.isArray(subjectData) ? subjectData : [])
      setError('')
    } catch (err: any) {
      if (!silent) setError(err?.message ?? 'Could not load your students.')
      else notify(err?.message ?? 'Could not refresh the student list.', 'bad')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [notify])

  useEffect(() => {
    void load()
  }, [load])

  const classes = useMemo(() => {
    const set = new Set<string>()
    students.forEach((student) => {
      if (student.class_name) set.add(student.class_name)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [students])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return students.filter((student) => {
      if (query) {
        const haystack = `${student.name} ${student.email} ${student.roll_no} ${student.class_name}`.toLowerCase()
        if (!haystack.includes(query)) return false
      }
      if (classFilter !== 'all' && student.class_name !== classFilter) return false
      if (statusFilter !== 'all' && student.status !== statusFilter) return false
      if (subjectFilter !== 'all' && !student.subjects.some((subject) => String(subject.id) === subjectFilter)) return false
      return true
    })
  }, [students, search, classFilter, statusFilter, subjectFilter])

  const counts = useMemo(
    () => ({
      total: students.length,
      active: students.filter((student) => student.status === 'active').length,
      invited: students.filter((student) => student.status !== 'active').length,
    }),
    [students],
  )

  const bulkPreview = useMemo(
    () => parseBulkStudents(bulkRaw, { class_name: defaultClass.trim(), withNames }),
    [bulkRaw, defaultClass, withNames],
  )
  const bulkValid = useMemo(() => bulkPreview.filter((row) => !row.error), [bulkPreview])
  const bulkInvalid = useMemo(() => bulkPreview.filter((row) => row.error), [bulkPreview])

  const openEnroll = (tab: 'single' | 'bulk') => {
    setEnrollTab(tab)
    setEnrollError('')
    setSingleName('')
    setSingleEmail('')
    setSingleRoll('')
    setBulkRaw('')
    setDefaultClass('')
    setDefaultSubjects([])
    setWithNames(true)
    setEnrollOpen(true)
  }

  const submitEnroll = async (event: React.FormEvent) => {
    event.preventDefault()
    setEnrollError('')
    if (enrollTab === 'single') {
      if (!singleEmail.trim()) {
        setEnrollError('Enter the student’s Gmail address.')
        return
      }
      if (!isGmailAddress(singleEmail)) {
        setEnrollError('Students must be enrolled with a Gmail address (name@gmail.com or name@googlemail.com).')
        return
      }
      setEnrollBusy(true)
      try {
        const result = await teacherApi<{ student: TeacherStudent; skipped: { email: string; reason: string }[] }>(
          '/students',
          {
            method: 'POST',
            body: JSON.stringify({
              name: singleName.trim(),
              email: singleEmail.trim(),
              roll_no: singleRoll.trim(),
              class_name: defaultClass.trim(),
              subject_ids: defaultSubjects,
            }),
          },
        )
        setEnrollOpen(false)
        setNotice({
          tone: result.student.status === 'active' ? 'ok' : 'ok',
          text:
            result.student.status === 'active'
              ? `${result.student.name} already had an EchoCare account and is now enrolled in your class.`
              : `${result.student.name} was enrolled. Share the invite link so they can set a password and join.`,
        })
        notify('Student enrolled.', 'ok')
        await load(true)
      } catch (err: any) {
        setEnrollError(err?.message ?? 'Could not enroll this student.')
      } finally {
        setEnrollBusy(false)
      }
      return
    }

    if (bulkPreview.length === 0 || bulkValid.length === 0) {
      setEnrollError('Paste at least one valid Gmail address (one student per line).')
      return
    }
    setEnrollBusy(true)
    try {
      const result = await teacherApi<BulkEnrollmentResult>('/students/bulk', {
        method: 'POST',
        body: JSON.stringify({
          students: bulkValid.map((row) => ({
            name: row.name,
            email: row.email,
            roll_no: row.roll_no,
            class_name: row.class_name,
            subject_ids: [],
          })),
          default_class_name: defaultClass.trim(),
          default_subject_ids: defaultSubjects,
        }),
      })
      setEnrollOpen(false)
      setNotice({
        tone: result.skipped_count > 0 ? 'warn' : 'ok',
        text: `${result.created_count} student${result.created_count === 1 ? '' : 's'} enrolled${
          result.skipped_count > 0 ? ` · ${result.skipped_count} skipped` : ''
        }.`,
        skipped: result.skipped,
      })
      notify(`${result.created_count} student${result.created_count === 1 ? '' : 's'} enrolled.`, 'ok')
      await load(true)
    } catch (err: any) {
      setEnrollError(err?.message ?? 'Could not enroll these students.')
    } finally {
      setEnrollBusy(false)
    }
  }

  const openEdit = (student: TeacherStudent) => {
    setEditing(student)
    setEditName(student.name)
    setEditEmail(student.email)
    setEditRoll(student.roll_no)
    setEditClass(student.class_name)
    setEditSubjects(student.subjects.map((subject) => subject.id))
    setEditError('')
  }

  const submitEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setEditError('')
    if (!isGmailAddress(editEmail)) {
      setEditError('Please use a valid Gmail address.')
      return
    }
    setEditBusy(true)
    try {
      const data = await teacherApi<{ student: TeacherStudent }>(`/students/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          email: editEmail.trim(),
          roll_no: editRoll.trim(),
          class_name: editClass.trim(),
          subject_ids: editSubjects,
        }),
      })
      setStudents((previous) => previous.map((item) => (item.id === data.student.id ? data.student : item)))
      if (editing) setEditing(data.student)
      notify('Student updated.', 'ok')
      setEditing(null)
    } catch (err: any) {
      setEditError(err?.message ?? 'Could not update this student.')
    } finally {
      setEditBusy(false)
    }
  }

  const regenerateInvite = async () => {
    if (!editing) return
    setRegenerating(true)
    setEditError('')
    try {
      const data = await teacherApi<{ student: TeacherStudent }>(`/students/${editing.id}/invite/regenerate`, { method: 'POST' })
      setStudents((previous) => previous.map((item) => (item.id === data.student.id ? data.student : item)))
      setEditing(data.student)
      notify('New invite code generated. The old link no longer works.', 'ok')
    } catch (err: any) {
      setEditError(err?.message ?? 'Could not regenerate the invite code.')
    } finally {
      setRegenerating(false)
    }
  }

  const copyInvite = async (student: TeacherStudent) => {
    if (!student.invite_code) return
    const ok = await copyText(inviteLinkFor(student.invite_code))
    if (ok) {
      setCopiedId(student.id)
      window.setTimeout(() => setCopiedId((current) => (current === student.id ? null : current)), 1800)
      notify('Invite link copied.', 'ok')
    } else {
      notify('Could not copy automatically. Open the student to regenerate and copy the link.', 'bad')
    }
  }

  const sendInvite = async (student: TeacherStudent) => {
    if (!student.invite_code) return
    setSendingId(student.id)
    try {
      const result = await teacherApi<InviteEmailResult>(`/students/${student.id}/invite/email`, {
        method: 'POST',
        body: JSON.stringify({ origin: window.location.origin }),
      })
      if (result.sent) {
        notify(`Invitation email sent to ${result.to}.`, 'ok')
        await load(true)
      } else {
        setInviteCopied(false)
        setInviteFallback({ student, result })
        const ok = await copyText(result.invite_link)
        setInviteCopied(ok)
        if (!ok) notify('Server email is not configured. Use the Gmail compose window to send the invite.', 'warn')
        else notify('Server email is not configured — invite link copied. Send it with Gmail.', 'warn')
      }
    } catch (err: any) {
      notify(err?.message ?? 'Could not send the invitation.', 'bad')
    } finally {
      setSendingId(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await teacherApi(`/students/${deleting.id}`, { method: 'DELETE' })
      setStudents((previous) => previous.filter((item) => item.id !== deleting.id))
      notify(`${deleting.name} was removed from your class.`, 'ok')
      if (editing?.id === deleting.id) setEditing(null)
      setDeleting(null)
    } catch (err: any) {
      notify(err?.message ?? 'Could not remove this student.', 'bad')
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Students"
        subtitle="Enroll students with their Gmail addresses, invite them to join EchoCare and organise them by class and subject."
        actions={
          <>
            <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => void load(true)} disabled={refreshing}>
              {refreshing ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh
            </button>
            <button type="button" className="btn-soft px-3.5 py-2 text-xs" onClick={() => openEnroll('single')}>
              <UserPlus size={14} /> Add student
            </button>
            <button
              type="button"
              className="btn px-4 py-2 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
              style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
              onClick={() => openEnroll('bulk')}
            >
              <Plus size={14} /> Bulk enroll via Gmail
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
      {notice && (
        <div className="mb-4">
          <Alert tone={notice.tone} onDismiss={() => setNotice(null)}>
            <div>{notice.text}</div>
            {notice.skipped && notice.skipped.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs">
                {notice.skipped.slice(0, 12).map((item, index) => (
                  <li key={`${item.email}-${index}`}>
                    <strong className="font-semibold">{item.email || 'Blank'}</strong> — {item.reason}
                  </li>
                ))}
                {notice.skipped.length > 12 && <li>…and {notice.skipped.length - 12} more</li>}
              </ul>
            )}
          </Alert>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Total students', value: counts.total, hint: 'Enrolled in your classes' },
          { label: 'Active accounts', value: counts.active, hint: 'Already signed in with Gmail' },
          { label: 'Pending invites', value: counts.invited, hint: 'Waiting to accept your invite' },
        ].map((item) => (
          <div key={item.label} className="card p-4">
            <p className="text-2xl font-extrabold tracking-tight text-ink">{loading ? '—' : item.value}</p>
            <p className="mt-0.5 text-xs font-semibold text-ink/80">{item.label}</p>
            <p className="text-[11px] text-muted">{item.hint}</p>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-soft p-4 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
            <input
              className="input pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, Gmail, roll number or class…"
              aria-label="Search students"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select className="input w-auto min-w-[130px] py-2 text-xs" value={classFilter} onChange={(event) => setClassFilter(event.target.value)} aria-label="Filter by class">
              <option value="all">All classes</option>
              {classes.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select className="input w-auto min-w-[130px] py-2 text-xs" value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)} aria-label="Filter by subject">
              <option value="all">All subjects</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
            <select className="input w-auto min-w-[120px] py-2 text-xs" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
              <option value="all">Any status</option>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : students.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Enroll your first students"
            description="Add students with their Gmail addresses. Paste a whole class list at once — students who already use EchoCare are linked instantly, and new students get an invite link."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" className="btn-soft px-4 py-2 text-xs" onClick={() => openEnroll('single')}>
                  <UserPlus size={14} /> Add student
                </button>
                <button type="button" className="btn-primary px-4 py-2 text-xs" onClick={() => openEnroll('bulk')}>
                  <Plus size={14} /> Bulk enroll via Gmail
                </button>
              </div>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={Search}
            title="No students match these filters"
            description="Try a different search term, class, subject or status."
            action={
              <button
                type="button"
                className="btn-soft px-4 py-2 text-xs"
                onClick={() => {
                  setSearch('')
                  setClassFilter('all')
                  setSubjectFilter('all')
                  setStatusFilter('all')
                }}
              >
                Clear filters
              </button>
            }
          />
        ) : (
          <ul className="divide-y divide-soft/70">
            {filtered.map((student) => {
              const active = student.status === 'active'
              return (
                <li key={student.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-500/15 text-xs font-bold text-teal-700 dark:text-teal-300">
                      {(student.name || student.email).slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="truncate text-[13.5px] font-bold text-ink">{student.name}</p>
                        <span className={`chip py-0.5 text-[10px] ${active ? 'chip-ok' : 'chip-warn'}`}>
                          {active ? 'Active' : 'Invite pending'}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted">{student.email}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {student.class_name && <span className="chip chip-neutral py-0.5 text-[10px]">{student.class_name}</span>}
                        {student.roll_no && <span className="chip chip-neutral py-0.5 text-[10px]">Roll {student.roll_no}</span>}
                        {student.subjects.map((subject) => {
                          const meta = subjectColor(subject.color)
                          return (
                            <span key={subject.id} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                              {subject.name}
                            </span>
                          )
                        })}
                        <span className="text-[10px] text-muted">Added {relativeTime(student.created_at)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                    {student.invite_code && (
                      <>
                        <button
                          type="button"
                          className="btn-soft px-2.5 py-1.5 text-[11px]"
                          onClick={() => void sendInvite(student)}
                          disabled={sendingId === student.id}
                          title="Send the enrollment invitation to their Gmail address"
                        >
                          {sendingId === student.id ? <Spinner size={12} /> : <Mail size={12} />} Send invite
                        </button>
                        <button
                          type="button"
                          className="btn-icon h-8 w-8"
                          onClick={() => void copyInvite(student)}
                          title="Copy invite link"
                          aria-label={`Copy invite link for ${student.name}`}
                        >
                          {copiedId === student.id ? <Check size={14} className="text-ok" /> : <Link2 size={14} />}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn-icon h-8 w-8"
                      onClick={() => openEdit(student)}
                      title="Edit student"
                      aria-label={`Edit ${student.name}`}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon h-8 w-8 text-bad hover:bg-bad-soft"
                      onClick={() => setDeleting(student)}
                      title="Remove from class"
                      aria-label={`Remove ${student.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {!loading && students.length > 0 && (
          <div className="border-t border-soft px-4 py-2.5 text-[11px] text-muted">
            Showing {filtered.length} of {students.length} student{students.length === 1 ? '' : 's'}
          </div>
        )}
      </div>

      {/* Enroll modal */}
      <Modal
        open={enrollOpen}
        onClose={() => {
          if (!enrollBusy) setEnrollOpen(false)
        }}
        title="Enroll students with Gmail"
        subtitle="Students sign in (or create an account) with the same Gmail address to join your class."
        icon={<UserPlus size={17} />}
        size="lg"
      >
        <div className="mb-4 flex gap-2 rounded-xl bg-surface2/70 p-1">
          {(
            [
              { key: 'single', label: 'One student' },
              { key: 'bulk', label: 'Paste class list' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setEnrollTab(tab.key)
                setEnrollError('')
              }}
              className={`flex-1 cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition ${
                enrollTab === tab.key ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={submitEnroll} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="enroll-class">
                Class / section <span className="font-normal normal-case text-muted/70">(optional)</span>
              </label>
              <input
                id="enroll-class"
                className="input"
                value={defaultClass}
                onChange={(event) => setDefaultClass(event.target.value)}
                placeholder="e.g. Grade 10-A"
                list="teacher-class-options"
                maxLength={60}
                disabled={enrollBusy}
              />
              <datalist id="teacher-class-options">
                {classes.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
            <div className="sm:pt-[26px]">
              <p className="mb-1.5 text-[11px] text-muted">Live classes and tests can be scoped to this class.</p>
            </div>
          </div>
          <div>
            <span className="label">Subjects</span>
            <SubjectChecks subjects={subjects} selected={defaultSubjects} onChange={setDefaultSubjects} />
          </div>

          {enrollTab === 'single' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="enroll-email">
                  Student Gmail address
                </label>
                <input
                  id="enroll-email"
                  type="email"
                  className="input"
                  value={singleEmail}
                  onChange={(event) => setSingleEmail(event.target.value)}
                  placeholder="student@gmail.com"
                  autoComplete="off"
                  disabled={enrollBusy}
                />
              </div>
              <div>
                <label className="label" htmlFor="enroll-name">
                  Full name <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <input
                  id="enroll-name"
                  className="input"
                  value={singleName}
                  onChange={(event) => setSingleName(event.target.value)}
                  placeholder="Derived from Gmail if left blank"
                  disabled={enrollBusy}
                />
              </div>
              <div>
                <label className="label" htmlFor="enroll-roll">
                  Roll number <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <input
                  id="enroll-roll"
                  className="input"
                  value={singleRoll}
                  onChange={(event) => setSingleRoll(event.target.value)}
                  placeholder="e.g. 14"
                  disabled={enrollBusy}
                />
              </div>
            </div>
          ) : (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="label mb-0" htmlFor="enroll-bulk">
                  Student list
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-muted">
                  {withNames ? 'Name | email | roll' : 'email | roll'}
                  <Toggle checked={withNames} onChange={setWithNames} label="Lines include names" disabled={enrollBusy} />
                </label>
              </div>
              <textarea
                id="enroll-bulk"
                className="input min-h-[132px] resize-y font-mono text-xs leading-6"
                value={bulkRaw}
                onChange={(event) => setBulkRaw(event.target.value)}
                placeholder={
                  withNames
                    ? 'Ayesha Khan | ayesha.khan@gmail.com | 14\nAli Raza | ali.raza@gmail.com | 15\nsara@gmail.com | 16'
                    : 'ayesha.khan@gmail.com | 14\nali.raza@gmail.com | 15\nsara@gmail.com'
                }
                disabled={enrollBusy}
                spellCheck={false}
              />
              <p className="mt-1.5 text-[11px] leading-5 text-muted">
                One student per line. Separate columns with <code className="rounded bg-surface2 px-1">|</code>, comma, semicolon or
                tab. Only Gmail addresses are accepted. Up to 200 students at once.
              </p>
              {bulkPreview.length > 0 && (
                <div className="mt-3 overflow-hidden rounded-xl border border-soft">
                  <div className="flex flex-wrap items-center gap-2 border-b border-soft bg-surface2/50 px-3 py-2 text-[11px] font-semibold">
                    <span className="text-ok">{bulkValid.length} ready</span>
                    {bulkInvalid.length > 0 && <span className="text-bad">{bulkInvalid.length} need attention</span>}
                  </div>
                  <ul className="max-h-44 divide-y divide-soft/60 overflow-y-auto">
                    {bulkPreview.slice(0, 60).map((row, index) => (
                      <li key={`${row.email}-${index}`} className="flex items-center gap-2 px-3 py-1.5 text-[11.5px]">
                        <span className="w-5 shrink-0 text-right text-[10px] text-muted">{index + 1}</span>
                        <span className="min-w-0 flex-1 truncate">
                          {row.name ? <strong className="font-semibold text-ink">{row.name}</strong> : <span className="text-muted">No name</span>}
                          <span className="mx-1.5 text-muted/40">·</span>
                          <span className={row.error ? 'text-bad' : 'text-muted'}>{row.email || '—'}</span>
                          {row.roll_no && <span className="ml-1.5 text-muted">· Roll {row.roll_no}</span>}
                        </span>
                        {row.error ? (
                          <span className="shrink-0 text-[10px] font-semibold text-bad">{row.error}</span>
                        ) : (
                          <Check size={12} className="shrink-0 text-ok" />
                        )}
                      </li>
                    ))}
                    {bulkPreview.length > 60 && (
                      <li className="px-3 py-2 text-[11px] text-muted">…and {bulkPreview.length - 60} more lines</li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          )}

          {enrollError && (
            <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{enrollError}</p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-ghost px-4 py-2.5 text-xs" onClick={() => setEnrollOpen(false)} disabled={enrollBusy}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn px-4 py-2.5 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
              style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
              disabled={enrollBusy || (enrollTab === 'bulk' && bulkValid.length === 0)}
            >
              {enrollBusy ? <Spinner size={14} /> : <UserPlus size={14} />}
              {enrollBusy
                ? 'Enrolling…'
                : enrollTab === 'single'
                  ? 'Enroll student'
                  : `Enroll ${bulkValid.length || ''} student${bulkValid.length === 1 ? '' : 's'}`.trim()}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => {
          if (!editBusy) setEditing(null)
        }}
        title={editing ? `Edit ${editing.name}` : 'Edit student'}
        subtitle={editing ? `Enrolled ${formatDayTime(editing.created_at)}` : undefined}
        icon={<Pencil size={17} />}
        size="lg"
      >
        {editing && (
          <form onSubmit={submitEdit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="edit-name">
                  Full name
                </label>
                <input
                  id="edit-name"
                  className="input"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  disabled={editBusy}
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-email">
                  Gmail address
                </label>
                <input
                  id="edit-email"
                  type="email"
                  className="input"
                  value={editEmail}
                  onChange={(event) => setEditEmail(event.target.value)}
                  disabled={editBusy}
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-roll">
                  Roll number
                </label>
                <input
                  id="edit-roll"
                  className="input"
                  value={editRoll}
                  onChange={(event) => setEditRoll(event.target.value)}
                  disabled={editBusy}
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-class">
                  Class / section
                </label>
                <input
                  id="edit-class"
                  className="input"
                  value={editClass}
                  onChange={(event) => setEditClass(event.target.value)}
                  list="teacher-class-options"
                  maxLength={60}
                  disabled={editBusy}
                />
              </div>
            </div>
            <div>
              <span className="label">Subjects</span>
              <SubjectChecks subjects={subjects} selected={editSubjects} onChange={setEditSubjects} />
            </div>

            {editing.invite_code ? (
              <div className="rounded-xl border border-soft bg-surface2/50 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Enrollment invite</p>
                <p className="mt-1.5 break-all rounded-lg bg-surface-solid px-2.5 py-1.5 font-mono text-[11px] text-ink">
                  {inviteLinkFor(editing.invite_code)}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-soft px-2.5 py-1.5 text-[11px]"
                    onClick={() => void copyInvite(editing)}
                  >
                    {copiedId === editing.id ? <Check size={12} /> : <Copy size={12} />} Copy link
                  </button>
                  <button
                    type="button"
                    className="btn-soft px-2.5 py-1.5 text-[11px]"
                    onClick={() => void sendInvite(editing)}
                    disabled={sendingId === editing.id}
                  >
                    {sendingId === editing.id ? <Spinner size={12} /> : <Mail size={12} />} Send via Gmail
                  </button>
                  <button
                    type="button"
                    className="btn-ghost px-2.5 py-1.5 text-[11px]"
                    onClick={() => void regenerateInvite()}
                    disabled={regenerating}
                  >
                    {regenerating ? <Spinner size={12} /> : <RefreshCw size={12} />} New code
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-5 text-muted">
                  Enrollment code: <strong className="font-mono text-ink">{editing.invite_code}</strong>. The student enters this
                  code on the sign-in page to link their Gmail account to your class.
                </p>
              </div>
            ) : (
              <p className="rounded-xl border border-ok-border bg-ok-soft/50 px-3.5 py-2.5 text-[11.5px] leading-5 text-muted">
                This student already has an EchoCare account and is linked — they can join your live classes and tests by signing
                in with {editing.email}.
              </p>
            )}

            {editError && (
              <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{editError}</p>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-ghost px-4 py-2.5 text-xs" onClick={() => setEditing(null)} disabled={editBusy}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn px-4 py-2.5 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
                style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
                disabled={editBusy}
              >
                {editBusy ? <Spinner size={14} /> : <Check size={14} />} Save changes
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Invite fallback modal */}
      <Modal
        open={Boolean(inviteFallback)}
        onClose={() => setInviteFallback(null)}
        title="Send the Gmail invitation"
        subtitle="Automatic email is not configured on the server — send the prepared invite from your own Gmail."
        icon={<Mail size={17} />}
        size="md"
      >
        {inviteFallback && (
          <div className="space-y-3">
            <div>
              <label className="label" htmlFor="invite-link">
                Invite link
              </label>
              <div className="flex gap-2">
                <input id="invite-link" className="input font-mono text-[11px]" readOnly value={inviteFallback.result.invite_link} />
                <button
                  type="button"
                  className="btn-soft shrink-0 px-3 py-2 text-xs"
                  onClick={async () => {
                    const ok = await copyText(inviteFallback.result.invite_link)
                    setInviteCopied(ok)
                    notify(ok ? 'Invite link copied.' : 'Could not copy the link.', ok ? 'ok' : 'bad')
                  }}
                >
                  {inviteCopied ? <Check size={13} /> : <Copy size={13} />} Copy
                </button>
              </div>
            </div>
            <div>
              <span className="label">Message preview</span>
              <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl border border-soft bg-surface2/50 p-3 font-sans text-[11.5px] leading-5 text-muted">
                {inviteMessage(teacher?.name ?? 'Your teacher', inviteFallback.student)}
              </pre>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-ghost px-4 py-2.5 text-xs" onClick={() => setInviteFallback(null)}>
                Close
              </button>
              <a
                className="btn px-4 py-2.5 text-xs text-white no-underline shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
                style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
                href={inviteFallback.result.compose_url || gmailComposeUrl(teacher?.name ?? 'Your teacher', inviteFallback.student)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Mail size={14} /> Open Gmail compose
              </a>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Remove student from your class?"
        message={
          deleting
            ? `${deleting.name} (${deleting.email}) will be removed from your class and will no longer see your live classes or tests. Their EchoCare account is not deleted.`
            : ''
        }
        confirmLabel="Remove student"
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
