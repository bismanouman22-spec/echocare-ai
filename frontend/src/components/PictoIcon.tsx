import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookMarked,
  BookOpenCheck,
  CalendarCheck,
  Check,
  ClipboardCheck,
  ClipboardList,
  FileAudio,
  FileText,
  GraduationCap,
  HeartPulse,
  Info,
  KeyRound,
  Languages,
  Layers,
  LayoutDashboard,
  Library,
  Lock,
  LogOut,
  Mail,
  MessageSquareText,
  Mic,
  MonitorPlay,
  Moon,
  NotebookPen,
  Palette,
  Presentation,
  School,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'

interface PictoDef {
  icon: LucideIcon
  from: string
  to: string
}

const PICTO = {
  dashboard: { icon: LayoutDashboard, from: '#7c3aed', to: '#c026d3' },
  live: { icon: Mic, from: '#0d9488', to: '#22d3ee' },
  tests: { icon: ClipboardCheck, from: '#d97706', to: '#f43f5e' },
  translate: { icon: Languages, from: '#0284c7', to: '#6366f1' },
  library: { icon: Library, from: '#db2777', to: '#f97316' },
  notes: { icon: BookOpenCheck, from: '#059669', to: '#0ea5e9' },
  assistant: { icon: MessageSquareText, from: '#7c3aed', to: '#2563eb' },
  tools: { icon: GraduationCap, from: '#c026d3', to: '#7c3aed' },
  planner: { icon: CalendarCheck, from: '#0891b2', to: '#2563eb' },
  diary: { icon: NotebookPen, from: '#ea580c', to: '#db2777' },
  tracker: { icon: Activity, from: '#16a34a', to: '#84cc16' },
  search: { icon: Search, from: '#2563eb', to: '#7c3aed' },
  languages: { icon: Languages, from: '#e11d48', to: '#f97316' },
  settings: { icon: Settings, from: '#475569', to: '#6366f1' },
  about: { icon: Info, from: '#0284c7', to: '#22d3ee' },
  contact: { icon: Mail, from: '#d97706', to: '#e11d48' },
  privacy: { icon: ShieldCheck, from: '#059669', to: '#0891b2' },
  terms: { icon: FileText, from: '#475569', to: '#2563eb' },
  teacherOverview: { icon: LayoutDashboard, from: '#0d9488', to: '#22d3ee' },
  teacherLive: { icon: MonitorPlay, from: '#0f766e', to: '#10b981' },
  teacherStudents: { icon: Users, from: '#0891b2', to: '#3b82f6' },
  teacherSubjects: { icon: BookMarked, from: '#6366f1', to: '#a855f7' },
  teacherTests: { icon: ClipboardList, from: '#d97706', to: '#f97316' },
  teacherSecurity: { icon: ShieldCheck, from: '#059669', to: '#14b8a6' },
  teacherPanel: { icon: GraduationCap, from: '#14b8a6', to: '#06b6d4' },
  adminOverview: { icon: BarChart3, from: '#d97706', to: '#f43f5e' },
  adminUsers: { icon: Users, from: '#7c3aed', to: '#d946ef' },
  adminClassroom: { icon: Presentation, from: '#0d9488', to: '#0ea5e9' },
  adminMessages: { icon: Mail, from: '#e11d48', to: '#f59e0b' },
  adminChats: { icon: MessageSquareText, from: '#2563eb', to: '#6366f1' },
  adminTracker: { icon: HeartPulse, from: '#ec4899', to: '#f43f5e' },
  adminDiary: { icon: NotebookPen, from: '#ea580c', to: '#f59e0b' },
  adminLanguages: { icon: Languages, from: '#059669', to: '#0ea5e9' },
  adminAdmins: { icon: UserPlus, from: '#334155', to: '#7c3aed' },
  mic: { icon: Mic, from: '#0d9488', to: '#22d3ee' },
  layers: { icon: Layers, from: '#7c3aed', to: '#38bdf8' },
  audio: { icon: FileAudio, from: '#be123c', to: '#f97316' },
  calendar: { icon: CalendarCheck, from: '#0891b2', to: '#2563eb' },
  heart: { icon: HeartPulse, from: '#f59e0b', to: '#db2777' },
  shield: { icon: ShieldCheck, from: '#059669', to: '#0891b2' },
  sparkles: { icon: Sparkles, from: '#9333ea', to: '#f59e0b' },
  lock: { icon: Lock, from: '#334155', to: '#7c3aed' },
  key: { icon: KeyRound, from: '#d97706', to: '#7c3aed' },
  school: { icon: School, from: '#0d9488', to: '#2563eb' },
  user: { icon: UserRound, from: '#6366f1', to: '#22d3ee' },
  moon: { icon: Moon, from: '#312e81', to: '#7c3aed' },
  sun: { icon: Sun, from: '#f59e0b', to: '#fb7185' },
  palette: { icon: Palette, from: '#db2777', to: '#7c3aed' },
  check: { icon: Check, from: '#059669', to: '#34d399' },
  back: { icon: ArrowLeft, from: '#475569', to: '#0ea5e9' },
  next: { icon: ArrowRight, from: '#7c3aed', to: '#ec4899' },
  signout: { icon: LogOut, from: '#e11d48', to: '#f97316' },
  close: { icon: X, from: '#64748b', to: '#e11d48' },
} satisfies Record<string, PictoDef>

export type PictoName = keyof typeof PICTO

/**
 * Glossy, image-style icon badge: a gradient tile with depth, rim light and a solid glyph.
 * Used on navigation, headers, feature cards and primary actions instead of bare line symbols.
 */
export function PictoIcon({
  name,
  size = 28,
  className = '',
}: {
  name: PictoName
  size?: number
  className?: string
}) {
  const def: PictoDef = PICTO[name]
  const Icon = def.icon
  const uid = useId()
  const gradientId = `picto-${uid.replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 48 48" className="absolute inset-0 h-full w-full drop-shadow-[0_3px_5px_rgba(15,23,42,0.3)]" focusable="false">
        <defs>
          <linearGradient id={gradientId} x1="5" y1="3" x2="43" y2="45" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={def.from} />
            <stop offset="1" stopColor={def.to} />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="46" height="46" rx="14" fill={`url(#${gradientId})`} />
        <circle cx="35" cy="11" r="15" fill="#ffffff" opacity="0.2" />
        <circle cx="13" cy="40" r="17" fill="#000000" opacity="0.14" />
        <rect x="2" y="2" width="44" height="44" rx="13" fill="none" stroke="#ffffff" strokeOpacity="0.42" strokeWidth="1.6" />
      </svg>
      <Icon
        size={Math.max(10, Math.round(size * 0.52))}
        strokeWidth={2.4}
        className="relative text-white drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.45)]"
      />
    </span>
  )
}
