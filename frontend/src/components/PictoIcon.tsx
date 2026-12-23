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

interface PictoDef {
  icon: LucideIcon
  tint: string
}

const PICTO = {
  dashboard: { icon: LayoutDashboard, tint: '#7c3aed' },
  live: { icon: Mic, tint: '#0d9488' },
  tests: { icon: ClipboardCheck, tint: '#d97706' },
  translate: { icon: Languages, tint: '#0284c7' },
  library: { icon: Library, tint: '#db2777' },
  notes: { icon: BookOpenCheck, tint: '#059669' },
  assistant: { icon: MessageSquareText, tint: '#7c3aed' },
  tools: { icon: GraduationCap, tint: '#c026d3' },
  planner: { icon: CalendarCheck, tint: '#0891b2' },
  diary: { icon: NotebookPen, tint: '#ea580c' },
  tracker: { icon: Activity, tint: '#16a34a' },
  search: { icon: Search, tint: '#2563eb' },
  languages: { icon: Languages, tint: '#e11d48' },
  settings: { icon: Settings, tint: '#475569' },
  about: { icon: Info, tint: '#0284c7' },
  contact: { icon: Mail, tint: '#d97706' },
  privacy: { icon: ShieldCheck, tint: '#059669' },
  terms: { icon: FileText, tint: '#475569' },
  teacherOverview: { icon: LayoutDashboard, tint: '#0d9488' },
  teacherLive: { icon: MonitorPlay, tint: '#0f766e' },
  teacherStudents: { icon: Users, tint: '#0891b2' },
  teacherSubjects: { icon: BookMarked, tint: '#6366f1' },
  teacherTests: { icon: ClipboardList, tint: '#d97706' },
  teacherSecurity: { icon: ShieldCheck, tint: '#059669' },
  teacherPanel: { icon: GraduationCap, tint: '#14b8a6' },
  adminOverview: { icon: BarChart3, tint: '#d97706' },
  adminUsers: { icon: Users, tint: '#7c3aed' },
  adminClassroom: { icon: Presentation, tint: '#0d9488' },
  adminMessages: { icon: Mail, tint: '#e11d48' },
  adminChats: { icon: MessageSquareText, tint: '#2563eb' },
  adminTracker: { icon: HeartPulse, tint: '#ec4899' },
  adminDiary: { icon: NotebookPen, tint: '#ea580c' },
  adminLanguages: { icon: Languages, tint: '#059669' },
  adminAdmins: { icon: UserPlus, tint: '#334155' },
  adminTeachers: { icon: School, tint: '#0d9488' },
  adminLectures: { icon: FileAudio, tint: '#7c3aed' },
  adminClasses: { icon: Layers, tint: '#2563eb' },
  mic: { icon: Mic, tint: '#0d9488' },
  layers: { icon: Layers, tint: '#7c3aed' },
  audio: { icon: FileAudio, tint: '#be123c' },
  calendar: { icon: CalendarCheck, tint: '#0891b2' },
  heart: { icon: HeartPulse, tint: '#f59e0b' },
  shield: { icon: ShieldCheck, tint: '#059669' },
  sparkles: { icon: Sparkles, tint: '#9333ea' },
  lock: { icon: Lock, tint: '#334155' },
  key: { icon: KeyRound, tint: '#d97706' },
  school: { icon: School, tint: '#0d9488' },
  user: { icon: UserRound, tint: '#6366f1' },
  moon: { icon: Moon, tint: '#312e81' },
  sun: { icon: Sun, tint: '#f59e0b' },
  palette: { icon: Palette, tint: '#db2777' },
  check: { icon: Check, tint: '#059669' },
  back: { icon: ArrowLeft, tint: '#475569' },
  next: { icon: ArrowRight, tint: '#7c3aed' },
  signout: { icon: LogOut, tint: '#e11d48' },
  close: { icon: X, tint: '#64748b' },
} satisfies Record<string, PictoDef>

export type PictoName = keyof typeof PICTO

/**
 * Simple, readable icon: a crisp line glyph on a flat soft-tinted tile.
 * The glyph inherits its text color so it stays legible on dark, light and colored surfaces.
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
  const glyph = Math.max(11, Math.round(size * 0.62))
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[28%] ${className}`}
      style={{
        width: size,
        height: size,
        background: `color-mix(in srgb, ${def.tint} 16%, transparent)`,
      }}
      aria-hidden="true"
    >
      <Icon size={glyph} strokeWidth={1.9} />
    </span>
  )
}
