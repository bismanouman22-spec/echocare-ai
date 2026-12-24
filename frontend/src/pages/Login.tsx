import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  KeyRound,
  Languages as LanguagesIcon,
  Loader2,
  Lock,
  LogOut,
  Mail,
  School,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Ambient } from '../components/Ambient'
import { Logo } from '../components/Logo'
import { PictoIcon } from '../components/PictoIcon'
import type { PictoName } from '../components/PictoIcon'
import { AuthMenuButton } from '../components/AuthMenuButton'
import { ScrollProgress } from '../components/ScrollProgress'
import { ThemePicker } from '../components/ThemePicker'
import { useAuth } from '../context/AuthContext'
import { API_BASE } from '../lib/api'
import type { EnrollmentInvitePreview, User } from '../lib/types'

const FEATURES: { picto: PictoName; title: string; text: string }[] = [
  {
    picto: 'live',
    title: 'Live Urdu classroom',
    text: 'Transcribed while the teacher speaks, translated the moment each sentence ends.',
  },
  {
    picto: 'audio',
    title: 'Recorded lectures',
    text: 'Upload MP3 or WAV files — EchoCare transcribes, translates and writes notes.',
  },
  {
    picto: 'assistant',
    title: 'Echo AI assistant',
    text: 'Ask anything, or ask questions directly from your own saved lectures.',
  },
  {
    picto: 'tools',
    title: 'Study toolkit',
    text: 'MCQs, flashcards, summaries, vocabulary and a planner — all powered by AI.',
  },
]

interface AcceptInviteResponse {
  linked: boolean
  requires_login: boolean
  email?: string
  message?: string
  token?: string
  user?: User
}

async function publicTeacherRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body) headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch(`${API_BASE}/api/teacher${path}`, { ...options, headers })
  } catch {
    throw new Error('Cannot reach the EchoCare server. Is the backend running?')
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const data = await response.json()
      if (typeof data.detail === 'string') message = data.detail
    } catch {
      /* non-JSON error */
    }
    throw new Error(message)
  }
  return (await response.json()) as T
}

export default function Login() {
  const { login, register, user, logout, adoptSession } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState<'login' | 'register'>(searchParams.get('mode') === 'register' ? 'register' : 'login')
  const nextParam = searchParams.get('next')
  const nextPath = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const inviteParam = (searchParams.get('invite') ?? '').trim().toUpperCase()
  const [inviteOpen, setInviteOpen] = useState(Boolean(inviteParam))
  const [inviteLookup, setInviteLookup] = useState(inviteParam)
  const [inviteReload, setInviteReload] = useState(0)
  const [inviteCodeInput, setInviteCodeInput] = useState(inviteParam)
  const [invite, setInvite] = useState<EnrollmentInvitePreview | null>(null)
  const [inviteLoading, setInviteLoading] = useState(Boolean(inviteParam))
  const [inviteError, setInviteError] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [invitePassword, setInvitePassword] = useState('')
  const [inviteConfirm, setInviteConfirm] = useState('')
  const [inviteBusy, setInviteBusy] = useState(false)
  const [inviteFormError, setInviteFormError] = useState('')

  useEffect(() => {
    const code = inviteLookup.trim()
    if (!inviteOpen || !code) {
      setInvite(null)
      setInviteError('')
      setInviteLoading(false)
      return
    }
    let cancelled = false
    setInviteLoading(true)
    setInviteError('')
    publicTeacherRequest<EnrollmentInvitePreview>(`/enrollment/invite/${encodeURIComponent(code)}`)
      .then((data) => {
        if (cancelled) return
        setInvite(data)
        if (data.name) setInviteName(data.name)
      })
      .catch((err: any) => {
        if (cancelled) return
        setInvite(null)
        setInviteError(err?.message ?? 'Could not check this invitation right now.')
      })
      .finally(() => {
        if (!cancelled) setInviteLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [inviteOpen, inviteLookup, inviteReload])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setNotice('')
    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your full name.')
      return
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'login') await login(email.trim(), password)
      else await register(name.trim(), email.trim(), password)
      navigate(nextPath, { replace: true })
    } catch (err: any) {
      setError(err?.message ?? 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const leaveInvite = () => {
    setInviteOpen(false)
    setInviteLookup('')
    setInviteCodeInput('')
    setInvite(null)
    setInviteError('')
    setInviteFormError('')
    setInviteName('')
    setInvitePassword('')
    setInviteConfirm('')
    if (searchParams.get('invite')) {
      navigate(`/login${nextParam ? `?next=${encodeURIComponent(nextPath)}` : ''}`, { replace: true })
    }
  }

  const openInviteLookup = () => {
    setInviteOpen(true)
    setInviteLookup('')
    setInviteCodeInput('')
    setInvite(null)
    setInviteError('')
    setInviteFormError('')
    setNotice('')
    setError('')
  }

  const lookupInvite = (event: React.FormEvent) => {
    event.preventDefault()
    const code = inviteCodeInput.trim()
    if (!code) {
      setInviteError('Enter the enrollment code from your invitation email.')
      return
    }
    setInviteError('')
    setInviteFormError('')
    setInviteLookup(code)
    setInviteReload((count) => count + 1)
  }

  const inviteForCurrentUser = Boolean(
    user && invite?.email && user.email.trim().toLowerCase() === invite.email.trim().toLowerCase(),
  )

  const submitInvite = async (event: React.FormEvent) => {
    event.preventDefault()
    setInviteFormError('')
    if (!invite?.valid || !invite.email) return
    const code = inviteLookup.trim()
    if (user && !inviteForCurrentUser) {
      setInviteFormError(`This invitation was sent to ${invite.email}. Sign out to accept it with that account.`)
      return
    }
    if (!user) {
      if (inviteName.trim().length < 2) {
        setInviteFormError('Please enter your full name.')
        return
      }
      if (invitePassword.length < 6) {
        setInviteFormError('Password must be at least 6 characters.')
        return
      }
      if (invitePassword !== inviteConfirm) {
        setInviteFormError('Passwords do not match.')
        return
      }
    }
    setInviteBusy(true)
    try {
      const result = await publicTeacherRequest<AcceptInviteResponse>('/enrollment/accept', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name: user ? '' : inviteName.trim(),
          password: user ? '' : invitePassword,
        }),
      })
      if (user) {
        navigate('/tests', { replace: true })
        return
      }
      if (result.requires_login) {
        setMode('login')
        setEmail(result.email || invite.email || '')
        setPassword('')
        setNotice(result.message || 'Your classes are linked. Sign in with your existing password to continue.')
        setError('')
        leaveInvite()
        return
      }
      if (result.token && result.user) {
        adoptSession(result.token, result.user)
        navigate(nextPath === '/' ? '/tests' : nextPath, { replace: true })
        return
      }
      setMode('login')
      setEmail(invite.email || '')
      setNotice('Your invitation was accepted. Sign in to continue.')
      setError('')
      leaveInvite()
    } catch (err: any) {
      setInviteFormError(err?.message ?? 'Could not accept this invitation. Please try again.')
    } finally {
      setInviteBusy(false)
    }
  }

  const lookupForm = (label: string) => (
    <form onSubmit={lookupInvite} className="space-y-3">
      <div>
        <label className="label" htmlFor="invite-code">
          Enrollment code
        </label>
        <div className="relative">
          <KeyRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
          <input
            id="invite-code"
            className="input pl-10 uppercase tracking-wider"
            value={inviteCodeInput}
            onChange={(event) => setInviteCodeInput(event.target.value.toUpperCase())}
            placeholder="e.g. AB12CD34"
            autoComplete="off"
            disabled={inviteLoading || inviteBusy}
          />
        </div>
      </div>
      <button type="submit" className="btn-primary w-full py-3" disabled={inviteLoading || inviteBusy || !inviteCodeInput.trim()}>
        {inviteLoading ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
        {label}
      </button>
    </form>
  )

  const renderInviteCard = () => {
    if (!inviteLookup.trim()) {
      return (
        <div className="space-y-4">
          <p className="text-sm leading-6 text-muted">
            Enter the enrollment code from your invitation email to join your teacher's class.
          </p>
          {lookupForm('Check invitation')}
          <button
            type="button"
            className="w-full cursor-pointer text-center text-xs font-semibold text-muted transition hover:text-primary"
            onClick={() => {
              setMode('login')
              setError('')
              leaveInvite()
            }}
          >
            Back to sign in
          </button>
        </div>
      )
    }
    if (inviteLoading) {
      return (
        <div className="flex flex-col items-center gap-3 py-9 text-center">
          <Loader2 size={24} className="animate-spin text-primary" />
          <p className="text-sm font-medium text-muted">Checking your invitation…</p>
        </div>
      )
    }
    if (inviteError) {
      return (
        <div className="space-y-4">
          <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{inviteError}</p>
          {lookupForm('Try again')}
          <button
            type="button"
            className="w-full cursor-pointer text-center text-xs font-semibold text-muted transition hover:text-primary"
            onClick={() => {
              setMode('login')
              setError('')
              leaveInvite()
            }}
          >
            Back to sign in
          </button>
        </div>
      )
    }
    if (!invite) return null
    if (!invite.valid) {
      if (invite.linked) {
        return (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-ok-soft text-ok">
              <CheckCircle2 size={22} />
            </div>
            <div>
              <p className="text-sm font-bold text-ink">This invitation has already been accepted</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                {invite.email ? `${invite.email} is already linked` : 'This enrollment is already linked'} to a class
                {invite.teacher_name ? ` with ${invite.teacher_name}` : ''}. Sign in to open your live classes and tests.
              </p>
            </div>
            {user ? (
              <Link to="/tests" className="btn-primary w-full py-3">
                <ArrowRight size={16} /> Open my class tests
              </Link>
            ) : (
              <button
                type="button"
                className="btn-primary w-full py-3"
                onClick={() => {
                  setMode('login')
                  setEmail(invite.email || '')
                  setNotice('Sign in with the password for this Gmail account to open your classes.')
                  setError('')
                  leaveInvite()
                }}
              >
                <ArrowRight size={16} /> Sign in to continue
              </button>
            )}
            <button
              type="button"
              className="w-full cursor-pointer text-center text-xs font-semibold text-muted transition hover:text-primary"
              onClick={() => {
                setInvite(null)
                setInviteLookup('')
                setInviteCodeInput('')
                setInviteError('')
                setInviteFormError('')
              }}
            >
              Use a different invite code
            </button>
          </div>
        )
      }
      return (
        <div className="space-y-4">
          <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium leading-5 text-bad">
            This enrollment link is invalid or has expired. Check the code in your invitation email, or ask your teacher to
            resend the invite.
          </p>
          {lookupForm('Try another code')}
          <button
            type="button"
            className="w-full cursor-pointer text-center text-xs font-semibold text-muted transition hover:text-primary"
            onClick={() => {
              setMode('login')
              setError('')
              leaveInvite()
            }}
          >
            Back to sign in
          </button>
        </div>
      )
    }

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-soft bg-surface2/60 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Invitation from</p>
          <p className="mt-1 text-base font-extrabold tracking-tight text-ink">{invite.teacher_name || 'Your teacher'}</p>
          {invite.school && <p className="text-xs text-muted">{invite.school}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {invite.class_name && (
              <span className="chip chip-primary py-1 text-[10.5px]">
                <Users size={11} /> {invite.class_name}
              </span>
            )}
            <span className="chip chip-neutral py-1 text-[10.5px]">
              <Mail size={11} /> {invite.email}
            </span>
          </div>
        </div>

        {user ? (
          inviteForCurrentUser ? (
            <form onSubmit={submitInvite} className="space-y-4">
              <p className="rounded-xl border border-ok-border bg-ok-soft px-3.5 py-2.5 text-xs font-medium leading-5 text-ok">
                You are signed in as {user.email}. Accept to link {invite.teacher_name || 'your teacher'}'s class to your
                account.
              </p>
              {inviteFormError && (
                <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{inviteFormError}</p>
              )}
              <button type="submit" className="btn-primary w-full py-3" disabled={inviteBusy}>
                {inviteBusy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                Accept &amp; link this class
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <p className="rounded-xl border border-warn-border bg-warn-soft px-3.5 py-2.5 text-xs font-medium leading-5 text-warn">
                This invitation was sent to {invite.email}, but you are signed in as {user.email}. Sign out, then accept
                the invitation with the invited Gmail account.
              </p>
              <button type="button" className="btn-primary w-full py-3" onClick={logout}>
                <LogOut size={16} /> Sign out
              </button>
            </div>
          )
        ) : (
          <form onSubmit={submitInvite} className="space-y-4">
            <div>
              <label className="label" htmlFor="invite-name">
                Full name
              </label>
              <div className="relative">
                <UserRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                <input
                  id="invite-name"
                  className="input pl-10"
                  value={inviteName}
                  onChange={(event) => setInviteName(event.target.value)}
                  placeholder="e.g. Ayesha Khan"
                  autoComplete="name"
                  disabled={inviteBusy}
                />
              </div>
            </div>
            <div>
              <span className="label">Gmail address</span>
              <div className="flex items-center gap-2 rounded-xl border border-soft bg-surface2/60 px-3.5 py-2.5 text-sm text-muted">
                <Mail size={14} className="shrink-0" />
                <span className="truncate">{invite.email}</span>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="invite-password">
                Create a password
              </label>
              <div className="relative">
                <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                <input
                  id="invite-password"
                  type="password"
                  className="input pl-10"
                  value={invitePassword}
                  onChange={(event) => setInvitePassword(event.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  disabled={inviteBusy}
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="invite-confirm">
                Confirm password
              </label>
              <div className="relative">
                <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                <input
                  id="invite-confirm"
                  type="password"
                  className="input pl-10"
                  value={inviteConfirm}
                  onChange={(event) => setInviteConfirm(event.target.value)}
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  disabled={inviteBusy}
                />
              </div>
            </div>
            <p className="text-[11px] leading-5 text-muted">
              Already have an EchoCare account for this Gmail? Enter its password — we will link your classes and ask you to
              sign in with it.
            </p>
            {inviteFormError && (
              <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{inviteFormError}</p>
            )}
            <button type="submit" className="btn-primary w-full py-3" disabled={inviteBusy}>
              {inviteBusy ? <Loader2 size={16} className="animate-spin" /> : <ClipboardCheck size={16} />}
              Accept invitation &amp; join class
            </button>
            <p className="text-center text-xs text-muted">
              Already accepted?{' '}
              <button
                type="button"
                className="cursor-pointer font-semibold text-primary transition hover:text-primary-dark"
                onClick={() => {
                  setMode('login')
                  setEmail(invite.email || '')
                  setNotice('Sign in with your existing password to open your classes.')
                  setError('')
                  leaveInvite()
                }}
              >
                Sign in instead
              </button>
            </p>
          </form>
        )}
      </div>
    )
  }

  return (
    <div className="relative min-h-screen bg-app lg:grid lg:grid-cols-[1.08fr_1fr]">
      <Ambient />
      <ScrollProgress />

      {/* Brand showcase */}
      <section className="hero-panel relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="hero-mesh" aria-hidden="true" />
        <div className="landing-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="orb -right-24 -top-24 h-96 w-96 opacity-50" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }} />
        <div className="orb -bottom-32 -left-20 h-96 w-96 opacity-45" style={{ background: 'radial-gradient(circle, var(--grad-c) 0%, transparent 70%)', animationDelay: '-5s' }} />
        <div className="orb left-1/2 top-1/3 h-72 w-72 opacity-35" style={{ background: 'radial-gradient(circle, var(--c-primary) 0%, transparent 70%)', animationDelay: '-8s' }} />
        <div className="animate-spin-slow pointer-events-none absolute -bottom-48 -right-40 h-[460px] w-[460px] rounded-full border border-dashed border-white/15" aria-hidden="true" />
        <div
          className="animate-spin-slow pointer-events-none absolute -left-32 top-1/4 h-64 w-64 rounded-full border border-dashed border-white/10"
          style={{ animationDirection: 'reverse' }}
          aria-hidden="true"
        />

        <Link to="/" className="relative flex w-fit items-center gap-3" aria-label="Back to EchoCare AI home">
          <Logo size={46} />
          <div>
            <p className="text-lg font-extrabold leading-tight tracking-tight">EchoCare AI</p>
            <p className="hero-accent text-[10px] font-semibold uppercase tracking-[0.22em] opacity-65">Understand Every Lecture</p>
          </div>
          <span className="hero-accent ml-4 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold">
            Version 2.0
          </span>
        </Link>

        <div className="relative max-w-xl animate-fade-up">
          <p className="hero-accent mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold backdrop-blur">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-mint" />
            EchoCare AI 2.0 · AI learning platform
          </p>
          <h1 className="text-[42px] font-extrabold leading-[1.1] tracking-tight">
            Understand every lecture,
            <br />
            in the language <span className="text-gradient">you learn best.</span>
          </h1>
          <p className="hero-accent mt-5 max-w-lg text-[15px] leading-7 opacity-80">
            Your teacher speaks Urdu — EchoCare listens in real time, translates each sentence into English,
            explains it simply, and turns every lecture into notes, quizzes and flashcards.
          </p>

          <div className="mt-9 grid gap-3.5 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-2xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/[0.09]"
              >
                <PictoIcon name={feature.picto} size={36} />
                <p className="mt-3 text-sm font-bold">{feature.title}</p>
                <p className="hero-accent mt-1 text-[12px] leading-5 opacity-70">{feature.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-end gap-1.5">
          <div className="flex items-end gap-1.5">
            {[14, 26, 38, 18, 30, 42, 22, 34, 16, 28, 40, 20, 32, 14, 24, 36, 18, 28].map((height, index) => (
              <span
                key={index}
                className="w-1 rounded-full bg-gradient-to-t from-[var(--grad-a)] to-[var(--grad-c)] opacity-70"
                style={{ height, animation: `soundbar ${1 + (index % 5) * 0.18}s ease-in-out ${index * 0.08}s infinite` }}
              />
            ))}
          </div>
          <span className="hero-accent ml-3 text-[11px] opacity-50">Built for students who learn in a second language</span>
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
            to="/"
            className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-soft bg-surface-solid/70 px-3.5 py-1.5 text-[11px] font-semibold text-muted shadow-sm backdrop-blur transition hover:border-lilac hover:text-primary"
          >
            <ArrowLeft size={13} /> Back to home
          </Link>
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo size={40} />
            <div>
              <p className="text-base font-extrabold leading-tight tracking-tight">EchoCare AI</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Understand Every Lecture</p>
            </div>
          </div>

          <div className="mb-7">
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-soft bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-dark">
              {inviteOpen ? (
                <>
                  <UserCheck size={12} /> Class invitation
                </>
              ) : (
                <>
                  <Sparkles size={12} className="animate-sparkle" /> {mode === 'login' ? 'Welcome back' : 'Join EchoCare AI'}
                </>
              )}
            </p>
            <h2 className="text-[26px] font-extrabold tracking-tight text-ink sm:text-3xl">
              {inviteOpen
                ? "Join your teacher's class"
                : mode === 'login'
                  ? 'Sign in to your workspace'
                  : 'Create your free account'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {inviteOpen
                ? 'Your teacher enrolled you on EchoCare AI. Accept the invitation to unlock live classes, slides and class tests.'
                : mode === 'login'
                  ? 'Your lectures, notes, chats and planner are waiting for you.'
                  : 'Start turning every lecture into notes you actually understand.'}
            </p>
          </div>

          {inviteOpen ? (
            <div className="card animated-border p-6 sm:p-7">{renderInviteCard()}</div>
          ) : (
            <>
              <div className="card animated-border p-6 sm:p-7">
                <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-surface2 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login')
                      setError('')
                    }}
                    className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition ${
                      mode === 'login' ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register')
                      setError('')
                      setNotice('')
                    }}
                    className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition ${
                      mode === 'register' ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                {notice && (
                  <div className="mb-4 rounded-xl border border-ok-border bg-ok-soft px-3.5 py-3 text-xs font-medium leading-5 text-ok">
                    {notice}
                  </div>
                )}

                <form onSubmit={submit} className="space-y-4">
                  {mode === 'register' && (
                    <div className="animate-fade-up">
                      <label className="label" htmlFor="name">
                        Full name
                      </label>
                      <div className="relative">
                        <UserRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                        <input
                          id="name"
                          className="input pl-10"
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          placeholder="e.g. Ayesha Khan"
                          autoComplete="name"
                        />
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="label" htmlFor="email">
                      Email
                    </label>
                    <div className="relative">
                      <Mail size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                      <input
                        id="email"
                        type="email"
                        className="input pl-10"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="label" htmlFor="password">
                      Password
                    </label>
                    <div className="relative">
                      <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                      <input
                        id="password"
                        type="password"
                        className="input pl-10"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      />
                    </div>
                  </div>

                  {error && (
                    <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{error}</p>
                  )}

                  <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
                    {mode === 'login' ? 'Sign in to EchoCare' : 'Create my account'}
                  </button>
                </form>

                <div className="mt-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-soft" />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">What you get</span>
                  <span className="h-px flex-1 bg-soft" />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  {[
                    { icon: LanguagesIcon, label: 'Live translation' },
                    { icon: BookOpenCheck, label: 'AI notes' },
                    { icon: GraduationCap, label: 'Study tools' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-soft bg-surface2/60 px-2 py-2.5">
                      <item.icon size={15} className="mx-auto text-primary" />
                      <p className="mt-1.5 text-[10.5px] font-semibold text-muted">{item.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              <p className="mt-5 text-center text-xs text-muted">
                {mode === 'login' ? 'New to EchoCare AI? ' : 'Already have an account? '}
                <button
                  type="button"
                  className="cursor-pointer font-semibold text-primary transition hover:text-primary-dark"
                  onClick={() => {
                    setMode(mode === 'login' ? 'register' : 'login')
                    setError('')
                  }}
                >
                  {mode === 'login' ? 'Create an account' : 'Sign in instead'}
                </button>
              </p>
              <p className="mt-2 text-center text-xs text-muted">
                <button
                  type="button"
                  className="cursor-pointer font-semibold text-primary transition hover:text-primary-dark"
                  onClick={openInviteLookup}
                >
                  Have a class invite code?
                </button>
              </p>
            </>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-[11px] text-muted/70">
            <Link
              to="/teacher/login"
              className="inline-flex items-center gap-1 font-semibold text-muted transition hover:text-primary"
            >
              <School size={12} /> Teacher panel
            </Link>
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1 font-semibold text-muted transition hover:text-primary"
            >
              <ShieldCheck size={12} /> Admin console
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
