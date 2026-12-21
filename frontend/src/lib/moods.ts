import { Angry, Brain, CloudRain, Laugh, Leaf, Meh, MoonStar, Rocket } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface MoodOption {
  key: string
  label: string
  icon: LucideIcon
  score: number
  chip: string
  blob: string
  ring: string
  bar: string
}

export const MOODS: MoodOption[] = [
  {
    key: 'happy',
    label: 'Happy',
    icon: Laugh,
    score: 5,
    chip: 'border-rose-400/40 bg-rose-400/15 text-rose-500',
    blob: 'from-[#db2777] to-[#f472b6]',
    ring: 'ring-rose-400',
    bar: 'linear-gradient(90deg, #db2777, #f472b6)',
  },
  {
    key: 'motivated',
    label: 'Motivated',
    icon: Rocket,
    score: 5,
    chip: 'border-fuchsia-400/40 bg-fuchsia-400/15 text-fuchsia-500',
    blob: 'from-[#c026d3] to-[#e879f9]',
    ring: 'ring-fuchsia-400',
    bar: 'linear-gradient(90deg, #c026d3, #e879f9)',
  },
  {
    key: 'calm',
    label: 'Calm',
    icon: Leaf,
    score: 4,
    chip: 'border-violet-400/40 bg-violet-400/15 text-violet-500',
    blob: 'from-[#7c3aed] to-[#a78bfa]',
    ring: 'ring-violet-400',
    bar: 'linear-gradient(90deg, #7c3aed, #a78bfa)',
  },
  {
    key: 'neutral',
    label: 'Okay',
    icon: Meh,
    score: 3,
    chip: 'border-slate-400/40 bg-slate-400/15 text-slate-500',
    blob: 'from-[#64748b] to-[#94a3b8]',
    ring: 'ring-slate-400',
    bar: 'linear-gradient(90deg, #64748b, #94a3b8)',
  },
  {
    key: 'tired',
    label: 'Tired',
    icon: MoonStar,
    score: 2,
    chip: 'border-indigo-400/40 bg-indigo-400/15 text-indigo-500',
    blob: 'from-[#6366f1] to-[#818cf8]',
    ring: 'ring-indigo-400',
    bar: 'linear-gradient(90deg, #6366f1, #818cf8)',
  },
  {
    key: 'stressed',
    label: 'Stressed',
    icon: Brain,
    score: 2,
    chip: 'border-amber-400/40 bg-amber-400/15 text-amber-500',
    blob: 'from-[#d97706] to-[#fbbf24]',
    ring: 'ring-amber-400',
    bar: 'linear-gradient(90deg, #d97706, #fbbf24)',
  },
  {
    key: 'sad',
    label: 'Sad',
    icon: CloudRain,
    score: 1,
    chip: 'border-sky-400/40 bg-sky-400/15 text-sky-500',
    blob: 'from-[#0284c7] to-[#38bdf8]',
    ring: 'ring-sky-400',
    bar: 'linear-gradient(90deg, #0284c7, #38bdf8)',
  },
  {
    key: 'angry',
    label: 'Angry',
    icon: Angry,
    score: 1,
    chip: 'border-red-400/40 bg-red-400/15 text-red-500',
    blob: 'from-[#e11d48] to-[#fb7185]',
    ring: 'ring-red-400',
    bar: 'linear-gradient(90deg, #e11d48, #fb7185)',
  },
]

const FALLBACK: MoodOption = {
  key: 'unknown',
  label: 'Mood',
  icon: Meh,
  score: 3,
  chip: 'border-soft bg-surface2 text-muted',
  blob: 'from-[#7c3aed] to-[#a78bfa]',
  ring: 'ring-violet-400',
  bar: 'linear-gradient(90deg, #7c3aed, #a78bfa)',
}

export function moodOf(key: string | null | undefined): MoodOption {
  return MOODS.find((mood) => mood.key === key) ?? FALLBACK
}
