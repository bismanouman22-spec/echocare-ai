import type { CSSProperties } from 'react'

type Tone = 'a' | 'b' | 'c'

/* A few soft twinkling stars — lightweight, transform/opacity only. */
const STARS: { left: number; top: number; size: number; delay: number; duration: number; tone: Tone }[] = [
  { left: 5, top: 13, size: 3, delay: -1, duration: 5.2, tone: 'a' },
  { left: 12, top: 68, size: 2, delay: -4.2, duration: 6.9, tone: 'b' },
  { left: 19, top: 34, size: 2.2, delay: -2.3, duration: 6.4, tone: 'c' },
  { left: 29, top: 21, size: 2.5, delay: -0.8, duration: 5.6, tone: 'b' },
  { left: 34, top: 86, size: 2, delay: -5.1, duration: 7.2, tone: 'c' },
  { left: 42, top: 58, size: 2.4, delay: -1.4, duration: 6.2, tone: 'a' },
  { left: 49, top: 9, size: 2.2, delay: -3.6, duration: 5.9, tone: 'c' },
  { left: 56, top: 38, size: 2.8, delay: -2.1, duration: 5.8, tone: 'c' },
  { left: 64, top: 77, size: 2, delay: -0.4, duration: 6.1, tone: 'b' },
  { left: 71, top: 16, size: 2.6, delay: -4.8, duration: 6.6, tone: 'a' },
  { left: 79, top: 48, size: 2, delay: -2.7, duration: 5.4, tone: 'a' },
  { left: 86, top: 24, size: 2.5, delay: -1.8, duration: 6.3, tone: 'b' },
  { left: 92, top: 72, size: 2.2, delay: -1.2, duration: 6.6, tone: 'c' },
  { left: 96, top: 42, size: 1.8, delay: -3.3, duration: 5.7, tone: 'a' },
]

/* Slow floating fireflies that drift upward — transform/opacity only. */
const PARTICLES: { left: number; top: number; size: number; delay: number; duration: number; tone: Tone; opacity: number }[] = [
  { left: 7, top: 72, size: 3, delay: -2, duration: 14, tone: 'a', opacity: 0.55 },
  { left: 15, top: 42, size: 2.2, delay: -7, duration: 17, tone: 'c', opacity: 0.5 },
  { left: 24, top: 82, size: 2.6, delay: -11, duration: 15, tone: 'b', opacity: 0.5 },
  { left: 37, top: 28, size: 2, delay: -4, duration: 19, tone: 'a', opacity: 0.45 },
  { left: 46, top: 66, size: 2.8, delay: -9, duration: 16, tone: 'c', opacity: 0.55 },
  { left: 58, top: 22, size: 2.2, delay: -13, duration: 18, tone: 'b', opacity: 0.45 },
  { left: 67, top: 76, size: 2.4, delay: -1, duration: 15, tone: 'a', opacity: 0.5 },
  { left: 76, top: 34, size: 2, delay: -6, duration: 20, tone: 'c', opacity: 0.45 },
  { left: 84, top: 64, size: 2.6, delay: -10, duration: 17, tone: 'b', opacity: 0.5 },
  { left: 93, top: 26, size: 2.2, delay: -15, duration: 16, tone: 'a', opacity: 0.45 },
]

export function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <div className="ambient-aurora">
        <span className="ambient-aurora-band ambient-aurora-1" />
        <span className="ambient-aurora-band ambient-aurora-2" />
        <span className="ambient-aurora-band ambient-aurora-3" />
      </div>
      <div className="ambient-horizon" />
      <div className="ambient-waves">
        <span className="ambient-wave ambient-wave-1" />
        <span className="ambient-wave ambient-wave-2" />
      </div>
      <div className="ambient-rings">
        <span className="ambient-ring-line ambient-ring-line-1" />
        <span className="ambient-ring-line ambient-ring-line-2" />
      </div>
      <div className="ambient-glow" />
      <div className="ambient-grid" />
      <div className="ambient-paper" />
      <div className="ambient-particles">
        {PARTICLES.map((particle, index) => (
          <span
            key={index}
            className="ambient-particle"
            style={
              {
                '--px': `${particle.left}%`,
                '--py': `${particle.top}%`,
                '--ps': `${particle.size}px`,
                '--pc': `var(--grad-${particle.tone})`,
                '--pd': `${particle.duration}s`,
                '--pdelay': `${particle.delay}s`,
                '--po': particle.opacity,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="ambient-stars">
        {STARS.map((star, index) => (
          <span
            key={index}
            className="ambient-star"
            style={
              {
                '--sx': `${star.left}%`,
                '--sy': `${star.top}%`,
                '--ss': `${star.size}px`,
                '--sd': `${star.duration}s`,
                '--sdelay': `${star.delay}s`,
                '--sc': `var(--grad-${star.tone})`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="ambient-vignette" />
    </div>
  )
}
