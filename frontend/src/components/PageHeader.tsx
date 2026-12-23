import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { PictoIcon } from './PictoIcon'
import type { PictoName } from './PictoIcon'

const PAGE_META: Record<string, { picto: PictoName; eyebrow: string }> = {
  '/': { picto: 'dashboard', eyebrow: 'Student workspace' },
  '/live': { picto: 'live', eyebrow: 'Student workspace' },
  '/library': { picto: 'library', eyebrow: 'Student workspace' },
  '/tests': { picto: 'tests', eyebrow: 'Student workspace' },
  '/translate': { picto: 'translate', eyebrow: 'Student workspace' },
  '/assistant': { picto: 'assistant', eyebrow: 'Student workspace' },
  '/notes': { picto: 'notes', eyebrow: 'Student workspace' },
  '/tools': { picto: 'tools', eyebrow: 'Student workspace' },
  '/planner': { picto: 'planner', eyebrow: 'Student workspace' },
  '/diary': { picto: 'diary', eyebrow: 'Student workspace' },
  '/tracker': { picto: 'tracker', eyebrow: 'Student workspace' },
  '/search': { picto: 'search', eyebrow: 'Student workspace' },
  '/languages': { picto: 'languages', eyebrow: 'Student workspace' },
  '/settings': { picto: 'settings', eyebrow: 'Student workspace' },
  '/about': { picto: 'about', eyebrow: 'EchoCare AI' },
  '/contact': { picto: 'contact', eyebrow: 'Help & support' },
  '/privacy': { picto: 'privacy', eyebrow: 'Legal' },
  '/terms': { picto: 'terms', eyebrow: 'Legal' },
  '/teacher': { picto: 'teacherOverview', eyebrow: 'Teacher Panel' },
  '/teacher/live': { picto: 'teacherLive', eyebrow: 'Teacher Panel' },
  '/teacher/students': { picto: 'teacherStudents', eyebrow: 'Teacher Panel' },
  '/teacher/subjects': { picto: 'teacherSubjects', eyebrow: 'Teacher Panel' },
  '/teacher/tests': { picto: 'teacherTests', eyebrow: 'Teacher Panel' },
  '/teacher/security': { picto: 'teacherSecurity', eyebrow: 'Teacher Panel' },
}

function metaFor(pathname: string) {
  if (PAGE_META[pathname]) return PAGE_META[pathname]
  const match = Object.keys(PAGE_META)
    .filter((path) => path !== '/' && pathname.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length)[0]
  return match ? PAGE_META[match] : null
}

export function PageHeader({
  title,
  subtitle,
  actions,
  badge,
  eyebrow,
  picto,
  className = '',
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  badge?: ReactNode
  eyebrow?: string
  picto?: PictoName
  className?: string
}) {
  const { pathname } = useLocation()
  const meta = metaFor(pathname)
  const iconName = picto ?? meta?.picto
  const kicker = eyebrow ?? meta?.eyebrow ?? (picto ? 'EchoCare workspace' : undefined)

  return (
    <section className={`page-hero mb-6 ${className}`}>
      <div className="page-hero-pattern" aria-hidden="true" />
      <div className="page-hero-orb" aria-hidden="true" />
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          {iconName && <PictoIcon name={iconName} size={46} className="page-hero-icon mt-0.5 hidden sm:inline-flex" />}
          <div className="min-w-0">
            {kicker && <p className="page-hero-eyebrow">{kicker}</p>}
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="page-hero-title">{title}</h1>
              {badge}
            </div>
            {subtitle && <p className="page-hero-sub">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="page-hero-actions flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </section>
  )
}
