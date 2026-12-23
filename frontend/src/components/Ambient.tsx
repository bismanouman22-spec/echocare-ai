import type { CSSProperties } from 'react'

type Tone = 'a' | 'b' | 'c'

/* A few soft twinkling stars — lightweight, transform/opacity only. */
const STARS: { left: number; top: number; size: number; delay: number; duration: number; tone: Tone }[] = [
  { left: 6, top: 14, size: 3, delay: -1, duration: 5.2, tone: 'a' },
  { left: 18, top: 58, size: 2, delay: -2.3, duration: 6.4, tone: 'c' },
  { left: 29, top: 22, size: 2.5, delay: -0.8, duration: 5.6, tone: 'b' },
  { left: 41, top: 78, size: 2, delay: -3.1, duration: 6.8, tone: 'a' },
  { left: 55, top: 18, size: 3, delay: -1.8, duration: 5.8, tone: 'c' },
  { left: 68, top: 66, size: 2, delay: -0.4, duration: 6.1, tone: 'b' },
  { left: 81, top: 28, size: 2.5, delay: -2.7, duration: 5.4, tone: 'a' },
  { left: 93, top: 74, size: 2, delay: -1.2, duration: 6.6, tone: 'c' },
]

export function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <div className="ambient-glow" />
      <div className="ambient-grid" />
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
      <div className="ambient-noise" />
    </div>
  )
}
