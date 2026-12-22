import {
  Check,
  Clock,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  School,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { Alert, ConfirmDialog, Skeleton, Spinner } from '../../components/ui'
import { useTeacherAuth } from '../../context/TeacherAuthContext'
import { formatDateTime, passwordProblem } from '../../lib/teacher'
import { setTeacherToken, teacherApi } from '../../lib/teacherApi'
import type { TeacherAuthResponse, TeacherProfile, TeacherSecurityData } from '../../lib/types'

function reasonLabel(reason: string): string {
  if (!reason) return 'Sign in'
  return reason
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export default function TeacherSecurity() {
  const { teacher, updateTeacher, logout, refresh } = useTeacherAuth()
  const navigate = useNavigate()

  const [data, setData] = useState<TeacherSecurityData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')

  const [name, setName] = useState(teacher?.name ?? '')
  const [school, setSchool] = useState(teacher?.school ?? '')
  const [phone, setPhone] = useState(teacher?.phone ?? '')
  const [profileBusy, setProfileBusy] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSaved, setProfileSaved] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordSaved, setPasswordSaved] = useState('')

  const [logoutAllOpen, setLogoutAllOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    try {
      const security = await teacherApi<TeacherSecurityData>('/security')
      setData(security)
      updateTeacher(security.teacher)
      setLoadError('')
    } catch (err: any) {
      if (!silent) setLoadError(err?.message ?? 'Could not load your security settings.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [updateTeacher])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!data?.teacher) return
    setName(data.teacher.name)
    setSchool(data.teacher.school || '')
    setPhone(data.teacher.phone || '')
  }, [data?.teacher])

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    setProfileError('')
    setProfileSaved(false)
    if (name.trim().length < 2) {
      setProfileError('Please enter your full name.')
      return
    }
    setProfileBusy(true)
    try {
      const profile = await teacherApi<TeacherProfile>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), school: school.trim(), phone: phone.trim() }),
      })
      updateTeacher(profile)
      setData((previous) => (previous ? { ...previous, teacher: profile } : previous))
      setProfileSaved(true)
      window.setTimeout(() => setProfileSaved(false), 3000)
    } catch (err: any) {
      setProfileError(err?.message ?? 'Could not save your profile.')
    } finally {
      setProfileBusy(false)
    }
  }

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault()
    setPasswordError('')
    setPasswordSaved('')
    if (!currentPassword) {
      setPasswordError('Enter your current password.')
      return
    }
    const problem = passwordProblem(newPassword)
    if (problem) {
      setPasswordError(problem)
      return
    }
    if (newPassword === currentPassword) {
      setPasswordError('Choose a password that is different from your current one.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('The two new passwords do not match.')
      return
    }
    setPasswordBusy(true)
    try {
      const result = await teacherApi<TeacherAuthResponse>('/me/password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      })
      setTeacherToken(result.token)
      updateTeacher(result.teacher)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordSaved('Password updated. Other devices have been signed out of your teacher panel.')
      await load(true)
      await refresh()
    } catch (err: any) {
      setPasswordError(err?.message ?? 'Could not change your password.')
    } finally {
      setPasswordBusy(false)
    }
  }

  const confirmLogoutAll = async () => {
    setLogoutBusy(true)
    setActionError('')
    try {
      await teacherApi('/me/logout-all', { method: 'POST' })
      setLogoutAllOpen(false)
      logout()
      navigate('/teacher/login', { replace: true })
    } catch (err: any) {
      setActionError(err?.message ?? 'Could not sign out all sessions.')
      setLogoutAllOpen(false)
    } finally {
      setLogoutBusy(false)
    }
  }

  const mustChange = Boolean(teacher?.must_change_password)
  const events = data?.events ?? []

  return (
    <div>
      <PageHeader
        title="Security"
        subtitle="Manage your teacher profile, change your password, review sign-ins and end active sessions."
        actions={
          <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => void load(true)} disabled={refreshing}>
            {refreshing ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh
          </button>
        }
      />

      {loadError && (
        <div className="mb-4">
          <Alert tone="bad" onDismiss={() => setLoadError('')}>
            {loadError}
          </Alert>
        </div>
      )}
      {mustChange && (
        <div className="mb-4">
          <Alert tone="warn">
            <strong className="font-semibold">Your account is using a temporary password.</strong> Set your own password below
            before sharing the teacher panel with students.
          </Alert>
        </div>
      )}
      {actionError && (
        <div className="mb-4">
          <Alert tone="bad" onDismiss={() => setActionError('')}>
            {actionError}
          </Alert>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {/* Profile */}
          <div className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-300">
                <UserRound size={18} />
              </span>
              <div>
                <h2 className="text-sm font-extrabold tracking-tight text-ink">Teacher profile</h2>
                <p className="text-[11.5px] text-muted">Shown to students on invitations and live classes.</p>
              </div>
            </div>
            <form onSubmit={saveProfile} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="profile-name">
                    Full name
                  </label>
                  <input
                    id="profile-name"
                    className="input"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={80}
                    disabled={profileBusy}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="profile-phone">
                    Phone <span className="font-normal normal-case text-muted/70">(optional)</span>
                  </label>
                  <input
                    id="profile-phone"
                    className="input"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="e.g. +92 300 1234567"
                    maxLength={30}
                    disabled={profileBusy}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="profile-school">
                    School <span className="font-normal normal-case text-muted/70">(optional)</span>
                  </label>
                  <div className="relative">
                    <School size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                    <input
                      id="profile-school"
                      className="input pl-10"
                      value={school}
                      onChange={(event) => setSchool(event.target.value)}
                      placeholder="e.g. City Grammar School"
                      maxLength={120}
                      disabled={profileBusy}
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="profile-email">
                    Teacher email
                  </label>
                  <input id="profile-email" className="input" value={teacher?.email ?? ''} readOnly disabled />
                  <p className="mt-1 text-[11px] text-muted">Your sign-in email cannot be changed here.</p>
                </div>
              </div>
              {profileError && (
                <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{profileError}</p>
              )}
              {profileSaved && (
                <p className="rounded-xl border border-ok-border bg-ok-soft px-3.5 py-2.5 text-xs font-medium text-ok">
                  Profile saved.
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="btn px-4 py-2.5 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
                  style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
                  disabled={profileBusy}
                >
                  {profileBusy ? <Spinner size={14} /> : <Check size={14} />} Save profile
                </button>
              </div>
            </form>
          </div>

          {/* Password */}
          <div className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-300">
                <KeyRound size={18} />
              </span>
              <div>
                <h2 className="text-sm font-extrabold tracking-tight text-ink">Change password</h2>
                <p className="text-[11.5px] text-muted">
                  Use at least 8 characters with a letter and a number. Other signed-in devices are logged out.
                </p>
              </div>
            </div>
            <form onSubmit={changePassword} className="space-y-3">
              <div>
                <label className="label" htmlFor="current-password">
                  Current password
                </label>
                <div className="relative">
                  <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                  <input
                    id="current-password"
                    type="password"
                    className="input pl-10"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    autoComplete="current-password"
                    disabled={passwordBusy}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="new-password">
                    New password
                  </label>
                  <div className="relative">
                    <KeyRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                    <input
                      id="new-password"
                      type="password"
                      className="input pl-10"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      disabled={passwordBusy}
                    />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="confirm-password">
                    Confirm new password
                  </label>
                  <div className="relative">
                    <KeyRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                    <input
                      id="confirm-password"
                      type="password"
                      className="input pl-10"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      autoComplete="new-password"
                      placeholder="Repeat new password"
                      disabled={passwordBusy}
                    />
                  </div>
                </div>
              </div>
              {passwordError && (
                <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{passwordError}</p>
              )}
              {passwordSaved && (
                <p className="rounded-xl border border-ok-border bg-ok-soft px-3.5 py-2.5 text-xs font-medium text-ok">{passwordSaved}</p>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="btn px-4 py-2.5 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]"
                  style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}
                  disabled={passwordBusy}
                >
                  {passwordBusy ? <Spinner size={14} /> : <Lock size={14} />} Update password
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="space-y-5">
          {/* Session */}
          <div className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-300">
                <ShieldCheck size={18} />
              </span>
              <div>
                <h2 className="text-sm font-extrabold tracking-tight text-ink">Current session</h2>
                <p className="text-[11.5px] text-muted">Teacher sessions are separate from student and admin accounts.</p>
              </div>
            </div>
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : (
              <>
                <dl className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-surface2/50 px-3 py-2">
                    <dt className="text-muted">Signed in</dt>
                    <dd className="font-semibold text-ink">{formatDateTime(data?.session.issued_at)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-surface2/50 px-3 py-2">
                    <dt className="text-muted">Expires</dt>
                    <dd className="font-semibold text-ink">{formatDateTime(data?.session.expires_at)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-surface2/50 px-3 py-2">
                    <dt className="text-muted">Session lifetime</dt>
                    <dd className="inline-flex items-center gap-1 font-semibold text-ink">
                      <Clock size={12} /> {data?.session.lifetime_hours ?? 12} hours
                    </dd>
                  </div>
                </dl>
                <button
                  type="button"
                  className="btn-danger mt-4 w-full justify-center px-4 py-2.5 text-xs"
                  onClick={() => setLogoutAllOpen(true)}
                >
                  <LogOut size={14} /> Sign out of all devices
                </button>
                <p className="mt-2 text-[11px] leading-5 text-muted">
                  This ends every teacher session, including this one. You will need to sign in again.
                </p>
              </>
            )}
          </div>

          {/* Security policy */}
          <div className="card p-5">
            <h2 className="text-sm font-extrabold tracking-tight text-ink">Security policy</h2>
            <p className="mt-0.5 text-[11.5px] text-muted">Automatically enforced for your teacher account.</p>
            <ul className="mt-3 space-y-2 text-xs">
              <li className="flex items-start gap-2.5 rounded-xl bg-surface2/50 px-3 py-2.5">
                <Lock size={14} className="mt-0.5 shrink-0 text-teal-500" />
                <span className="text-muted">
                  <strong className="font-semibold text-ink">Brute-force lockout:</strong> {data?.security.max_failed_attempts ?? 5}{' '}
                  failed attempts in {data?.security.lockout_minutes ?? 15} minutes locks sign-in for that period.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl bg-surface2/50 px-3 py-2.5">
                <KeyRound size={14} className="mt-0.5 shrink-0 text-teal-500" />
                <span className="text-muted">
                  <strong className="font-semibold text-ink">Password strength:</strong> at least{' '}
                  {data?.security.password_min_length ?? 8} characters including a letter and a number.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl bg-surface2/50 px-3 py-2.5">
                <Mail size={14} className="mt-0.5 shrink-0 text-teal-500" />
                <span className="text-muted">
                  <strong className="font-semibold text-ink">Gmail invitations:</strong>{' '}
                  {data?.security.smtp_configured ? (
                    <>Server email is configured — invitations are sent directly to students’ Gmail inboxes.</>
                  ) : (
                    <>
                      Server email is not configured. The panel opens a prefilled Gmail compose window and copies the invite link
                      instead. Add <code className="rounded bg-surface-solid px-1">GMAIL_SMTP_USER</code> and{' '}
                      <code className="rounded bg-surface-solid px-1">GMAIL_SMTP_APP_PASSWORD</code> to{' '}
                      <code className="rounded bg-surface-solid px-1">backend/.env</code> to send automatically.
                    </>
                  )}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Login activity */}
      <div className="card mt-5 overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-soft px-5 py-3.5">
          <div>
            <h2 className="text-sm font-extrabold tracking-tight text-ink">Recent sign-in activity</h2>
            <p className="text-[11px] text-muted">The latest {events.length} sign-in attempts for your teacher email.</p>
          </div>
          {refreshing && <Spinner size={14} className="text-teal-500" />}
        </div>
        {loading ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : events.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-muted">No sign-in activity recorded yet.</p>
        ) : (
          <ul className="max-h-[420px] divide-y divide-soft/70 overflow-y-auto">
            {events.map((event, index) => (
              <li key={`${event.created_at}-${index}`} className="flex flex-col gap-1.5 px-5 py-3 sm:flex-row sm:items-center sm:gap-3">
                <span className={`chip shrink-0 py-0.5 text-[10px] ${event.success ? 'chip-ok' : 'chip-bad'}`}>
                  {event.success ? 'Success' : 'Blocked'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink">
                    {reasonLabel(event.reason)}
                    <span className="ml-2 font-normal text-muted">· IP {event.ip}</span>
                  </p>
                  <p className="truncate text-[11px] text-muted" title={event.user_agent}>
                    {event.user_agent}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted">{formatDateTime(event.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={logoutAllOpen}
        title="Sign out of all devices?"
        message="Every active teacher session will be ended immediately, including the one you are using now. You will be taken back to the teacher sign-in page."
        confirmLabel="Sign out everywhere"
        busy={logoutBusy}
        onConfirm={() => void confirmLogoutAll()}
        onCancel={() => setLogoutAllOpen(false)}
      />
    </div>
  )
}
