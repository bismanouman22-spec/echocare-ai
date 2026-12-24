import { ChevronDown, House, Info, LayoutGrid, Mail, ScrollText, Settings, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getAdminToken } from '../lib/adminApi'
import { PictoIcon } from './PictoIcon'
import type { PictoName } from './PictoIcon'

interface FeatureLink {
  to: string
  label: string
  description: string
  picto: PictoName
}

const LEARNING_LINKS: FeatureLink[] = [
  { to: '/live', label: 'Live Classroom', description: 'Live captions, translation & teacher slides', picto: 'live' },
  { to: '/translate', label: 'Translate', description: 'Translate text between any two languages', picto: 'translate' },
  { to: '/library', label: 'Lecture Library', description: 'Recorded lectures, transcripts & audio', picto: 'library' },
  { to: '/notes', label: 'AI Notes', description: 'Smart notes from every lecture', picto: 'notes' },
  { to: '/assistant', label: 'Echo AI Assistant', description: 'Ask questions about your lectures', picto: 'assistant' },
  { to: '/tools', label: 'Study Toolkit', description: 'MCQs, flashcards, summaries & revision', picto: 'tools' },
  { to: '/planner', label: 'Study Planner', description: 'Subjects, tasks & due dates', picto: 'planner' },
  { to: '/diary', label: 'Study Diary', description: 'Quizzes, assignments & reminders', picto: 'diary' },
  { to: '/tracker', label: 'Student Tracker', description: 'Mood check-ins & private journal', picto: 'tracker' },
  { to: '/', label: 'Dashboard', description: 'Your study overview at a glance', picto: 'dashboard' },
]

const QUICK_LINKS: { to: string; label: string; Icon: typeof Info }[] = [
  { to: '/about', label: 'About', Icon: Info },
  { to: '/contact', label: 'Contact', Icon: Mail },
  { to: '/terms', label: 'Terms', Icon: ScrollText },
  { to: '/privacy', label: 'Privacy', Icon: ShieldCheck },
]

export function SiteNav({
  className = '',
  quickLinksClass = 'hidden min-[1400px]:flex',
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

  const renderFeature = (item: FeatureLink) => (
    <Link
      key={`${item.label}-${item.to}`}
      to={featureHref(item)}
      onClick={() => setOpen(false)}
      className="group flex items-start gap-3 rounded-2xl px-3 py-2.5 transition-all duration-200 hover:bg-lavender"
    >
      <PictoIcon name={item.picto} size={34} />
      <span className="min-w-0 pt-0.5">
        <span className="block text-[12.5px] font-bold leading-5 text-ink">{item.label}</span>
        <span className="block text-[10.5px] leading-4 text-muted">{item.description}</span>
      </span>
    </Link>
  )

  return (
    <div ref={rootRef} className={`relative flex items-center gap-1 ${className}`}>
      <Link
        to="/"
        onClick={() => setOpen(false)}
        aria-current={location.pathname === '/' ? 'page' : undefined}
        className={`hidden items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-semibold transition sm:inline-flex ${
          location.pathname === '/' ? 'site-nav-active' : 'text-muted hover:bg-lavender hover:text-ink'
        }`}
      >
        <House size={14} aria-hidden="true" />
        Home
      </Link>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls="site-features-menu"
        aria-label="Features"
        data-site-features-toggle
        className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] font-semibold transition sm:px-3.5 ${
          open ? 'site-nav-active' : 'text-muted hover:bg-lavender hover:text-ink'
        }`}
      >
        <LayoutGrid size={15} aria-hidden="true" />
        <span className="hidden sm:inline">Features</span>
        <ChevronDown size={14} aria-hidden="true" className={`hidden transition-transform duration-200 sm:block ${open ? 'rotate-180' : ''}`} />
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
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[12.5px] font-semibold transition ${
                active ? 'site-nav-active' : 'text-muted hover:bg-lavender hover:text-ink'
              }`}
            >
              <item.Icon size={13} aria-hidden="true" />
              {item.label}
            </Link>
          )
        })}
        <Link
          to={adminHref}
          onClick={() => setOpen(false)}
          title="Admin Panel"
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[12.5px] font-semibold transition ${
            location.pathname.startsWith('/admin') ? 'site-nav-active' : 'text-muted hover:bg-lavender hover:text-ink'
          }`}
        >
          <Settings size={13} aria-hidden="true" />
          Admin Panel
        </Link>
      </nav>

      {open && (
        <div
          id="site-features-menu"
          role="region"
          aria-label="EchoCare AI features"
          className="site-nav-menu card absolute left-0 top-[calc(100%+12px)] z-50 w-[min(92vw,660px)] animate-fade-up overflow-hidden p-0 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-soft/70 bg-surface2/40 px-4 py-2.5">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
              <span className="page-title-bar !h-3" aria-hidden="true" />
              Explore the workspace
            </p>
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-primary-dark">
              10 tools
            </span>
          </div>
          <div className="max-h-[min(72vh,580px)] overflow-y-auto p-2.5">
            <div className="stagger grid gap-0.5 sm:grid-cols-2">{LEARNING_LINKS.map(renderFeature)}</div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-soft bg-surface2/50 px-4 py-2.5 text-[10.5px] text-muted">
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
