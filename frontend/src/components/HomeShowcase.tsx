import {
  ArrowRight,
  AudioLines,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Mic,
  MonitorPlay,
  NotebookText,
  Pause,
  Presentation,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { LanguagePair } from './LanguagePair'

const LINES = [
  {
    time: '00:12',
    urdu: 'آج ہم فوٹو سنتھیسس کے عمل کو سمجھیں گے۔',
    english: 'Today we will understand the process of photosynthesis.',
    simple: 'How plants turn sunlight, water and air into their own food.',
    live: false,
  },
  {
    time: '00:31',
    urdu: 'پتے سورج کی روشنی جذب کرتے ہیں۔',
    english: 'Leaves absorb sunlight.',
    simple: '',
    live: true,
  },
]

const NOTE_TYPES = ['Short', 'Detailed', 'Bullets', 'Exam']

const NOTE_POINTS = [
  'Chlorophyll inside the leaf captures light energy.',
  'Water travels up from the roots into the leaf.',
  'Glucose feeds the plant, and oxygen is released.',
]

const BAR_HEIGHTS = [38, 62, 84, 54, 92, 46, 70, 34]

export function HomeShowcase() {
  return (
    <section id="showcase" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6 lg:pb-24">
      <div className="flex flex-wrap items-end justify-between gap-4" data-reveal>
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-soft bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-dark">
            <MonitorPlay size={12} className="animate-sparkle" /> See it in action
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            The real classroom screen, <span className="text-gradient-light">not a promise.</span>
          </h2>
          <p className="mt-3 text-sm leading-7 text-muted">
            Live Classroom and AI Notes are the exact screens you use after signing in — here is a preview before you
            create an account.
          </p>
        </div>
        <Link
          to="/login?mode=register"
          className="link-underline inline-flex items-center gap-1.5 text-xs font-semibold text-primary"
        >
          Try it with your next lecture <ArrowRight size={13} />
        </Link>
      </div>

      <div
        className="mt-9 grid gap-5 lg:grid-cols-[1.58fr_1fr] lg:items-center"
        data-reveal="zoom"
        role="img"
        aria-label="Preview of EchoCare: the Live Classroom shows an Urdu lecture transcribed and translated into English beside the teacher's slides, while AI Notes generates key points from the same lecture."
      >
        {/* Live Classroom window */}
        <div className="showcase-window card relative overflow-hidden rounded-3xl">
          <div className="flex items-center gap-2.5 border-b border-soft bg-surface2/60 px-4 py-2.5">
            <span className="flex items-center gap-1.5" aria-hidden="true">
              <span className="showcase-dot bg-[#f87171]" />
              <span className="showcase-dot bg-[#fbbf24]" />
              <span className="showcase-dot bg-[#34d399]" />
            </span>
            <span className="mx-auto inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 truncate rounded-lg border border-soft bg-surface-solid px-3 py-1 text-[10.5px] font-semibold text-muted sm:max-w-[240px]">
              <Lock size={10} className="shrink-0 text-ok" /> echocare.app/live
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-soft bg-surface-solid px-2 py-0.5 text-[10px] font-bold text-ink sm:inline-flex">
              <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden="true" /> LIVE
            </span>
          </div>

          <div className="grid gap-3 p-3 sm:p-4 md:grid-cols-[1.08fr_0.92fr]">
            {/* Transcript */}
            <div className="rounded-2xl border border-soft bg-surface2/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-ink">
                  <AudioLines size={13} className="text-primary" /> Live transcript
                </span>
                <span className="inline-flex items-center rounded-full bg-lavender px-2 py-0.5 text-[10px] font-bold text-primary-dark">
                  <LanguagePair source="Urdu" target="English" />
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {LINES.map((line) => (
                  <div
                    key={line.time}
                    className={`showcase-line rounded-xl border border-soft bg-surface-solid p-3 ${line.live ? 'is-live' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold tabular-nums text-muted">{line.time}</span>
                      {line.live && (
                        <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-primary">
                          <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden="true" /> speaking
                        </span>
                      )}
                    </div>
                    <p dir="rtl" lang="ur" className="font-urdu mt-1.5 text-[15px] leading-8 text-ink">
                      {line.urdu}
                    </p>
                    <p className="mt-1 text-[12px] font-semibold leading-5 text-ink">{line.english}</p>
                    {line.simple && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-primary-soft px-2.5 py-2 text-[11px] leading-5 text-primary-dark">
                        <Sparkles size={12} className="mt-0.5 shrink-0" />
                        <span>
                          <strong className="font-bold">Simply put:</strong> {line.simple}
                        </span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Slides */}
            <div className="flex flex-col rounded-2xl border border-soft bg-surface2/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-ink">
                  <Presentation size={13} className="text-primary" /> Slides
                </span>
                <span className="rounded-full bg-lavender px-2 py-0.5 text-[10px] font-bold text-primary-dark">
                  3 / 12
                </span>
              </div>
              <div className="showcase-slide hero-panel relative mt-3 flex-1 overflow-hidden rounded-xl border border-white/10 p-4 text-white">
                <div
                  className="orb -right-8 -top-10 h-32 w-32 opacity-50"
                  style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }}
                  aria-hidden="true"
                />
                <p className="hero-accent relative text-[9.5px] font-bold uppercase tracking-[0.18em] opacity-80">
                  Biology · Chapter 4
                </p>
                <p className="relative mt-1 text-[15px] font-extrabold leading-tight">Photosynthesis</p>
                <div className="relative mt-3 space-y-1.5">
                  {[86, 70, 58].map((width) => (
                    <span
                      key={width}
                      className="block h-1.5 rounded-full bg-white/25"
                      style={{ width: `${width}%` }}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <div className="relative mt-4 flex items-end gap-1.5" aria-hidden="true">
                  {BAR_HEIGHTS.map((height, index) => (
                    <span
                      key={index}
                      className="w-1.5 rounded-full bg-[color:var(--hero-grad-a)]"
                      style={{ height: `${Math.round(height * 0.34)}px`, opacity: 0.35 + index * 0.07 }}
                    />
                  ))}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="btn-ghost inline-flex h-7 w-7 items-center justify-center rounded-lg p-0 opacity-60">
                  <ChevronLeft size={13} />
                </span>
                <span className="flex items-center gap-1" aria-hidden="true">
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className={`h-1.5 rounded-full ${dot === 1 ? 'w-4 bg-primary' : 'w-1.5 bg-soft'}`}
                    />
                  ))}
                </span>
                <span className="btn-ghost inline-flex h-7 w-7 items-center justify-center rounded-lg p-0 opacity-60">
                  <ChevronRight size={13} />
                </span>
              </div>
            </div>
          </div>

          {/* Control bar */}
          <div className="flex flex-wrap items-center gap-2 border-t border-soft px-3 py-2.5 sm:px-4">
            <span className="bg-brand inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white">
              <Mic size={12} /> Mic on
            </span>
            <span className="voice-wave text-primary" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-soft bg-surface2 px-2.5 py-1.5 text-[10.5px] font-semibold text-muted">
              <Pause size={11} /> Pause
            </span>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1.5 text-[10.5px] font-bold text-primary-dark">
              <Sparkles size={11} /> Explained automatically
            </span>
          </div>
        </div>

        {/* AI Notes card */}
        <div className="showcase-notes card relative z-10 overflow-hidden rounded-3xl p-4 sm:p-5 lg:-ml-10 lg:mt-10">
          <div className="flex items-start gap-2.5">
            <span className="bg-brand shadow-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white">
              <NotebookText size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold leading-tight text-ink">AI Notes Helper</p>
              <p className="mt-0.5 text-[10.5px] font-medium text-muted">From this lecture · generated in one tap</p>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {NOTE_TYPES.map((type, index) => (
              <span
                key={type}
                className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                  index === 0 ? 'bg-primary text-white' : 'border border-soft bg-surface2 text-muted'
                }`}
              >
                {type}
              </span>
            ))}
          </div>

          <ul className="mt-4 space-y-2">
            {NOTE_POINTS.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2 rounded-xl border border-soft bg-surface2/70 px-2.5 py-2 text-[11.5px] leading-5 text-ink"
              >
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-ok" /> {point}
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary-soft px-2.5 py-1.5 text-[11px] font-bold text-primary-dark">
              <Download size={12} /> Export PDF
            </span>
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-muted">
              <BookmarkCheck size={12} className="text-ok" /> Saved to library
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
