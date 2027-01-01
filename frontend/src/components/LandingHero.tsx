import {
  AudioLines,
  BookOpen,
  ChevronDown,
  FileText,
  Heart,
  Languages,
  NotebookText,
  Play,
  Sparkles,
  UserRound,
  Zap,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const HERO_FEATURES = [
  { Icon: Zap, label: 'Live Transcription' },
  { Icon: Languages, label: 'Real-Time Translation' },
  { Icon: NotebookText, label: 'Smart Notes' },
  { Icon: Sparkles, label: 'AI Assistant' },
]

const WAVE_BARS = [9, 15, 22, 13, 25, 17, 11]

export function LandingHero({
  stats,
  scrollTo = '#how-it-works',
}: {
  stats?: { words: string; sentences: string; subjects: string }
  scrollTo?: string
}) {
  const { user } = useAuth()
  const rootRef = useRef<HTMLElement | null>(null)
  const liveHref = user ? '/live' : `/login?mode=register&next=${encodeURIComponent('/live')}`
  const assistantHref = user ? '/assistant' : `/login?next=${encodeURIComponent('/assistant')}`

  const heroStats = [
    { Icon: AudioLines, label: 'Words heard', value: stats?.words ?? '3.0k' },
    { Icon: FileText, label: 'Sentences', value: stats?.sentences ?? '141' },
    { Icon: BookOpen, label: 'Subjects', value: stats?.subjects ?? '3' },
  ]

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return

    let raf = 0
    let targetX = 0
    let targetY = 0
    let currentX = 0
    let currentY = 0

    const tick = () => {
      currentX += (targetX - currentX) * 0.08
      currentY += (targetY - currentY) * 0.08
      el.style.setProperty('--hero-px', currentX.toFixed(3))
      el.style.setProperty('--hero-py', currentY.toFixed(3))
      if (Math.abs(targetX - currentX) > 0.002 || Math.abs(targetY - currentY) > 0.002) {
        raf = requestAnimationFrame(tick)
      } else {
        raf = 0
      }
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }
    const onMove = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
      const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
      targetX = (x - 0.5) * 2
      targetY = (y - 0.5) * 2
      el.style.setProperty('--hero-mx', `${(x * 100).toFixed(1)}%`)
      el.style.setProperty('--hero-my', `${(y * 100).toFixed(1)}%`)
      kick()
    }
    const onLeave = () => {
      targetX = 0
      targetY = 0
      kick()
    }

    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <section ref={rootRef} className="home-hero relative overflow-hidden" aria-label="EchoCare AI — every lecture, made simple">
      <div className="home-hero-backdrop" aria-hidden="true">
        <img
          className="home-hero-backdrop-img"
          src="/images/hero-original.webp"
          alt=""
          width={1792}
          height={1024}
          fetchPriority="high"
          decoding="async"
        />
      </div>
      <div className="home-hero-scrim" aria-hidden="true" />
      <div className="home-hero-sheen" aria-hidden="true" />
      <div className="home-hero-spotlight" aria-hidden="true" />

      <div className="home-hero-inner relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="home-hero-copy">
          <p className="home-hero-badge animate-fade-up">
            <span className="home-hero-badge-icon">
              <Zap size={13} strokeWidth={2.8} fill="currentColor" />
            </span>
            Your Smart Learning Partner
          </p>

          <h1 className="home-hero-title animate-fade-up mt-4 text-balance" style={{ animationDelay: '70ms' }}>
            Every lecture,{' '}
            <span className="home-hero-highlight">
              made simple.
              <svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="hero-underline" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" style={{ stopColor: 'var(--hero-grad-a)' }} />
                    <stop offset="55%" style={{ stopColor: 'var(--hero-grad-b)' }} />
                    <stop offset="100%" style={{ stopColor: 'var(--hero-grad-c)' }} />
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

          <p className="home-hero-lead animate-fade-up mt-5 max-w-[30ch]" style={{ animationDelay: '140ms' }}>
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
      </div>

      <div className="home-hero-float home-hero-float-live animate-fade-up" style={{ animationDelay: '420ms' }} aria-hidden="true">
        <span className="home-hero-float-dot" />
        <span className="home-hero-float-copy">
          <strong>Live translation</strong>
          <small>Urdu → English · sentence by sentence</small>
        </span>
        <span className="home-hero-wave">
          {WAVE_BARS.map((height, index) => (
            <i key={index} style={{ height: `${height}px`, animationDelay: `${index * 0.12}s` }} />
          ))}
        </span>
      </div>

      <div className="home-hero-float home-hero-float-stats animate-fade-up" style={{ animationDelay: '500ms' }}>
        {heroStats.map(({ Icon, label, value }) => (
          <div key={label} className="home-hero-float-stat">
            <span className="home-hero-float-stat-icon">
              <Icon size={14} />
            </span>
            <span>
              <strong>{value}</strong>
              <small>{label}</small>
            </span>
          </div>
        ))}
      </div>

      <div className="home-hero-scroll">
        <a
          href={scrollTo}
          aria-label="Scroll to next section"
          className="animate-bob inline-flex h-12 w-12 items-center justify-center rounded-full border shadow-md transition hover:border-lilac hover:text-cta"
        >
          <ChevronDown size={20} />
        </a>
      </div>
    </section>
  )
}
