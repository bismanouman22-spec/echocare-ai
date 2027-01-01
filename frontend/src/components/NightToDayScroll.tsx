import { useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const STARS = Array.from({ length: 46 }, (_, index) => ({
  left: `${(index * 37 + 11) % 100}%`,
  top: `${(index * 53 + 7) % 66}%`,
  size: `${1 + ((index * 17) % 3)}px`,
  opacity: 0.35 + ((index * 19) % 60) / 100,
}))

export function NightToDayScroll() {
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('is-day-static')
      return
    }

    const ctx = gsap.context(() => {
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      })

      timeline
        .to('.nd-night-layer', { opacity: 0, duration: 1 }, 0)
        .fromTo('.nd-dawn-layer', { opacity: 0 }, { opacity: 1, duration: 0.5 }, 0.08)
        .to('.nd-dawn-layer', { opacity: 0, duration: 0.42 }, 0.56)
        .fromTo('.nd-day-layer', { opacity: 0 }, { opacity: 1, duration: 0.44 }, 0.56)
        .to('.nd-star', { opacity: 0, duration: 0.3, stagger: 0.006 }, 0.06)
        .to('.nd-moon', { opacity: 0, y: -80, scale: 0.72, duration: 0.48 }, 0.04)
        .fromTo('.nd-sun', { y: 280, scale: 0.6, opacity: 0.5 }, { y: 20, scale: 1, opacity: 1, duration: 0.78 }, 0.14)
        .to('.nd-sun', { y: -42, duration: 0.3 }, 0.78)
        .to('.nd-sun-halo', { opacity: 1, scale: 1.28, duration: 0.74 }, 0.2)
        .to('.nd-hill-1', { backgroundColor: '#5b71b4', duration: 0.72 }, 0.24)
        .to('.nd-hill-2', { backgroundColor: '#36488a', duration: 0.72 }, 0.24)
        .to('.nd-hill-3', { backgroundColor: '#22305f', duration: 0.72 }, 0.24)
        .fromTo('.nd-clouds', { opacity: 0.12, y: 44 }, { opacity: 0.9, y: 0, duration: 0.7 }, 0.24)
        .fromTo('.nd-birds', { opacity: 0, y: 24 }, { opacity: 0.85, y: 0, duration: 0.34 }, 0.68)
        .to('.nd-copy-night', { opacity: 0, y: -52, duration: 0.32 }, 0.02)
        .fromTo('.nd-copy-dawn', { opacity: 0, y: 52 }, { opacity: 1, y: 0, duration: 0.18 }, 0.36)
        .to('.nd-copy-dawn', { opacity: 0, y: -36, duration: 0.14 }, 0.66)
        .fromTo('.nd-copy-day', { opacity: 0, y: 52 }, { opacity: 1, y: 0, duration: 0.18 }, 0.8)
        .fromTo('.nd-progress-fill', { scaleX: 0 }, { scaleX: 1, duration: 1, transformOrigin: 'left center' }, 0)
        .to('.nd-scroll-hint', { opacity: 0, duration: 0.18 }, 0.1)
    }, root)

    const refreshFrame = requestAnimationFrame(() => ScrollTrigger.refresh())
    const onLoad = () => ScrollTrigger.refresh()
    window.addEventListener('load', onLoad)

    return () => {
      cancelAnimationFrame(refreshFrame)
      window.removeEventListener('load', onLoad)
      ctx.revert()
    }
  }, [])

  return (
    <section ref={rootRef} className="nd-scroll" aria-label="From night to day with EchoCare">
      <div className="nd-sticky">
        <div className="nd-sky" aria-hidden="true">
          <div className="nd-layer nd-night-layer" />
          <div className="nd-layer nd-dawn-layer" />
          <div className="nd-layer nd-day-layer" />

          <div className="nd-stars">
            {STARS.map((star, index) => (
              <i
                key={index}
                className="nd-star"
                style={{
                  left: star.left,
                  top: star.top,
                  width: star.size,
                  height: star.size,
                  opacity: star.opacity,
                }}
              />
            ))}
          </div>

          <div className="nd-moon" />
          <div className="nd-sun-halo" />
          <div className="nd-sun" />

          <div className="nd-clouds">
            <span className="nd-cloud nd-cloud-1" />
            <span className="nd-cloud nd-cloud-2" />
            <span className="nd-cloud nd-cloud-3" />
            <span className="nd-cloud nd-cloud-4" />
          </div>

          <svg className="nd-birds" viewBox="0 0 140 44" fill="none" aria-hidden="true">
            <path d="M8 22c8-9 14-9 22 0 8-9 14-9 22 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M78 12c6-7 11-7 17 0 6-7 11-7 17 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M102 32c5-6 9-6 14 0 5-6 9-6 14 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>

          <div className="nd-hills">
            <span className="nd-hill nd-hill-1" />
            <span className="nd-hill nd-hill-2" />
            <span className="nd-hill nd-hill-3" />
          </div>
          <div className="nd-grain" />
        </div>

        <div className="nd-content">
          <div className="nd-copy nd-copy-night">
            <p className="nd-kicker">Night shift</p>
            <h2 className="nd-title">Study through the night.</h2>
            <p className="nd-text">
              While the world sleeps, EchoCare listens to every lecture sentence and keeps your notes in perfect step.
            </p>
          </div>

          <div className="nd-copy nd-copy-dawn">
            <p className="nd-kicker">First light</p>
            <h2 className="nd-title">The page turns with the sunrise.</h2>
            <p className="nd-text">
              Transcription, translation and simple explanations come together before your first cup of tea.
            </p>
          </div>

          <div className="nd-copy nd-copy-day">
            <p className="nd-kicker">Morning light</p>
            <h2 className="nd-title">Wake up to work already done.</h2>
            <p className="nd-text">
              Your notes, flashcards, summary and study plan are waiting — ready for the day ahead.
            </p>
          </div>
        </div>

        <div className="nd-progress" aria-hidden="true">
          <div className="nd-progress-track">
            <span className="nd-progress-fill" />
          </div>
          <div className="nd-phase-row">
            <span>Night</span>
            <span>Dawn</span>
            <span>Day</span>
          </div>
        </div>

        <p className="nd-scroll-hint">
          Scroll to bring the morning <ChevronDown size={15} />
        </p>
      </div>
    </section>
  )
}
