import {
  BookOpenCheck,
  CalendarCheck,
  GraduationCap,
  HeartPulse,
  Info,
  Languages,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  MessageSquareText,
  Mic,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { initials } from '../lib/format'
import { FloatingChatbot } from './FloatingChatbot'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'

const COLLAPSE_KEY = 'echocare.sidebar'

interface NavEntry {
  to: string
  label: string
  icon: typeof Mic
  end?: boolean
}

const SECTIONS: { title: string; items: NavEntry[] }[] = [
  {
    title: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/live', label: 'Live Classroom', icon: Mic },
      { to: '/library', label: 'Lecture Library', icon: Library },
      { to: '/notes', label: 'AI Notes', icon: BookOpenCheck },
      { to: '/assistant', label: 'Echo AI Assistant', icon: MessageSquareText },
      { to: '/tools', label: 'Study Tools', icon: GraduationCap },
      { to: '/planner', label: 'Study Planner', icon: CalendarCheck },
      { to: '/mood', label: 'Mood Tracker', icon: HeartPulse },
      { to: '/journal', label: 'Journal', icon: NotebookPen },
      { to: '/search', label: 'Search & Bookmarks', icon: Search },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/languages', label: 'Languages', icon: Languages },
      { to: '/settings', label: 'Settings', icon: Settings },
      { to: '/about', label: 'About', icon: Info },
    ],
  },
]

const ALL_ITEMS = SECTIONS.flatMap((section) => section.items)

function NavItem({
  to,
  label,
  icon: Icon,
  end,
  collapsed,
  onClick,
}: {
  to: string
  label: string
  icon: typeof Mic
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
            ? 'bg-gradient-to-r from-[#7c3aed] to-[#9333ea] text-white shadow-[0_8px_22px_-8px_rgba(124,58,237,0.9)]'
            : 'text-[#cbbcf0]/75 hover:bg-white/[0.07] hover:text-white'
        }`
      }
    >
      <Icon size={18} className="shrink-0 transition-transform duration-200 group-hover:scale-110" />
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
    <div className="relative flex h-full flex-col overflow-hidden bg-gradient-to-b from-[#261447] via-[#1a0e33] to-[#100822] text-white">
      <div
        className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, #8b5cf6 0%, transparent 70%)' }}
      />
      <div className={`relative flex items-center pb-5 pt-5 ${wide ? 'gap-3 px-5' : 'flex-col gap-3 px-2'}`}>
        <Link to="/" onClick={onNavigate} className="flex shrink-0 items-center gap-3">
          <Logo size={38} />
          {wide && (
            <span className="min-w-0">
              <span className="block text-[15px] font-bold leading-tight tracking-tight">EchoCare AI</span>
              <span className="block text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#c4b5fd]/60">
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
            className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#cbbcf0]/70 transition hover:bg-white/10 hover:text-white ${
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
              <p className="px-3 pb-1.5 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#c4b5fd]/45">
                {section.title}
              </p>
            ) : (
              sectionIndex > 0 && <div className="mx-auto my-2 h-px w-8 bg-white/10" />
            )}
            <div className="space-y-1">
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
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#a78bfa] to-[#7c3aed] text-xs font-bold text-white"
          >
            {user ? initials(user.name) : '?'}
          </Link>
          {wide && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold leading-tight">{user?.name}</p>
              <p className="truncate text-[11px] text-[#c4b5fd]/60">{user?.email}</p>
            </div>
          )}
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="cursor-pointer rounded-lg p-1.5 text-[#cbbcf0]/60 transition hover:bg-white/10 hover:text-white"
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

  const current =
    ALL_ITEMS.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)))?.label ??
    'Dashboard'

  return (
    <div className="relative min-h-screen bg-app text-ink">
      <div className="aurora" aria-hidden="true">
        <span />
      </div>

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
              className="absolute right-3 top-5 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#cbbcf0]/70 hover:bg-white/10 hover:text-white"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
            <Sidebar collapsed={false} mobile onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <div className={`relative transition-[padding] duration-300 ease-out ${collapsed ? 'lg:pl-[78px]' : 'lg:pl-64'}`}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-soft bg-app/70 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="btn-icon lg:hidden"
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <div className="flex items-center gap-2 lg:hidden">
            <Logo size={26} />
            <span className="text-sm font-bold">EchoCare AI</span>
          </div>
          <div className="hidden min-w-0 lg:block">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">EchoCare AI 2.0</p>
            <p className="truncate text-sm font-bold text-ink">{current}</p>
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <Link to="/assistant" className="btn-soft hidden px-3 py-2 text-xs sm:inline-flex">
              <Sparkles size={14} /> Ask Echo AI
            </Link>
            <ThemeToggle />
            <Link
              to="/settings"
              title="Open settings"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#a78bfa] to-[#7c3aed] text-xs font-bold text-white shadow-[0_6px_16px_-6px_rgba(124,58,237,0.8)] transition hover:scale-105"
            >
              <UserBadge />
            </Link>
          </div>
        </header>

        <main ref={mainScrollRef} className="relative z-10 mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={location.pathname} className="animate-page-in">
            <Outlet />
          </div>
        </main>
      </div>

      <FloatingChatbot />
    </div>
  )
}

function UserBadge() {
  const { user } = useAuth()
  return <>{user ? initials(user.name) : '?'}</>
}
