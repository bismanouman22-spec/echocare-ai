import {
  ArrowUpRight,
  AudioLines,
  Blocks,
  CalendarRange,
  LibraryBig,
  NotebookText,
  Presentation,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BrandLockup, Logo } from './Logo'

const EXPLORE: { to: string; label: string; hint: string; icon: ReactNode }[] = [
  { to: '/live', label: 'Live Classroom', hint: 'Captions, translation & slides', icon: <AudioLines size={13} /> },
  { to: '/library', label: 'Lecture Library', hint: 'Recordings, transcripts & audio', icon: <LibraryBig size={13} /> },
  { to: '/notes', label: 'AI Notes', hint: 'Smart notes from every lecture', icon: <NotebookText size={13} /> },
  { to: '/tools', label: 'Study Toolkit', hint: 'Quizzes, flashcards & summaries', icon: <Blocks size={13} /> },
  { to: '/planner', label: 'Study Planner', hint: 'Subjects, tasks & deadlines', icon: <CalendarRange size={13} /> },
]

export function SiteFooter() {
  return (
    <footer className="site-footer relative z-10 mt-4 overflow-hidden border-t border-soft/70">
      <div className="site-footer-glow pointer-events-none absolute inset-x-0 top-0 h-40" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-6xl gap-9 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.45fr_1.1fr_0.85fr_0.95fr]">
        <div>
          <Link to="/" className="inline-flex items-center" aria-label="EchoCare AI home">
            <BrandLockup size={40} name="EchoCare AI" sub="Understand Every Lecture" subClassName="text-muted" />
          </Link>
          <p className="mt-4 max-w-sm text-xs leading-6 text-muted">
            A calm study companion for students who learn in a second language — live translation, AI notes, slides,
            flashcards, planning and wellbeing in one clean workspace.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { label: 'Browser-based', icon: <Sparkles size={11} /> },
              { label: 'Private library', icon: <ShieldCheck size={11} /> },
              { label: 'Live classroom', icon: <Presentation size={11} /> },
            ].map((item) => (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-soft bg-surface-solid/60 px-2.5 py-1 text-[10.5px] font-semibold text-muted"
              >
                <span className="text-primary">{item.icon}</span>
                {item.label}
              </span>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink">Explore EchoCare</p>
          <ul className="mt-3.5 space-y-2.5">
            {EXPLORE.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="group flex items-start gap-2.5 text-[12.5px] leading-5">
                  <span className="footer-link-icon mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary transition group-hover:bg-primary group-hover:text-white">
                    {item.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink transition group-hover:text-primary-dark">{item.label}</span>
                    <span className="block text-[11px] text-muted">{item.hint}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink">Portals</p>
          <ul className="mt-3.5 space-y-2.5 text-[12.5px] font-medium">
            {[
              { to: '/login', label: 'Student sign in' },
              { to: '/login?mode=register', label: 'Create free account' },
              { to: '/teacher/login', label: 'Teacher Panel' },
              { to: '/admin/login', label: 'Admin Console' },
            ].map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="link-underline group inline-flex items-center gap-1.5 text-muted transition hover:text-primary"
                >
                  {item.label}
                  <ArrowUpRight
                    size={12}
                    className="opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-5 rounded-2xl border border-soft bg-surface-solid/55 p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
              <ShieldCheck size={13} className="text-primary" /> Your data stays yours
            </p>
            <p className="mt-1 text-[10.5px] leading-5 text-muted">
              API keys stay on the server and every account keeps its own private library.
            </p>
          </div>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink">Support &amp; legal</p>
          <ul className="mt-3.5 space-y-2.5 text-[12.5px] font-medium">
            {[
              { to: '/about', label: 'About EchoCare' },
              { to: '/contact', label: 'Contact Us' },
              { to: '/privacy', label: 'Privacy Policy' },
              { to: '/terms', label: 'Terms & Conditions' },
            ].map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="link-underline text-muted transition hover:text-primary">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <a href="/#faq" className="link-underline text-muted transition hover:text-primary">
                Frequently asked questions
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="relative border-t border-soft/70 bg-surface/35">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2.5 px-4 py-5 text-[11px] text-muted sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} EchoCare AI. Built for students who learn in a second language.</span>
          <span className="inline-flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles size={12} className="text-primary" /> Powered by Gemini
            </span>
            <span className="hidden h-3 w-px bg-soft sm:block" aria-hidden="true" />
            <Link to="/login?mode=register" className="link-underline inline-flex items-center gap-1 font-semibold text-primary transition">
              Start free <ArrowUpRight size={12} />
            </Link>
          </span>
        </div>
      </div>

      <div className="relative border-t border-soft/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-1.5 px-4 py-3.5 text-center text-[11px] text-muted sm:flex-row sm:gap-3 sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            Made by <span className="footer-credit-brand">HIGH FIVES</span>
          </span>
          <span className="hidden h-3 w-px bg-soft sm:block" aria-hidden="true" />
          <span>
            Developer <strong className="footer-credit-name">UMER MALIK</strong>
          </span>
        </div>
      </div>
    </footer>
  )
}

const SHELL_FOOTERS: Record<
  'student' | 'teacher' | 'admin',
  { label: string; home: string; links: { to: string; label: string }[]; chip: string }
> = {
  student: {
    label: 'Student workspace',
    home: '/',
    links: [
      { to: '/library', label: 'Library' },
      { to: '/assistant', label: 'Ask Echo AI' },
      { to: '/planner', label: 'Planner' },
      { to: '/about', label: 'About' },
      { to: '/privacy', label: 'Privacy' },
    ],
    chip: 'bg-primary-soft text-primary-dark',
  },
  teacher: {
    label: 'Teacher workspace',
    home: '/teacher',
    links: [
      { to: '/teacher/live', label: 'Live Class' },
      { to: '/teacher/students', label: 'Students' },
      { to: '/teacher/tests', label: 'Tests' },
      { to: '/', label: 'Student portal' },
    ],
    chip: 'bg-teal-500/10 text-teal-700 dark:text-teal-300',
  },
  admin: {
    label: 'Admin console',
    home: '/admin',
    links: [
      { to: '/', label: 'Student app' },
      { to: '/teacher', label: 'Teacher Panel' },
      { to: '/contact', label: 'Contact' },
    ],
    chip: 'bg-primary-soft text-primary-dark',
  },
}

export function ShellFooter({ variant = 'student' }: { variant?: 'student' | 'teacher' | 'admin' }) {
  const config = SHELL_FOOTERS[variant]
  return (
    <footer className="relative z-10 mt-10 border-t border-soft/70 px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <Link to={config.home} className="inline-flex items-center gap-2 font-semibold text-ink">
            <Logo size={20} />
            EchoCare AI
          </Link>
          <nav className="flex flex-wrap items-center gap-x-3.5 gap-y-1" aria-label="Footer">
            {config.links.map((link) => (
              <Link key={`${link.to}-${link.label}`} to={link.to} className="link-underline transition hover:text-primary">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${config.chip}`}>
            {config.label}
          </span>
          <span>© {new Date().getFullYear()} EchoCare AI</span>
        </div>
      </div>
      <div className="mx-auto mt-3.5 flex w-full max-w-[1440px] flex-col items-center justify-center gap-1.5 border-t border-soft/50 pt-3 text-center text-[10.5px] text-muted sm:flex-row sm:gap-3">
        <span className="inline-flex items-center gap-1.5">
          Made by <span className="footer-credit-brand">HIGH FIVES</span>
        </span>
        <span className="hidden h-3 w-px bg-soft sm:block" aria-hidden="true" />
        <span>
          Developer <strong className="footer-credit-name">UMER MALIK</strong>
        </span>
      </div>
    </footer>
  )
}
