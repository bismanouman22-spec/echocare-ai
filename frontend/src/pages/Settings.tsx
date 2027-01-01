import {
  Bell,
  Check,
  CheckCircle2,
  Cog,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Server,
  ShieldCheck,
  Sun,
  UserRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LanguagePair } from '../components/LanguagePair'
import { PageHeader } from '../components/PageHeader'
import { Alert, Spinner, Toast, Toggle } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLanguages } from '../context/LanguageContext'
import { THEMES, useTheme } from '../context/ThemeContext'
import { api } from '../lib/api'
import { formatDate, initials } from '../lib/format'
import { canonicalLanguage, languageName } from '../lib/languages'
import type { Health, NotificationPreferences, User } from '../lib/types'

const DEFAULT_NOTIFICATIONS: NotificationPreferences = {
  processing: true,
  studyReminders: true,
  productUpdates: false,
}

function SectionCard({
  icon: Icon,
  title,
  subtitle,
  action,
  children,
}: {
  icon: LucideIcon
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[11.5px] leading-5 text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function SettingRow({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-soft bg-surface2/40 px-4 py-3">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-ink">{title}</p>
        {description && <p className="mt-0.5 text-[11.5px] leading-5 text-muted">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export default function Settings() {
  const { user, logout, updateUser } = useAuth()
  const { theme, setTheme } = useTheme()
  const { languages, speechLanguages, ready: languagesReady } = useLanguages()

  const [name, setName] = useState(user?.name ?? '')
  const [showExplanations, setShowExplanations] = useState(user?.preferences.showExplanations !== false)
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>(user?.preferences.fontSize ?? 'md')
  const [sourceLang, setSourceLang] = useState(canonicalLanguage(user?.preferences.sourceLang ?? 'ur-PK'))
  const [targetLang, setTargetLang] = useState(canonicalLanguage(user?.preferences.targetLang ?? 'en-US'))
  const [notifications, setNotifications] = useState<NotificationPreferences>({
    ...DEFAULT_NOTIFICATIONS,
    ...(user?.preferences.notifications ?? {}),
  })

  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)
  const [error, setError] = useState('')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')

  const [health, setHealth] = useState<Health | null>(null)
  const [healthLoading, setHealthLoading] = useState(true)

  useEffect(() => {
    if (user) {
      setName(user.name)
      setShowExplanations(user.preferences.showExplanations !== false)
      setFontSize(user.preferences.fontSize ?? 'md')
      setSourceLang(canonicalLanguage(user.preferences.sourceLang ?? 'ur-PK'))
      setTargetLang(canonicalLanguage(user.preferences.targetLang ?? 'en-US'))
      setNotifications({ ...DEFAULT_NOTIFICATIONS, ...(user.preferences.notifications ?? {}) })
    }
  }, [user?.id])

  useEffect(() => {
    if (!languagesReady) return
    if (!speechLanguages.some((language) => language.code === sourceLang) && speechLanguages.length > 0) {
      setSourceLang(speechLanguages[0].code)
    }
    if (!languages.some((language) => language.code === targetLang) && languages.length > 0) {
      setTargetLang(
        languages.find((language) => language.code === 'en-US')?.code ??
          languages.find((language) => language.code !== sourceLang)?.code ??
          languages[0].code,
      )
    }
  }, [languagesReady, languages, speechLanguages, sourceLang, targetLang])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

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

  const flash = (message: string, tone: 'ok' | 'bad' | 'warn' = 'ok') => {
    setToast({ message, tone })
    setError('')
  }

  const saveProfile = async (event: FormEvent) => {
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

  const savePreferences = async (changes: Record<string, unknown>, successMessage = 'Preferences saved') => {
    setSavingPrefs(true)
    try {
      const updated = await api<User>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: changes }),
      })
      updateUser(updated)
      flash(successMessage)
      return true
    } catch (err: any) {
      setError(err?.message ?? 'Could not save preferences.')
      return false
    } finally {
      setSavingPrefs(false)
    }
  }

  const updateNotification = (key: keyof NotificationPreferences, value: boolean) => {
    const next = { ...notifications, [key]: value }
    const previous = notifications
    setNotifications(next)
    savePreferences({ notifications: next }, 'Notification preferences saved').then((ok) => {
      if (!ok) setNotifications(previous)
    })
  }

  const changeLanguage = (changes: { sourceLang?: string; targetLang?: string }) => {
    const nextSource = changes.sourceLang ?? sourceLang
    const nextTarget = changes.targetLang ?? targetLang
    if (nextSource === nextTarget) {
      flash('Source and target languages must be different.', 'warn')
      return
    }
    savePreferences(changes, 'Default languages saved')
  }

  const changePassword = async (event: FormEvent) => {
    event.preventDefault()
    setPasswordError('')
    if (!currentPassword) {
      setPasswordError('Enter your current password.')
      return
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.')
      return
    }
    if (newPassword === currentPassword) {
      setPasswordError('New password must be different from the current password.')
      return
    }
    setChangingPassword(true)
    try {
      await api<{ ok: boolean }>('/me/password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      flash('Password updated successfully')
    } catch (err: any) {
      setPasswordError(err?.message ?? 'Could not update your password.')
    } finally {
      setChangingPassword(false)
    }
  }

  const sameLanguage = sourceLang === targetLang

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Manage your profile, appearance, learning preferences, notifications and account security."
      />

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
      {error && (
        <Alert tone="bad" className="mb-4" onDismiss={() => setError('')}>
          {error}
        </Alert>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Profile */}
        <SectionCard icon={UserRound} title="Profile" subtitle="Your personal details on EchoCare AI.">
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-soft bg-surface2/40 px-4 py-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white shadow-md">
              {initials(user?.name ?? 'EchoCare')}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-ink">{user?.name}</p>
              <p className="truncate text-[11.5px] text-muted">{user?.email}</p>
            </div>
            <span className="chip chip-primary ml-auto shrink-0">Member since {formatDate(user?.created_at ?? null)}</span>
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
                autoComplete="name"
              />
            </div>
            <div>
              <label className="label" htmlFor="profile-email">
                Email address
              </label>
              <input id="profile-email" className="input bg-lavender text-muted" value={user?.email ?? ''} disabled />
              <p className="mt-1.5 text-[10.5px] text-muted">Your email is used to sign in and cannot be changed here.</p>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="btn-primary px-4 py-2 text-xs" disabled={savingProfile}>
                {savingProfile ? <Spinner size={13} /> : <Check size={13} />}
                Save profile
              </button>
            </div>
          </form>
        </SectionCard>

        {/* Appearance */}
        <SectionCard
          icon={Palette}
          title="Appearance"
          subtitle="Choose how EchoCare looks. Your choice is saved to your account and remembered on this device."
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {THEMES.map((option) => {
              const active = theme === option.id
              const dark = option.mode === 'dark'
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect()
                    setTheme(option.id, {
                      origin: {
                        x: event.clientX || rect.left + rect.width / 2,
                        y: event.clientY || rect.top + rect.height / 2,
                      },
                    })
                  }}
                  aria-pressed={active}
                  className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-3 text-left transition ${
                    active ? 'border-primary bg-primary-soft/50' : 'border-soft hover:border-primary/50 hover:bg-lavender/50'
                  }`}
                >
                  <div
                    className="relative h-24 overflow-hidden rounded-xl border transition-transform duration-300 group-hover:scale-[1.02]"
                    style={{
                      borderColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)',
                      background: `radial-gradient(circle at 85% 0%, ${option.accent[1]}55 0%, transparent 55%), linear-gradient(150deg, ${option.swatch[0]} 0%, ${option.swatch[0]} 100%)`,
                    }}
                  >
                    <div
                      className="absolute inset-y-0 left-0 w-9"
                      style={{ background: option.accent[0], opacity: dark ? 0.85 : 0.92 }}
                    />
                    <div
                      className="absolute left-4 top-3 h-1.5 w-6 rounded-full"
                      style={{ background: option.swatch[2], opacity: 0.9 }}
                    />
                    <div
                      className="absolute left-12 right-3 top-2.5 h-2.5 rounded-full"
                      style={{ backgroundImage: `linear-gradient(90deg, ${option.accent[0]}, ${option.accent[1]})` }}
                    />
                    <div
                      className="absolute left-12 right-10 top-7 h-1.5 rounded-full"
                      style={{ background: dark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.22)' }}
                    />
                    <div
                      className="absolute bottom-2.5 left-12 right-3 top-11 rounded-lg border shadow-sm"
                      style={{
                        background: option.swatch[1],
                        borderColor: dark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)',
                      }}
                    >
                      <div
                        className="absolute left-2 top-2 h-1.5 w-10 rounded-full"
                        style={{ background: option.swatch[2], opacity: 0.85 }}
                      />
                      <div
                        className="absolute left-2 top-5 h-1.5 w-16 rounded-full"
                        style={{ background: dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)' }}
                      />
                    </div>
                    <span
                      className="absolute right-2.5 top-4 flex h-5 w-5 items-center justify-center rounded-full text-white shadow"
                      style={{ backgroundImage: `linear-gradient(135deg, ${option.accent[0]}, ${option.accent[1]})` }}
                    >
                      {dark ? <Moon size={11} /> : <Sun size={11} />}
                    </span>
                    {active && (
                      <span className="absolute right-2 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white shadow">
                        <Check size={13} />
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                      {option.label}
                      <span className="rounded-full border border-soft bg-surface2 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">
                        {option.mode}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[10.5px] leading-4 text-muted">{option.hint}</p>
                  </div>
                </button>
              )
            })}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
            <Monitor size={12} className="text-primary" /> You can also switch themes any time from the palette button in the header.
          </p>
        </SectionCard>

        {/* Learning preferences */}
        <SectionCard
          icon={Cog}
          title="Learning preferences"
          subtitle="Personalize how transcripts and translations are shown during live lectures."
        >
          <div className="space-y-3">
            <SettingRow
              title="Show AI explanations during lectures"
              description="Simple explanations appear under every translated sentence."
            >
              <Toggle
                checked={showExplanations}
                label="Show AI explanations"
                onChange={(value) => {
                  setShowExplanations(value)
                  savePreferences({ showExplanations: value })
                }}
              />
            </SettingRow>

            <SettingRow title="Transcript text size" description="How large the spoken transcript appears in Live Classroom.">
              <div className="flex rounded-lg border border-soft bg-surface-solid p-0.5">
                {(['sm', 'md', 'lg'] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => {
                      setFontSize(size)
                      savePreferences({ fontSize: size })
                    }}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                      fontSize === size ? 'bg-primary text-white shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {size === 'sm' ? 'Small' : size === 'md' ? 'Medium' : 'Large'}
                  </button>
                ))}
              </div>
            </SettingRow>

            <div className="rounded-xl border border-soft bg-surface2/40 px-4 py-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[13px] font-semibold text-ink">Default languages</p>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    <LanguagePair source={languageName(sourceLang)} target={languageName(targetLang)} />
                  </p>
                </div>
                <Link to="/languages" className="shrink-0 text-xs font-semibold text-primary hover:text-primary-dark">
                  Open Languages
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="pref-source">
                    Spoken language
                  </label>
                  <select
                    id="pref-source"
                    className="input"
                    value={sourceLang}
                    onChange={(event) => {
                      setSourceLang(event.target.value)
                      changeLanguage({ sourceLang: event.target.value })
                    }}
                  >
                    {speechLanguages.map((language) => (
                      <option key={language.code} value={language.code}>
                        {language.name} ({language.native})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="pref-target">
                    Translate &amp; explain in
                  </label>
                  <select
                    id="pref-target"
                    className="input"
                    value={targetLang}
                    onChange={(event) => {
                      setTargetLang(event.target.value)
                      changeLanguage({ targetLang: event.target.value })
                    }}
                  >
                    {languages.map((language) => (
                      <option key={language.code} value={language.code}>
                        {language.name} ({language.native})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {sameLanguage && (
                <p className="mt-2 text-[11px] font-semibold text-warn">
                  Spoken language and translation language must be different — pick another option.
                </p>
              )}
            </div>

            {savingPrefs && (
              <p className="flex items-center gap-1.5 text-[11px] text-muted">
                <Spinner size={11} /> Saving preferences…
              </p>
            )}
          </div>
        </SectionCard>

        {/* Notifications */}
        <SectionCard
          icon={Bell}
          title="Notifications"
          subtitle="Choose which in-app notifications you want to receive."
        >
          <div className="space-y-3">
            <SettingRow
              title="Lecture processing complete"
              description="Notify me when an uploaded recording finishes transcribing and notes are ready."
            >
              <Toggle
                checked={notifications.processing}
                label="Processing notifications"
                onChange={(value) => updateNotification('processing', value)}
              />
            </SettingRow>
            <SettingRow
              title="Study reminders"
              description="Gentle reminders about planned study tasks and upcoming deadlines."
            >
              <Toggle
                checked={notifications.studyReminders}
                label="Study reminders"
                onChange={(value) => updateNotification('studyReminders', value)}
              />
            </SettingRow>
            <SettingRow
              title="Product updates"
              description="Occasional notes about new EchoCare features."
            >
              <Toggle
                checked={notifications.productUpdates}
                label="Product updates"
                onChange={(value) => updateNotification('productUpdates', value)}
              />
            </SettingRow>
          </div>
        </SectionCard>

        {/* Security */}
        <SectionCard
          icon={ShieldCheck}
          title="Account security"
          subtitle="Change the password used to sign in to EchoCare AI."
        >
          <form onSubmit={changePassword} className="space-y-3.5">
            {passwordError && <Alert tone="bad">{passwordError}</Alert>}
            <div>
              <label className="label" htmlFor="current-password">
                Current password
              </label>
              <div className="relative">
                <Lock size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="current-password"
                  type={showPasswords ? 'text' : 'password'}
                  className="input pl-10 pr-10"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter your current password"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="new-password">
                  New password
                </label>
                <input
                  id="new-password"
                  type={showPasswords ? 'text' : 'password'}
                  className="input"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                />
              </div>
              <div>
                <label className="label" htmlFor="confirm-password">
                  Confirm new password
                </label>
                <input
                  id="confirm-password"
                  type={showPasswords ? 'text' : 'password'}
                  className="input"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  placeholder="Repeat new password"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowPasswords((value) => !value)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-muted transition hover:text-primary"
              >
                {showPasswords ? <EyeOff size={13} /> : <Eye size={13} />}
                {showPasswords ? 'Hide passwords' : 'Show passwords'}
              </button>
              <button
                type="submit"
                className="btn-primary px-4 py-2 text-xs"
                disabled={changingPassword || !currentPassword || !newPassword || !confirmPassword}
              >
                {changingPassword ? <Spinner size={13} /> : <KeyRound size={13} />}
                Update password
              </button>
            </div>
            <p className="flex items-start gap-1.5 rounded-xl border border-soft bg-surface2/40 px-3.5 py-2.5 text-[11px] leading-5 text-muted">
              <ShieldCheck size={13} className="mt-0.5 shrink-0 text-primary" />
              Passwords are stored as salted PBKDF2 hashes and are never kept in plain text. You stay signed in on this
              device after changing your password.
            </p>
          </form>
        </SectionCard>

        {/* AI & backend */}
        <SectionCard
          icon={Server}
          title="AI & backend"
          subtitle="Live status of the EchoCare server and Gemini connection."
          action={
            <button
              type="button"
              onClick={checkHealth}
              className="btn-icon h-8 w-8 shrink-0"
              title="Refresh status"
              aria-label="Refresh server status"
            >
              <RefreshCw size={13} className={healthLoading ? 'animate-spin' : ''} />
            </button>
          }
        >
          <div className="space-y-3">
            <SettingRow title="Backend server" description="FastAPI · WebSocket · SQLite">
              <span className={`chip ${health ? 'chip-ok' : 'chip-bad'}`}>
                {health ? <CheckCircle2 size={11} /> : <KeyRound size={11} />}
                {healthLoading ? 'Checking…' : health ? 'Online' : 'Unreachable'}
              </span>
            </SettingRow>
            <SettingRow
              title="Gemini translation, notes & AI assistant"
              description={
                health?.gemini_configured
                  ? `Model: ${health.gemini_model}`
                  : health
                    ? 'API key not configured on the server'
                    : 'Waiting for the backend to respond'
              }
            >
              <span className={`chip ${health?.gemini_configured ? 'chip-ok' : 'chip-warn'}`}>
                {health?.gemini_configured ? <CheckCircle2 size={11} /> : <KeyRound size={11} />}
                {healthLoading ? 'Checking…' : health?.gemini_configured ? 'Connected' : 'Setup needed'}
              </span>
            </SettingRow>

            {health && !health.gemini_configured && (
              <Alert tone="warn">
                <p className="font-semibold">Enable translations in 3 steps</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4">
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
                    Open <code className="rounded bg-surface-solid px-1 py-0.5">backend/.env</code> and set{' '}
                    <code className="rounded bg-surface-solid px-1 py-0.5">GEMINI_API_KEY=your-key</code>
                  </li>
                  <li>Restart the backend, then press refresh above.</li>
                </ol>
              </Alert>
            )}
          </div>
        </SectionCard>

        {/* Account */}
        <SectionCard
          icon={LogOut}
          title="Account"
          subtitle="Session and data information."
        >
          <p className="text-xs leading-6 text-muted">
            You are signed in as <span className="font-semibold text-ink">{user?.email}</span>. Your lectures,
            recordings, transcripts, notes, conversations and planner are private to your account and stored in the
            EchoCare database.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" onClick={logout}>
              <LogOut size={14} /> Sign out
            </button>
            <Link to="/about" className="btn-soft">
              About EchoCare
            </Link>
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
