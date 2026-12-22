import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  GraduationCap,
  Languages as LanguagesIcon,
  Loader2,
  Lock,
  Mail,
  Mic,
  ShieldCheck,
  Sparkles,
  Upload,
  UserRound,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Ambient } from '../components/Ambient'
import { Logo } from '../components/Logo'
import { ScrollProgress } from '../components/ScrollProgress'
import { ThemePicker } from '../components/ThemePicker'
import { useAuth } from '../context/AuthContext'

const FEATURES = [
  {
    icon: Mic,
    title: 'Live Urdu classroom',
    text: 'Transcribed while the teacher speaks, translated the moment each sentence ends.',
  },
  {
    icon: Upload,
    title: 'Recorded lectures',
    text: 'Upload MP3 or WAV files — EchoCare transcribes, translates and writes notes.',
  },
  {
    icon: Sparkles,
    title: 'Echo AI assistant',
    text: 'Ask anything, or ask questions directly from your own saved lectures.',
  },
  {
    icon: GraduationCap,
    title: 'Study toolkit',
    text: 'MCQs, flashcards, summaries, vocabulary and a planner — all powered by AI.',
  },
]

export default function Login() {
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState<'login' | 'register'>(searchParams.get('mode') === 'register' ? 'register' : 'login')
  const nextParam = searchParams.get('next')
  const nextPath = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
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

  return (
    <div className="relative min-h-screen bg-app lg:grid lg:grid-cols-[1.08fr_1fr]">
      <Ambient />
      <ScrollProgress />

      {/* Brand showcase */}
      <section className="hero-panel relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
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
          <Logo size={44} />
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
                className="group rounded-2xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-md transition hover:border-white/30 hover:bg-white/[0.09]"
              >
                <div className="bg-brand shadow-brand flex h-9 w-9 items-center justify-center rounded-xl text-white">
                  <feature.icon size={17} />
                </div>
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
        <div className="absolute right-5 top-5 z-20 sm:right-8 sm:top-6">
          <ThemePicker />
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
              <Sparkles size={12} className="animate-sparkle" /> {mode === 'login' ? 'Welcome back' : 'Join EchoCare AI'}
            </p>
            <h2 className="text-[26px] font-extrabold tracking-tight text-ink sm:text-3xl">
              {mode === 'login' ? 'Sign in to your workspace' : 'Create your free account'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              {mode === 'login'
                ? 'Your lectures, notes, chats and planner are waiting for you.'
                : 'Start turning every lecture into notes you actually understand.'}
            </p>
          </div>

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
                }}
                className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'register' ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                Create account
              </button>
            </div>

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
          <p className="mt-3 text-center text-[11px] text-muted/70">
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1 font-semibold text-muted transition hover:text-primary"
            >
              <ShieldCheck size={12} /> Admin console
            </Link>
          </p>
        </div>
      </section>
    </div>
  )
}
