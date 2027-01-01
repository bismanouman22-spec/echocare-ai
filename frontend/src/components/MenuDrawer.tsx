import { ChevronRight, LogIn, LogOut, ShieldCheck, Sparkles, UserPlus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getAdminToken } from '../lib/adminApi'
import { getTeacherToken } from '../lib/teacherApi'
import { initials } from '../lib/format'
import { BrandLockup } from './Logo'
import { STUDENT_SECTIONS } from './navData'
import { PictoIcon } from './PictoIcon'
import type { PictoName } from './PictoIcon'

const PUBLIC_PATHS = new Set(['/', '/about', '/contact', '/privacy', '/terms'])

const LEARN_PATHS = ['/live', '/library', '/tests', '/translate', '/languages', '/about', '/contact', '/privacy', '/terms']
const TOOL_PATHS = ['/assistant', '/notes', '/tools', '/search', '/planner', '/diary', '/tracker', '/settings']

function tintFor(item: MenuDrawerItem) {
  const to = item.to ?? ''
  if (to === '/' || to === '/teacher' || to === '/admin') return 'home'
  const matches = (paths: string[]) => paths.some((path) => to === path || to.startsWith(`${path}/`))
  if (matches(LEARN_PATHS)) return 'learn'
  if (matches(TOOL_PATHS)) return 'tools'
  return 'more'
}

export type MenuVariant = 'student' | 'teacher' | 'admin' | 'public'

export interface MenuDrawerItem {
  key?: string
  to?: string
  label: string
  sub?: string
  picto: PictoName
  active?: boolean
  onClick?: () => void
}

export interface MenuDrawerSection {
  title: string
  items: MenuDrawerItem[]
}

export interface MenuDrawerIdentity {
  name: string
  email: string
  badge?: string
  onSignOut: () => void
}

interface MenuDrawerProps {
  open: boolean
  onClose: () => void
  variant?: MenuVariant
  sections?: MenuDrawerSection[]
  identity?: MenuDrawerIdentity
  workspaceLinks?: MenuDrawerItem[]
}

const TEACHER_SECTIONS: MenuDrawerSection[] = [
  {
    title: 'Teaching',
    items: [
      { to: '/teacher', label: 'Overview', sub: 'Today at a glance', picto: 'teacherOverview' },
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

const PUBLIC_SECTIONS: MenuDrawerSection[] = [
  {
    title: 'Explore',
    items: [
      { to: '/', label: 'Home', sub: 'EchoCare AI landing page', picto: 'dashboard' },
      { to: '/about', label: 'About', sub: 'What EchoCare AI does', picto: 'about' },
      { to: '/contact', label: 'Contact Us', sub: 'Questions, feedback & support', picto: 'contact' },
      { to: '/privacy', label: 'Privacy Policy', sub: 'How your data is handled', picto: 'privacy' },
      { to: '/terms', label: 'Terms & Conditions', sub: 'Rules for using EchoCare AI', picto: 'terms' },
    ],
  },
  {
    title: 'Sign in',
    items: [
      { to: '/login', label: 'Student Sign In', sub: 'Open your study workspace', picto: 'assistant' },
      { to: '/teacher/login', label: 'Teacher Panel', sub: 'Teachers only — separate login', picto: 'teacherPanel' },
      { to: '/admin/login', label: 'Admin Console', sub: 'EchoCare administrators', picto: 'adminOverview' },
    ],
  },
]

const PUBLIC_LINKS_SECTION: MenuDrawerSection = {
  title: 'EchoCare',
  items: [
    { to: '/', label: 'Home', picto: 'dashboard' },
    { to: '/about', label: 'About', picto: 'about' },
    { to: '/contact', label: 'Contact Us', picto: 'contact' },
    { to: '/privacy', label: 'Privacy Policy', picto: 'privacy' },
    { to: '/terms', label: 'Terms & Conditions', picto: 'terms' },
  ],
}

export function MenuDrawer({
  open,
  onClose,
  variant = 'student',
  sections,
  identity,
  workspaceLinks,
}: MenuDrawerProps) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navRef = useRef<HTMLElement | null>(null)
  const bubbleRef = useRef<HTMLSpanElement | null>(null)
  const hoveredRef = useRef<HTMLElement | null>(null)
  const [hovered, setHovered] = useState<HTMLElement | null>(null)
  const animRef = useRef({ x: 0, y: 0, w: 0, h: 0, tx: 0, ty: 0, tw: 0, th: 0, raf: 0, init: false })

  const setHot = (el: HTMLElement | null) => {
    if (hoveredRef.current === el) return
    hoveredRef.current = el
    setHovered(el)
  }

  useEffect(() => {
    if (!open) setHot(null)
  }, [open])

  useEffect(() => {
    const nav = navRef.current
    const bubble = bubbleRef.current
    if (!nav || !bubble) return
    const anim = animRef.current
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    const measure = () => {
      if (!open) return false
      const target = hovered ?? (nav.querySelector('.menu-item[data-active]') as HTMLElement | null)
      if (!target) return false
      let x = 0
      let y = 0
      let node: HTMLElement | null = target
      while (node && node !== nav) {
        x += node.offsetLeft
        y += node.offsetTop
        node = node.offsetParent as HTMLElement | null
      }
      if (node !== nav) return false
      anim.tx = x
      anim.ty = y
      anim.tw = target.offsetWidth
      anim.th = target.offsetHeight
      return anim.tw > 2 && anim.th > 2
    }

    const render = (x: number, y: number, w: number, h: number, sx: number, sy: number, qx: number, qy: number) => {
      bubble.style.width = `${Math.max(0, w + sx).toFixed(2)}px`
      bubble.style.height = `${Math.max(0, h + sy).toFixed(2)}px`
      bubble.style.transform = `translate3d(${(x - sx / 2).toFixed(2)}px, ${(y - sy / 2).toFixed(2)}px, 0) scale(${(1 - qx).toFixed(3)}, ${(1 - qy).toFixed(3)})`
    }

    const tick = () => {
      anim.x += (anim.tx - anim.x) * 0.2
      anim.y += (anim.ty - anim.y) * 0.2
      anim.w += (anim.tw - anim.w) * 0.16
      anim.h += (anim.th - anim.h) * 0.16
      const dx = anim.tx - anim.x
      const dy = anim.ty - anim.y
      const vertical = Math.abs(dy) > Math.abs(dx)
      const travel = vertical ? Math.abs(dy) : Math.abs(dx)
      const stretch = Math.min(22, travel * 0.4)
      const squish = Math.min(0.16, travel * 0.004)
      render(anim.x, anim.y, anim.w, anim.h, vertical ? 0 : stretch, vertical ? stretch : 0, vertical ? squish : 0, vertical ? 0 : squish)
      if (
        Math.abs(anim.tx - anim.x) < 0.15 &&
        Math.abs(anim.ty - anim.y) < 0.15 &&
        Math.abs(anim.tw - anim.w) < 0.15 &&
        Math.abs(anim.th - anim.h) < 0.15
      ) {
        anim.x = anim.tx
        anim.y = anim.ty
        anim.w = anim.tw
        anim.h = anim.th
        render(anim.x, anim.y, anim.w, anim.h, 0, 0, 0, 0)
        anim.raf = 0
        return
      }
      anim.raf = requestAnimationFrame(tick)
    }

    const sync = () => {
      if (!measure()) {
        bubble.style.opacity = '0'
        nav.classList.remove('is-bubbling')
        return
      }
      bubble.dataset.tint = (hovered ?? nav.querySelector('.menu-item[data-active]'))?.getAttribute('data-tint') ?? 'home'
      bubble.style.opacity = '1'
      nav.classList.add('is-bubbling')
      if (reduce || !anim.init) {
        anim.x = anim.tx
        anim.y = anim.ty
        anim.w = anim.tw
        anim.h = anim.th
        anim.init = true
        render(anim.x, anim.y, anim.w, anim.h, 0, 0, 0, 0)
        return
      }
      if (!anim.raf) anim.raf = requestAnimationFrame(tick)
    }

    sync()
    window.addEventListener('resize', sync)
    return () => {
      window.removeEventListener('resize', sync)
      if (anim.raf) {
        cancelAnimationFrame(anim.raf)
        anim.raf = 0
      }
    }
  }, [open, hovered, location.pathname])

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

  const usesStudentDefaults = !sections && variant === 'student'
  const hrefFor = (to: string) => {
    if (!usesStudentDefaults) return to
    if (user) return to
    if (PUBLIC_PATHS.has(to)) return to
    return `/login?next=${encodeURIComponent(to)}`
  }

  const resolvedSections: MenuDrawerSection[] = sections
    ? sections
    : variant === 'public'
      ? PUBLIC_SECTIONS
      : variant === 'teacher'
        ? [...TEACHER_SECTIONS, PUBLIC_LINKS_SECTION]
        : variant === 'admin'
          ? [PUBLIC_LINKS_SECTION]
          : STUDENT_SECTIONS.map((section) => ({
              title: section.title,
              items: section.items.map((item) => ({ ...item })),
            }))

  const adminToken = getAdminToken()
  const teacherToken = getTeacherToken()
  const adminHref = adminToken ? '/admin' : '/admin/login'

  const resolvedWorkspaces: MenuDrawerItem[] =
    workspaceLinks ??
    (variant === 'student' || variant === 'public'
      ? [
          { to: adminHref, label: 'Admin Panel', picto: 'adminOverview' },
          ...(variant === 'student' || teacherToken || adminToken
            ? [
                {
                  to: teacherToken || adminToken ? '/teacher' : '/teacher/login',
                  label: teacherToken || adminToken ? 'Teacher Panel' : 'Teacher Panel (teachers only)',
                  picto: 'teacherPanel' as PictoName,
                },
              ]
            : []),
        ]
      : [])

  const isActive = (item: MenuDrawerItem) => {
    if (item.active !== undefined) return item.active
    if (!item.to) return false
    if (item.to === '/' || item.to === '/teacher') return location.pathname === item.to
    return location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  }

  const displayName = identity?.name ?? user?.name ?? ''
  const displayEmail = identity?.email ?? user?.email ?? ''
  const subtitle = variant === 'teacher' ? 'Teacher Panel' : variant === 'admin' ? 'Admin Console' : 'Menu'

  const signOut = () => {
    onClose()
    if (identity) identity.onSignOut()
    else logout()
  }

  const renderItem = (item: MenuDrawerItem) => {
    const active = isActive(item)
    const className = `menu-item group relative flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium transition-all duration-200 ${
      active
        ? 'bg-brand-r text-white shadow-brand is-active'
        : 'sidebar-accent opacity-80 hover:bg-white/[0.08] hover:text-white hover:opacity-100'
    }`
    const tint = tintFor(item)
    const content = (
      <>
        <PictoIcon
          name={item.picto}
          size={item.sub ? 25 : 24}
          className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{item.label}</span>
          {item.sub ? (
            <span className={`block truncate text-[10.5px] ${active ? 'text-white/75' : 'sidebar-accent opacity-50'}`}>
              {item.sub}
            </span>
          ) : null}
        </span>
        <ChevronRight
          size={14}
          className="shrink-0 -translate-x-1 opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-70"
        />
      </>
    )
    if (item.to) {
      return (
        <Link
          key={item.key ?? `${item.to}-${item.label}`}
          to={hrefFor(item.to)}
          onClick={() => {
            item.onClick?.()
            onClose()
          }}
          aria-current={active ? 'page' : undefined}
          data-tint={tint}
          data-active={active ? '' : undefined}
          className={className}
        >
          {content}
        </Link>
      )
    }
    return (
      <button
        key={item.key ?? item.label}
        type="button"
        onClick={() => {
          item.onClick?.()
          onClose()
        }}
        data-tint={tint}
        data-active={active ? '' : undefined}
        className={className}
      >
        {content}
      </button>
    )
  }

  let sectionIndex = 0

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
              <BrandLockup size={34} sub={subtitle} subClassName="sidebar-accent" />
            </Link>
          </div>

          <div className="mx-4 h-px shrink-0 bg-white/10" />

          <nav
            ref={navRef}
            className="menu-nav menu-stagger relative mt-1 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4"
            onPointerMove={(event) => {
              const item = (event.target as Element).closest?.('.menu-item') as HTMLElement | null
              if (item && navRef.current?.contains(item)) setHot(item)
            }}
            onPointerLeave={() => setHot(null)}
            onPointerDown={(event) => {
              const item = (event.target as Element).closest?.('.menu-item') as HTMLElement | null
              if (item && navRef.current?.contains(item)) setHot(item)
            }}
            onFocus={(event) => {
              const item = (event.target as Element).closest?.('.menu-item') as HTMLElement | null
              if (item && navRef.current?.contains(item)) setHot(item)
            }}
            onBlur={(event) => {
              if (!navRef.current?.contains(event.relatedTarget as Node)) setHot(null)
            }}
          >
            <span ref={bubbleRef} className="menu-bubble" aria-hidden="true" />
            {resolvedSections.map((section) => {
              const index = sectionIndex
              sectionIndex += 1
              return (
                <div key={section.title} style={{ ['--menu-i' as string]: index }}>
                  <p className="sidebar-accent px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] opacity-45">
                    {section.title}
                  </p>
                  <div className="space-y-1">{section.items.map(renderItem)}</div>
                </div>
              )
            })}

            {resolvedWorkspaces.length > 0 && (
              <div
                className="mt-4 border-t border-white/10 pt-3"
                style={{ ['--menu-i' as string]: sectionIndex }}
              >
                <p className="sidebar-accent px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] opacity-45">
                  Workspaces
                </p>
                <div className="space-y-1">{resolvedWorkspaces.map(renderItem)}</div>
              </div>
            )}
          </nav>

          <div className="relative border-t border-white/10 p-3">
            {identity || user ? (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-3">
                <span className="bg-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">
                  {initials(displayName)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold leading-tight">{displayName}</p>
                  <p className="sidebar-accent truncate text-[11px] opacity-60">{displayEmail}</p>
                  {identity?.badge ? (
                    <span className="sidebar-accent mt-1 inline-flex items-center gap-1 rounded-full bg-white/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide opacity-80">
                      <ShieldCheck size={10} /> {identity.badge}
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="sidebar-accent cursor-pointer rounded-lg p-1.5 opacity-60 transition hover:bg-white/10 hover:text-white hover:opacity-100"
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={onClose}
                  className="site-header-ask inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold"
                >
                  <LogIn size={14} /> Sign in
                </Link>
                <Link
                  to="/login?mode=register"
                  onClick={onClose}
                  data-ripple=""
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
