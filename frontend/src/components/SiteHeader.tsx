import { ArrowRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { BrandLockup } from './Logo'
import { SiteNav } from './SiteNav'
import { ThemePicker } from './ThemePicker'

export function SiteHeader({ className = '' }: { className?: string }) {
  const { user } = useAuth()
  const assistantHref = user ? '/assistant' : `/login?next=${encodeURIComponent('/assistant')}`

  return (
    <header className={`site-header sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4 ${className}`}>
      <div className="site-header-bar mx-auto flex h-[60px] max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <Link to="/" className="group flex shrink-0 items-center" aria-label="EchoCare AI home">
          <BrandLockup
            size={34}
            sub="Understand Every Lecture"
            subClassName="hidden text-[8px] tracking-[0.16em] text-muted sm:block"
          />
        </Link>
        <SiteNav className="sm:ml-1" />
        <div className="ml-auto flex items-center gap-2">
          <Link
            to={assistantHref}
            className="site-header-ask hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold 2xl:inline-flex"
          >
            <Sparkles size={13} className="animate-sparkle" />
            Ask Echo AI
          </Link>
          <div className="hidden sm:block">
            <ThemePicker />
          </div>
          {user ? (
            <Link to="/" className="btn-primary group px-3.5 py-2 text-xs">
              <Sparkles size={14} />
              Open app
              <ArrowRight size={14} className="icon-nudge" />
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn-ghost hidden px-3.5 py-2 text-xs md:inline-flex">
                Sign in
              </Link>
              <Link to="/login?mode=register" className="btn-primary group px-3.5 py-2 text-xs">
                Get started
                <ArrowRight size={14} className="icon-nudge" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
