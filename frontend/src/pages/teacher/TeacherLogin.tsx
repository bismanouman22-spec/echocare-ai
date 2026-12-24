import {
  ArrowLeft,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  School,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Ambient } from '../../components/Ambient'
import { Logo } from '../../components/Logo'
import { PictoIcon } from '../../components/PictoIcon'
import { AuthMenuButton } from '../../components/AuthMenuButton'
import { ScrollProgress } from '../../components/ScrollProgress'
import { ThemePicker } from '../../components/ThemePicker'
import { Spinner } from '../../components/ui'
import { useTeacherAuth } from '../../context/TeacherAuthContext'
import { teacherApi } from '../../lib/teacherApi'
import { passwordProblem } from '../../lib/teacher'
import type { TeacherAuthStatus } from '../../lib/types'

const FEATURES = [
  {
    picto: 'teacherStudents' as const,
    title: 'Gmail enrollment',
    text: 'Enroll a whole class in seconds, send Gmail invitations and track who has joined.',
  },
  {
    picto: 'teacherLive' as const,
    title: 'Live classes & projector mode',
    text: 'Share PDF, PowerPoint, Word, Excel or images and enlarge them edge-to-edge on a projector.',
  },
  {
    picto: 'teacherTests' as const,
    title: 'Tests & integrity signals',
    text: 'Build MCQ and true/false tests, auto-grade submissions and see tab-switch alerts.',
  },
  {
    picto: 'teacherSubjects' as const,
    title: 'Subjects & students',
    text: 'Organise subjects, classes and roll numbers so the right students get the right work.',
  },
]

export default function TeacherLogin() {
  const { teacher, loading: authLoading, login, setup, register } = useTeacherAuth()
  const navigate = useNavigate()
  const [status, setStatus] = useState<TeacherAuthStatus | null>(null)
  const [statusError, setStatusError] = useState('')
  const [name, setName] = useState('')
  const [school, setSchool] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    teacherApi<TeacherAuthStatus>('/auth/status')
      .then((data) => {
        if (!cancelled) setStatus(data)
      })
      .catch((err: any) => {
        if (!cancelled) setStatusError(err?.message ?? 'Could not reach the EchoCare server.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!authLoading && teacher) {
    return <Navigate to={teacher.must_change_password ? '/teacher/security' : '/teacher'} replace />
  }

  const setupMode = Boolean(status?.setup_required)
  const registerMode = setupMode || mode === 'register'
  const switchMode = (next: 'login' | 'register') => {
    setMode(next)
    setError('')
    setPassword('')
    setConfirm('')
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (registerMode) {
      if (name.trim().length < 2) {
        setError('Please enter your full name.')
        return
      }
      if (!email.includes('@')) {
        setError('Please enter a valid email address.')
        return
      }
      const problem = passwordProblem(password)
      if (problem) {
        setError(problem)
        return
      }
      if (password !== confirm) {
        setError('The two passwords do not match.')
        return
      }
    } else {
      if (!email.includes('@')) {
        setError('Please enter your teacher email address.')
        return
      }
      if (!password) {
        setError('Please enter your password.')
        return
      }
    }
    setBusy(true)
    try {
      const profile = setupMode
        ? await setup({ name: name.trim(), email: email.trim(), password, school: school.trim() })
        : registerMode
          ? await register({ name: name.trim(), email: email.trim(), password, school: school.trim() })
          : await login(email, password)
      navigate(profile.must_change_password ? '/teacher/security' : '/teacher', { replace: true })
    } catch (err: any) {
      setError(err?.message ?? 'Could not sign in. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative min-h-screen bg-app lg:grid lg:grid-cols-[1.08fr_1fr]">
      <Ambient />
      <ScrollProgress />

      {/* Brand showcase */}
      <section
        className="relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between"
        style={{ background: 'linear-gradient(150deg, var(--hero-from, #042f2e) 0%, var(--sidebar-from, #0e4a53) 48%, var(--c-deep, #0f172a) 100%)' }}
      >
        <div className="hero-mesh" aria-hidden="true" />
        <div className="landing-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="orb -right-24 -top-24 h-96 w-96 opacity-50" style={{ background: 'radial-gradient(circle, rgba(45,212,191,0.9) 0%, transparent 70%)' }} />
        <div className="orb -bottom-32 -left-20 h-96 w-96 opacity-40" style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.75) 0%, transparent 70%)', animationDelay: '-5s' }} />
        <div className="animate-spin-slow pointer-events-none absolute -bottom-48 -right-40 h-[460px] w-[460px] rounded-full border border-dashed border-white/15" aria-hidden="true" />

        <div className="relative flex items-center gap-3">
          <Logo size={46} />
          <div>
            <p className="text-lg font-extrabold leading-tight tracking-tight">EchoCare AI</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-200/80">Teacher Panel</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-primary-100">
            <ShieldCheck size={12} /> Separate teacher panel
          </span>
        </div>

        <div className="relative max-w-xl">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold text-primary-100 backdrop-blur">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-primary-300" />
            Built for classrooms & projectors
          </p>
          <h1 className="text-[42px] font-extrabold leading-[1.1] tracking-tight">
            Run your class,
            <br />
            <span className="bg-gradient-to-r from-primary-200 via-cyan-200 to-white bg-clip-text text-transparent">not just your slides.</span>
          </h1>
          <p className="mt-5 max-w-lg text-[15px] leading-7 text-primary-50/80">
            Enroll students with their Gmail addresses, present any document in fullscreen on the projector, and run
            timed tests — all from one secure teacher workspace.
          </p>

          <div className="mt-9 grid gap-3.5 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-2xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-primary-300/40 hover:bg-white/[0.09]"
              >
                <PictoIcon name={feature.picto} size={36} />
                <p className="mt-3 text-sm font-bold">{feature.title}</p>
                <p className="mt-1 text-[12px] leading-5 text-primary-50/70">{feature.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-[11px] text-primary-100/60">
          <ShieldCheck size={13} />
          Teacher sessions are separate from student and admin accounts and expire automatically.
        </div>
      </section>

      {/* Auth panel */}
      <section className="relative z-10 flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
        <div className="absolute right-5 top-5 z-20 flex items-center gap-2 sm:right-8 sm:top-6">
          <ThemePicker />
          <AuthMenuButton />
        </div>

        <div className="w-full max-w-md animate-fade-up">
          <Link
            to="/login"
            className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-soft bg-surface-solid/70 px-3.5 py-1.5 text-[11px] font-semibold text-muted shadow-sm backdrop-blur transition hover:border-primary/50 hover:text-primary-dark"
          >
            <ArrowLeft size={13} /> Back to student sign in
          </Link>
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo size={40} />
            <div>
              <p className="text-base font-extrabold leading-tight tracking-tight">EchoCare AI</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Teacher Panel</p>
            </div>
          </div>

          <div className="mb-7">
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-dark">
              <School size={12} /> {setupMode ? 'First-time setup' : registerMode ? 'Create teacher account' : 'Teacher access'}
            </p>
            <h2 className="text-[26px] font-extrabold tracking-tight text-ink sm:text-3xl">
              {setupMode ? 'Set up the teacher panel' : registerMode ? 'Register as a teacher' : 'Teacher sign in'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {setupMode
                ? 'Create the first teacher account for this EchoCare server. After signing in you can manage classes, students, subjects, tests and live sessions.'
                : registerMode
                  ? 'Create your own teacher account in seconds and start managing classes, students, tests and live sessions — no admin approval needed.'
                  : 'Sign in with your teacher account to manage classes, present live and run tests.'}
            </p>
          </div>

          <div className="card animated-border p-6 sm:p-7">
            {!status && !statusError ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm font-medium text-muted">
                <Spinner size={18} className="text-primary" /> Checking teacher panel status…
              </div>
            ) : statusError ? (
              <div className="space-y-3 text-center">
                <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{statusError}</p>
                <p className="text-xs text-muted">Make sure the backend is running, then refresh this page.</p>
                <button type="button" className="btn-ghost w-full" onClick={() => window.location.reload()}>
                  Try again
                </button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                {!setupMode && (
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-soft bg-surface-solid/60 p-1">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                        !registerMode ? 'bg-brand-r text-white shadow-sm' : 'text-muted hover:text-ink'
                      }`}
                      disabled={busy}
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                        registerMode ? 'bg-brand-r text-white shadow-sm' : 'text-muted hover:text-ink'
                      }`}
                      disabled={busy}
                    >
                      Create account
                    </button>
                  </div>
                )}
                {registerMode && (
                  <>
                    <div>
                      <label className="label" htmlFor="teacher-name">
                        Full name
                      </label>
                      <div className="relative">
                        <UserRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                        <input
                          id="teacher-name"
                          className="input pl-10"
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          placeholder="e.g. Ms. Ayesha Khan"
                          autoComplete="name"
                          disabled={busy}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor="teacher-school">
                        School <span className="font-normal normal-case text-muted/70">(optional)</span>
                      </label>
                      <div className="relative">
                        <School size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                        <input
                          id="teacher-school"
                          className="input pl-10"
                          value={school}
                          onChange={(event) => setSchool(event.target.value)}
                          placeholder="e.g. City Grammar School"
                          autoComplete="organization"
                          disabled={busy}
                        />
                      </div>
                    </div>
                  </>
                )}
                <div>
                  <label className="label" htmlFor="teacher-email">
                    Teacher email
                  </label>
                  <div className="relative">
                    <Mail size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                    <input
                      id="teacher-email"
                      type="email"
                      className="input pl-10"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="teacher@school.edu"
                      autoComplete="username"
                      disabled={busy}
                    />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="teacher-password">
                    Password
                  </label>
                  <div className="relative">
                    <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                    <input
                      id="teacher-password"
                      type="password"
                      className="input pl-10"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={registerMode ? 'At least 8 characters with a number' : 'Your teacher password'}
                      autoComplete={registerMode ? 'new-password' : 'current-password'}
                      disabled={busy}
                    />
                  </div>
                </div>
                {registerMode && (
                  <div>
                    <label className="label" htmlFor="teacher-confirm">
                      Confirm password
                    </label>
                    <div className="relative">
                      <KeyRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                      <input
                        id="teacher-confirm"
                        type="password"
                        className="input pl-10"
                        value={confirm}
                        onChange={(event) => setConfirm(event.target.value)}
                        placeholder="Repeat your password"
                        autoComplete="new-password"
                        disabled={busy}
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{error}</p>
                )}

                <button
                  type="submit"
                  className="btn w-full bg-brand-r py-3 text-white shadow-brand hover:brightness-110 disabled:opacity-60"
                  disabled={busy}
                >
                  {busy ? <Loader2 size={18} className="animate-spin" /> : <PictoIcon name="next" size={22} />}
                  {setupMode ? 'Create teacher account & continue' : registerMode ? 'Create account & open Teacher Panel' : 'Sign in to Teacher Panel'}
                </button>
              </form>
            )}

            {status && !statusError && (
              <div className="mt-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-soft" />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Other portals</span>
                <span className="h-px flex-1 bg-soft" />
              </div>
            )}
            {status && !statusError && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link to="/login" className="btn-ghost justify-center px-3 py-2.5 text-xs">
                  <PictoIcon name="user" size={20} /> Student sign in
                </Link>
                <Link to="/admin/login" className="btn-ghost justify-center px-3 py-2.5 text-xs">
                  <PictoIcon name="shield" size={20} /> Admin console
                </Link>
              </div>
            )}
          </div>

          <p className="mt-5 text-center text-xs text-muted">
            {setupMode
              ? 'Setup is only available once. After that, teachers can register their own accounts or sign in.'
              : registerMode
                ? 'Already have a teacher account? Switch to Sign in above.'
                : 'New teacher? Choose Create account to register yourself instantly. Admins can also open the Teacher Panel from the Admin Console.'}
          </p>
        </div>
      </section>
    </div>
  )
}
