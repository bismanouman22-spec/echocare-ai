import { Menu, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useRevealOnScroll } from '../hooks/useReveal'
import { initials } from '../lib/format'
import { Ambient } from './Ambient'
import { FloatingChatbot } from './FloatingChatbot'
import { BrandLockup } from './Logo'
import { MenuDrawer } from './MenuDrawer'
import { ReminderBell } from './ReminderBell'
import { ScrollProgress } from './ScrollProgress'
import { ShellFooter } from './SiteFooter'
import { SiteNav } from './SiteNav'
import { ThemePicker } from './ThemePicker'

export function Layout() {
  const location = useLocation()
  const { user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  useRevealOnScroll('.app-shell', location.pathname)

  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  return (
    <div className="app-shell relative min-h-screen bg-app text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Ambient />
      <ScrollProgress />

      <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="relative flex min-h-screen flex-col">
        <header className="app-header">
          <div className="app-header-bar">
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
            <SiteNav className="hidden md:flex md:ml-1" quickLinksClass="hidden min-[1500px]:flex" />

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <Link to="/assistant" className="site-header-ask hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold xl:inline-flex">
                <Sparkles size={13} className="animate-sparkle" /> Ask Echo AI
              </Link>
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
                {user ? initials(user.name) : '?'}
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content" className="app-main relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={location.pathname} className="animate-page-in">
            <Outlet />
          </div>
        </main>

        <ShellFooter variant="student" />
      </div>

      <FloatingChatbot />
    </div>
  )
}
