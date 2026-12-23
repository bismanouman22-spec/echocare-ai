import { ArrowRight, Menu, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { initials } from '../lib/format'
import { BrandLockup } from './Logo'
import { MenuDrawer } from './MenuDrawer'
import { ReminderBell } from './ReminderBell'
import { SiteNav } from './SiteNav'
import { ThemePicker } from './ThemePicker'

export function SiteHeader({ className = '' }: { className?: string }) {
  const { user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const assistantHref = user ? '/assistant' : `/login?next=${encodeURIComponent('/assistant')}`

  return (
    <>
    <header className={`site-header sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4 ${className}`}>
      <div className="site-header-bar mx-auto flex h-[60px] max-w-[1440px] items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <button
          type="button"
          onClick={() => setMenuOpen((value) => !value)}
          className={`menu-toggle shrink-0 ${menuOpen ? 'is-active' : ''}`}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="site-menu-drawer"
          title="Menu"
        >
          <Menu size={19} />
        </button>
        <Link to="/" className="group flex shrink-0 items-center" aria-label="EchoCare AI home">
          <BrandLockup
            size={34}
            sub="Understand Every Lecture"
            subClassName="hidden text-[8px] tracking-[0.16em] text-muted sm:block"
          />
        </Link>
        <SiteNav className="sm:ml-1" />
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Link
            to={assistantHref}
            className={`site-header-ask hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold ${user ? 'min-[1400px]:inline-flex' : '2xl:inline-flex'}`}
          >
            <Sparkles size={13} className="animate-sparkle" />
            Ask Echo AI
          </Link>
          {user ? (
            <>
              <ReminderBell mode="student" />
              <div className="hidden sm:block">
                <ThemePicker />
              </div>
              <Link
                to="/settings"
                title="Open settings"
                aria-label="Open settings"
                className="bg-brand shadow-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white transition hover:scale-105"
              >
                {initials(user.name)}
              </Link>
            </>
          ) : (
            <>
              <div className="hidden sm:block">
                <ThemePicker />
              </div>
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
    <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  )
}
