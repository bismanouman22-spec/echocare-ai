import {
  ArrowRight,
  Crown,
  ExternalLink,
  GraduationCap,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTeacherAuth } from '../../context/TeacherAuthContext'
import { initials } from '../../lib/format'
import { isAdminTeacherSession } from '../../lib/teacherApi'
import { getAdminProfile } from '../../lib/adminApi'
import { Ambient } from '../Ambient'
import { Logo } from '../Logo'
import { PictoIcon } from '../PictoIcon'
import type { PictoName } from '../PictoIcon'
import { ScrollProgress } from '../ScrollProgress'
import { ShellFooter } from '../SiteFooter'
import { ThemePicker } from '../ThemePicker'
import { Toast } from '../ui'

export type TeacherNotify = (message: string, tone?: 'ok' | 'bad' | 'warn') => void

export interface TeacherOutletContext {
  notify: TeacherNotify
}

const NAV_GROUPS: { title: string; items: { to: string; label: string; sub: string; picto: PictoName; end?: boolean }[] }[] = [
  {
    title: 'Teaching',
    items: [
      { to: '/teacher', label: 'Overview', sub: 'Today at a glance', picto: 'teacherOverview', end: true },
      { to: '/teacher/live', label: 'Live Class', sub: 'Present & project slides', picto: 'teacherLive' },
      { to: '/teacher/subjects', label: 'Subjects', sub: 'Classes you teach', picto: 'teacherSubjects' },
    ],
  },
  {
    title: 'Students & Assessment',
    items: [
      { to: '/teacher/students', label: 'Students', sub: 'Gmail enrollment & invites', picto: 'teacherStudents' },
      { to: '/teacher/tests', label: 'Tests', sub: 'Create, publish & grade', picto: 'teacherTests' },
    ],
  },
  {
    title: 'Account',
    items: [{ to: '/teacher/security', label: 'Security', sub: 'Password & sessions', picto: 'teacherSecurity' }],
  },
]

const PAGE_TITLES: Record<string, string> = {
  '/teacher': 'Overview',
  '/teacher/live': 'Live Class',
  '/teacher/students': 'Students',
  '/teacher/subjects': 'Subjects',
  '/teacher/tests': 'Tests',
  '/teacher/security': 'Security',
}

function TeacherSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { teacher, logout } = useTeacherAuth()
  const navigate = useNavigate()
  const viaAdmin = isAdminTeacherSession()
  const adminRole = getAdminProfile()?.role === 'super_admin' ? 'Super admin' : 'Admin'

  const signOut = () => {
    if (viaAdmin) {
      navigate('/admin')
      return
    }
    logout()
    navigate('/teacher/login', { replace: true })
  }

  return (
    <div
      className="relative flex h-full flex-col overflow-hidden text-white"
      style={{ background: 'linear-gradient(180deg, #042f2e 0%, #0b2a3a 55%, #0f172a 100%)' }}
    >
      <div className="teacher-sidebar-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(45,212,191,0.85) 0%, transparent 70%)' }}
      />
      <div className="relative flex items-center gap-3 px-5 pb-5 pt-5">
        <Logo size={38} />
        <span className="min-w-0">
          <span className="block text-[15px] font-bold leading-tight tracking-tight">EchoCare AI</span>
          <span className="block text-[9.5px] font-semibold uppercase tracking-[0.16em] text-teal-200/80">Teacher Panel</span>
        </span>
      </div>

      <div className="mx-4 h-px shrink-0 bg-white/10" />

      <nav className="relative mt-3 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-1.5 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-teal-200/50">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-all duration-200 ${
                      isActive
                        ? 'bg-gradient-to-r from-teal-500 to-cyan-500 text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.9)]'
                        : 'text-teal-50/75 hover:bg-white/[0.07] hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <PictoIcon name={item.picto} size={27} className="transition-transform duration-200 group-hover:scale-110" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{item.label}</span>
                        <span className={`block truncate text-[10.5px] ${isActive ? 'text-white/80' : 'text-teal-100/45'}`}>
                          {item.sub}
                        </span>
                      </span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}

        <div className={`mt-4 rounded-2xl border p-3.5 ${viaAdmin ? 'border-amber-300/25 bg-amber-300/[0.08]' : 'border-teal-300/15 bg-teal-300/[0.07]'}`}>
          <p className={`flex items-center gap-1.5 text-[11px] font-semibold ${viaAdmin ? 'text-amber-100' : 'text-teal-100'}`}>
            {viaAdmin ? <Crown size={13} /> : <ShieldCheck size={13} />} {viaAdmin ? `${adminRole} access` : 'Teacher workspace'}
          </p>
          <p className={`mt-1 text-[11px] leading-5 ${viaAdmin ? 'text-amber-100/65' : 'text-teal-100/60'}`}>
            {viaAdmin
              ? 'You opened the Teacher Panel with your admin session. Everything you create here lives in your own teacher workspace.'
              : 'Students only see live classes and tests for classes you enroll them in. Invitations are sent to Gmail addresses.'}
          </p>
        </div>
      </nav>

      <div className="relative space-y-2 border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-cyan-500 text-xs font-bold text-white">
            {teacher ? initials(teacher.name) : '?'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-tight">{teacher?.name ?? 'Teacher'}</p>
            <p className="truncate text-[11px] text-teal-100/60">{teacher?.email}</p>
          </div>
          <button
            type="button"
            onClick={signOut}
            title={viaAdmin ? 'Back to Admin Console' : 'Sign out'}
            aria-label={viaAdmin ? 'Back to Admin Console' : 'Sign out of teacher panel'}
            className="cursor-pointer rounded-lg p-1.5 text-teal-100/60 transition hover:bg-white/10 hover:text-white"
          >
            {viaAdmin ? <ArrowRight size={16} /> : <LogOut size={16} />}
          </button>
        </div>
        {viaAdmin ? (
          <Link
            to="/admin"
            className="flex items-center justify-between rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-3 py-2 text-[11px] font-semibold text-amber-100/80 transition hover:bg-amber-300/[0.12] hover:text-white"
          >
            <span className="flex items-center gap-1.5">
              <Crown size={13} /> Back to Admin Console
            </span>
            <ExternalLink size={12} />
          </Link>
        ) : (
          <Link
            to="/"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-[11px] font-semibold text-teal-100/65 transition hover:bg-white/[0.06] hover:text-white"
          >
            <span className="flex items-center gap-1.5">
              <GraduationCap size={13} /> Student portal
            </span>
            <ExternalLink size={12} />
          </Link>
        )}
      </div>
    </div>
  )
}

export function TeacherShell() {
  const location = useLocation()
  const { teacher } = useTeacherAuth()
  const viaAdmin = isAdminTeacherSession()
  const adminRole = getAdminProfile()?.role === 'super_admin' ? 'Super admin' : 'Admin'
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)

  const notify = useCallback<TeacherNotify>((message, tone = 'ok') => {
    setToast({ message, tone })
  }, [])

  useEffect(() => {
    setDrawerOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(id)
  }, [toast])

  const basePath = NAV_GROUPS.flatMap((group) => group.items)
    .map((item) => item.to)
    .filter((path) => (path === '/teacher' ? location.pathname === path : location.pathname.startsWith(path)))
    .sort((a, b) => b.length - a.length)[0]
  const pageTitle = PAGE_TITLES[basePath ?? '/teacher'] ?? 'Teacher Panel'
  const pagePicto = NAV_GROUPS.flatMap((group) => group.items).find((item) => item.to === (basePath ?? '/teacher'))?.picto

  return (
    <div className="relative min-h-screen bg-app text-ink">
      <a
        href="#teacher-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-teal-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Ambient />
      <ScrollProgress />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <TeacherSidebar />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-[#070310]/65 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[290px] animate-page-in shadow-2xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute right-3 top-5 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-teal-100/70 hover:bg-white/10 hover:text-white"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
            <TeacherSidebar onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <div className="relative flex min-h-screen flex-col lg:pl-64">
        <header className="header-live sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-soft bg-app/70 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button type="button" onClick={() => setDrawerOpen(true)} className="btn-icon lg:hidden" aria-label="Open menu">
            <Menu size={18} />
          </button>
          <div className="flex items-center gap-2.5 lg:hidden">
            <Logo size={28} />
            <span className="text-sm font-extrabold tracking-tight">Teacher Panel</span>
          </div>
          <div className="hidden min-w-0 items-center gap-2.5 lg:flex">
            {pagePicto && <PictoIcon name={pagePicto} size={30} />}
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Teacher Panel</p>
              <p className="truncate text-sm font-bold text-ink">{pageTitle}</p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {viaAdmin && (
              <span className="hidden items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-[11px] font-semibold text-amber-700 sm:inline-flex dark:text-amber-300">
                {adminRole === 'Super admin' ? <Crown size={12} /> : <ShieldCheck size={12} />} {adminRole}
              </span>
            )}
            <span className="hidden items-center gap-1.5 rounded-full border border-teal-500/25 bg-teal-500/10 px-3 py-1.5 text-[11px] font-semibold text-teal-700 sm:inline-flex dark:text-teal-300">
              {teacher?.school || 'Teacher account'}
            </span>
            <ThemePicker />
          </div>
        </header>

        <main id="teacher-main" className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {teacher?.must_change_password && location.pathname !== '/teacher/security' && (
            <div className="alert alert-warn mb-5 flex-col items-start gap-2 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <KeyRound size={16} className="mt-0.5 shrink-0" />
                <p className="text-sm leading-6">
                  <strong className="font-semibold">Your account is using a temporary password.</strong> Set your own password
                  before sharing the panel with students.
                </p>
              </div>
              <Link to="/teacher/security" className="btn-soft shrink-0 px-3 py-1.5 text-xs sm:ml-auto">
                Change password <ArrowRight size={13} />
              </Link>
            </div>
          )}
          <div key={location.pathname} className="animate-page-in">
            <Outlet context={{ notify } satisfies TeacherOutletContext} />
          </div>
        </main>

        <ShellFooter variant="teacher" />
      </div>

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  )
}
