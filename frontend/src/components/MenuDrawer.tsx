import { ChevronRight, LogIn, LogOut, ShieldCheck, Sparkles, UserPlus, X } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getAdminToken } from '../lib/adminApi'
import { initials } from '../lib/format'
import { Logo } from './Logo'
import { STUDENT_SECTIONS } from './navData'
import { PictoIcon } from './PictoIcon'

const PUBLIC_PATHS = new Set(['/', '/about', '/contact', '/privacy', '/terms'])

export function MenuDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, logout } = useAuth()
  const location = useLocation()

  useEffect(() => {
    onClose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  const hrefFor = (to: string) => {
    if (user) return to
    if (PUBLIC_PATHS.has(to)) return to
    return `/login?next=${encodeURIComponent(to)}`
  }

  const adminHref = getAdminToken() ? '/admin' : '/admin/login'

  return (
    <>
      <div className={`menu-backdrop ${open ? 'is-open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside
        id="site-menu-drawer"
        className={`menu-drawer ${open ? 'is-open' : ''}`}
        aria-label="Main menu"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="relative flex h-full flex-col sidebar-panel overflow-hidden text-white">
          <div className="sidebar-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
          <div
            className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full opacity-40 blur-3xl"
            style={{ background: 'radial-gradient(circle, var(--sidebar-orb) 0%, transparent 70%)' }}
            aria-hidden="true"
          />

          <div className="relative flex items-center gap-3 px-4 pb-4 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="menu-toggle menu-toggle-on-dark shrink-0"
              aria-label="Close menu"
              title="Close menu"
            >
              <X size={18} />
            </button>
            <Link to="/" onClick={onClose} className="flex min-w-0 items-center gap-2.5">
              <Logo size={34} />
              <span className="min-w-0">
                <span className="block text-[14.5px] font-bold leading-tight tracking-tight">EchoCare AI</span>
                <span className="sidebar-accent block text-[9px] font-semibold uppercase tracking-[0.16em] opacity-65">
                  Menu
                </span>
              </span>
            </Link>
          </div>

          <div className="mx-4 h-px shrink-0 bg-white/10" />

          <nav className="menu-stagger relative mt-1 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4">
            {STUDENT_SECTIONS.map((section, sectionIndex) => (
              <div key={section.title} style={{ ['--menu-i' as string]: sectionIndex }}>
                <p className="sidebar-accent px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] opacity-45">
                  {section.title}
                </p>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const active =
                      location.pathname === item.to ||
                      (item.to !== '/' && location.pathname.startsWith(`${item.to}/`))
                    return (
                      <Link
                        key={item.to}
                        to={hrefFor(item.to)}
                        onClick={onClose}
                        aria-current={active ? 'page' : undefined}
                        className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all duration-200 ${
                          active
                            ? 'bg-brand-r text-white shadow-brand'
                            : 'sidebar-accent opacity-80 hover:bg-white/[0.08] hover:text-white hover:opacity-100'
                        }`}
                      >
                        <PictoIcon
                          name={item.picto}
                          size={24}
                          className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110"
                        />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        <ChevronRight
                          size={14}
                          className="shrink-0 -translate-x-1 opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-70"
                        />
                      </Link>
                    )
                  })}
                </div>
              </div>
            ))}

            <div className="mt-4 border-t border-white/10 pt-3" style={{ ['--menu-i' as string]: STUDENT_SECTIONS.length }}>
              <p className="sidebar-accent px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] opacity-45">
                Workspaces
              </p>
              <div className="space-y-1">
                <Link
                  to={adminHref}
                  onClick={onClose}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium sidebar-accent opacity-80 transition-all duration-200 hover:bg-white/[0.08] hover:text-white hover:opacity-100"
                >
                  <PictoIcon name="adminOverview" size={24} className="transition-transform duration-200 group-hover:scale-110" />
                  <span className="min-w-0 flex-1 truncate">Admin Panel</span>
                  <ShieldCheck size={14} className="shrink-0 opacity-50" />
                </Link>
                <Link
                  to="/teacher/login"
                  onClick={onClose}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium sidebar-accent opacity-80 transition-all duration-200 hover:bg-white/[0.08] hover:text-white hover:opacity-100"
                >
                  <PictoIcon name="teacherPanel" size={24} className="transition-transform duration-200 group-hover:scale-110" />
                  <span className="min-w-0 flex-1 truncate">Teacher Panel</span>
                  <ChevronRight size={14} className="shrink-0 opacity-50 transition group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </nav>

          <div className="relative border-t border-white/10 p-3">
            {user ? (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-3">
                <span className="bg-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">
                  {initials(user.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold leading-tight">{user.name}</p>
                  <p className="sidebar-accent truncate text-[11px] opacity-60">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logout()
                    onClose()
                  }}
                  title="Sign out"
                  aria-label="Sign out"
                  className="sidebar-accent cursor-pointer rounded-lg p-1.5 opacity-60 transition hover:bg-white/10 hover:text-white hover:opacity-100"
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" onClick={onClose} className="site-header-ask inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold">
                  <LogIn size={14} /> Sign in
                </Link>
                <Link
                  to="/login?mode=register"
                  onClick={onClose}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[var(--grad-a)] to-[var(--grad-b)] px-3 py-2.5 text-xs font-bold text-white shadow-[0_12px_26px_-14px_color-mix(in_srgb,var(--grad-b)_85%,transparent)] transition hover:-translate-y-0.5"
                >
                  <UserPlus size={14} /> Get started
                </Link>
                <p className="col-span-2 mt-1 flex items-center justify-center gap-1.5 text-[10.5px] sidebar-accent opacity-60">
                  <Sparkles size={11} /> Understand every lecture with EchoCare AI
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  )
}
