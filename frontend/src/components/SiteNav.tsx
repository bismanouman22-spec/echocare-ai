import {
  Activity,
  BookOpenCheck,
  CalendarCheck,
  ChevronDown,
  GraduationCap,
  Home,
  Languages,
  Library,
  MessageSquareText,
  Mic,
  NotebookPen,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getAdminToken } from '../lib/adminApi'

interface FeatureLink {
  to: string
  label: string
  description: string
  icon: typeof Home
  iconClass: string
}

const LEARNING_LINKS: FeatureLink[] = [
  { to: '/live', label: 'Live Classroom', description: 'Live captions, translation & teacher slides', icon: Mic, iconClass: 'bg-primary-soft text-primary' },
  { to: '/translate', label: 'Translate', description: 'Translate text between any two languages', icon: Languages, iconClass: 'bg-ok-soft text-ok' },
  { to: '/library', label: 'Lecture Library', description: 'Recorded lectures, transcripts & audio', icon: Library, iconClass: 'bg-lavender text-primary' },
  { to: '/notes', label: 'AI Notes', description: 'Smart notes from every lecture', icon: BookOpenCheck, iconClass: 'bg-primary-soft text-primary' },
  { to: '/assistant', label: 'Echo AI Assistant', description: 'Ask questions about your lectures', icon: MessageSquareText, iconClass: 'bg-lavender text-primary' },
  { to: '/tools', label: 'Study Toolkit', description: 'MCQs, flashcards, summaries & revision', icon: GraduationCap, iconClass: 'bg-warn-soft text-warn' },
  { to: '/planner', label: 'Study Planner', description: 'Subjects, tasks & due dates', icon: CalendarCheck, iconClass: 'bg-ok-soft text-ok' },
  { to: '/diary', label: 'Study Diary', description: 'Quizzes, assignments & reminders', icon: NotebookPen, iconClass: 'bg-warn-soft text-warn' },
  { to: '/tracker', label: 'Student Tracker', description: 'Mood check-ins & private journal', icon: Activity, iconClass: 'bg-primary-soft text-primary' },
  { to: '/', label: 'Dashboard', description: 'Your study overview at a glance', icon: Home, iconClass: 'bg-lavender text-primary' },
]

const QUICK_LINKS: { to: string; label: string }[] = [
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
  { to: '/terms', label: 'Terms' },
  { to: '/privacy', label: 'Privacy' },
]

export function SiteNav({
  className = '',
  quickLinksClass = 'hidden lg:flex',
}: {
  className?: string
  quickLinksClass?: string
}) {
  const { user } = useAuth()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    setOpen(false)
  }, [location.pathname, location.search, location.hash])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const featureHref = (item: FeatureLink) => (user ? item.to : `/login?next=${encodeURIComponent(item.to)}`)
  const adminHref = getAdminToken() ? '/admin' : '/admin/login'

  const renderFeature = (item: FeatureLink) => {
    const Icon = item.icon
    return (
      <Link
        key={`${item.label}-${item.to}`}
        to={featureHref(item)}
        onClick={() => setOpen(false)}
        className="group flex items-start gap-2.5 rounded-xl px-2.5 py-2 transition-all duration-200 hover:translate-x-0.5 hover:bg-lavender"
      >
        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.iconClass} transition-transform duration-200 group-hover:scale-110`}>
          <Icon size={15} />
        </span>
        <span className="min-w-0">
          <span className="block text-[12.5px] font-semibold leading-5 text-ink">{item.label}</span>
          <span className="block text-[10.5px] leading-4 text-muted">{item.description}</span>
        </span>
      </Link>
    )
  }

  return (
    <div ref={rootRef} className={`relative flex items-center gap-1 ${className}`}>
      <Link
        to="/"
        onClick={() => setOpen(false)}
        aria-current={location.pathname === '/' ? 'page' : undefined}
        className={`hidden items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition hover:bg-lavender hover:text-ink sm:inline-flex ${
          location.pathname === '/' ? 'bg-lavender text-primary' : 'text-muted'
        }`}
      >
        <Home size={14} aria-hidden="true" />
        Home
      </Link>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls="site-features-menu"
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition hover:bg-lavender hover:text-ink ${
          open ? 'bg-lavender text-primary' : 'text-muted'
        }`}
      >
        Features
        <ChevronDown size={14} aria-hidden="true" className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      <nav className={`${quickLinksClass} items-center gap-0.5`} aria-label="About, contact and policies">
        {QUICK_LINKS.map((item) => {
          const active = location.pathname === item.to
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center whitespace-nowrap rounded-lg px-2 py-2 text-[12px] font-semibold transition hover:bg-lavender hover:text-ink ${
                active ? 'bg-lavender text-primary' : 'text-muted'
              }`}
            >
              {item.label}
            </Link>
          )
        })}
        <Link
          to={adminHref}
          onClick={() => setOpen(false)}
          title="Admin Panel"
          className={`inline-flex items-center whitespace-nowrap rounded-lg px-2 py-2 text-[12px] font-semibold transition hover:bg-lavender hover:text-ink ${
            location.pathname.startsWith('/admin') ? 'bg-lavender text-primary' : 'text-muted'
          }`}
        >
          Admin Panel
        </Link>
      </nav>

      {open && (
        <div
          id="site-features-menu"
          role="region"
          aria-label="EchoCare AI features"
          className="card absolute left-0 top-[calc(100%+10px)] z-50 w-[min(92vw,660px)] animate-fade-up overflow-hidden p-0 shadow-2xl"
        >
          <div className="max-h-[min(76vh,620px)] overflow-y-auto p-3">
            <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Learning workspace</p>
            <div className="stagger grid gap-0.5 sm:grid-cols-2">{LEARNING_LINKS.map(renderFeature)}</div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-soft bg-surface2/50 px-3.5 py-2 text-[10.5px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-primary" /> Your lectures, slides and notes stay private to your account.
            </span>
            {!user && (
              <Link to="/login" onClick={() => setOpen(false)} className="font-semibold text-primary hover:underline">
                Sign in to open features
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
