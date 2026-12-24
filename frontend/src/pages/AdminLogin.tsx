import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Ambient } from '../components/Ambient'
import { Logo } from '../components/Logo'
import { PictoIcon } from '../components/PictoIcon'
import type { PictoName } from '../components/PictoIcon'
import { AuthMenuButton } from '../components/AuthMenuButton'
import { ScrollProgress } from '../components/ScrollProgress'
import { ThemePicker } from '../components/ThemePicker'
import { adminApi, setAdminProfile, setAdminToken } from '../lib/adminApi'
import type { AdminLoginResponse } from '../lib/types'

const FEATURES: { picto: PictoName; title: string; text: string }[] = [
  {
    picto: 'adminUsers',
    title: 'Users overview',
    text: 'Total registered students, full user list and engagement at a glance.',
  },
  {
    picto: 'adminChats',
    title: 'All conversations',
    text: 'Browse every Echo AI chat and read the full message history.',
  },
  {
    picto: 'adminTracker',
    title: 'Mood tracker insights',
    text: 'See how students feel day to day with mood distribution and trends.',
  },
  {
    picto: 'adminDiary',
    title: 'Student journals',
    text: 'Review reflections and notes students keep in their private journal.',
  },
]

export default function AdminLogin() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!email.includes('@')) {
      setError('Please enter the admin email address.')
      return
    }
    if (!password) {
      setError('Please enter the admin password.')
      return
    }
    setBusy(true)
    try {
      const result = await adminApi<AdminLoginResponse>('/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      })
      setAdminToken(result.token)
      setAdminProfile(result.admin)
      navigate('/admin', { replace: true })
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
      <section className="hero-panel relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="hero-mesh" aria-hidden="true" />
        <div className="landing-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="orb -right-24 -top-24 h-96 w-96 opacity-50" style={{ background: 'radial-gradient(circle, var(--grad-c) 0%, transparent 70%)' }} />
        <div className="orb -bottom-32 -left-20 h-96 w-96 opacity-45" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)', animationDelay: '-5s' }} />
        <div className="orb left-1/2 top-1/3 h-72 w-72 opacity-35" style={{ background: 'radial-gradient(circle, var(--grad-a) 0%, transparent 70%)', animationDelay: '-8s' }} />
        <div className="animate-spin-slow pointer-events-none absolute -bottom-48 -right-40 h-[460px] w-[460px] rounded-full border border-dashed border-white/15" aria-hidden="true" />
        <div
          className="animate-spin-slow pointer-events-none absolute -left-32 top-1/4 h-64 w-64 rounded-full border border-dashed border-white/10"
          style={{ animationDirection: 'reverse' }}
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3">
          <Logo size={46} />
          <div>
            <p className="text-lg font-extrabold leading-tight tracking-tight">EchoCare AI</p>
            <p className="hero-accent text-[10px] font-semibold uppercase tracking-[0.22em] opacity-65">Admin Console</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 hero-accent rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold">
            <ShieldCheck size={12} /> Restricted access
          </span>
        </div>

        <div className="relative max-w-xl">
          <p className="mb-5 inline-flex items-center gap-2 hero-accent rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold backdrop-blur">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-[#f472b6]" />
            EchoCare AI · Administration
          </p>
          <h1 className="text-[42px] font-extrabold leading-[1.1] tracking-tight">
            One calm place to
            <br />
            <span className="text-gradient">oversee the platform.</span>
          </h1>
          <p className="mt-5 max-w-lg hero-accent text-[15px] leading-7 opacity-80">
            Monitor registered students, manage student accounts, review AI conversations, and understand how learners are feeling —
            all from a secure console built for the EchoCare team.
          </p>

          <div className="mt-9 grid gap-3.5 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-2xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/[0.09]"
              >
                <PictoIcon name={feature.picto} size={36} />
                <p className="mt-3 text-sm font-bold">{feature.title}</p>
                <p className="mt-1 hero-accent text-[12px] leading-5 opacity-70">{feature.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative hero-accent flex items-center gap-2 text-[11px] opacity-50">
          <ShieldCheck size={13} />
          Admin sessions are separate from student accounts and expire automatically.
        </div>
      </section>

      {/* Admin auth panel */}
      <section className="relative z-10 flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
        <div className="absolute right-5 top-5 z-20 flex items-center gap-2 sm:right-8 sm:top-6">
          <ThemePicker />
          <AuthMenuButton />
        </div>

        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo size={40} />
            <div>
              <p className="text-base font-extrabold leading-tight tracking-tight">EchoCare AI</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Admin Console</p>
            </div>
          </div>

          <div className="mb-7">
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-soft bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-dark">
              <ShieldCheck size={12} className="animate-sparkle" /> Admin access
            </p>
            <h2 className="text-[26px] font-extrabold tracking-tight text-ink sm:text-3xl">Admin sign in</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              This console is for EchoCare administrators only. Use your admin credentials to continue.
            </p>
          </div>

          <div className="card animated-border p-6 sm:p-7">
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="label" htmlFor="admin-email">
                  Admin email
                </label>
                <div className="relative">
                  <Mail size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                  <input
                    id="admin-email"
                    type="email"
                    className="input pl-10"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="admin@echocare.ai"
                    autoComplete="username"
                    disabled={busy}
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="admin-password">
                  Password
                </label>
                <div className="relative">
                  <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                  <input
                    id="admin-password"
                    type="password"
                    className="input pl-10"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Your admin password"
                    autoComplete="current-password"
                    disabled={busy}
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{error}</p>
              )}

              <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
                Sign in to Admin Console
              </button>
            </form>

            <div className="mt-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-soft" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Not an admin?</span>
              <span className="h-px flex-1 bg-soft" />
            </div>
            <Link
              to="/login"
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-soft bg-surface2/60 px-4 py-2.5 text-xs font-semibold text-muted transition hover:border-lilac hover:text-ink"
            >
              <ArrowLeft size={13} /> Back to student sign in
            </Link>
          </div>

          <p className="mt-5 text-center text-xs text-muted">
            Admin credentials are configured by the EchoCare team and never shared with student accounts.
          </p>
        </div>
      </section>
    </div>
  )
}
