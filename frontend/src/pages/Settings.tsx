import {
  CheckCircle2,
  CircleAlert,
  Cog,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Server,
  UserRound,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { formatDate } from '../lib/format'
import { languageName } from '../lib/languages'
import type { User } from '../lib/types'

interface Health {
  status: string
  gemini_configured: boolean
  gemini_model: string
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-soft'}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[22px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  )
}

export default function Settings() {
  const { user, logout, updateUser } = useAuth()
  const [name, setName] = useState(user?.name ?? '')
  const [showExplanations, setShowExplanations] = useState(user?.preferences.showExplanations !== false)
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>(user?.preferences.fontSize ?? 'md')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [health, setHealth] = useState<Health | null>(null)
  const [healthLoading, setHealthLoading] = useState(true)

  useEffect(() => {
    if (user) {
      setName(user.name)
      setShowExplanations(user.preferences.showExplanations !== false)
      setFontSize(user.preferences.fontSize ?? 'md')
    }
  }, [user?.id])

  const checkHealth = () => {
    setHealthLoading(true)
    api<Health>('/health')
      .then(setHealth)
      .catch(() => setHealth(null))
      .finally(() => setHealthLoading(false))
  }

  useEffect(() => {
    checkHealth()
  }, [])

  const flash = (text: string) => {
    setMessage(text)
    setError('')
    window.setTimeout(() => setMessage(''), 2600)
  }

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    if (name.trim().length < 2) {
      setError('Please enter your full name.')
      return
    }
    setSavingProfile(true)
    try {
      const updated = await api<User>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim() }),
      })
      updateUser(updated)
      flash('Profile updated')
    } catch (err: any) {
      setError(err?.message ?? 'Could not update your profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  const savePreferences = async (changes: Record<string, unknown>) => {
    setSavingPrefs(true)
    try {
      const updated = await api<User>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: changes }),
      })
      updateUser(updated)
      flash('Preferences saved')
    } catch (err: any) {
      setError(err?.message ?? 'Could not save preferences.')
    } finally {
      setSavingPrefs(false)
    }
  }

  return (
    <div>
      <PageHeader title="Settings" subtitle="Your profile, learning preferences and AI configuration." />

      {message && (
        <div className="mb-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <UserRound size={16} className="text-primary" />
            <h2 className="text-sm font-bold text-ink">Profile</h2>
          </div>
          <form onSubmit={saveProfile} className="space-y-4">
            <div>
              <label className="label" htmlFor="profile-name">
                Full name
              </label>
              <input
                id="profile-name"
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="profile-email">
                Email
              </label>
              <input id="profile-email" className="input bg-lavender text-muted" value={user?.email ?? ''} disabled />
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] text-muted">Member since {formatDate(user?.created_at ?? null)}</p>
              <button type="submit" className="btn-primary px-3.5 py-2 text-xs" disabled={savingProfile}>
                {savingProfile && <Loader2 size={13} className="animate-spin" />}
                Save profile
              </button>
            </div>
          </form>
        </section>

        <section className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Cog size={16} className="text-primary" />
            <h2 className="text-sm font-bold text-ink">Learning preferences</h2>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-soft px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Show AI explanations during lectures</p>
                <p className="text-[11px] text-muted">Simple explanations appear under every translated sentence.</p>
              </div>
              <Toggle
                checked={showExplanations}
                onChange={(value) => {
                  setShowExplanations(value)
                  savePreferences({ showExplanations: value })
                }}
              />
            </div>

            <div className="rounded-xl border border-soft px-4 py-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[13px] font-semibold text-ink">Transcript text size</p>
                  <p className="text-[11px] text-muted">How large the Urdu transcript appears in Live Classroom.</p>
                </div>
                <div className="flex rounded-lg border border-soft p-0.5">
                  {(['sm', 'md', 'lg'] as const).map((size) => (
                    <button
                      key={size}
                      onClick={() => {
                        setFontSize(size)
                        savePreferences({ fontSize: size })
                      }}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                        fontSize === size ? 'bg-primary text-white' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {size === 'sm' ? 'Small' : size === 'md' ? 'Medium' : 'Large'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-soft px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Default languages</p>
                <p className="text-[11px] text-muted">
                  {languageName(user?.preferences.sourceLang ?? 'ur-PK')} →{' '}
                  {languageName(user?.preferences.targetLang ?? 'en')}
                </p>
              </div>
              <Link to="/languages" className="text-xs font-semibold text-primary hover:text-primary-dark">
                Change
              </Link>
            </div>
            {savingPrefs && (
              <p className="flex items-center gap-1.5 text-[11px] text-muted">
                <Loader2 size={11} className="animate-spin" /> Saving preferences…
              </p>
            )}
          </div>
        </section>

        <section className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Server size={16} className="text-primary" />
            <h2 className="text-sm font-bold text-ink">AI & backend</h2>
            <button
              onClick={checkHealth}
              className="ml-auto rounded-lg p-1.5 text-muted transition hover:bg-lavender hover:text-primary"
              title="Refresh status"
            >
              <RefreshCw size={13} className={healthLoading ? 'animate-spin' : ''} />
            </button>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-soft px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Backend server</p>
                <p className="text-[11px] text-muted">FastAPI · WebSocket · SQLite</p>
              </div>
              <span
                className={`chip ${health ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}
              >
                {health ? <CheckCircle2 size={11} /> : <CircleAlert size={11} />}
                {health ? 'Online' : 'Unreachable'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-soft px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Gemini translation & notes</p>
                <p className="text-[11px] text-muted">
                  {health?.gemini_configured ? `Model: ${health.gemini_model}` : 'API key not configured'}
                </p>
              </div>
              <span
                className={`chip ${
                  health?.gemini_configured ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                }`}
              >
                {health?.gemini_configured ? <CheckCircle2 size={11} /> : <KeyRound size={11} />}
                {health?.gemini_configured ? 'Connected' : 'Setup needed'}
              </span>
            </div>

            {health && !health.gemini_configured && (
              <div className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-800">
                <p className="font-semibold">Enable translations in 3 steps</p>
                <ol className="mt-1 list-decimal pl-4">
                  <li>
                    Get a free key at{' '}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold underline"
                    >
                      aistudio.google.com/apikey
                    </a>
                  </li>
                  <li>
                    Open <code className="rounded bg-white px-1 py-0.5">backend/.env</code> and set{' '}
                    <code className="rounded bg-white px-1 py-0.5">GEMINI_API_KEY=your-key</code>
                  </li>
                  <li>Restart the backend, then press refresh above.</li>
                </ol>
              </div>
            )}
          </div>
        </section>

        <section className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <LogOut size={16} className="text-primary" />
            <h2 className="text-sm font-bold text-ink">Account</h2>
          </div>
          <p className="text-xs leading-6 text-muted">
            You are signed in as <span className="font-semibold text-ink">{user?.email}</span>. Your lectures,
            transcripts and notes are stored in the local EchoCare database on this computer.
          </p>
          <button className="btn-ghost mt-4" onClick={logout}>
            <LogOut size={14} /> Sign out
          </button>
        </section>
      </div>
    </div>
  )
}