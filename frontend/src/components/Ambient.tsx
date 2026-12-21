import {
  Atom,
  Backpack,
  BookOpen,
  Brain,
  Calculator,
  Compass,
  FlaskConical,
  Globe,
  GraduationCap,
  Languages,
  Lightbulb,
  Microscope,
  NotebookPen,
  Pencil,
  PencilRuler,
  Ruler,
} from 'lucide-react'
import type { CSSProperties } from 'react'

type Tone = 'a' | 'b' | 'c'

const PARTICLES: { left: number; top: number; size: number; delay: number; duration: number; tone: Tone; o: number }[] = [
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

const FORMULAS: { text: string; left: number; top: number; size: number; rot: number; dur: number; delay: number; tone: Tone; o: number }[] = [
  { text: 'E = mc²', left: 6, top: 15, size: 22, rot: -8, dur: 15, delay: -2, tone: 'a', o: 0.3 },
  { text: 'a² + b² = c²', left: 66, top: 9, size: 18, rot: 6, dur: 18, delay: -5, tone: 'b', o: 0.28 },
  { text: 'πr²', left: 84, top: 30, size: 26, rot: -10, dur: 16, delay: -9, tone: 'c', o: 0.3 },
  { text: '∑ xᵢ', left: 30, top: 6, size: 20, rot: 4, dur: 19, delay: -7, tone: 'a', o: 0.26 },
  { text: 'H₂O', left: 11, top: 77, size: 22, rot: 7, dur: 17, delay: -3, tone: 'c', o: 0.28 },
  { text: 'F = ma', left: 88, top: 72, size: 18, rot: -6, dur: 14, delay: -11, tone: 'b', o: 0.3 },
  { text: '∫ f(x) dx', left: 2, top: 45, size: 19, rot: -4, dur: 20, delay: -13, tone: 'b', o: 0.26 },
  { text: '√2 ≈ 1.414', left: 57, top: 89, size: 17, rot: 5, dur: 16, delay: -4, tone: 'a', o: 0.26 },
  { text: 'x² + y² = r²', left: 38, top: 53, size: 15, rot: 8, dur: 21, delay: -15, tone: 'c', o: 0.16 },
  { text: 'PV = nRT', left: 74, top: 46, size: 17, rot: -7, dur: 18, delay: -6, tone: 'c', o: 0.2 },
  { text: 'sin²θ + cos²θ = 1', left: 19, top: 33, size: 14, rot: -5, dur: 22, delay: -8, tone: 'b', o: 0.17 },
  { text: 'CO₂', left: 92, top: 56, size: 19, rot: 9, dur: 15, delay: -12, tone: 'a', o: 0.26 },
  { text: 'y = mx + b', left: 45, top: 81, size: 15, rot: -6, dur: 19, delay: -1, tone: 'b', o: 0.18 },
  { text: 'λ = v / f', left: 63, top: 64, size: 15, rot: 4, dur: 17, delay: -10, tone: 'a', o: 0.17 },
  { text: 'pH = -log[H⁺]', left: 7, top: 60, size: 15, rot: -7, dur: 20, delay: -16, tone: 'c', o: 0.2 },
  { text: 'C₆H₁₂O₆', left: 80, top: 88, size: 16, rot: 6, dur: 18, delay: -14, tone: 'b', o: 0.22 },
  { text: '180°', left: 26, top: 68, size: 20, rot: -12, dur: 16, delay: -9, tone: 'a', o: 0.2 },
  { text: 'e = 2.718', left: 50, top: 19, size: 14, rot: 3, dur: 21, delay: -5, tone: 'c', o: 0.15 },
]

const STUDY_ITEMS: { icon: typeof BookOpen; left: number; top: number; size: number; rot: number; dur: number; delay: number; tone: Tone; o: number }[] = [
  { icon: BookOpen, left: 3, top: 8, size: 56, rot: -12, dur: 17, delay: -2, tone: 'a', o: 0.4 },
  { icon: GraduationCap, left: 89, top: 12, size: 60, rot: 10, dur: 19, delay: -6, tone: 'b', o: 0.42 },
  { icon: Pencil, left: 21, top: 88, size: 44, rot: -20, dur: 15, delay: -3, tone: 'c', o: 0.38 },
  { icon: Ruler, left: 77, top: 80, size: 52, rot: 24, dur: 18, delay: -8, tone: 'a', o: 0.36 },
  { icon: FlaskConical, left: 40, top: 92, size: 46, rot: -8, dur: 16, delay: -11, tone: 'b', o: 0.34 },
  { icon: Calculator, left: 94, top: 42, size: 46, rot: 8, dur: 20, delay: -4, tone: 'c', o: 0.36 },
  { icon: Atom, left: 14, top: 38, size: 52, rot: 0, dur: 22, delay: -13, tone: 'b', o: 0.34 },
  { icon: Globe, left: 68, top: 24, size: 44, rot: 12, dur: 19, delay: -7, tone: 'a', o: 0.34 },
  { icon: Lightbulb, left: 32, top: 24, size: 42, rot: -6, dur: 16, delay: -9, tone: 'c', o: 0.36 },
  { icon: Microscope, left: 56, top: 44, size: 48, rot: 5, dur: 21, delay: -12, tone: 'a', o: 0.24 },
  { icon: Backpack, left: 5, top: 90, size: 42, rot: -10, dur: 18, delay: -5, tone: 'c', o: 0.32 },
  { icon: Compass, left: 86, top: 62, size: 44, rot: -14, dur: 17, delay: -10, tone: 'b', o: 0.34 },
  { icon: Brain, left: 44, top: 7, size: 44, rot: 6, dur: 20, delay: -15, tone: 'a', o: 0.3 },
  { icon: Languages, left: 60, top: 76, size: 42, rot: -8, dur: 16, delay: -1, tone: 'c', o: 0.3 },
  { icon: NotebookPen, left: 28, top: 56, size: 40, rot: 10, dur: 19, delay: -6, tone: 'b', o: 0.22 },
  { icon: PencilRuler, left: 72, top: 36, size: 44, rot: -16, dur: 18, delay: -14, tone: 'c', o: 0.26 },
]

export function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <div className="ambient-paper" />
      <div className="ambient-ruled" />
      <div className="ambient-grid" />
      <div className="ambient-ring" />
      <div className="ambient-blob ambient-blob-1" />
      <div className="ambient-blob ambient-blob-2" />
      <div className="ambient-blob ambient-blob-3" />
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
              <Icon strokeWidth={1.6} />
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
    </div>
  )
}
