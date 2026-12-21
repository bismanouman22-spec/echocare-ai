import type { CSSProperties } from 'react'

const PARTICLES: { left: number; top: number; size: number; delay: number; duration: number; tone: 'a' | 'b' | 'c'; o: number }[] = [
  { left: 5, top: 68, size: 4, delay: -1, duration: 10, tone: 'a', o: 0.75 },
  { left: 12, top: 24, size: 3, delay: -4, duration: 13, tone: 'b', o: 0.65 },
  { left: 19, top: 82, size: 5, delay: -7, duration: 11, tone: 'c', o: 0.7 },
  { left: 26, top: 42, size: 3, delay: -2, duration: 14, tone: 'a', o: 0.6 },
  { left: 33, top: 16, size: 4, delay: -9, duration: 12, tone: 'b', o: 0.75 },
  { left: 41, top: 74, size: 3, delay: -5, duration: 15, tone: 'c', o: 0.6 },
  { left: 48, top: 34, size: 5, delay: -11, duration: 13, tone: 'a', o: 0.7 },
  { left: 56, top: 88, size: 4, delay: -3, duration: 10, tone: 'b', o: 0.7 },
  { left: 63, top: 18, size: 3, delay: -8, duration: 14, tone: 'c', o: 0.65 },
  { left: 70, top: 56, size: 4, delay: -6, duration: 12, tone: 'a', o: 0.75 },
  { left: 77, top: 30, size: 5, delay: -12, duration: 15, tone: 'b', o: 0.65 },
  { left: 83, top: 78, size: 3, delay: -2, duration: 11, tone: 'c', o: 0.7 },
  { left: 89, top: 46, size: 4, delay: -10, duration: 13, tone: 'a', o: 0.65 },
  { left: 94, top: 22, size: 3, delay: -5, duration: 12, tone: 'b', o: 0.7 },
  { left: 58, top: 62, size: 3, delay: -13, duration: 16, tone: 'c', o: 0.55 },
  { left: 16, top: 52, size: 4, delay: -14, duration: 14, tone: 'a', o: 0.6 },
]

export function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <div className="ambient-grid" />
      <div className="ambient-ring" />
      <div className="ambient-blob ambient-blob-1" />
      <div className="ambient-blob ambient-blob-2" />
      <div className="ambient-blob ambient-blob-3" />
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
                '--pd': `${particle.duration}s`,
                '--pdelay': `${particle.delay}s`,
                '--po': particle.o,
                '--pc': `var(--grad-${particle.tone})`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  )
}
