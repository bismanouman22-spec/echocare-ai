import {
  Atom,
  BookOpen,
  Compass,
  FlaskConical,
  Globe,
  GraduationCap,
  Languages,
  Lightbulb,
} from 'lucide-react'
import type { CSSProperties } from 'react'

type Tone = 'a' | 'b' | 'c'

/* Soft fireflies that drift slowly through the background. */
const PARTICLES: { left: number; top: number; size: number; delay: number; duration: number; tone: Tone; o: number }[] = [
  { left: 6, top: 66, size: 4, delay: -2, duration: 22, tone: 'a', o: 0.6 },
  { left: 14, top: 26, size: 3, delay: -8, duration: 26, tone: 'b', o: 0.55 },
  { left: 22, top: 80, size: 5, delay: -13, duration: 24, tone: 'c', o: 0.55 },
  { left: 30, top: 44, size: 3, delay: -5, duration: 28, tone: 'a', o: 0.5 },
  { left: 38, top: 18, size: 4, delay: -17, duration: 25, tone: 'b', o: 0.55 },
  { left: 47, top: 72, size: 3, delay: -10, duration: 29, tone: 'c', o: 0.5 },
  { left: 55, top: 36, size: 5, delay: -21, duration: 26, tone: 'a', o: 0.55 },
  { left: 62, top: 86, size: 4, delay: -6, duration: 22, tone: 'b', o: 0.6 },
  { left: 70, top: 20, size: 3, delay: -15, duration: 27, tone: 'c', o: 0.5 },
  { left: 78, top: 58, size: 4, delay: -11, duration: 24, tone: 'a', o: 0.6 },
  { left: 85, top: 32, size: 5, delay: -23, duration: 28, tone: 'b', o: 0.55 },
  { left: 92, top: 76, size: 3, delay: -4, duration: 23, tone: 'c', o: 0.55 },
  { left: 18, top: 12, size: 2.5, delay: -19, duration: 31, tone: 'c', o: 0.45 },
  { left: 44, top: 52, size: 2.5, delay: -9, duration: 33, tone: 'b', o: 0.4 },
  { left: 66, top: 64, size: 3.5, delay: -26, duration: 30, tone: 'a', o: 0.5 },
  { left: 80, top: 10, size: 2.5, delay: -14, duration: 32, tone: 'a', o: 0.45 },
  { left: 34, top: 90, size: 4, delay: -7, duration: 27, tone: 'c', o: 0.5 },
  { left: 96, top: 50, size: 3, delay: -22, duration: 25, tone: 'b', o: 0.5 },
]

/* Tiny twinkling stars scattered across the canvas. */
const STARS: { left: number; top: number; size: number; delay: number; duration: number; tone: Tone }[] = [
  { left: 4, top: 14, size: 3, delay: -1, duration: 4.5, tone: 'a' },
  { left: 11, top: 52, size: 2, delay: -2.3, duration: 5.6, tone: 'c' },
  { left: 19, top: 8, size: 2.5, delay: -0.8, duration: 4.2, tone: 'b' },
  { left: 26, top: 64, size: 2, delay: -3.1, duration: 5.2, tone: 'a' },
  { left: 33, top: 28, size: 3, delay: -1.8, duration: 4.8, tone: 'c' },
  { left: 41, top: 82, size: 2, delay: -0.4, duration: 5.9, tone: 'b' },
  { left: 49, top: 14, size: 2.5, delay: -2.7, duration: 4.4, tone: 'a' },
  { left: 57, top: 56, size: 2, delay: -1.2, duration: 5.4, tone: 'c' },
  { left: 64, top: 32, size: 3, delay: -3.6, duration: 4.6, tone: 'b' },
  { left: 72, top: 74, size: 2, delay: -0.9, duration: 5.8, tone: 'a' },
  { left: 79, top: 18, size: 2.5, delay: -2.1, duration: 4.3, tone: 'c' },
  { left: 86, top: 48, size: 2, delay: -3.4, duration: 5.1, tone: 'b' },
  { left: 91, top: 86, size: 3, delay: -1.5, duration: 4.9, tone: 'a' },
  { left: 95, top: 22, size: 2, delay: -2.9, duration: 5.5, tone: 'c' },
  { left: 8, top: 90, size: 2.5, delay: -4.1, duration: 4.7, tone: 'b' },
  { left: 52, top: 92, size: 2, delay: -0.2, duration: 6, tone: 'a' },
]

/* A handful of faint subject doodles for a calm study-space feel. */
const FORMULAS: { text: string; left: number; top: number; size: number; rot: number; dur: number; delay: number; tone: Tone; o: number }[] = [
  { text: 'E = mc²', left: 7, top: 18, size: 20, rot: -8, dur: 22, delay: -3, tone: 'a', o: 0.14 },
  { text: 'a² + b² = c²', left: 76, top: 12, size: 16, rot: 6, dur: 26, delay: -9, tone: 'b', o: 0.13 },
  { text: 'πr²', left: 87, top: 40, size: 22, rot: -10, dur: 24, delay: -14, tone: 'c', o: 0.13 },
  { text: 'H₂O', left: 10, top: 74, size: 20, rot: 7, dur: 25, delay: -6, tone: 'c', o: 0.13 },
  { text: 'F = ma', left: 84, top: 80, size: 16, rot: -6, dur: 23, delay: -17, tone: 'b', o: 0.13 },
  { text: '∫ f(x) dx', left: 3, top: 46, size: 17, rot: -4, dur: 28, delay: -20, tone: 'b', o: 0.12 },
  { text: '∑ xᵢ', left: 40, top: 8, size: 17, rot: 4, dur: 27, delay: -11, tone: 'a', o: 0.11 },
  { text: 'C₆H₁₂O₆', left: 56, top: 88, size: 15, rot: 6, dur: 26, delay: -19, tone: 'c', o: 0.11 },
]

const STUDY_ITEMS: { icon: typeof BookOpen; left: number; top: number; size: number; rot: number; dur: number; delay: number; tone: Tone; o: number }[] = [
  { icon: BookOpen, left: 3, top: 9, size: 50, rot: -12, dur: 24, delay: -3, tone: 'a', o: 0.2 },
  { icon: GraduationCap, left: 90, top: 13, size: 52, rot: 10, dur: 26, delay: -9, tone: 'b', o: 0.2 },
  { icon: Lightbulb, left: 22, top: 86, size: 38, rot: -6, dur: 22, delay: -12, tone: 'c', o: 0.18 },
  { icon: FlaskConical, left: 44, top: 92, size: 40, rot: -8, dur: 25, delay: -16, tone: 'b', o: 0.17 },
  { icon: Atom, left: 14, top: 42, size: 44, rot: 0, dur: 28, delay: -7, tone: 'b', o: 0.17 },
  { icon: Globe, left: 86, top: 64, size: 40, rot: 12, dur: 26, delay: -13, tone: 'a', o: 0.18 },
  { icon: Compass, left: 70, top: 84, size: 38, rot: -14, dur: 24, delay: -5, tone: 'b', o: 0.17 },
  { icon: Languages, left: 62, top: 24, size: 36, rot: -8, dur: 27, delay: -19, tone: 'c', o: 0.16 },
]

export function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <div className="ambient-glow" />
      <div className="ambient-horizon" />
      <div className="ambient-aurora">
        <span className="ambient-aurora-band ambient-aurora-1" />
        <span className="ambient-aurora-band ambient-aurora-2" />
        <span className="ambient-aurora-band ambient-aurora-3" />
        <span className="ambient-aurora-band ambient-aurora-4" />
      </div>
      <div className="ambient-beams">
        <span className="ambient-beam ambient-beam-1" />
        <span className="ambient-beam ambient-beam-2" />
      </div>
      <div className="ambient-blob ambient-blob-1" />
      <div className="ambient-blob ambient-blob-2" />
      <div className="ambient-blob ambient-blob-3" />
      <div className="ambient-ring" />
      <div className="ambient-rings">
        <span className="ambient-ring-line ambient-ring-line-1" />
        <span className="ambient-ring-line ambient-ring-line-2" />
        <span className="ambient-ring-line ambient-ring-line-3" />
      </div>
      <div className="ambient-grid" />
      <div className="ambient-paper" />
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
      <div className="ambient-formulas">
        {FORMULAS.map((formula) => (
          <span
            key={formula.text}
            className="ambient-doodle"
            style={
              {
                '--fx': `${formula.left}%`,
                '--fy': `${formula.top}%`,
                '--fs': `${formula.size}px`,
                '--fr': `${formula.rot}deg`,
                '--fd': `${formula.dur}s`,
                '--fdelay': `${formula.delay}s`,
                '--fo': formula.o,
                '--fc': `var(--grad-${formula.tone})`,
              } as CSSProperties
            }
          >
            {formula.text}
          </span>
        ))}
      </div>
      <div className="ambient-study">
        {STUDY_ITEMS.map((item, index) => {
          const Icon = item.icon
          return (
            <span
              key={index}
              className="ambient-study-item"
              style={
                {
                  '--ix': `${item.left}%`,
                  '--iy': `${item.top}%`,
                  '--is': `${item.size}px`,
                  '--ir': `${item.rot}deg`,
                  '--id': `${item.dur}s`,
                  '--idelay': `${item.delay}s`,
                  '--io': item.o,
                  '--ic': `var(--grad-${item.tone})`,
                } as CSSProperties
              }
            >
              <Icon strokeWidth={1.4} />
            </span>
          )
        })}
      </div>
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
      <div className="ambient-streaks">
        <span className="ambient-streak ambient-streak-1" />
        <span className="ambient-streak ambient-streak-2" />
        <span className="ambient-streak ambient-streak-3" />
        <span className="ambient-streak ambient-streak-4" />
        <span className="ambient-streak ambient-streak-5" />
      </div>
      <div className="ambient-waves">
        <span className="ambient-wave ambient-wave-1" />
        <span className="ambient-wave ambient-wave-2" />
        <span className="ambient-wave ambient-wave-3" />
      </div>
      <div className="ambient-noise" />
    </div>
  )
}
