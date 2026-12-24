import { Activity, HeartPulse, NotebookPen, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { JournalView } from './Journal'
import { MoodTrackerView } from './MoodTracker'

type TrackerView = 'mood' | 'journal'

export default function StudentTracker() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [view, setView] = useState<TrackerView>(() =>
    searchParams.get('tab') === 'journal' ? 'journal' : 'mood',
  )

  useEffect(() => {
    setView(searchParams.get('tab') === 'journal' ? 'journal' : 'mood')
  }, [searchParams])

  const selectView = (next: TrackerView) => {
    setView(next)
    const params = new URLSearchParams(searchParams)
    if (next === 'journal') params.set('tab', 'journal')
    else params.delete('tab')
    setSearchParams(params, { replace: true })
  }

  const TABS: { key: TrackerView; label: string; hint: string; icon: typeof HeartPulse }[] = [
    { key: 'mood', label: 'Mood check-ins', hint: 'Track how you feel each day', icon: HeartPulse },
    { key: 'journal', label: 'Journal', hint: 'Private reflections & notes', icon: NotebookPen },
  ]

  return (
    <div>
      <PageHeader
        title="Student Tracker"
        subtitle="Your well-being in one place — log daily moods and keep a private journal of your study days."
        badge={
          <span className="chip chip-primary">
            <Activity size={12} /> Mood + Journal
          </span>
        }
      />

      <div className="card animated-border mb-6 flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-2xl bg-surface2 p-1.5" role="tablist" aria-label="Student tracker sections">
          {TABS.map((tab) => {
            const active = view === tab.key
            const Icon = tab.icon
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectView(tab.key)}
                className={`flex cursor-pointer items-center justify-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all duration-200 ${
                  active
                    ? 'bg-surface-solid text-ink shadow-md ring-1 ring-soft'
                    : 'text-muted hover:bg-surface-solid/50 hover:text-ink'
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
                    active ? 'bg-brand text-white shadow-brand' : 'bg-primary-soft text-primary'
                  }`}
                >
                  <Icon size={15} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold leading-tight">{tab.label}</span>
                  <span className="hidden truncate text-[10.5px] text-muted sm:block">{tab.hint}</span>
                </span>
              </button>
            )
          })}
        </div>
        <p className="hidden items-center gap-1.5 px-2 text-[11px] font-medium text-muted xl:flex">
          <Sparkles size={13} className="text-primary animate-sparkle" /> Private to your account
        </p>
      </div>

      <div key={view} className="animate-fade-up">
        {view === 'mood' ? <MoodTrackerView /> : <JournalView />}
      </div>
    </div>
  )
}
