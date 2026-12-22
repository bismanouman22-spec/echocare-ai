import { CalendarDays } from 'lucide-react'
import type { ReactNode } from 'react'

export interface LegalSection {
  id: string
  title: string
  body: ReactNode
}

export function LegalDoc({
  eyebrow,
  title,
  intro,
  updated,
  sections,
}: {
  eyebrow: string
  title: string
  intro: ReactNode
  updated: string
  sections: LegalSection[]
}) {
  return (
    <article>
      <header className="relative mb-8 overflow-hidden">
        <div className="orb -right-10 -top-16 h-56 w-56 opacity-40" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }} aria-hidden="true" />
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{eyebrow}</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">{intro}</p>
        <span className="chip chip-neutral mt-4">
          <CalendarDays size={11} /> Last updated: {updated}
        </span>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="card p-4 lg:sticky lg:top-24">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">On this page</p>
          <nav className="mt-2.5" aria-label="Sections">
            <ol className="space-y-1">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-[12px] font-medium leading-5 text-muted transition hover:bg-lavender hover:text-ink"
                  >
                    <span className="mt-px w-4 shrink-0 text-right text-[10px] font-bold text-primary/70">{index + 1}.</span>
                    <span>{section.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <div className="space-y-4">
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} className="card scroll-mt-24 p-5 sm:p-6">
              <h2 className="flex items-center gap-2.5 text-base font-bold text-ink sm:text-[17px]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-[12px] font-bold text-primary">
                  {index + 1}
                </span>
                {section.title}
              </h2>
              <div className="mt-3 space-y-3 text-[13.5px] leading-7 text-muted [&_a]:font-semibold [&_a]:text-primary hover:[&_a]:underline [&_li]:marker:text-primary [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                {section.body}
              </div>
            </section>
          ))}
        </div>
      </div>
    </article>
  )
}
