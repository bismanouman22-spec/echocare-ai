import { ArrowRight, BookOpenCheck, Languages as LanguagesIcon, Loader2, Mic, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Logo } from '../components/Logo'
import { useAuth } from '../context/AuthContext'

const FEATURES = [
  {
    icon: Mic,
    title: 'Live Urdu recognition',
    text: 'Your lecture is transcribed while the teacher is speaking — no uploads, no waiting.',
  },
  {
    icon: LanguagesIcon,
    title: 'Instant translation',
    text: 'Every finished sentence is translated to English the moment it is spoken.',
  },
  {
    icon: Sparkles,
    title: 'Simple AI explanations',
    text: 'Hard concepts are explained in plain words, and study notes are generated for you.',
  },
  {
    icon: BookOpenCheck,
    title: 'Your lecture library',
    text: 'Every session is saved with transcripts, translations and notes — ready to revisit.',
  },
]

export default function Login() {
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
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
      navigate('/', { replace: true })
    } catch (err: any) {
      setError(err?.message ?? 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-lavender lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#2c1754] via-[#1c1033] to-[#120a23] p-12 text-white lg:flex">
        <div
          className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, #8b5cf6 0%, transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full opacity-30 blur-3xl"
          style={{ background: 'radial-gradient(circle, #d8b4fe 0%, transparent 70%)' }}
        />

        <div className="relative flex items-center gap-3">
          <Logo size={42} />
          <div>
            <p className="text-lg font-bold leading-tight">EchoCare AI</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-lilac/60">
              Understand Every Lecture
            </p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-lilac/80">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-mint" />
            Live classroom translation
          </p>
          <h1 className="text-4xl font-extrabold leading-[1.15] tracking-tight">
            Understand every lecture,
            <br />
            in the language you learn best.
          </h1>
          <p className="mt-4 text-[15px] leading-7 text-lilac/75">
            Your teacher speaks Urdu — EchoCare listens in real time, shows the Urdu transcript,
            translates each sentence into English, and adds a simple AI explanation so nothing
            slips away.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-sm"
              >
                <feature.icon size={18} className="text-[#c4b5fd]" />
                <p className="mt-2.5 text-sm font-semibold">{feature.title}</p>
                <p className="mt-1 text-[12px] leading-5 text-lilac/65">{feature.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-end gap-1.5">
          {[14, 26, 38, 18, 30, 42, 22, 34, 16, 28, 40, 20, 32, 14, 24].map((height, index) => (
            <span
              key={index}
              className="w-1 rounded-full bg-[#a78bfa]/50"
              style={{ height }}
            />
          ))}
          <span className="ml-3 text-[11px] text-lilac/50">Purple Dream · Built for students</span>
        </div>
      </div>

      <div className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo size={38} />
            <div>
              <p className="text-base font-bold leading-tight">EchoCare AI</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
                Understand Every Lecture
              </p>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-ink">
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {mode === 'login'
              ? 'Sign in to continue understanding your lectures.'
              : 'Start turning every lecture into notes you understand.'}
          </p>

          <div className="card mt-6 p-6">
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-lavender p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setError('')
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'login' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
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
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'register' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                Create account
              </button>
            </div>

            <form onSubmit={submit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="label" htmlFor="name">
                    Full name
                  </label>
                  <input
                    id="name"
                    className="input"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="e.g. Ayesha Khan"
                    autoComplete="name"
                  />
                </div>
              )}
              <div>
                <label className="label" htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
              <div>
                <label className="label" htmlFor="password">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  className="input"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
              </div>

              {error && (
                <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {error}
                </p>
              )}

              <button type="submit" className="btn-primary w-full" disabled={busy}>
                {busy ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <ArrowRight size={16} />
                )}
                {mode === 'login' ? 'Sign in to EchoCare' : 'Create my account'}
              </button>
            </form>
          </div>

          <p className="mt-5 text-center text-xs text-muted">
            {mode === 'login' ? 'New to EchoCare AI? ' : 'Already have an account? '}
            <button
              type="button"
              className="font-semibold text-primary hover:text-primary-dark"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setError('')
              }}
            >
              {mode === 'login' ? 'Create an account' : 'Sign in instead'}
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}