import { ChevronDown, Heart, Languages, NotebookText, Play, Sparkles, UserRound, Zap } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { HeroArt } from './HeroArt'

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
  const { theme } = useTheme()
  const liveHref = user ? '/live' : `/login?mode=register&next=${encodeURIComponent('/live')}`
  const assistantHref = user ? '/assistant' : `/login?next=${encodeURIComponent('/assistant')}`
  const rootRef = useRef<HTMLElement | null>(null)
  const copyRef = useRef<HTMLDivElement | null>(null)
  const artRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    let top = 0
    let span = 0
    let last = -1
    const update = () => {
      frame = 0
      if (span <= 0) {
        top = root.getBoundingClientRect().top + window.scrollY
        span = root.offsetHeight || 1
      }
      const progress = Math.min(1, Math.max(0, (window.scrollY - top) / span))
      if (Math.abs(progress - last) < 0.001) return
      last = progress
      if (copyRef.current) {
        copyRef.current.style.transform = `translate3d(0, ${(-44 * progress).toFixed(1)}px, 0)`
        copyRef.current.style.opacity = `${Math.max(0, 1 - progress * 1.25).toFixed(3)}`
      }
      if (artRef.current) {
        artRef.current.style.transform = `translate3d(0, ${(-76 * progress).toFixed(1)}px, 0) scale(${(1 - progress * 0.05).toFixed(3)})`
        artRef.current.style.opacity = `${Math.max(0, 1 - progress * 1.45).toFixed(3)}`
      }
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const onResize = () => {
      span = 0
      onScroll()
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return (
    <section ref={rootRef} className="home-hero relative overflow-hidden">
      <div className="home-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="home-hero-orb home-hero-orb-a" aria-hidden="true" />
      <div className="home-hero-orb home-hero-orb-b" aria-hidden="true" />
      <svg className="home-hero-waves" viewBox="0 0 1440 200" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="hero-wave-grad-a" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" style={{ stopColor: 'var(--grad-a)' }} />
            <stop offset="50%" style={{ stopColor: 'var(--grad-b)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--grad-c)' }} />
          </linearGradient>
          <linearGradient id="hero-wave-grad-b" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0%" style={{ stopColor: 'var(--grad-c)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--grad-a)' }} />
          </linearGradient>
        </defs>
        <path
          d="M0 96 C 180 150 360 40 600 82 C 840 124 980 20 1220 72 C 1340 96 1400 84 1440 62 L1440 200 L0 200 Z"
          fill="url(#hero-wave-grad-a)"
          opacity="0.2"
        />
        <path
          d="M0 132 C 240 96 420 168 700 132 C 980 96 1120 168 1440 118 L1440 200 L0 200 Z"
          fill="url(#hero-wave-grad-b)"
          opacity="0.16"
        />
      </svg>

      <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 pb-24 pt-8 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-6 lg:pb-28 lg:pt-12">
        <div ref={copyRef} className="home-hero-copy-scroll">
          <p className="home-hero-badge animate-fade-up">
            <span className="home-hero-badge-icon">
              <Zap size={11} strokeWidth={2.8} fill="currentColor" />
            </span>
            Your Smart Learning Partner
          </p>

          <h1
            className="home-hero-title animate-fade-up mt-5 text-balance text-[2.4rem] sm:text-[3.05rem] lg:text-[3.35rem] xl:text-[3.85rem]"
            style={{ animationDelay: '70ms' }}
          >
            Everything from today&apos;s lecture,{' '}
            <span className="home-hero-highlight">
              made simple.
              <svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="hero-underline" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" style={{ stopColor: 'var(--grad-a)' }} />
                    <stop offset="55%" style={{ stopColor: 'var(--grad-b)' }} />
                    <stop offset="100%" style={{ stopColor: 'var(--grad-c)' }} />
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

          <p
            className="animate-fade-up mt-5 max-w-xl text-[15px] leading-7 text-muted sm:text-base"
            style={{ animationDelay: '140ms' }}
          >
            Record a class or upload an audio file. EchoCare writes the transcript, translates it, explains the
            difficult parts and builds your notes — automatically.
          </p>

          <div
            className="animate-fade-up mt-7 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-2.5"
            style={{ animationDelay: '210ms' }}
          >
            {HERO_FEATURES.map(({ Icon, label }) => (
              <div key={label} className="home-hero-feature">
                <span className="home-hero-feature-icon">
                  <Icon size={17} strokeWidth={2.1} />
                </span>
                <span className="home-hero-feature-label">{label}</span>
              </div>
            ))}
          </div>

          <div
            className="animate-fade-up mt-8 flex flex-wrap items-center gap-3"
            style={{ animationDelay: '280ms' }}
          >
            <Link to={liveHref} className="btn-primary home-hero-cta group">
              <Play size={16} fill="currentColor" className="transition-transform duration-200 group-hover:scale-110" />
              Start Live Lecture
            </Link>
            <Link to={assistantHref} className="home-hero-cta home-hero-cta-ghost group">
              <Sparkles size={16} className="animate-sparkle" />
              Ask Echo AI
            </Link>
          </div>

          <div
            className="animate-fade-up mt-7 flex flex-wrap items-center gap-x-5 gap-y-3"
            style={{ animationDelay: '340ms' }}
          >
            <span className="flex items-center gap-2.5">
              <span className="home-hero-avatars" aria-hidden="true">
                {[0, 1, 2, 3].map((avatar) => (
                  <span key={avatar} className="home-hero-avatar">
                    <UserRound size={12} />
                  </span>
                ))}
              </span>
              <span className="text-[11.5px] font-semibold text-muted">Join 10,000+ learners studying smarter</span>
            </span>
            <span className="hidden h-4 w-px bg-soft sm:block" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
              <Heart size={13} className="text-primary" fill="currentColor" /> Learn Smarter, Not Harder
            </span>
          </div>
        </div>

        <div ref={artRef} className="home-hero-art-parallax">
          <div className="animate-fade-up" style={{ animationDelay: '60ms' }}>
            <HeroArt theme={theme} stats={stats} />
          </div>
        </div>
      </div>

      <div className="home-hero-scroll">
        <a
          href={scrollTo}
          aria-label="Scroll to next section"
          className="animate-bob inline-flex h-10 w-10 items-center justify-center rounded-full border border-soft bg-surface-solid/80 text-primary shadow-md backdrop-blur transition hover:border-lilac hover:text-primary-dark"
        >
          <ChevronDown size={18} />
        </a>
      </div>
    </section>
  )
}
