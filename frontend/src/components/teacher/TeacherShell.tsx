import { ArrowRight, Crown, KeyRound, Menu, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTeacherAuth } from '../../context/TeacherAuthContext'
import { isAdminTeacherSession } from '../../lib/teacherApi'
import { getAdminProfile } from '../../lib/adminApi'
import { Ambient } from '../Ambient'
import { BrandLockup } from '../Logo'
import { MenuDrawer } from '../MenuDrawer'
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

export function TeacherShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const { teacher, logout } = useTeacherAuth()
  const viaAdmin = isAdminTeacherSession()
  const adminRole = getAdminProfile()?.role === 'super_admin' ? 'Super admin' : 'Admin'
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)

  const notify = useCallback<TeacherNotify>((message, tone = 'ok') => {
    setToast({ message, tone })
  }, [])

  useEffect(() => {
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

  const signOut = () => {
    if (viaAdmin) {
      navigate('/admin')
      return
    }
    logout()
    navigate('/teacher/login', { replace: true })
  }

  return (
    <div className="relative min-h-screen bg-app text-ink">
      <a
        href="#teacher-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Ambient />
      <ScrollProgress />

      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        variant="teacher"
        identity={{
          name: teacher?.name ?? (viaAdmin ? `${adminRole}` : 'Teacher'),
          email: teacher?.email ?? '',
          badge: viaAdmin ? `${adminRole} access` : 'Teacher',
          onSignOut: signOut,
        }}
        workspaceLinks={
          viaAdmin
            ? [
                { to: '/admin', label: 'Admin Console', sub: 'Back to admin workspace', picto: 'adminOverview' },
                { to: '/', label: 'Student App', sub: 'Open the student experience', picto: 'dashboard' },
              ]
            : [{ to: '/', label: 'Student App', sub: 'Open the student experience', picto: 'dashboard' }]
        }
      />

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
            <Link to="/teacher" className="group flex shrink-0 items-center" aria-label="Teacher Panel home">
              <BrandLockup
                size={34}
                sub="Teacher Panel"
                subClassName="hidden text-[8px] tracking-[0.16em] text-muted sm:block"
              />
            </Link>
            <div className="hidden min-w-0 items-center gap-2.5 lg:flex lg:ml-2">
              {pagePicto && <PictoIcon name={pagePicto} size={30} />}
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Teacher Panel</p>
                <p className="truncate text-sm font-bold text-ink">{pageTitle}</p>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              {viaAdmin && (
                <span className="hidden items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-[11px] font-semibold text-amber-700 sm:inline-flex dark:text-amber-300">
                  {adminRole === 'Super admin' ? <Crown size={12} /> : <ShieldCheck size={12} />} {adminRole}
                </span>
              )}
              <span className="hidden items-center gap-1.5 rounded-full border border-primary/25 bg-primary-soft px-3 py-1.5 text-[11px] font-semibold text-primary-dark xl:inline-flex dark:text-primary">
                {teacher?.school || 'Teacher account'}
              </span>
              <ThemePicker />
            </div>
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
