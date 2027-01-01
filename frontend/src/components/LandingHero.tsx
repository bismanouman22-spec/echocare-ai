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
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useAuth } from '../context/AuthContext'

gsap.registerPlugin(ScrollTrigger)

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
  const envRef = useRef<HTMLDivElement | null>(null)
  const copyRef = useRef<HTMLDivElement | null>(null)
  const visualRef = useRef<HTMLDivElement | null>(null)
  const tiltRef = useRef<HTMLDivElement | null>(null)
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
      currentX += (targetX - currentX) * 0.06
      currentY += (targetY - currentY) * 0.06
      const shift = (node: HTMLElement | null, value: string) => {
        if (node) node.style.transform = value
      }
      if (envRef.current) {
        envRef.current.style.transform = `translate3d(${(currentX * 14).toFixed(2)}px, ${(currentY * 10).toFixed(2)}px, 0)`
      }
      if (copyRef.current) {
        copyRef.current.style.transform = `translate3d(${(currentX * -6).toFixed(2)}px, ${(currentY * -4).toFixed(2)}px, 0)`
      }
      if (tiltRef.current) {
        tiltRef.current.style.transform = `perspective(1100px) rotateX(${(-currentY * 3.5).toFixed(2)}deg) rotateY(${(currentX * 4.5).toFixed(2)}deg) translate3d(${(currentX * 10).toFixed(2)}px, ${(currentY * 7).toFixed(2)}px, 0)`
      }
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

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const ctx = gsap.context(() => {
      gsap
        .timeline({
          defaults: { ease: 'power1.inOut' },
          scrollTrigger: {
            trigger: el,
            start: 'top top',
            end: 'top+=70%',
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        })
        .fromTo(
          '.home-hero-copy',
          { y: 0, opacity: 1 },
          { y: -26, opacity: 0, duration: 1 },
          0,
        )
        .fromTo(
          '.home-hero-visual',
          { y: 0, scale: 1, opacity: 1 },
          { y: -40, scale: 0.94, opacity: 0, duration: 1 },
          0.08,
        )
        .fromTo(
          '.home-hero-env',
          { scale: 1 },
          { scale: 1.1, duration: 1 },
          0,
        )
        .to('.home-hero-scroll', { opacity: 0, y: 10, duration: 0.3 }, 0)
    }, el)

    const onLoad = () => ScrollTrigger.refresh()
    window.addEventListener('load', onLoad)
    return () => {
      window.removeEventListener('load', onLoad)
      ctx.revert()
    }
  }, [])

  return (
    <section ref={rootRef} className="home-hero relative overflow-hidden" aria-label="EchoCare AI — every lecture, made simple">
      <div className="home-hero-env" ref={envRef} aria-hidden="true">
        <div className="home-hero-env-glow home-hero-env-glow-a" />
        <div className="home-hero-env-glow home-hero-env-glow-b" />
        <div className="home-hero-env-noise" />
      </div>
      <div className="home-hero-spotlight" aria-hidden="true" />

      <div className="home-hero-inner relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="home-hero-grid">
          <div className="home-hero-copy" ref={copyRef}>
            <p className="home-hero-badge">
              <span className="home-hero-badge-icon">
                <Zap size={13} strokeWidth={2.8} fill="currentColor" />
              </span>
              Your Smart Learning Partner
            </p>

            <h1 className="home-hero-title mt-5 text-balance">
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
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="home-hero-lead max-w-[34ch]">
              Everything from today&apos;s lecture — transcribed, translated, explained and turned into notes
              automatically.
            </p>

            <div className="home-hero-features grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2">
              {HERO_FEATURES.map(({ Icon, label }) => (
                <div key={label} className="home-hero-feature">
                  <span className="home-hero-feature-icon">
                    <Icon size={17} strokeWidth={2.1} />
                  </span>
                  <span className="home-hero-feature-label">{label}</span>
                </div>
              ))}
            </div>

            <div className="home-hero-actions flex flex-wrap items-center gap-4">
              <Link to={liveHref} className="btn-primary home-hero-cta group">
                <Play size={18} fill="currentColor" className="transition-transform duration-200 group-hover:scale-110" />
                Start Live Lecture
              </Link>
              <Link to={assistantHref} className="home-hero-cta home-hero-cta-ghost group">
                <Sparkles size={18} className="animate-sparkle" />
                Ask Echo AI
              </Link>
            </div>

            <div className="home-hero-social flex flex-wrap items-center gap-x-5 gap-y-3">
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
                <Heart size={14} className="text-cta" fill="currentColor" /> Learn Smarter, Not Harder
              </span>
            </div>
          </div>

          <div className="home-hero-visual" ref={visualRef}>
            <div className="home-hero-visual-tilt" ref={tiltRef}>
              <div className="home-hero-artifact-float" aria-hidden="true">
                <div className="home-hero-artifact-glow" />
                <img
                  className="home-hero-artifact"
                  src="/images/hero-artifact.webp"
                  alt=""
                  width={1024}
                  height={1024}
                  fetchPriority="high"
                  decoding="async"
                />
              </div>

              <div className="home-hero-float-pos home-hero-float-pos-live" aria-hidden="true">
                <div className="home-hero-float home-hero-float-live">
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
              </div>

              <div className="home-hero-float-pos home-hero-float-pos-stats">
                <div className="home-hero-float home-hero-float-stats">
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
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="home-hero-scroll">
        <a
          href={scrollTo}
          aria-label="Scroll to next section"
          className="animate-bob inline-flex h-11 w-11 items-center justify-center rounded-full border shadow-md transition hover:border-lilac hover:text-cta"
        >
          <ChevronDown size={18} />
        </a>
      </div>
    </section>
  )
}