import {
  ArrowRight,
  CheckCircle2,
  LifeBuoy,
  Mail,
  MessageSquareText,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import { Alert, Spinner } from '../components/ui'

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'general', label: 'General question' },
  { value: 'technical', label: 'Technical issue' },
  { value: 'account', label: 'Account & access' },
  { value: 'feedback', label: 'Feedback & ideas' },
  { value: 'other', label: 'Other' },
]

interface FormState {
  name: string
  email: string
  category: string
  subject: string
  message: string
}

const EMPTY: FormState = { name: '', email: '', category: 'general', subject: '', message: '' }

export function Contact() {
  const { user } = useAuth()
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY,
    name: user?.name ?? '',
    email: user?.email ?? '',
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormState, string>>>({})
  const [sent, setSent] = useState<{ id: number; subject: string } | null>(null)

  const update = (key: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    if (fieldErrors[key]) setFieldErrors((current) => ({ ...current, [key]: undefined }))
  }

  const validate = (): boolean => {
    const errors: Partial<Record<keyof FormState, string>> = {}
    if (form.name.trim().length < 2) errors.name = 'Please enter your name (at least 2 characters).'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(form.email.trim())) errors.email = 'Please enter a valid email address.'
    if (form.subject.trim().length < 3) errors.subject = 'Please add a short subject (at least 3 characters).'
    if (form.message.trim().length < 10) errors.message = 'Please write a message of at least 10 characters.'
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!validate()) return
    setBusy(true)
    try {
      const result = await api<{ ok: boolean; id: number; message: string }>('/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          category: form.category,
          subject: form.subject.trim(),
          message: form.message.trim(),
        }),
      })
      setSent({ id: result.id, subject: form.subject.trim() })
      setForm((current) => ({ ...EMPTY, name: current.name, email: current.email }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send your message. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <header className="page-hero mb-6">
        <div className="page-hero-pattern" aria-hidden="true" />
        <div className="page-hero-orb" aria-hidden="true" />
        <div className="relative max-w-3xl">
          <p className="page-hero-eyebrow">Help &amp; support</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="page-hero-title">Contact Us</h1>
            <span className="chip chip-primary">We usually reply within one working day</span>
          </div>
          <p className="page-hero-sub">
            Questions, feedback, a bug to report, or a privacy request? Send the EchoCare AI admin team a message and it
            will land directly in the <strong className="font-semibold text-ink">Admin Panel</strong> inbox.
          </p>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="card p-5 sm:p-6">
          {sent ? (
            <div className="space-y-4">
              <Alert tone="ok">
                Thanks — your message was sent to the EchoCare admin team (reference #{sent.id}).
              </Alert>
              <div className="flex flex-col items-start gap-4 rounded-2xl border border-ok-border bg-ok-soft/60 p-5 sm:flex-row">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok">
                  <CheckCircle2 size={20} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">We received your message</p>
                  <p className="mt-1 text-[12.5px] leading-6 text-muted">
                    Your message about <strong className="font-semibold text-ink">“{sent.subject}”</strong> is now in the
                    Admin Panel inbox with status <strong className="font-semibold text-ink">new</strong>. An
                    administrator will review it and mark it as read, and resolved once handled.
                  </p>
                  <button type="button" onClick={() => setSent(null)} className="btn-soft mt-3 px-3.5 py-2 text-xs">
                    Send another message
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              {error && <Alert tone="bad">{error}</Alert>}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="mb-1.5 block text-xs font-semibold text-ink">
                    Full name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    className="input"
                    autoComplete="name"
                    placeholder="Your name"
                    maxLength={80}
                    value={form.name}
                    onChange={(event) => update('name', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.name)}
                  />
                  {fieldErrors.name && <p className="mt-1 text-[11.5px] font-medium text-bad">{fieldErrors.name}</p>}
                </div>
                <div>
                  <label htmlFor="contact-email" className="mb-1.5 block text-xs font-semibold text-ink">
                    Email address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    className="input"
                    autoComplete="email"
                    placeholder="you@example.com"
                    maxLength={120}
                    value={form.email}
                    onChange={(event) => update('email', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.email)}
                  />
                  {fieldErrors.email && <p className="mt-1 text-[11.5px] font-medium text-bad">{fieldErrors.email}</p>}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-category" className="mb-1.5 block text-xs font-semibold text-ink">
                    Category
                  </label>
                  <select
                    id="contact-category"
                    className="input"
                    value={form.category}
                    onChange={(event) => update('category', event.target.value)}
                  >
                    {CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="contact-subject" className="mb-1.5 block text-xs font-semibold text-ink">
                    Subject
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    className="input"
                    placeholder="How can we help?"
                    maxLength={120}
                    value={form.subject}
                    onChange={(event) => update('subject', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.subject)}
                  />
                  {fieldErrors.subject && <p className="mt-1 text-[11.5px] font-medium text-bad">{fieldErrors.subject}</p>}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="contact-message" className="block text-xs font-semibold text-ink">
                    Message
                  </label>
                  <span className="text-[10.5px] font-medium text-muted">{form.message.length} / 4000</span>
                </div>
                <textarea
                  id="contact-message"
                  className="input min-h-[150px] resize-y"
                  placeholder="Tell us what happened, or what you need help with…"
                  maxLength={4000}
                  value={form.message}
                  onChange={(event) => update('message', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.message)}
                />
                {fieldErrors.message && <p className="mt-1 text-[11.5px] font-medium text-bad">{fieldErrors.message}</p>}
              </div>

              <div className="flex flex-col gap-3 border-t border-soft pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="inline-flex items-center gap-1.5 text-[11px] leading-5 text-muted">
                  <ShieldCheck size={13} className="shrink-0 text-primary" />
                  Only the EchoCare AI admin team can read your message in the Admin Panel.
                </p>
                <button type="submit" className="btn-primary shrink-0 px-4 py-2.5 text-xs" disabled={busy}>
                  {busy ? <Spinner size={14} /> : <Send size={14} />}
                  {busy ? 'Sending…' : 'Send message'}
                </button>
              </div>
            </form>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <MessageSquareText size={17} />
            </span>
            <h2 className="mt-3 text-sm font-bold text-ink">Where your message goes</h2>
            <p className="mt-1.5 text-[12px] leading-6 text-muted">
              Every submission is stored securely and appears in the <strong className="font-semibold text-ink">Messages</strong>{' '}
              tab of the Admin Panel. Administrators track each message as <strong className="font-semibold text-ink">new</strong>,{' '}
              <strong className="font-semibold text-ink">read</strong> and <strong className="font-semibold text-ink">resolved</strong>.
            </p>
          </div>

          <div className="card p-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ok-soft text-ok">
              <LifeBuoy size={17} />
            </span>
            <h2 className="mt-3 text-sm font-bold text-ink">Helpful resources</h2>
            <ul className="mt-2 space-y-2 text-[12px] text-muted">
              <li>
                <Link to="/privacy" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                  <Shield size={12} /> Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                  <Mail size={12} /> Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link to="/about" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                  <Sparkles size={12} /> About EchoCare AI
                </Link>
              </li>
            </ul>
          </div>

          <div className="card bg-surface2/60 p-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lavender text-primary">
              <Shield size={17} />
            </span>
            <h2 className="mt-3 text-sm font-bold text-ink">Admin Panel</h2>
            <p className="mt-1.5 text-[12px] leading-6 text-muted">
              Teachers and administrators sign in to the separate Admin Panel to manage students, review messages and
              host live classes.
            </p>
            <Link to="/admin/login" className="btn-soft mt-3 px-3 py-2 text-[11.5px]">
              Open Admin Panel <ArrowRight size={12} />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
