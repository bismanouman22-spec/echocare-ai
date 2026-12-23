import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useRevealOnScroll } from '../hooks/useReveal'
import { initials } from '../lib/format'
import { Ambient } from './Ambient'
import { FloatingChatbot } from './FloatingChatbot'
import { Logo } from './Logo'
import { PictoIcon } from './PictoIcon'
import type { PictoName } from './PictoIcon'
import { ReminderBell } from './ReminderBell'
import { ScrollProgress } from './ScrollProgress'
import { ShellFooter } from './SiteFooter'
import { SiteNav } from './SiteNav'
import { ThemePicker } from './ThemePicker'

const COLLAPSE_KEY = 'echocare.sidebar'

interface NavEntry {
  to: string
  label: string
  picto: PictoName
  end?: boolean
}

const SECTIONS: { title: string; items: NavEntry[] }[] = [
  {
    title: 'Overview',
    items: [{ to: '/', label: 'Dashboard', picto: 'dashboard', end: true }],
  },
  {
    title: 'Classroom',
    items: [
      { to: '/live', label: 'Live Classroom', picto: 'live' },
      { to: '/library', label: 'Lecture Library', picto: 'library' },
      { to: '/tests', label: 'Class Tests', picto: 'tests' },
      { to: '/translate', label: 'Translate', picto: 'translate' },
    ],
  },
  {
    title: 'Study & AI',
    items: [
      { to: '/assistant', label: 'Echo AI Assistant', picto: 'assistant' },
      { to: '/notes', label: 'AI Notes', picto: 'notes' },
      { to: '/tools', label: 'Study Tools', picto: 'tools' },
      { to: '/search', label: 'Search & Bookmarks', picto: 'search' },
    ],
  },
  {
    title: 'Planning & Progress',
    items: [
      { to: '/planner', label: 'Study Planner', picto: 'planner' },
      { to: '/diary', label: 'Study Diary', picto: 'diary' },
      { to: '/tracker', label: 'Student Tracker', picto: 'tracker' },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/languages', label: 'Languages', picto: 'languages' },
      { to: '/settings', label: 'Settings', picto: 'settings' },
      { to: '/about', label: 'About', picto: 'about' },
      { to: '/contact', label: 'Contact Us', picto: 'contact' },
      { to: '/privacy', label: 'Privacy Policy', picto: 'privacy' },
      { to: '/terms', label: 'Terms & Conditions', picto: 'terms' },
    ],
  },
]

const ALL_ITEMS = SECTIONS.flatMap((section) => section.items)

function NavItem({
  to,
  label,
  picto,
  end,
  collapsed,
  onClick,
}: {
  to: string
  label: string
  picto: PictoName
  end?: boolean
  collapsed: boolean
  onClick?: () => void
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `group relative flex items-center rounded-xl py-2.5 text-sm font-medium transition-all duration-200 ${
          collapsed ? 'justify-center px-0' : 'gap-3 px-3'
        } ${
          isActive
            ? 'bg-brand-r shadow-brand text-white'
            : 'text-white/70 hover:bg-white/[0.07] hover:text-white'
        }`
      }
    >
      <PictoIcon
        name={picto}
        size={collapsed ? 26 : 24}
        className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110"
      />
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  )
}

function Sidebar({
  collapsed,
  onToggle,
  onNavigate,
  mobile = false,
}: {
  collapsed: boolean
  onToggle?: () => void
  onNavigate?: () => void
  mobile?: boolean
}) {
  const { user, logout } = useAuth()
  const wide = mobile || !collapsed

  return (
    <div className="sidebar-panel relative flex h-full flex-col overflow-hidden text-white">
      <div className="sidebar-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        className="orb -left-16 -top-20 h-56 w-56 opacity-40"
        style={{ background: 'radial-gradient(circle, var(--sidebar-orb) 0%, transparent 70%)' }}
      />
      <div className={`relative flex items-center pb-5 pt-5 ${wide ? 'gap-3 px-5' : 'flex-col gap-3 px-2'}`}>
        <Link to="/" onClick={onNavigate} className="flex shrink-0 items-center gap-3">
          <Logo size={38} />
          {wide && (
            <span className="min-w-0">
              <span className="block text-[15px] font-bold leading-tight tracking-tight">EchoCare AI</span>
              <span className="sidebar-accent block text-[9.5px] font-semibold uppercase tracking-[0.16em] opacity-60">
                Understand Every Lecture
              </span>
            </span>
          )}
        </Link>
        {!mobile && onToggle && (
          <button
            type="button"
            onClick={onToggle}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center sidebar-accent rounded-lg opacity-70 transition hover:bg-white/10 hover:text-white hover:opacity-100 ${
              wide ? 'ml-auto' : ''
            }`}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        )}
      </div>

      <div className="mx-4 h-px shrink-0 bg-white/10" />

      <nav className={`relative mt-3 flex-1 space-y-1 overflow-y-auto overflow-x-hidden pb-4 ${wide ? 'px-3' : 'px-2.5'}`}>
        {SECTIONS.map((section, sectionIndex) => (
          <div key={section.title}>
            {wide ? (
              <p className="sidebar-accent px-3 pb-1.5 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] opacity-45">
                {section.title}
              </p>
            ) : (
              sectionIndex > 0 && <div className="mx-auto my-2 h-px w-8 bg-white/10" />
            )}
            <div className="stagger space-y-1">
              {section.items.map((item) => (
                <NavItem key={item.to} {...item} collapsed={!wide} onClick={onNavigate} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="relative border-t border-white/10 p-3">
        <div
          className={`flex items-center rounded-xl border border-white/10 bg-white/[0.06] ${
            wide ? 'gap-3 p-3' : 'flex-col gap-2 p-2'
          }`}
        >
          <Link
            to="/settings"
            onClick={onNavigate}
            title={!wide ? user?.name : undefined}
            className="bg-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
          >
            {user ? initials(user.name) : '?'}
          </Link>
          {wide && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold leading-tight">{user?.name}</p>
              <p className="sidebar-accent truncate text-[11px] opacity-60">{user?.email}</p>
            </div>
          )}
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="sidebar-accent cursor-pointer rounded-lg p-1.5 opacity-60 transition hover:bg-white/10 hover:text-white hover:opacity-100"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

export function Layout() {
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1'
    } catch {
      return false
    }
  })
  const mainScrollRef = useRef<HTMLDivElement | null>(null)
  useRevealOnScroll('main.app-main', location.pathname)

  useEffect(() => {
    setDrawerOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  const toggleCollapsed = () => {
    setCollapsed((previous) => {
      const next = !previous
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0')
      } catch {
        /* storage unavailable */
      }
      return next
    })
  }

  const currentItem =
    ALL_ITEMS.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to))) ?? ALL_ITEMS[0]
  const current = currentItem.label

  return (
    <div className="relative min-h-screen bg-app text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Ambient />
      <ScrollProgress />

      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-300 ease-out lg:block ${
          collapsed ? 'w-[78px]' : 'w-64'
        }`}
      >
        <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-[#070310]/65 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[290px] animate-page-in shadow-2xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="sidebar-accent absolute right-3 top-5 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg opacity-70 hover:bg-white/10 hover:text-white hover:opacity-100"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
            <Sidebar collapsed={false} mobile onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <div className={`relative flex min-h-screen flex-col transition-[padding] duration-300 ease-out ${collapsed ? 'lg:pl-[78px]' : 'lg:pl-64'}`}>
        <header className="header-live sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-soft bg-app/70 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="btn-icon lg:hidden"
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <div className="flex items-center gap-2.5 lg:hidden">
            <Logo size={28} />
            <span className="text-sm font-extrabold tracking-tight">EchoCare AI</span>
          </div>
          <div className="hidden min-w-0 items-center gap-2.5 2xl:flex">
            <PictoIcon name={currentItem.picto} size={30} />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">EchoCare AI 2.0</p>
              <p className="truncate text-sm font-bold text-ink">{current}</p>
            </div>
          </div>
          <SiteNav className="hidden md:flex lg:ml-3" quickLinksClass="hidden xl:flex" />

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Link to="/assistant" className="btn-soft hidden px-3 py-2 text-xs sm:inline-flex">
              <Sparkles size={14} className="animate-sparkle" /> Ask Echo AI
            </Link>
            <ReminderBell mode="student" />
            <ThemePicker />
            <Link
              to="/settings"
              title="Open settings"
              className="bg-brand shadow-brand flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white transition hover:scale-105"
            >
              <UserBadge />
            </Link>
          </div>
        </header>

        <main id="main-content" ref={mainScrollRef} className="app-main relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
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

function UserBadge() {
  const { user } = useAuth()
  return <>{user ? initials(user.name) : '?'}</>
}
