import { Blocks, ChevronDown, GraduationCap, House, LayoutGrid, MoreHorizontal, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getAdminToken } from '../lib/adminApi'
import { getTeacherToken } from '../lib/teacherApi'
import { PictoIcon } from './PictoIcon'
import type { PictoName } from './PictoIcon'

interface NavLinkItem {
  to: string
  label: string
  description: string
  picto: PictoName
  public?: boolean
}

interface NavGroup {
  title: string
  items: NavLinkItem[]
  wide?: boolean
}

const LINKS = {
  live: { to: '/live', label: 'Live Classroom', description: 'Live captions, translation & teacher slides', picto: 'live' },
  translate: { to: '/translate', label: 'Translate', description: 'Translate text between any two languages', picto: 'translate' },
  library: { to: '/library', label: 'Lecture Library', description: 'Recorded lectures, transcripts & audio', picto: 'library' },
  tests: { to: '/tests', label: 'Class Tests', description: 'Quizzes and tests set by your teachers', picto: 'tests' },
  assistant: { to: '/assistant', label: 'Echo AI Assistant', description: 'Ask questions about your lectures', picto: 'assistant' },
  notes: { to: '/notes', label: 'AI Notes', description: 'Smart notes from every lecture', picto: 'notes' },
  tools: { to: '/tools', label: 'Study Toolkit', description: 'MCQs, flashcards, summaries & revision', picto: 'tools' },
  search: { to: '/search', label: 'Search & Bookmarks', description: 'Find anything across your library', picto: 'search' },
  planner: { to: '/planner', label: 'Study Planner', description: 'Subjects, tasks & due dates', picto: 'planner' },
  diary: { to: '/diary', label: 'Study Diary', description: 'Quiz reminders and assignments', picto: 'diary' },
  tracker: { to: '/tracker', label: 'Student Tracker', description: 'Mood check-ins & private journal', picto: 'tracker' },
  languages: { to: '/languages', label: 'Languages', description: 'Choose the languages you study in', picto: 'languages' },
} satisfies Record<string, NavLinkItem>

const LEARN_LINKS: NavLinkItem[] = [LINKS.live, LINKS.translate, LINKS.library, LINKS.tests, LINKS.languages]
const TOOL_LINKS: NavLinkItem[] = [
  LINKS.assistant,
  LINKS.notes,
  LINKS.tools,
  LINKS.search,
  LINKS.planner,
  LINKS.diary,
  LINKS.tracker,
]

const FEATURE_GROUPS: NavGroup[] = [
  { title: 'Classroom', items: [LINKS.live, LINKS.translate, LINKS.library, LINKS.tests] },
  { title: 'Study & AI', items: [LINKS.assistant, LINKS.notes, LINKS.tools, LINKS.search] },
  { title: 'Planning & progress', items: [LINKS.planner, LINKS.diary, LINKS.tracker, LINKS.languages], wide: true },
]

const PUBLIC_LINKS: NavLinkItem[] = [
  { to: '/about', label: 'About EchoCare AI', description: 'Mission, classrooms and privacy', picto: 'about', public: true },
  { to: '/contact', label: 'Contact Us', description: 'Questions, feedback and support', picto: 'contact', public: true },
  { to: '/privacy', label: 'Privacy Policy', description: 'How your data is handled', picto: 'privacy', public: true },
  { to: '/terms', label: 'Terms & Conditions', description: 'Rules for using EchoCare AI', picto: 'terms', public: true },
]

const SETTINGS_LINK: NavLinkItem = { to: '/settings', label: 'Settings', description: 'Theme, languages and preferences', picto: 'settings' }

type MenuId = 'features' | 'learn' | 'tools' | 'more'

const BUTTON_IDLE = 'text-muted hover:bg-lavender hover:text-ink'

export function SiteNav({
  className = '',
  quickLinksClass = 'hidden min-[1400px]:flex',
}: {
  className?: string
  quickLinksClass?: string
}) {
  const { user } = useAuth()
  const location = useLocation()
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const toggleRefs = useRef<Record<MenuId, HTMLButtonElement | null>>({
    features: null,
    learn: null,
    tools: null,
    more: null,
  })

  useEffect(() => {
    setOpenMenu(null)
  }, [location.pathname, location.search, location.hash])

  useEffect(() => {
    if (!openMenu) return
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpenMenu(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const current = openMenu
        setOpenMenu(null)
        toggleRefs.current[current]?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [openMenu])

  const close = () => setOpenMenu(null)
  const toggle = (id: MenuId) => setOpenMenu((current) => (current === id ? null : id))
  const hrefFor = (item: NavLinkItem) => (user || item.public ? item.to : `/login?next=${encodeURIComponent(item.to)}`)
  const adminHref = getAdminToken() ? '/admin' : '/admin/login'
  const teacherHref = getTeacherToken() || getAdminToken() ? '/teacher' : '/teacher/login'

  const isActivePath = (to: string) => location.pathname === to || (to !== '/' && location.pathname.startsWith(`${to}/`))
  const moreActive =
    [...PUBLIC_LINKS, SETTINGS_LINK].some((item) => isActivePath(item.to)) ||
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/teacher')

  const renderRow = (key: string, to: string, label: string, description: string, picto: PictoName, active?: boolean) => (
    <Link
      key={key}
      to={to}
      onClick={close}
      className={`group flex items-start gap-3 rounded-2xl px-3 py-2.5 transition-all duration-200 hover:bg-lavender ${active ? 'bg-lavender/60' : ''}`}
    >
      <PictoIcon name={picto} size={34} />
      <span className="min-w-0 pt-0.5">
        <span className="block text-[12.5px] font-bold leading-5 text-ink">{label}</span>
        <span className="block text-[10.5px] leading-4 text-muted">{description}</span>
      </span>
    </Link>
  )

  const renderFeature = (item: NavLinkItem) =>
    renderRow(
      `${item.label}-${item.to}`,
      hrefFor(item),
      item.label,
      item.description,
      item.picto,
      isActivePath(item.to),
    )

  const menuButton = (id: MenuId, label: string, Icon: typeof LayoutGrid, extra?: { iconOnlyLabel?: boolean; toggleAttr?: boolean }) => {
    const open = openMenu === id
    const active = open || (id === 'more' && moreActive)
    return (
      <button
        ref={(node) => {
          toggleRefs.current[id] = node
        }}
        type="button"
        onClick={() => toggle(id)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls={`site-menu-${id}`}
        aria-label={label}
        {...(extra?.toggleAttr ? { 'data-site-features-toggle': '' } : {})}
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] font-semibold transition sm:px-3.5 ${
          active ? 'site-nav-active' : BUTTON_IDLE
        }`}
      >
        <Icon size={15} aria-hidden="true" />
        <span className={extra?.iconOnlyLabel ? 'hidden sm:inline' : undefined}>{label}</span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`transition-transform duration-200 ${open ? 'rotate-180' : ''} ${extra?.iconOnlyLabel ? 'hidden sm:block' : ''}`}
        />
      </button>
    )
  }

  const listPanel = (id: MenuId, title: string, items: NavLinkItem[]) => (
    <div
      id={`site-menu-${id}`}
      role="region"
      aria-label={title}
      className="site-nav-menu card absolute left-0 top-[calc(100%+12px)] z-50 w-[min(88vw,330px)] animate-fade-up p-2 shadow-2xl"
    >
      <p className="flex items-center gap-2 px-2.5 pb-1 pt-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
        <span className="page-title-bar !h-3" aria-hidden="true" />
        {title}
      </p>
      <div className="stagger grid gap-0.5">{items.map(renderFeature)}</div>
      {!user && (
        <p className="mt-1 border-t border-soft px-2.5 pb-0.5 pt-2 text-[10.5px] text-muted">
          <Link to="/login" onClick={close} className="font-semibold text-primary hover:underline">
            Sign in
          </Link>{' '}
          to open your workspace tools.
        </p>
      )}
    </div>
  )

  return (
    <div ref={rootRef} className={`relative flex items-center gap-0.5 ${className}`}>
      <Link
        to="/"
        onClick={close}
        aria-current={location.pathname === '/' ? 'page' : undefined}
        className={`hidden items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-semibold transition sm:inline-flex ${
          location.pathname === '/' ? 'site-nav-active' : BUTTON_IDLE
        }`}
      >
        <House size={14} aria-hidden="true" />
        Home
      </Link>

      <div className="relative">
        {menuButton('features', 'Features', LayoutGrid, { iconOnlyLabel: true, toggleAttr: true })}
        {openMenu === 'features' && (
          <div
            id="site-features-menu"
            role="region"
            aria-label="EchoCare AI features"
            className="site-nav-menu card fixed left-3 right-3 top-[76px] z-50 w-auto animate-fade-up overflow-hidden p-0 shadow-2xl lg:absolute lg:left-0 lg:right-auto lg:top-[calc(100%+12px)] lg:w-[min(92vw,720px)]"
          >
            <div className="flex items-center justify-between border-b border-soft/70 bg-surface2/40 px-4 py-2.5">
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                <span className="page-title-bar !h-3" aria-hidden="true" />
                Explore the workspace
              </p>
              <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-primary-dark">
                12 tools
              </span>
            </div>
            <div className="max-h-[min(70vh,540px)] overflow-y-auto p-2.5">
              <div className="stagger grid gap-2 sm:grid-cols-2">
                {FEATURE_GROUPS.map((group) => (
                  <div
                    key={group.title}
                    className={`rounded-2xl border border-soft/60 p-1.5 ${group.wide ? 'sm:col-span-2' : ''}`}
                  >
                    <p className="px-2.5 pb-1 pt-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
                      {group.title}
                    </p>
                    <div className={`grid gap-0.5 ${group.wide ? 'sm:grid-cols-2' : ''}`}>
                      {group.items.map(renderFeature)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-soft bg-surface2/50 px-4 py-2.5 text-[10.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={12} className="text-primary" /> Your lectures, slides and notes stay private to your account.
              </span>
              {!user && (
                <Link to="/login" onClick={close} className="font-semibold text-primary hover:underline">
                  Sign in to open features
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="relative hidden xl:block">
        {menuButton('learn', 'Learn', GraduationCap)}
        {openMenu === 'learn' && listPanel('learn', 'Classroom & languages', LEARN_LINKS)}
      </div>

      <div className="relative hidden xl:block">
        {menuButton('tools', 'Tools', Blocks)}
        {openMenu === 'tools' && listPanel('tools', 'Study toolkit', TOOL_LINKS)}
      </div>

      <div className={`relative ${quickLinksClass}`}>
        {menuButton('more', 'More', MoreHorizontal)}
        {openMenu === 'more' && (
          <div
            id="site-menu-more"
            role="region"
            aria-label="More pages"
            className="site-nav-menu card absolute right-0 top-[calc(100%+12px)] z-50 w-[min(88vw,330px)] animate-fade-up p-2 shadow-2xl"
          >
            <p className="flex items-center gap-2 px-2.5 pb-1 pt-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
              <span className="page-title-bar !h-3" aria-hidden="true" />
              Company &amp; legal
            </p>
            <div className="stagger grid gap-0.5">
              {PUBLIC_LINKS.map(renderFeature)}
              {renderFeature(SETTINGS_LINK)}
            </div>
            <p className="mt-1 flex items-center gap-2 border-t border-soft px-2.5 pb-1 pt-2 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
              <span className="page-title-bar !h-3" aria-hidden="true" />
              Workspaces
            </p>
            <div className="stagger grid gap-0.5">
              {renderRow(
                'admin',
                adminHref,
                'Admin Panel',
                'Manage languages, users and live classes',
                'adminOverview',
                location.pathname.startsWith('/admin'),
              )}
              {renderRow(
                'teacher',
                teacherHref,
                'Teacher Panel',
                'Host live classes and follow students',
                'teacherPanel',
                location.pathname.startsWith('/teacher'),
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
