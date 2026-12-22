import { ArrowRight } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Ambient } from './Ambient'
import { Logo } from './Logo'
import { ScrollProgress } from './ScrollProgress'
import { SiteNav } from './SiteNav'
import { ThemePicker } from './ThemePicker'

export function PublicLayout() {
  const { user } = useAuth()
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-app text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Ambient />
      <ScrollProgress />

      <header className="header-live sticky top-0 z-40 border-b border-soft/70 bg-app/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="EchoCare AI home">
            <Logo size={34} />
            <span className="hidden sm:block">
              <span className="block text-sm font-extrabold leading-tight tracking-tight">EchoCare AI</span>
              <span className="hidden text-[9px] font-semibold uppercase tracking-[0.18em] text-muted xl:block">
                Understand Every Lecture
              </span>
            </span>
          </Link>
          <SiteNav className="sm:ml-3" />
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <ThemePicker />
            </div>
            {user ? (
              <Link to="/" className="btn-primary px-3.5 py-2 text-xs">
                Open app <ArrowRight size={14} />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost hidden px-3.5 py-2 text-xs md:inline-flex">
                  Sign in
                </Link>
                <Link to="/login?mode=register" className="btn-primary px-3.5 py-2 text-xs">
                  Get started <ArrowRight size={14} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="relative z-10 mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
        <div className="animate-page-in">
          <Outlet />
        </div>
      </main>

      <footer className="relative z-10 border-t border-soft bg-surface/50 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-5 text-[11.5px] text-muted sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} EchoCare AI. Understand every lecture.</span>
          <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5" aria-label="Footer">
            <Link to="/" className="transition hover:text-primary">
              Home
            </Link>
            <Link to="/about" className="transition hover:text-primary">
              About
            </Link>
            <Link to="/contact" className="transition hover:text-primary">
              Contact
            </Link>
            <Link to="/privacy" className="transition hover:text-primary">
              Privacy Policy
            </Link>
            <Link to="/terms" className="transition hover:text-primary">
              Terms &amp; Conditions
            </Link>
            <Link to="/admin/login" className="transition hover:text-primary">
              Admin Panel
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
