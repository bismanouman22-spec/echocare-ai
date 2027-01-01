import { ChevronDown, Heart, Languages, NotebookText, Play, Sparkles, UserRound, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { HeroGlassScene } from './HeroGlassScene'

const HERO_FEATURES = [
  { Icon: Zap, label: 'Live Transcription' },
  { Icon: Languages, label: 'Real-Time Translation' },
  { Icon: NotebookText, label: 'Smart Notes' },
  { Icon: Sparkles, label: 'AI Assistant' },
]

export function LandingHero({
  stats,
  scrollTo = '#how-it-works',
}: {
  stats?: { words: string; sentences: string; subjects: string }
  scrollTo?: string
}) {
  const { user } = useAuth()
  const liveHref = user ? '/live' : `/login?mode=register&next=${encodeURIComponent('/live')}`
  const assistantHref = user ? '/assistant' : `/login?next=${encodeURIComponent('/assistant')}`

  return (
    <section className="home-hero relative overflow-hidden">
      <div className="home-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="home-hero-orb home-hero-orb-a" aria-hidden="true" />
      <div className="home-hero-orb home-hero-orb-b" aria-hidden="true" />
      <svg className="home-hero-waves" viewBox="0 0 1440 200" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="hero-wave-grad-a" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" style={{ stopColor: 'var(--brand-dusk-2)' }} />
            <stop offset="50%" style={{ stopColor: 'var(--brand-violet-2)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--brand-orange)' }} />
          </linearGradient>
          <linearGradient id="hero-wave-grad-b" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0%" style={{ stopColor: 'var(--brand-violet)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--brand-dusk-2)' }} />
          </linearGradient>
        </defs>
        <path
          d="M0 96 C 180 150 360 40 600 82 C 840 124 980 20 1220 72 C 1340 96 1400 84 1440 62 L1440 200 L0 200 Z"
          fill="url(#hero-wave-grad-a)"
          opacity="0.24"
        />
        <path
          d="M0 132 C 240 96 420 168 700 132 C 980 96 1120 168 1440 118 L1440 200 L0 200 Z"
          fill="url(#hero-wave-grad-b)"
          opacity="0.22"
        />
      </svg>

      <div className="home-hero-inner relative z-10 mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 sm:pt-10 lg:pb-28 lg:pt-12">
        <div className="home-hero-copy">
          <p className="home-hero-badge animate-fade-up">
            <span className="home-hero-badge-icon">
              <Zap size={13} strokeWidth={2.8} fill="currentColor" />
            </span>
            Your Smart Learning Partner
          </p>

          <h1
            className="home-hero-title animate-fade-up mt-4 text-balance"
            style={{ animationDelay: '70ms' }}
          >
            Every lecture,{' '}
            <span className="home-hero-highlight">
              made simple.
              <svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="hero-underline" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" style={{ stopColor: 'var(--brand-dusk-2)' }} />
                    <stop offset="55%" style={{ stopColor: 'var(--brand-violet-2)' }} />
                    <stop offset="100%" style={{ stopColor: 'var(--brand-orange)' }} />
                  </linearGradient>
                </defs>
                <path
                  className="home-hero-underline"
                  d="M6 13 C 78 5 190 5 294 10"
                  fill="none"
                  stroke="url(#hero-underline)"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>

          <div className="home-hero-body-grid mt-6 grid gap-6 lg:mt-4 lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] lg:items-center lg:gap-12">
            <div className="home-hero-lead-col">
              <p
                className="home-hero-lead animate-fade-up max-w-[31ch] text-muted"
                style={{ animationDelay: '140ms' }}
              >
                Everything from today&apos;s lecture — transcribed, translated, explained and turned into notes
                automatically.
              </p>

              <div
                className="home-hero-features animate-fade-up mt-6 grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-2"
                style={{ animationDelay: '210ms' }}
              >
                {HERO_FEATURES.map(({ Icon, label }) => (
                  <div key={label} className="home-hero-feature">
                    <span className="home-hero-feature-icon">
                      <Icon size={19} strokeWidth={2.1} />
                    </span>
                    <span className="home-hero-feature-label">{label}</span>
                  </div>
                ))}
              </div>

              <div
                className="home-hero-actions animate-fade-up mt-8 flex flex-wrap items-center gap-4"
                style={{ animationDelay: '280ms' }}
              >
                <Link to={liveHref} className="btn-primary home-hero-cta group">
                  <Play size={20} fill="currentColor" className="transition-transform duration-200 group-hover:scale-110" />
                  Start Live Lecture
                </Link>
                <Link to={assistantHref} className="home-hero-cta home-hero-cta-ghost group">
                  <Sparkles size={20} className="animate-sparkle" />
                  Ask Echo AI
                </Link>
              </div>

              <div
                className="home-hero-social animate-fade-up mt-6 flex flex-wrap items-center gap-x-5 gap-y-3"
                style={{ animationDelay: '340ms' }}
              >
                <span className="flex items-center gap-2.5">
                  <span className="home-hero-avatars" aria-hidden="true">
                    {[0, 1, 2, 3].map((avatar) => (
                      <span key={avatar} className="home-hero-avatar">
                        <UserRound size={13} />
                      </span>
                    ))}
                  </span>
                  <span className="home-hero-social-text">Join 10,000+ learners studying smarter</span>
                </span>
                <span className="hidden h-4 w-px bg-soft sm:block" aria-hidden="true" />
                <span className="home-hero-social-text inline-flex items-center gap-1.5">
                  <Heart size={15} className="text-cta" fill="currentColor" /> Learn Smarter, Not Harder
                </span>
              </div>
            </div>

            <div className="home-hero-visual-col animate-fade-up" style={{ animationDelay: '160ms' }}>
              <HeroGlassScene stats={stats} />
            </div>
          </div>
        </div>
      </div>

      <div className="home-hero-scroll">
        <a
          href={scrollTo}
          aria-label="Scroll to next section"
          className="animate-bob inline-flex h-12 w-12 items-center justify-center rounded-full border border-soft bg-surface-solid/80 text-primary shadow-md transition hover:border-lilac hover:text-cta"
        >
          <ChevronDown size={20} />
        </a>
      </div>
    </section>
  )
}
