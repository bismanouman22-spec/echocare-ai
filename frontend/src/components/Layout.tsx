import {
  BookOpenCheck,
  History,
  Info,
  LayoutDashboard,
  Languages,
  LogOut,
  Menu,
  Mic,
  Settings,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { initials } from '../lib/format'
import { Logo } from './Logo'

const workspaceItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/live', label: 'Live Classroom', icon: Mic },
  { to: '/notes', label: 'My Lecture Notes', icon: BookOpenCheck },
  { to: '/history', label: 'Lecture History', icon: History },
  { to: '/languages', label: 'Languages', icon: Languages },
]

const accountItems = [
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/about', label: 'About Us', icon: Info },
]

function NavItem({
  to,
  label,
  icon: Icon,
  end,
  onClick,
}: {
  to: string
  label: string
  icon: typeof Mic
  end?: boolean
  onClick?: () => void
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
          isActive
            ? 'bg-primary text-white shadow-[0_8px_20px_-8px_rgba(124,58,237,0.8)]'
            : 'text-lilac/75 hover:bg-white/[0.07] hover:text-white'
        }`
      }
    >
      <Icon size={18} className="shrink-0" />
      <span className="truncate">{label}</span>
    </NavLink>
  )
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()

  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#251445] via-[#1b0f33] to-[#130a24] text-white">
      <div className="flex items-center gap-3 px-5 pb-5 pt-6">
        <Logo size={38} />
        <div className="min-w-0">
          <p className="text-[15px] font-bold leading-tight tracking-tight">EchoCare AI</p>
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-lilac/60">
            Understand Every Lecture
          </p>
        </div>
      </div>

      <div className="mx-5 h-px bg-white/10" />

      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-lilac/45">
          Workspace
        </p>
        {workspaceItems.map((item) => (
          <NavItem key={item.to} {...item} onClick={onNavigate} />
        ))}
        <p className="px-3 pb-2 pt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-lilac/45">
          Account
        </p>
        {accountItems.map((item) => (
          <NavItem key={item.to} {...item} onClick={onNavigate} />
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#a78bfa] to-[#7c3aed] text-xs font-bold text-white">
            {user ? initials(user.name) : '?'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-tight">{user?.name}</p>
            <p className="truncate text-[11px] text-lilac/60">{user?.email}</p>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-lilac/60 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

export function Layout() {
  const [drawerOpen, setDrawerOpen] = useState(false)

  return (
    <div className="min-h-screen bg-lavender">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 animate-fade-in bg-[#0d0619]/60 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-72 animate-fade-in shadow-2xl">
            <button
              onClick={() => setDrawerOpen(false)}
              className="absolute right-3 top-4 z-10 rounded-lg p-2 text-lilac/70 hover:bg-white/10 hover:text-white"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
            <Sidebar onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-soft bg-lavender/90 px-4 py-3 backdrop-blur lg:hidden">
          <button
            onClick={() => setDrawerOpen(true)}
            className="rounded-lg border border-soft bg-white p-2 text-ink"
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <div className="flex items-center gap-2">
            <Logo size={26} />
            <span className="text-sm font-bold">EchoCare AI</span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}