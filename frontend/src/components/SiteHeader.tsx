import { ArrowRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { BrandLockup } from './Logo'
import { SiteNav } from './SiteNav'
import { ThemePicker } from './ThemePicker'

export function SiteHeader({ className = '' }: { className?: string }) {
  const { user } = useAuth()

  return (
    <header className={`site-header header-live sticky top-0 z-40 ${className}`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
        <Link to="/" className="group flex shrink-0 items-center" aria-label="EchoCare AI home">
          <BrandLockup
            size={36}
            sub="Understand Every Lecture"
            subClassName="hidden 2xl:block text-[9px] tracking-[0.18em] text-muted"
          />
        </Link>
        <SiteNav className="sm:ml-3" />
        <div className="ml-auto flex items-center gap-2">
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
