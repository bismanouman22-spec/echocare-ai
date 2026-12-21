import { ArrowLeft, BookOpenCheck, Compass, LayoutDashboard, Mic, NotebookPen, Search, Sparkles } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

const SUGGESTIONS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/live', label: 'Live Classroom', icon: Mic },
  { to: '/library', label: 'Lecture Library', icon: BookOpenCheck },
  { to: '/diary', label: 'Study Diary', icon: NotebookPen },
  { to: '/assistant', label: 'Ask Echo AI', icon: Sparkles },
]

export default function NotFound() {
  const location = useLocation()

  return (
    <div className="mx-auto flex min-h-[65vh] max-w-2xl flex-col items-center justify-center py-10 text-center">
      <div className="relative">
        <div className="orb -inset-10 opacity-50" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }} aria-hidden="true" />
        <div className="hero-panel animate-float-soft relative flex h-20 w-20 items-center justify-center rounded-3xl text-white shadow-brand-lg">
          <Compass size={34} />
        </div>
      </div>
      <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.22em] text-primary">Error 404</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">This page isn&apos;t in your notes</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted">
        We couldn&apos;t find <span className="rounded-md bg-surface2 px-1.5 py-0.5 font-mono text-[12px] text-ink">{location.pathname}</span>.
        It may have moved, or the link might be mistyped. Pick a place below to keep studying.
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
        <Link to="/" className="btn-primary px-5 py-2.5 text-sm">
          <ArrowLeft size={15} /> Back to Dashboard
        </Link>
        <Link to="/search" className="btn-soft px-4 py-2.5 text-sm">
          <Search size={15} /> Search lectures
        </Link>
      </div>

      <div className="mt-9 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-5">
        {SUGGESTIONS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="card card-hover flex flex-col items-center gap-2 px-3 py-4 text-[11.5px] font-semibold text-ink transition hover:text-primary"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <item.icon size={17} />
            </span>
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  )
}
