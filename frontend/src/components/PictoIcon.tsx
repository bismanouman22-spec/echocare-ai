import {
  Activity,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Blocks,
  BookMarked,
  CalendarRange,
  ChartSpline,
  Check,
  ClipboardPenLine,
  FileAudio,
  FileText,
  Gauge,
  GraduationCap,
  Headphones,
  HeartPulse,
  Info,
  KeyRound,
  Languages,
  Layers3,
  LibraryBig,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  MessagesSquare,
  MicVocal,
  MonitorPlay,
  Moon,
  NotebookPen,
  NotebookText,
  Palette,
  Presentation,
  ScanSearch,
  School,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UserPlus,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface PictoDef {
  icon: LucideIcon
  tint: string
}

const PICTO = {
  dashboard: { icon: Gauge, tint: '#7c3aed' },
  live: { icon: AudioLines, tint: '#0d9488' },
  tests: { icon: ClipboardPenLine, tint: '#d97706' },
  translate: { icon: Languages, tint: '#0284c7' },
  library: { icon: LibraryBig, tint: '#db2777' },
  notes: { icon: NotebookText, tint: '#059669' },
  assistant: { icon: Sparkles, tint: '#7c3aed' },
  tools: { icon: Blocks, tint: '#c026d3' },
  planner: { icon: CalendarRange, tint: '#0891b2' },
  diary: { icon: NotebookPen, tint: '#ea580c' },
  tracker: { icon: Activity, tint: '#16a34a' },
  search: { icon: ScanSearch, tint: '#2563eb' },
  languages: { icon: Languages, tint: '#e11d48' },
  settings: { icon: SlidersHorizontal, tint: '#475569' },
  about: { icon: Info, tint: '#0284c7' },
  contact: { icon: Mail, tint: '#d97706' },
  privacy: { icon: ShieldCheck, tint: '#059669' },
  terms: { icon: ScrollText, tint: '#475569' },
  teacherOverview: { icon: Gauge, tint: '#0d9488' },
  teacherLive: { icon: Presentation, tint: '#0f766e' },
  teacherStudents: { icon: UsersRound, tint: '#0891b2' },
  teacherSubjects: { icon: BookMarked, tint: '#6366f1' },
  teacherTests: { icon: ListChecks, tint: '#d97706' },
  teacherSecurity: { icon: ShieldCheck, tint: '#059669' },
  teacherPanel: { icon: GraduationCap, tint: '#14b8a6' },
  adminOverview: { icon: ChartSpline, tint: '#d97706' },
  adminUsers: { icon: UserRound, tint: '#7c3aed' },
  adminClassroom: { icon: MonitorPlay, tint: '#0d9488' },
  adminMessages: { icon: Mail, tint: '#e11d48' },
  adminChats: { icon: MessagesSquare, tint: '#2563eb' },
  adminTracker: { icon: HeartPulse, tint: '#ec4899' },
  adminDiary: { icon: NotebookPen, tint: '#ea580c' },
  adminLanguages: { icon: Languages, tint: '#059669' },
  adminAdmins: { icon: UserPlus, tint: '#334155' },
  adminTeachers: { icon: School, tint: '#0d9488' },
  adminLectures: { icon: FileAudio, tint: '#7c3aed' },
  adminClasses: { icon: Layers3, tint: '#2563eb' },
  mic: { icon: MicVocal, tint: '#0d9488' },
  layers: { icon: Layers3, tint: '#7c3aed' },
  audio: { icon: Headphones, tint: '#be123c' },
  calendar: { icon: CalendarRange, tint: '#0891b2' },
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
  files: { icon: FileText, tint: '#475569' },
} satisfies Record<string, PictoDef>

export type PictoName = keyof typeof PICTO

/**
 * Crisp glyph on a polished gradient tile. The tile has a soft inner highlight
 * and a hover lift handled in CSS, so no WebGL or per-frame JS is needed.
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
  const glyph = Math.max(11, Math.round(size * 0.56))
  return (
    <span
      className={`picto-tile inline-flex shrink-0 items-center justify-center text-white ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), ['--picto-tint' as string]: def.tint }}
      aria-hidden="true"
    >
      <Icon size={glyph} strokeWidth={2} className="picto-glyph relative" />
    </span>
  )
}
