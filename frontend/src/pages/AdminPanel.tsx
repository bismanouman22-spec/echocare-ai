import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  BookHeart,
  CalendarDays,
  ChevronRight,
  Crown,
  ExternalLink,
  HeartPulse,
  Languages as LanguagesIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquareText,
  Mic,
  NotebookPen,
  Pencil,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AdminClasses } from '../components/AdminClasses'
import { AdminLectures } from '../components/AdminLectures'
import { AdminLiveClass } from '../components/AdminLiveClass'
import { AdminTeachers } from '../components/AdminTeachers'
import { AdminMessages } from '../components/AdminMessages'
import { Ambient } from '../components/Ambient'
import { EmptyState } from '../components/EmptyState'
import { LanguagePair } from '../components/LanguagePair'
import { Logo } from '../components/Logo'
import { Markdown } from '../components/Markdown'
import { MoodIcon } from '../components/MoodIcon'
import { PictoIcon } from '../components/PictoIcon'
import type { PictoName } from '../components/PictoIcon'
import { ReminderBell } from '../components/ReminderBell'
import { ScrollProgress } from '../components/ScrollProgress'
import { ThemePicker } from '../components/ThemePicker'
import { Alert, ConfirmDialog, Modal, Skeleton, Spinner, Toast, Toggle } from '../components/ui'
import { useLanguages } from '../context/LanguageContext'
import { useRevealOnScroll } from '../hooks/useReveal'
import { adminApi, getAdminProfile, setAdminProfile, setAdminToken } from '../lib/adminApi'
import type { AdminProfile } from '../lib/adminApi'
import { dueMeta, formatDueDate, kindMeta } from '../lib/diary'
import { formatDate, formatDateOnly, formatShortDate, initials } from '../lib/format'
import { MOODS, moodOf } from '../lib/moods'
import type {
  AdminAccount,
  AdminChat,
  AdminChatDetail,
  AdminDiaryData,
  AdminJournalEntry,
  AdminLanguage,
  AdminMoodData,
  AdminStats,
  AdminUser,
} from '../lib/types'

type TabKey =
  | 'overview'
  | 'users'
  | 'teachers'
  | 'lectures'
  | 'classes'
  | 'classroom'
  | 'messages'
  | 'chats'
  | 'tracker'
  | 'diary'
  | 'languages'
  | 'admins'

type TabGroup = 'Overview' | 'Manage' | 'Community' | 'Insights' | 'System'

const TAB_GROUPS: TabGroup[] = ['Overview', 'Manage', 'Community', 'Insights', 'System']

const TABS: { key: TabKey; label: string; sub: string; picto: PictoName; group: TabGroup }[] = [
  { key: 'overview', label: 'Overview', sub: 'Platform summary', picto: 'adminOverview', group: 'Overview' },
  { key: 'users', label: 'Students', sub: 'Student accounts & activity', picto: 'adminUsers', group: 'Manage' },
  { key: 'teachers', label: 'Teachers', sub: 'Teacher accounts & access', picto: 'adminTeachers', group: 'Manage' },
  { key: 'lectures', label: 'Lectures', sub: 'All saved lectures', picto: 'adminLectures', group: 'Manage' },
  { key: 'classes', label: 'Classrooms', sub: 'Live class sessions', picto: 'adminClasses', group: 'Manage' },
  { key: 'classroom', label: 'Live Class', sub: 'Broadcast slides to students', picto: 'adminClassroom', group: 'Manage' },
  { key: 'messages', label: 'Messages', sub: 'Contact form inbox', picto: 'adminMessages', group: 'Community' },
  { key: 'chats', label: 'Chats', sub: 'Echo AI conversations', picto: 'adminChats', group: 'Community' },
  { key: 'tracker', label: 'Student Tracker', sub: 'Mood check-ins & journals', picto: 'adminTracker', group: 'Insights' },
  { key: 'diary', label: 'Study Diary', sub: 'Quizzes, tasks & deadlines', picto: 'adminDiary', group: 'Insights' },
  { key: 'languages', label: 'Languages', sub: 'Lecture & translation languages', picto: 'adminLanguages', group: 'System' },
  { key: 'admins', label: 'Admins', sub: 'Admin & super admin accounts', picto: 'adminAdmins', group: 'System' },
]

const DUE_TONE_CHIP: Record<string, string> = {
  bad: 'chip-bad',
  warn: 'chip-warn',
  ok: 'chip-ok',
  primary: 'chip-primary',
  muted: 'chip-neutral',
}

function formatDayKey(key: string): string {
  if (!key) return '—'
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  if (key === todayKey) return 'Today'
  const parsed = new Date(`${key}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return key
  return parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function AdminStat({
  icon: Icon,
  value,
  label,
  hint,
  accent,
  loading,
}: {
  icon: typeof Users
  value: string
  label: string
  hint: string
  accent: string
  loading: boolean
}) {
  return (
    <div className="card card-hover relative overflow-hidden p-5">
      <div className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br ${accent} opacity-[0.16] blur-2xl`} />
      <div className="relative flex items-start justify-between">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${accent} text-white shadow-lg`}>
          <Icon size={18} />
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted/80">{hint}</span>
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-4 h-7 w-20" />
          <Skeleton className="mt-2 h-3 w-28" />
        </>
      ) : (
        <>
          <p className="relative mt-4 text-2xl font-extrabold tracking-tight text-ink">{value}</p>
          <p className="mt-0.5 text-xs font-medium text-muted">{label}</p>
        </>
      )}
    </div>
  )
}

function CountPill({ label, value }: { label: string; value: number }) {
  return (
    <span className="rounded-lg border border-soft bg-surface2/70 px-2 py-0.5 font-semibold text-muted">
      <span className="text-ink">{value}</span> {label}
    </span>
  )
}

function AdminSidebar({
  tab,
  onSelect,
  profile,
  onSignOut,
}: {
  tab: TabKey
  onSelect: (tab: TabKey) => void
  profile: AdminProfile
  onSignOut: () => void
}) {
  const isSuper = profile.role === 'super_admin'
  const visibleTabs = TABS
  return (
    <div className="relative flex h-full flex-col sidebar-panel overflow-hidden text-white">
      <div
        className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, var(--sidebar-orb) 0%, transparent 70%)' }}
      />
      <div className="relative flex items-center gap-3 px-5 pb-5 pt-5">
        <Logo size={38} />
        <span className="min-w-0">
          <span className="block text-[15px] font-bold leading-tight tracking-tight">EchoCare AI</span>
          <span className="block text-[9.5px] font-semibold uppercase tracking-[0.16em] sidebar-accent opacity-70">Admin Console</span>
        </span>
      </div>

      <div className="mx-4 h-px shrink-0 bg-white/10" />

      <nav className="relative mt-3 flex-1 space-y-2 overflow-y-auto px-3 pb-4">
        {TAB_GROUPS.map((group) => {
          const items = visibleTabs.filter((item) => item.group === group)
          if (!items.length) return null
          return (
            <div key={group}>
              <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.18em] sidebar-accent opacity-45">{group}</p>
              <div className="space-y-1">
                {items.map((item) => {
                  const active = tab === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onSelect(item.key)}
                      className={`group relative flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition-all duration-200 ${
                        active
                          ? 'bg-brand-r text-white shadow-brand'
                          : 'sidebar-accent opacity-75 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      <PictoIcon name={item.picto} size={25} className="transition-transform duration-200 group-hover:scale-110" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{item.label}</span>
                        <span className={`block truncate text-[10.5px] ${active ? 'text-white/75' : 'sidebar-accent opacity-45'}`}>{item.sub}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}

        <div className="mt-4">
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] sidebar-accent opacity-45">Workspaces</p>
          <Link
            to="/teacher"
            className="group flex items-center gap-3 rounded-xl border border-teal-300/20 bg-gradient-to-r from-teal-500/20 to-cyan-500/10 px-3 py-2.5 text-sm font-semibold text-teal-50 transition hover:border-teal-300/40 hover:from-teal-500/30 hover:to-cyan-500/20"
          >
            <PictoIcon name="teacherPanel" size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate">Teacher Panel</span>
              <span className="block truncate text-[10.5px] font-medium text-teal-100/65">Classes, live slides &amp; tests</span>
            </span>
            <ChevronRight size={15} className="shrink-0 opacity-70 transition group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold sidebar-accent">
            {isSuper ? <Crown size={13} /> : <ShieldCheck size={13} />} {isSuper ? 'Super admin access' : 'Admin access'}
          </p>
          <p className="mt-1 text-[11px] leading-5 sidebar-accent opacity-55">
            {isSuper
              ? 'Full access: manage students, teachers, lectures, classrooms, admin accounts and languages, monitor every study diary, and open the Teacher Panel from Workspaces.'
              : 'Full management access: manage students, teachers, lectures, classrooms, admin accounts and languages, monitor study diaries, and open the Teacher Panel from Workspaces.'}
          </p>
        </div>
      </nav>

      <div className="relative space-y-2 border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
            {initials(profile.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-tight">{profile.name}</p>
            <p className="truncate text-[11px] sidebar-accent opacity-60">{profile.email}</p>
            <span
              className={`mt-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${
                isSuper ? 'bg-amber-400/20 text-amber-200' : 'bg-white/10 sidebar-accent opacity-80'
              }`}
            >
              {isSuper ? <Crown size={10} /> : <ShieldCheck size={10} />} {isSuper ? 'Super admin' : 'Admin'}
            </span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out of admin console"
            className="cursor-pointer rounded-lg p-1.5 sidebar-accent opacity-60 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut size={16} />
          </button>
        </div>
        <Link
          to="/"
          className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-[11.5px] font-semibold sidebar-accent opacity-70 transition hover:bg-white/[0.07] hover:text-white"
        >
          <ExternalLink size={13} /> Open student app
        </Link>
      </div>
    </div>
  )
}

export default function AdminPanel() {
  const navigate = useNavigate()
  const { refresh: refreshGlobalLanguages } = useLanguages()
  const [tab, setTab] = useState<TabKey>('overview')
  const [trackerView, setTrackerView] = useState<'moods' | 'journals'>('moods')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const profile = getAdminProfile() ?? { name: 'Administrator', email: 'admin@echocare.ai', role: 'admin' }
  const isSuper = profile.role === 'super_admin'
  const canManageAdmins = true
  useRevealOnScroll('main.admin-main', tab)

  useEffect(() => {
    const onUnauthorized = () => navigate('/admin/login', { replace: true })
    window.addEventListener('echocare:admin-unauthorized', onUnauthorized)
    return () => window.removeEventListener('echocare:admin-unauthorized', onUnauthorized)
  }, [navigate])

  const signOut = () => {
    setAdminToken(null)
    setAdminProfile(null)
    navigate('/admin/login', { replace: true })
  }

  /* Overview */
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState('')

  /* Users */
  const [users, setUsers] = useState<AdminUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersLoaded, setUsersLoaded] = useState(false)
  const [usersError, setUsersError] = useState('')
  const [userQuery, setUserQuery] = useState('')
  const [studentModalOpen, setStudentModalOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState<AdminUser | null>(null)
  const [studentName, setStudentName] = useState('')
  const [studentEmail, setStudentEmail] = useState('')
  const [studentPassword, setStudentPassword] = useState('')
  const [savingStudent, setSavingStudent] = useState(false)
  const [studentFormError, setStudentFormError] = useState('')
  const [studentToDelete, setStudentToDelete] = useState<AdminUser | null>(null)
  const [deletingStudent, setDeletingStudent] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)
  const [sectionRefresh, setSectionRefresh] = useState(0)
  const notify = useCallback((message: string, tone: 'ok' | 'bad' | 'warn' = 'ok') => {
    setToast({ message, tone })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  /* Chats */
  const [chats, setChats] = useState<AdminChat[]>([])
  const [chatsLoading, setChatsLoading] = useState(false)
  const [chatsLoaded, setChatsLoaded] = useState(false)
  const [chatsError, setChatsError] = useState('')
  const [chatQuery, setChatQuery] = useState('')
  const [selectedChatId, setSelectedChatId] = useState<number | null>(null)
  const [chatDetail, setChatDetail] = useState<AdminChatDetail | null>(null)
  const [chatDetailLoading, setChatDetailLoading] = useState(false)
  const [chatDetailError, setChatDetailError] = useState('')

  /* Moods */
  const [moodData, setMoodData] = useState<AdminMoodData | null>(null)
  const [moodsLoading, setMoodsLoading] = useState(false)
  const [moodsLoaded, setMoodsLoaded] = useState(false)
  const [moodsError, setMoodsError] = useState('')
  const [moodFilter, setMoodFilter] = useState('all')
  const [moodQuery, setMoodQuery] = useState('')

  /* Journals */
  const [journals, setJournals] = useState<AdminJournalEntry[]>([])
  const [journalsLoading, setJournalsLoading] = useState(false)
  const [journalsLoaded, setJournalsLoaded] = useState(false)
  const [journalsError, setJournalsError] = useState('')
  const [journalQuery, setJournalQuery] = useState('')
  const [openJournal, setOpenJournal] = useState<AdminJournalEntry | null>(null)

  /* Study diary */
  const [diaryData, setDiaryData] = useState<AdminDiaryData | null>(null)
  const [diaryLoading, setDiaryLoading] = useState(false)
  const [diaryLoaded, setDiaryLoaded] = useState(false)
  const [diaryError, setDiaryError] = useState('')
  const [diaryQuery, setDiaryQuery] = useState('')
  const [diaryStatus, setDiaryStatus] = useState<'all' | 'open' | 'completed'>('all')
  const [diaryKind, setDiaryKind] = useState('all')

  /* Languages */
  const [adminLanguages, setAdminLanguages] = useState<AdminLanguage[]>([])
  const [languagesLoading, setLanguagesLoading] = useState(false)
  const [languagesLoaded, setLanguagesLoaded] = useState(false)
  const [languagesError, setLanguagesError] = useState('')
  const [languageQuery, setLanguageQuery] = useState('')
  const [languageModalOpen, setLanguageModalOpen] = useState(false)
  const [newLangCode, setNewLangCode] = useState('')
  const [newLangName, setNewLangName] = useState('')
  const [newLangNative, setNewLangNative] = useState('')
  const [newLangSpeech, setNewLangSpeech] = useState(true)
  const [newLangRtl, setNewLangRtl] = useState(false)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [languageFormError, setLanguageFormError] = useState('')
  const [languageToDelete, setLanguageToDelete] = useState<AdminLanguage | null>(null)
  const [deletingLanguage, setDeletingLanguage] = useState(false)

  /* Admins */
  const [admins, setAdmins] = useState<AdminAccount[]>([])
  const [adminsLoading, setAdminsLoading] = useState(false)
  const [adminsLoaded, setAdminsLoaded] = useState(false)
  const [adminsError, setAdminsError] = useState('')
  const [adminModalOpen, setAdminModalOpen] = useState(false)
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminRole, setAdminRole] = useState<'admin' | 'super_admin'>('admin')
  const [savingAdmin, setSavingAdmin] = useState(false)
  const [adminFormError, setAdminFormError] = useState('')
  const [adminToDelete, setAdminToDelete] = useState<AdminAccount | null>(null)
  const [deletingAdmin, setDeletingAdmin] = useState(false)
  const [updatingAdminId, setUpdatingAdminId] = useState<number | null>(null)

  const loadStats = useCallback(async (silent = false) => {
    if (!silent) setStatsLoading(true)
    try {
      setStats(await adminApi<AdminStats>('/stats'))
      setStatsError('')
    } catch (err: any) {
      setStatsError(err?.message ?? 'Could not load the admin overview.')
    } finally {
      setStatsLoading(false)
    }
  }, [])

  const loadUsers = useCallback(async () => {
    setUsersLoading(true)
    try {
      setUsers(await adminApi<AdminUser[]>('/users'))
      setUsersError('')
    } catch (err: any) {
      setUsersError(err?.message ?? 'Could not load users.')
    } finally {
      setUsersLoaded(true)
      setUsersLoading(false)
    }
  }, [])

  const openAddStudent = () => {
    setEditingStudent(null)
    setStudentName('')
    setStudentEmail('')
    setStudentPassword('')
    setStudentFormError('')
    setStudentModalOpen(true)
  }

  const openEditStudent = (student: AdminUser) => {
    setEditingStudent(student)
    setStudentName(student.name)
    setStudentEmail(student.email)
    setStudentPassword('')
    setStudentFormError('')
    setStudentModalOpen(true)
  }

  const closeStudentModal = () => {
    if (savingStudent) return
    setStudentModalOpen(false)
  }

  const submitStudent = async (event: React.FormEvent) => {
    event.preventDefault()
    setStudentFormError('')
    const name = studentName.trim()
    const email = studentEmail.trim().toLowerCase()
    if (name.length < 2) {
      setStudentFormError("Please enter the student's full name.")
      return
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setStudentFormError('Enter a valid email address.')
      return
    }
    if (editingStudent) {
      if (studentPassword && studentPassword.length < 6) {
        setStudentFormError('Password must be at least 6 characters.')
        return
      }
    } else if (studentPassword.length < 6) {
      setStudentFormError('Password must be at least 6 characters.')
      return
    }

    setSavingStudent(true)
    try {
      if (editingStudent) {
        await adminApi(`/users/${editingStudent.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name, email, password: studentPassword || undefined }),
        })
        setToast({ message: `Student account updated for ${email}`, tone: 'ok' })
      } else {
        await adminApi('/users', {
          method: 'POST',
          body: JSON.stringify({ name, email, password: studentPassword }),
        })
        setToast({ message: `${email} can now sign in as a student`, tone: 'ok' })
      }
      setStudentModalOpen(false)
      await loadUsers()
      loadStats(true)
    } catch (err: any) {
      setStudentFormError(err?.message ?? 'Could not save this student.')
    } finally {
      setSavingStudent(false)
    }
  }

  const confirmDeleteStudent = async () => {
    if (!studentToDelete) return
    setDeletingStudent(true)
    try {
      await adminApi(`/users/${studentToDelete.id}`, { method: 'DELETE' })
      setUsers((previous) => previous.filter((item) => item.id !== studentToDelete.id))
      setToast({ message: `Student account removed for ${studentToDelete.email}`, tone: 'ok' })
      setStudentToDelete(null)
      loadStats(true)
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not remove this student.', tone: 'bad' })
    } finally {
      setDeletingStudent(false)
    }
  }

  const loadMoods = useCallback(async () => {
    setMoodsLoading(true)
    try {
      setMoodData(await adminApi<AdminMoodData>('/moods'))
      setMoodsError('')
    } catch (err: any) {
      setMoodsError(err?.message ?? 'Could not load mood tracker data.')
    } finally {
      setMoodsLoaded(true)
      setMoodsLoading(false)
    }
  }, [])

  const loadJournals = useCallback(async () => {
    setJournalsLoading(true)
    try {
      setJournals(await adminApi<AdminJournalEntry[]>('/journals'))
      setJournalsError('')
    } catch (err: any) {
      setJournalsError(err?.message ?? 'Could not load journals.')
    } finally {
      setJournalsLoaded(true)
      setJournalsLoading(false)
    }
  }, [])

  const loadDiary = useCallback(async () => {
    setDiaryLoading(true)
    try {
      setDiaryData(await adminApi<AdminDiaryData>('/diary'))
      setDiaryError('')
    } catch (err: any) {
      setDiaryError(err?.message ?? 'Could not load study diary data.')
    } finally {
      setDiaryLoaded(true)
      setDiaryLoading(false)
    }
  }, [])

  const openChat = useCallback(async (id: number) => {
    setSelectedChatId(id)
    setChatDetailLoading(true)
    setChatDetailError('')
    try {
      setChatDetail(await adminApi<AdminChatDetail>(`/chats/${id}`))
    } catch (err: any) {
      setChatDetail(null)
      setChatDetailError(err?.message ?? 'Could not load this conversation.')
    } finally {
      setChatDetailLoading(false)
    }
  }, [])

  const loadChats = useCallback(async () => {
    setChatsLoading(true)
    try {
      setChats(await adminApi<AdminChat[]>('/chats'))
      setChatsError('')
    } catch (err: any) {
      setChatsError(err?.message ?? 'Could not load conversations.')
    } finally {
      setChatsLoaded(true)
      setChatsLoading(false)
    }
  }, [])

  const loadAdmins = useCallback(async () => {
    setAdminsLoading(true)
    try {
      setAdmins(await adminApi<AdminAccount[]>('/admins'))
      setAdminsError('')
    } catch (err: any) {
      setAdminsError(err?.message ?? 'Could not load admin accounts.')
    } finally {
      setAdminsLoaded(true)
      setAdminsLoading(false)
    }
  }, [])

  const loadLanguages = useCallback(async () => {
    setLanguagesLoading(true)
    try {
      setAdminLanguages(await adminApi<AdminLanguage[]>('/languages'))
      setLanguagesError('')
    } catch (err: any) {
      setLanguagesError(err?.message ?? 'Could not load languages.')
    } finally {
      setLanguagesLoaded(true)
      setLanguagesLoading(false)
    }
  }, [])

  const openAddLanguage = () => {
    setNewLangCode('')
    setNewLangName('')
    setNewLangNative('')
    setNewLangSpeech(true)
    setNewLangRtl(false)
    setLanguageFormError('')
    setLanguageModalOpen(true)
  }

  const closeLanguageModal = () => {
    if (savingLanguage) return
    setLanguageModalOpen(false)
  }

  const submitLanguage = async (event: React.FormEvent) => {
    event.preventDefault()
    setLanguageFormError('')
    const code = newLangCode.trim()
    const name = newLangName.trim()
    const native = newLangNative.trim() || name
    if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(code)) {
      setLanguageFormError("Language code must look like 'ps-AF' or 'fr' (2-3 letter code, optional region such as -PK).")
      return
    }
    if (name.length < 2) {
      setLanguageFormError('Please enter the language name.')
      return
    }
    setSavingLanguage(true)
    try {
      await adminApi('/languages', {
        method: 'POST',
        body: JSON.stringify({ code, name, native, speech: newLangSpeech, rtl: newLangRtl }),
      })
      setLanguageModalOpen(false)
      setToast({ message: `${name} added to the language list`, tone: 'ok' })
      await loadLanguages()
      refreshGlobalLanguages().catch(() => {})
    } catch (err: any) {
      setLanguageFormError(err?.message ?? 'Could not add this language.')
    } finally {
      setSavingLanguage(false)
    }
  }

  const confirmDeleteLanguage = async () => {
    if (!languageToDelete) return
    setDeletingLanguage(true)
    try {
      await adminApi(`/languages/${encodeURIComponent(languageToDelete.code)}`, { method: 'DELETE' })
      setAdminLanguages((previous) => previous.filter((item) => item.code !== languageToDelete.code))
      setToast({ message: `${languageToDelete.name} removed from the language list`, tone: 'ok' })
      setLanguageToDelete(null)
      refreshGlobalLanguages().catch(() => {})
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not remove this language.', tone: 'bad' })
    } finally {
      setDeletingLanguage(false)
    }
  }

  const openAddAdmin = () => {
    setAdminName('')
    setAdminEmail('')
    setAdminPassword('')
    setAdminRole('admin')
    setAdminFormError('')
    setAdminModalOpen(true)
  }

  const closeAdminModal = () => {
    if (savingAdmin) return
    setAdminModalOpen(false)
  }

  const submitAdmin = async (event: React.FormEvent) => {
    event.preventDefault()
    setAdminFormError('')
    const name = adminName.trim()
    const email = adminEmail.trim().toLowerCase()
    if (name.length < 2) {
      setAdminFormError("Please enter the admin's full name.")
      return
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setAdminFormError('Enter a valid email address.')
      return
    }
    if (adminPassword.length < 6) {
      setAdminFormError('Password must be at least 6 characters.')
      return
    }
    setSavingAdmin(true)
    try {
      await adminApi('/admins', {
        method: 'POST',
        body: JSON.stringify({ name, email, password: adminPassword, role: adminRole }),
      })
      setAdminModalOpen(false)
      setToast({ message: `${email} can now sign in as ${adminRole === 'super_admin' ? 'a super admin' : 'an admin'}`, tone: 'ok' })
      await loadAdmins()
    } catch (err: any) {
      setAdminFormError(err?.message ?? 'Could not add this admin.')
    } finally {
      setSavingAdmin(false)
    }
  }

  const confirmDeleteAdmin = async () => {
    if (!adminToDelete || adminToDelete.id === null) return
    setDeletingAdmin(true)
    try {
      await adminApi(`/admins/${adminToDelete.id}`, { method: 'DELETE' })
      setAdmins((previous) => previous.filter((item) => item.id !== adminToDelete.id))
      setToast({ message: `Admin access removed for ${adminToDelete.email}`, tone: 'ok' })
      setAdminToDelete(null)
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not remove this admin.', tone: 'bad' })
    } finally {
      setDeletingAdmin(false)
    }
  }

  const toggleAdminRole = async (account: AdminAccount) => {
    if (account.id === null || updatingAdminId !== null) return
    const nextRole = account.role === 'super_admin' ? 'admin' : 'super_admin'
    setUpdatingAdminId(account.id)
    try {
      const updated = await adminApi<AdminAccount>(`/admins/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      })
      setAdmins((previous) => previous.map((item) => (item.id === account.id ? { ...item, ...updated, role: updated?.role ?? nextRole } : item)))
      setToast({
        message:
          nextRole === 'super_admin'
            ? `${account.email} is now a super admin`
            : `${account.email} is now a regular admin`,
        tone: 'ok',
      })
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not change this admin role.', tone: 'bad' })
    } finally {
      setUpdatingAdminId(null)
    }
  }

  useEffect(() => {
    loadStats()
  }, [loadStats])

  useEffect(() => {
    if (tab === 'users' && !usersLoaded && !usersLoading) loadUsers()
  }, [tab, usersLoaded, usersLoading, loadUsers])

  useEffect(() => {
    if (tab === 'chats' && !chatsLoaded && !chatsLoading) loadChats()
  }, [tab, chatsLoaded, chatsLoading, loadChats])

  useEffect(() => {
    if (tab === 'tracker' && trackerView === 'moods' && !moodsLoaded && !moodsLoading) loadMoods()
  }, [tab, trackerView, moodsLoaded, moodsLoading, loadMoods])

  useEffect(() => {
    if (tab === 'tracker' && trackerView === 'journals' && !journalsLoaded && !journalsLoading) loadJournals()
  }, [tab, trackerView, journalsLoaded, journalsLoading, loadJournals])

  useEffect(() => {
    if (tab === 'diary' && !diaryLoaded && !diaryLoading) loadDiary()
  }, [tab, diaryLoaded, diaryLoading, loadDiary])

  useEffect(() => {
    if (tab === 'admins' && canManageAdmins && !adminsLoaded && !adminsLoading) loadAdmins()
  }, [tab, canManageAdmins, adminsLoaded, adminsLoading, loadAdmins])

  useEffect(() => {
    if (tab === 'languages' && !languagesLoaded && !languagesLoading) loadLanguages()
  }, [tab, languagesLoaded, languagesLoading, loadLanguages])

  const selectTab = (next: TabKey, nextTrackerView?: 'moods' | 'journals') => {
    if (next === 'tracker' && nextTrackerView) setTrackerView(nextTrackerView)
    if (next === 'admins' && !canManageAdmins) return
    setTab(next)
    setDrawerOpen(false)
    window.scrollTo({ top: 0 })
  }

  const busy =
    statsLoading ||
    usersLoading ||
    chatsLoading ||
    chatDetailLoading ||
    moodsLoading ||
    journalsLoading ||
    diaryLoading ||
    languagesLoading ||
    adminsLoading

  const refreshCurrent = () => {
    if (tab === 'overview') loadStats(true)
    else if (tab === 'users') loadUsers()
    else if (tab === 'chats') {
      loadChats()
      if (selectedChatId !== null) openChat(selectedChatId)
    } else if (tab === 'tracker') {
      if (trackerView === 'moods') loadMoods()
      else loadJournals()
    } else if (tab === 'diary') loadDiary()
    else if (tab === 'languages') loadLanguages()
    else if (tab === 'classroom' || tab === 'messages' || tab === 'teachers' || tab === 'lectures' || tab === 'classes')
      setSectionRefresh((value) => value + 1)
    else loadAdmins()
  }

  const currentTab = TABS.find((item) => item.key === tab) ?? TABS[0]

  /* Derived data */
  const filteredUsers = useMemo(() => {
    const needle = userQuery.trim().toLowerCase()
    if (!needle) return users
    return users.filter((user) => [user.name, user.email].join(' ').toLowerCase().includes(needle))
  }, [users, userQuery])

  const filteredChats = useMemo(() => {
    const needle = chatQuery.trim().toLowerCase()
    if (!needle) return chats
    return chats.filter((chat) =>
      [chat.title, chat.user_name, chat.user_email, chat.lecture_title, chat.last_message]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }, [chats, chatQuery])

  const filteredMoods = useMemo(() => {
    const entries = moodData?.entries ?? []
    const needle = moodQuery.trim().toLowerCase()
    return entries.filter((entry) => {
      if (moodFilter !== 'all' && entry.mood !== moodFilter) return false
      if (!needle) return true
      return [entry.mood, entry.note, entry.user_name, entry.user_email, entry.logged_at]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [moodData, moodFilter, moodQuery])

  const filteredJournals = useMemo(() => {
    const needle = journalQuery.trim().toLowerCase()
    if (!needle) return journals
    return journals.filter((entry) =>
      [entry.title, entry.content, entry.tags, entry.mood, entry.user_name, entry.user_email]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }, [journals, journalQuery])

  const filteredDiary = useMemo(() => {
    const entries = diaryData?.entries ?? []
    const needle = diaryQuery.trim().toLowerCase()
    return entries.filter((entry) => {
      if (diaryStatus === 'open' && entry.completed) return false
      if (diaryStatus === 'completed' && !entry.completed) return false
      if (diaryKind !== 'all' && entry.kind !== diaryKind) return false
      if (!needle) return true
      return [entry.title, entry.subject, entry.details, entry.lecture_title, entry.user_name, entry.user_email, entry.kind, entry.due_date]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [diaryData, diaryStatus, diaryKind, diaryQuery])

  const diaryKinds = useMemo(() => {
    const counts = diaryData?.summary?.by_kind ?? {}
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a])
  }, [diaryData])

  const filteredLanguages = useMemo(() => {
    const needle = languageQuery.trim().toLowerCase()
    if (!needle) return adminLanguages
    return adminLanguages.filter((language) =>
      [language.code, language.name, language.native].join(' ').toLowerCase().includes(needle),
    )
  }, [adminLanguages, languageQuery])

  const moodDistribution = useMemo(() => {
    const rows = (stats?.mood_distribution ?? []).map((row) => ({ ...row, option: moodOf(row.mood) }))
    return rows.sort((a, b) => b.count - a.count)
  }, [stats])

  const maxMoodCount = Math.max(1, ...moodDistribution.map((row) => row.count))

  const moodSummary = moodData?.summary
  const topMoodKey = useMemo(() => {
    const entries = Object.entries(moodSummary?.by_mood ?? {})
    if (entries.length === 0) return null
    return entries.sort((a, b) => b[1] - a[1])[0][0]
  }, [moodSummary])
  const topMood = topMoodKey ? moodOf(topMoodKey) : null

  return (
    <div className="relative min-h-screen bg-app text-ink">
      <Ambient />
      <ScrollProgress />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <AdminSidebar tab={tab} onSelect={selectTab} profile={profile} onSignOut={signOut} />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[290px] animate-page-in shadow-2xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute right-3 top-5 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg sidebar-accent opacity-70 hover:bg-white/10 hover:text-white"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
            <AdminSidebar tab={tab} onSelect={selectTab} profile={profile} onSignOut={signOut} />
          </div>
        </div>
      )}

      <div className="relative lg:pl-64">
        <header className="header-live sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-soft bg-app/70 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button type="button" onClick={() => setDrawerOpen(true)} className="btn-icon lg:hidden" aria-label="Open menu">
            <Menu size={18} />
          </button>
          <div className="flex items-center gap-2 lg:hidden">
            <Logo size={26} />
            <span className="text-sm font-bold">Admin</span>
          </div>
          <div className="hidden min-w-0 lg:block">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">EchoCare Admin Console</p>
            <p className="truncate text-sm font-bold text-ink">{currentTab.label}</p>
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold sm:inline-flex ${
                isSuper
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-600'
                  : 'border-soft bg-primary-soft text-primary-dark'
              }`}
            >
              {isSuper ? <Crown size={12} /> : <ShieldCheck size={12} />} {isSuper ? 'Super admin' : 'Admin'}
            </span>
            <Link to="/teacher" className="btn-soft hidden px-3.5 py-2 text-xs sm:inline-flex" title="Open the Teacher Panel with your admin session">
              <PictoIcon name="teacherPanel" size={20} /> Teacher Panel
            </Link>
            <ReminderBell mode="admin" onOpenDiary={() => selectTab('diary')} />
            <button type="button" onClick={refreshCurrent} className="btn-soft px-3 py-2 text-xs" disabled={busy}>
              {busy ? <Spinner size={14} /> : <RefreshCw size={14} />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <ThemePicker />
          </div>
        </header>

        <main className="admin-main relative z-10 mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={tab} className="animate-page-in">
            {/* Page heading */}
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
                    {tab === 'overview' && 'Admin Overview'}
                    {tab === 'users' && 'All Students'}
                    {tab === 'teachers' && 'Teachers'}
                    {tab === 'lectures' && 'Lectures'}
                    {tab === 'classes' && 'Classrooms'}
                    {tab === 'classroom' && 'Live Class'}
                    {tab === 'messages' && 'Contact Messages'}
                    {tab === 'chats' && 'All Chats'}
                    {tab === 'tracker' && 'Student Tracker'}
                    {tab === 'diary' && 'Study Diary'}
                    {tab === 'languages' && 'Languages'}
                    {tab === 'admins' && 'Admin Accounts'}
                  </h1>
                  <span className="chip chip-primary">
                    <PictoIcon name={currentTab.picto} size={16} /> {currentTab.sub}
                  </span>
                </div>
                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">
                  {tab === 'overview' && 'A live snapshot of EchoCare AI — users, conversations, mood check-ins, journals and study diary deadlines.'}
                  {tab === 'users' && 'Add, edit or remove student accounts and review their activity across the platform.'}
                  {tab === 'teachers' && 'Create and manage teacher accounts, reset passwords, deactivate access or remove teachers.'}
                  {tab === 'lectures' && 'Every live and recorded lecture saved by students — review transcripts and delete lectures when needed.'}
                  {tab === 'classes' && 'Monitor every classroom started by admins and teachers, see who is live and end any running class.'}
                  {tab === 'classroom' &&
                    'Open a presentation from your desktop, start the class, and every student in Live Classroom receives the deck and follows your slides automatically.'}
                  {tab === 'messages' && 'Messages sent through the public Contact Us form — review, resolve and clean up the inbox.'}
                  {tab === 'chats' && 'Browse every conversation students have had with the Echo AI assistant.'}
                  {tab === 'tracker' && 'How students are feeling and what they are reflecting on — mood check-ins and private journal entries in one tracker.'}
                  {tab === 'diary' && 'Quizzes, tests, assignments, projects, presentations and deadlines detected in lectures — see what every student has to do next.'}
                  {tab === 'languages' &&
                    (canManageAdmins
                      ? 'Add or remove the languages students can use for live translation, recordings and AI notes.'
                      : 'Languages students can use for live translation, recordings and AI notes. Only super admins can add or remove languages.')}
                  {tab === 'admins' && 'Every admin has full access to manage students, teachers, lectures, classrooms, languages and admin accounts.'}
                </p>
              </div>
              <Link to="/" className="btn-soft hidden px-3.5 py-2 text-xs sm:inline-flex">
                <ExternalLink size={14} /> Student app
              </Link>
            </div>

            {/* ============ OVERVIEW ============ */}
            {tab === 'overview' && (
              <div className="space-y-6">
                {statsError && (
                  <Alert tone="bad">
                    {statsError}{' '}
                    <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadStats()}>
                      Try again
                    </button>
                  </Alert>
                )}

                <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-5">
                  <AdminStat
                    icon={Users}
                    value={stats ? stats.totals.users.toLocaleString() : '—'}
                    label="Total users"
                    hint={`+${stats?.engagement.new_users_7d ?? 0} this week`}
                    accent="from-[var(--grad-a)] to-[var(--grad-b)]"
                    loading={statsLoading && !stats}
                  />
                  <AdminStat
                    icon={MessageSquareText}
                    value={stats ? stats.totals.conversations.toLocaleString() : '—'}
                    label="Total chats"
                    hint={`${stats?.totals.messages ?? 0} messages`}
                    accent="from-[var(--grad-b)] to-[var(--grad-c)]"
                    loading={statsLoading && !stats}
                  />
                  <AdminStat
                    icon={HeartPulse}
                    value={stats ? stats.totals.mood_entries.toLocaleString() : '—'}
                    label="Mood entries"
                    hint={`${stats?.engagement.mood_entries_7d ?? 0} in 7 days`}
                    accent="from-[var(--grad-b)] to-[var(--grad-c)]"
                    loading={statsLoading && !stats}
                  />
                  <AdminStat
                    icon={BookHeart}
                    value={stats ? stats.totals.journals.toLocaleString() : '—'}
                    label="Journal entries"
                    hint={`${stats?.engagement.journals_7d ?? 0} in 7 days`}
                    accent="from-[var(--grad-a)] to-[var(--grad-c)]"
                    loading={statsLoading && !stats}
                  />
                  <AdminStat
                    icon={NotebookPen}
                    value={stats ? stats.totals.diary_entries.toLocaleString() : '—'}
                    label="Diary items"
                    hint={`${stats?.totals.diary_open ?? 0} open · ${stats?.engagement.diary_entries_7d ?? 0} in 7 days`}
                    accent="from-[var(--grad-c)] to-[var(--grad-b)]"
                    loading={statsLoading && !stats}
                  />
                </div>

                {/* Secondary metrics */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: 'Lectures', value: stats?.totals.lectures, hint: `${stats?.totals.live_lectures ?? 0} live · ${stats?.totals.recorded_lectures ?? 0} recorded` },
                    { label: 'Messages', value: stats?.totals.messages, hint: 'Across all chats' },
                    { label: 'Flashcards', value: stats?.totals.flashcards, hint: 'Created by students' },
                    { label: 'Vocabulary', value: stats?.totals.vocabulary, hint: 'Saved words' },
                    { label: 'Planner tasks', value: stats?.totals.planner_tasks, hint: 'Study to-dos' },
                    { label: 'Bookmarks', value: stats?.totals.bookmarks, hint: 'Saved lecture moments' },
                    { label: 'Mood average', value: stats && stats.engagement.avg_mood_score > 0 ? `${stats.engagement.avg_mood_score}/5` : '—', hint: 'Across all check-ins' },
                    { label: 'Active in moods', value: stats?.engagement.users_with_moods, hint: `${stats?.engagement.users_with_journals ?? 0} journals · ${stats?.engagement.users_with_diary ?? 0} diaries` },
                  ].map((item) => (
                    <div key={item.label} className="card px-4 py-3.5">
                      {statsLoading && !stats ? (
                        <>
                          <Skeleton className="h-6 w-14" />
                          <Skeleton className="mt-2 h-3 w-20" />
                        </>
                      ) : (
                        <>
                          <p className="text-lg font-extrabold tracking-tight text-ink">{item.value ?? '—'}</p>
                          <p className="text-[11.5px] font-semibold text-muted">{item.label}</p>
                          <p className="mt-0.5 text-[10.5px] text-muted/70">{item.hint}</p>
                        </>
                      )}
                    </div>
                  ))}
                </div>

                {/* Mood distribution + trend */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="card p-5">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                      <BarChart3 size={15} className="text-primary" /> Mood distribution
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">All mood check-ins across EchoCare.</p>
                    {statsLoading && !stats ? (
                      <div className="mt-4 space-y-3">
                        {Array.from({ length: 4 }).map((_, index) => (
                          <Skeleton key={index} className="h-7 rounded-lg" />
                        ))}
                      </div>
                    ) : moodDistribution.length === 0 ? (
                      <p className="mt-4 rounded-xl bg-surface2 px-4 py-5 text-center text-xs leading-5 text-muted">
                        No mood check-ins yet. Once students log their mood it will appear here.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {moodDistribution.map((row) => (
                          <div key={row.mood}>
                            <div className="mb-1 flex items-center justify-between text-xs">
                              <span className="flex items-center gap-1.5 font-semibold text-ink">
                                <MoodIcon mood={row.option} size={14} className="text-primary" /> {row.option.label}
                              </span>
                              <span className="text-muted">{row.count}</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-surface2">
                              <div
                                className="h-full rounded-full transition-[width] duration-500 ease-out"
                                style={{ width: `${Math.round((row.count / maxMoodCount) * 100)}%`, backgroundImage: row.option.bar }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="card p-5">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                      <CalendarDays size={15} className="text-primary" /> Mood trend · last 7 days
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">Average mood score per day and number of check-ins.</p>
                    {statsLoading && !stats ? (
                      <Skeleton className="mt-4 h-40 rounded-2xl" />
                    ) : (
                      <div className="mt-5 flex h-44 items-end gap-2 sm:gap-3">
                        {(stats?.mood_trend ?? []).map((day) => {
                          const height = day.count > 0 ? Math.max(10, Math.round((day.avg_score / 5) * 100)) : 4
                          return (
                            <div key={day.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                              <span className="text-[10.5px] font-bold text-ink">{day.count > 0 ? day.count : ''}</span>
                              <div
                                title={`${day.label}: ${day.count} check-in${day.count === 1 ? '' : 's'}, average ${day.avg_score}/5`}
                                className={`w-full rounded-t-xl transition-all duration-500 ${
                                  day.count > 0
                                    ? 'bg-gradient-to-t from-[var(--grad-a)] via-[var(--grad-c)] to-[var(--grad-b)]'
                                    : 'bg-surface2'
                                }`}
                                style={{ height: `${height}%` }}
                              />
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{day.label}</span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent activity */}
                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                  <div className="card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-soft px-5 py-4">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                        <Users size={15} className="text-primary" /> Newest users
                      </h3>
                      <button
                        type="button"
                        onClick={() => selectTab('users')}
                        className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-semibold text-primary transition hover:text-primary-dark"
                      >
                        View all <ChevronRight size={13} />
                      </button>
                    </div>
                    {statsLoading && !stats ? (
                      <div className="space-y-3 p-5">
                        {Array.from({ length: 3 }).map((_, index) => (
                          <Skeleton key={index} className="h-12 rounded-xl" />
                        ))}
                      </div>
                    ) : (stats?.recent_users ?? []).length === 0 ? (
                      <EmptyState icon={Users} title="No users yet" description="New registrations will show up here." compact />
                    ) : (
                      <ul className="divide-y divide-soft/70">
                        {stats?.recent_users.map((user) => (
                          <li key={user.id} className="flex items-center gap-3 px-5 py-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
                              {initials(user.name)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-semibold text-ink">{user.name}</p>
                              <p className="truncate text-[11px] text-muted">{user.email}</p>
                            </div>
                            <span className="shrink-0 text-[10.5px] text-muted/70">{formatDateOnly(user.created_at)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-soft px-5 py-4">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                        <HeartPulse size={15} className="text-primary" /> Latest moods
                      </h3>
                      <button
                        type="button"
                        onClick={() => selectTab('tracker', 'moods')}
                        className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-semibold text-primary transition hover:text-primary-dark"
                      >
                        View all <ChevronRight size={13} />
                      </button>
                    </div>
                    {statsLoading && !stats ? (
                      <div className="space-y-3 p-5">
                        {Array.from({ length: 3 }).map((_, index) => (
                          <Skeleton key={index} className="h-12 rounded-xl" />
                        ))}
                      </div>
                    ) : (stats?.recent_moods ?? []).length === 0 ? (
                      <EmptyState icon={HeartPulse} title="No moods logged yet" description="Student check-ins will appear here." compact />
                    ) : (
                      <ul className="divide-y divide-soft/70">
                        {stats?.recent_moods.map((entry) => {
                          const option = moodOf(entry.mood)
                          return (
                            <li key={entry.id} className="flex items-start gap-3 px-5 py-3">
                              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${option.blob} text-white shadow-sm`}>
                                <MoodIcon mood={option} size={17} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-semibold text-ink">
                                  {option.label} <span className="font-normal text-muted">· {entry.user_name}</span>
                                </p>
                                <p className="truncate text-[11px] text-muted">{entry.note || entry.user_email}</p>
                              </div>
                              <span className="shrink-0 text-[10.5px] text-muted/70">{formatDayKey(entry.logged_at)}</span>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-soft px-5 py-4">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                        <BookHeart size={15} className="text-primary" /> Latest journals
                      </h3>
                      <button
                        type="button"
                        onClick={() => selectTab('tracker', 'journals')}
                        className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-semibold text-primary transition hover:text-primary-dark"
                      >
                        View all <ChevronRight size={13} />
                      </button>
                    </div>
                    {statsLoading && !stats ? (
                      <div className="space-y-3 p-5">
                        {Array.from({ length: 3 }).map((_, index) => (
                          <Skeleton key={index} className="h-12 rounded-xl" />
                        ))}
                      </div>
                    ) : (stats?.recent_journals ?? []).length === 0 ? (
                      <EmptyState icon={BookHeart} title="No journal entries yet" description="Student journal entries will appear here." compact />
                    ) : (
                      <ul className="divide-y divide-soft/70">
                        {stats?.recent_journals.map((entry) => (
                          <li key={entry.id} className="flex items-center gap-3 px-5 py-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
                              <BookHeart size={15} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-semibold text-ink">{entry.title}</p>
                              <p className="truncate text-[11px] text-muted">{entry.user_name} · {entry.user_email}</p>
                            </div>
                            <span className="shrink-0 text-[10.5px] text-muted/70">{formatDateOnly(entry.created_at)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-soft px-5 py-4">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                        <NotebookPen size={15} className="text-primary" /> Latest diary items
                      </h3>
                      <button
                        type="button"
                        onClick={() => selectTab('diary')}
                        className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-semibold text-primary transition hover:text-primary-dark"
                      >
                        View all <ChevronRight size={13} />
                      </button>
                    </div>
                    {statsLoading && !stats ? (
                      <div className="space-y-3 p-5">
                        {Array.from({ length: 3 }).map((_, index) => (
                          <Skeleton key={index} className="h-12 rounded-xl" />
                        ))}
                      </div>
                    ) : (stats?.recent_diary ?? []).length === 0 ? (
                      <EmptyState icon={NotebookPen} title="No diary items yet" description="Quizzes, tasks and deadlines found in lectures will appear here." compact />
                    ) : (
                      <ul className="divide-y divide-soft/70">
                        {(stats?.recent_diary ?? []).map((entry) => {
                          const meta = kindMeta(entry.kind)
                          const Icon = meta.icon
                          return (
                            <li key={entry.id} className="flex items-start gap-3 px-5 py-3">
                              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${meta.solid} text-white shadow-sm`}>
                                <Icon size={15} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-semibold text-ink">{entry.title}</p>
                                <p className="truncate text-[11px] text-muted">
                                  {meta.label} · {entry.user_name}
                                  {entry.due_date ? ` · due ${formatDueDate(entry.due_date)}` : ''}
                                </p>
                              </div>
                              <span className={`chip shrink-0 px-2 py-0.5 text-[10px] ${entry.completed ? 'chip-ok' : 'chip-warn'}`}>
                                {entry.completed ? 'Done' : 'Open'}
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ============ USERS ============ */}
            {tab === 'users' && (
              <div className="card overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full sm:max-w-sm">
                    <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                    <input
                      className="input pl-10"
                      placeholder="Search users by name or email…"
                      value={userQuery}
                      onChange={(event) => setUserQuery(event.target.value)}
                      aria-label="Search users"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <span className="chip chip-primary">
                      <Users size={12} /> {filteredUsers.length} of {users.length} users
                    </span>
                    <button type="button" className="btn-primary px-3.5 py-2 text-xs" onClick={openAddStudent}>
                      <UserPlus size={14} /> Add student
                    </button>
                  </div>
                </div>

                {usersError && (
                  <div className="p-5">
                    <Alert tone="bad">
                      {usersError}{' '}
                      <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadUsers()}>
                        Try again
                      </button>
                    </Alert>
                  </div>
                )}

                {usersLoading && !usersLoaded ? (
                  <div className="space-y-3 p-5">
                    {Array.from({ length: 5 }).map((_, index) => (
                      <Skeleton key={index} className="h-14 rounded-xl" />
                    ))}
                  </div>
                ) : !usersError && filteredUsers.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title={users.length === 0 ? 'No registered users yet' : 'No users match your search'}
                    description={
                      users.length === 0
                        ? 'Students who create an account — or that you add here — will appear here.'
                        : 'Try a different name or email address.'
                    }
                  />
                ) : !usersError ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1080px] text-left">
                      <thead>
                        <tr className="border-b border-soft bg-surface2/50 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                          <th className="px-5 py-3">Student</th>
                          <th className="px-4 py-3">Joined</th>
                          <th className="px-4 py-3">Languages</th>
                          <th className="px-4 py-3">Activity</th>
                          <th className="px-4 py-3">Study</th>
                          <th className="px-4 py-3">Last active</th>
                          <th className="px-4 py-3 text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-soft/70">
                        {filteredUsers.map((user) => (
                          <tr key={user.id} className="transition hover:bg-lavender/40">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
                                  {initials(user.name)}
                                </span>
                                <div className="min-w-0">
                                  <p className="max-w-[220px] truncate text-[13px] font-semibold text-ink">{user.name}</p>
                                  <p className="max-w-[220px] truncate text-[11.5px] text-muted">{user.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted">{formatDateOnly(user.created_at)}</td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <span className="chip chip-neutral">
                                <LanguagePair source={user.source_lang} target={user.target_lang} />
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                                <CountPill label="Lectures" value={user.lecture_count} />
                                <CountPill label="Chats" value={user.conversation_count} />
                                <CountPill label="Moods" value={user.mood_count} />
                                <CountPill label="Journals" value={user.journal_count} />
                                <CountPill label="Diary" value={user.diary_count ?? 0} />
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted">
                              {user.flashcard_count} cards · {user.task_count} tasks
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted">
                              {formatShortDate(user.last_active_at)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditStudent(user)}
                                  className="btn-icon h-8 w-8"
                                  aria-label={`Edit ${user.name}`}
                                  title="Edit student"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setStudentToDelete(user)}
                                  className="btn-icon h-8 w-8 hover:border-bad-border hover:text-bad"
                                  aria-label={`Remove ${user.name}`}
                                  title="Remove student"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            )}

            {/* ============ CHATS ============ */}
            {tab === 'chats' && (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,370px)_minmax(0,1fr)]">
                <div className="card flex flex-col overflow-hidden">
                  <div className="border-b border-soft px-5 py-4">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                        <MessageSquareText size={15} className="text-primary" /> Conversations
                      </h3>
                      <span className="chip chip-primary">{filteredChats.length} chats</span>
                    </div>
                    <div className="relative mt-3">
                      <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                      <input
                        className="input pl-10"
                        placeholder="Search by title, student or message…"
                        value={chatQuery}
                        onChange={(event) => setChatQuery(event.target.value)}
                        aria-label="Search conversations"
                      />
                    </div>
                  </div>

                  {chatsError && (
                    <div className="p-4">
                      <Alert tone="bad">
                        {chatsError}{' '}
                        <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadChats()}>
                          Try again
                        </button>
                      </Alert>
                    </div>
                  )}

                  {chatsLoading && !chatsLoaded ? (
                    <div className="space-y-3 p-4">
                      {Array.from({ length: 5 }).map((_, index) => (
                        <Skeleton key={index} className="h-16 rounded-xl" />
                      ))}
                    </div>
                  ) : !chatsError && filteredChats.length === 0 ? (
                    <EmptyState
                      icon={MessageSquareText}
                      title={chats.length === 0 ? 'No conversations yet' : 'No chats match your search'}
                      description={
                        chats.length === 0
                          ? 'When students talk to Echo AI their conversations will be listed here.'
                          : 'Try a different title, student name or keyword.'
                      }
                      compact
                    />
                  ) : !chatsError ? (
                    <ul className="max-h-[640px] divide-y divide-soft/70 overflow-y-auto">
                      {filteredChats.map((chat) => {
                        const active = chat.id === selectedChatId
                        return (
                          <li key={chat.id}>
                            <button
                              type="button"
                              onClick={() => openChat(chat.id)}
                              className={`w-full cursor-pointer px-5 py-3.5 text-left transition ${
                                active ? 'bg-primary-soft' : 'hover:bg-lavender/50'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="truncate text-[13px] font-bold text-ink">{chat.title}</p>
                                <span className="shrink-0 rounded-full bg-surface2 px-2 py-0.5 text-[10px] font-semibold text-muted">
                                  {chat.message_count} msg
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11.5px] font-medium text-primary-dark">
                                {chat.user_name} · {chat.user_email}
                              </p>
                              {chat.last_message && (
                                <p className="mt-1 line-clamp-2 text-[11.5px] leading-5 text-muted">{chat.last_message}</p>
                              )}
                              <p className="mt-1 text-[10.5px] text-muted/70">
                                {chat.lecture_title ? `${chat.lecture_title} · ` : ''}
                                {formatShortDate(chat.updated_at)}
                              </p>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : null}
                </div>

                <div className="card flex min-h-[420px] flex-col overflow-hidden">
                  {selectedChatId === null ? (
                    <div className="flex flex-1 items-center justify-center">
                      <EmptyState
                        icon={MessageSquareText}
                        title="Select a conversation"
                        description="Pick a chat from the list to read the full conversation between the student and Echo AI."
                      />
                    </div>
                  ) : chatDetailLoading ? (
                    <div className="space-y-4 p-5">
                      <Skeleton className="h-14 rounded-2xl" />
                      <Skeleton className="ml-auto h-16 w-2/3 rounded-2xl" />
                      <Skeleton className="h-24 w-5/6 rounded-2xl" />
                      <Skeleton className="ml-auto h-14 w-1/2 rounded-2xl" />
                    </div>
                  ) : chatDetailError ? (
                    <div className="p-5">
                      <Alert tone="bad">
                        {chatDetailError}{' '}
                        <button type="button" className="cursor-pointer font-semibold underline" onClick={() => openChat(selectedChatId)}>
                          Try again
                        </button>
                      </Alert>
                    </div>
                  ) : chatDetail ? (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-soft px-5 py-4">
                        <div className="min-w-0">
                          <h3 className="truncate text-[15px] font-bold text-ink">{chatDetail.conversation.title}</h3>
                          <p className="mt-0.5 truncate text-xs text-muted">
                            {chatDetail.conversation.user_name} · {chatDetail.conversation.user_email}
                          </p>
                          {chatDetail.conversation.lecture_title && (
                            <p className="mt-0.5 truncate text-[11px] text-muted/70">
                              Lecture: {chatDetail.conversation.lecture_title}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="chip chip-primary">{chatDetail.conversation.message_count} messages</span>
                          <span className="text-[10.5px] text-muted/70">{formatShortDate(chatDetail.conversation.updated_at)}</span>
                        </div>
                      </div>

                      <div className="max-h-[580px] flex-1 space-y-4 overflow-y-auto px-5 py-5">
                        {chatDetail.messages.length === 0 ? (
                          <EmptyState icon={MessageSquareText} title="No messages" description="This conversation does not have any messages yet." compact />
                        ) : (
                          chatDetail.messages.map((message) => {
                            const isUser = message.role === 'user'
                            return (
                              <div key={message.id} className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}>
                                {!isUser && (
                                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
                                    <Sparkles size={14} />
                                  </span>
                                )}
                                <div className={`max-w-[85%] ${isUser ? 'text-right' : 'text-left'}`}>
                                  <div
                                    className={`inline-block rounded-2xl px-4 py-2.5 text-left text-[13px] leading-6 ${
                                      isUser
                                        ? 'rounded-br-md bg-brand text-white shadow-sm'
                                        : 'rounded-bl-md border border-soft bg-surface2/70 text-ink'
                                    }`}
                                  >
                                    {isUser ? (
                                      <p className="whitespace-pre-wrap">{message.content}</p>
                                    ) : (
                                      <Markdown text={message.content} />
                                    )}
                                  </div>
                                  <p className="mt-1 text-[10px] text-muted/60">
                                    {isUser ? 'Student' : 'Echo AI'} · {formatShortDate(message.created_at)}
                                  </p>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            )}

            {/* ============ STUDENT TRACKER (moods + journals) ============ */}
            {tab === 'tracker' && (
              <div className="card mb-5 flex flex-col gap-3 p-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-2xl bg-surface2 p-1.5" role="tablist" aria-label="Student tracker sections">
                  {(
                    [
                      { key: 'moods', label: 'Mood check-ins', hint: 'How students feel each day', icon: HeartPulse },
                      { key: 'journals', label: 'Journal', hint: 'Private reflections & notes', icon: BookHeart },
                    ] as const
                  ).map((item) => {
                    const active = trackerView === item.key
                    const Icon = item.icon
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setTrackerView(item.key)}
                        className={`flex cursor-pointer items-center justify-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all duration-200 ${
                          active
                            ? 'bg-surface-solid text-ink shadow-md ring-1 ring-soft'
                            : 'text-muted hover:bg-surface-solid/50 hover:text-ink'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
                            active ? 'bg-brand text-white shadow-brand' : 'bg-primary-soft text-primary'
                          }`}
                        >
                          <Icon size={15} />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold leading-tight">{item.label}</span>
                          <span className="hidden truncate text-[10.5px] text-muted sm:block">{item.hint}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* ============ MOOD TRACKER ============ */}
            {tab === 'tracker' && trackerView === 'moods' && (
              <div className="space-y-6">
                {moodsError && (
                  <Alert tone="bad">
                    {moodsError}{' '}
                    <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadMoods()}>
                      Try again
                    </button>
                  </Alert>
                )}

                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                  <AdminStat
                    icon={HeartPulse}
                    value={moodSummary ? moodSummary.total.toLocaleString() : '—'}
                    label="Total check-ins"
                    hint="All students"
                    accent="from-[var(--grad-c)] to-[var(--grad-b)]"
                    loading={moodsLoading && !moodData}
                  />
                  <AdminStat
                    icon={BarChart3}
                    value={moodSummary && moodSummary.total > 0 ? `${moodSummary.average}/5` : '—'}
                    label="Average mood score"
                    hint="Out of 5"
                    accent="from-[var(--grad-a)] to-[var(--grad-b)]"
                    loading={moodsLoading && !moodData}
                  />
                  <AdminStat
                    icon={topMood ? topMood.icon : Sparkles}
                    value={topMood ? topMood.label : '—'}
                    label="Most common mood"
                    hint={topMoodKey ? `${moodSummary?.by_mood?.[topMoodKey] ?? 0} check-ins` : 'No data'}
                    accent="from-[var(--grad-b)] to-[var(--grad-c)]"
                    loading={moodsLoading && !moodData}
                  />
                  <AdminStat
                    icon={Users}
                    value={moodSummary ? String(Object.keys(moodSummary.by_mood).length) : '—'}
                    label="Mood types logged"
                    hint="Distinct moods"
                    accent="from-[var(--grad-b)] to-[var(--grad-c)]"
                    loading={moodsLoading && !moodData}
                  />
                </div>

                <div className="grid gap-6 lg:grid-cols-[minmax(0,330px)_minmax(0,1fr)]">
                  {/* Distribution */}
                  <div className="card h-fit p-5">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                      <BarChart3 size={15} className="text-primary" /> Overall distribution
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">Every mood logged across the platform.</p>
                    {moodsLoading && !moodData ? (
                      <div className="mt-4 space-y-3">
                        {Array.from({ length: 4 }).map((_, index) => (
                          <Skeleton key={index} className="h-7 rounded-lg" />
                        ))}
                      </div>
                    ) : (
                      (() => {
                        const rows = MOODS.map((mood) => ({ mood, count: moodSummary?.by_mood?.[mood.key] ?? 0 })).filter((row) => row.count > 0)
                        if (rows.length === 0) {
                          return (
                            <p className="mt-4 rounded-xl bg-surface2 px-4 py-5 text-center text-xs leading-5 text-muted">
                              No mood check-ins yet.
                            </p>
                          )
                        }
                        const max = Math.max(1, ...rows.map((row) => row.count))
                        return (
                          <div className="mt-4 space-y-3">
                            {rows
                              .sort((a, b) => b.count - a.count)
                              .map((row) => (
                                <div key={row.mood.key}>
                                  <div className="mb-1 flex items-center justify-between text-xs">
                                    <span className="flex items-center gap-1.5 font-semibold text-ink">
                                      <MoodIcon mood={row.mood} size={14} className="text-primary" /> {row.mood.label}
                                    </span>
                                    <span className="text-muted">{row.count}</span>
                                  </div>
                                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface2">
                                    <div
                                      className="h-full rounded-full transition-[width] duration-500 ease-out"
                                      style={{ width: `${Math.round((row.count / max) * 100)}%`, backgroundImage: row.mood.bar }}
                                    />
                                  </div>
                                </div>
                              ))}
                          </div>
                        )
                      })()
                    )}
                  </div>

                  {/* Entries */}
                  <div className="card overflow-hidden">
                    <div className="space-y-3 border-b border-soft px-5 py-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                            <HeartPulse size={15} className="text-primary" /> Mood check-ins
                          </h3>
                          <p className="text-xs text-muted">Newest entries first.</p>
                        </div>
                        <span className="chip chip-primary self-start sm:self-auto">
                          {filteredMoods.length} of {moodData?.entries.length ?? 0} entries
                        </span>
                      </div>
                      <div className="relative">
                        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                        <input
                          className="input pl-10"
                          placeholder="Search by student, mood or note…"
                          value={moodQuery}
                          onChange={(event) => setMoodQuery(event.target.value)}
                          aria-label="Search mood entries"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setMoodFilter('all')}
                          className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                            moodFilter === 'all'
                              ? 'border-transparent bg-brand-r text-white shadow-sm'
                              : 'border-soft bg-surface2/60 text-muted hover:border-lilac hover:text-ink'
                          }`}
                        >
                          All
                        </button>
                        {MOODS.filter((mood) => (moodSummary?.by_mood?.[mood.key] ?? 0) > 0).map((mood) => (
                          <button
                            key={mood.key}
                            type="button"
                            onClick={() => setMoodFilter(mood.key)}
                            className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                              moodFilter === mood.key
                                ? 'border-transparent bg-brand-r text-white shadow-sm'
                                : 'border-soft bg-surface2/60 text-muted hover:border-lilac hover:text-ink'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <MoodIcon mood={mood} size={12} /> {mood.label} · {moodSummary?.by_mood?.[mood.key] ?? 0}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {moodsLoading && !moodsLoaded ? (
                      <div className="space-y-3 p-5">
                        {Array.from({ length: 5 }).map((_, index) => (
                          <Skeleton key={index} className="h-20 rounded-xl" />
                        ))}
                      </div>
                    ) : !moodsError && filteredMoods.length === 0 ? (
                      <EmptyState
                        icon={HeartPulse}
                        title={(moodData?.entries.length ?? 0) === 0 ? 'No mood entries yet' : 'No entries match your filters'}
                        description={
                          (moodData?.entries.length ?? 0) === 0
                            ? 'When students log their mood it will show up here.'
                            : 'Try another mood filter, a different search, or clear the filters.'
                        }
                      />
                    ) : !moodsError ? (
                      <ul className="max-h-[640px] divide-y divide-soft/70 overflow-y-auto">
                        {filteredMoods.map((entry) => {
                          const option = moodOf(entry.mood)
                          return (
                            <li key={entry.id} className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-lavender/40">
                              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${option.blob} text-white shadow-sm`}>
                                <MoodIcon mood={option} size={19} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-[13px] font-bold text-ink">{option.label}</p>
                                  <span className="text-[11px] font-medium text-muted">{formatDayKey(entry.logged_at)}</span>
                                  <span className="ml-auto flex items-center gap-0.5" title={`Mood score ${entry.score}/5`}>
                                    {Array.from({ length: 5 }).map((_, index) => (
                                      <span
                                        key={index}
                                        className={`h-1.5 w-1.5 rounded-full ${index < entry.score ? 'bg-primary' : 'bg-soft'}`}
                                      />
                                    ))}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-[11.5px] font-semibold text-primary-dark">
                                  {entry.user_name} · <span className="font-normal text-muted">{entry.user_email}</span>
                                </p>
                                {entry.note && (
                                  <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-muted">{entry.note}</p>
                                )}
                                <p className="mt-1 text-[10px] text-muted/60">Logged {formatDate(entry.created_at)}</p>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    ) : null}
                  </div>
                </div>
              </div>
            )}

            {/* ============ JOURNALS ============ */}
            {tab === 'tracker' && trackerView === 'journals' && (
              <div className="space-y-4">
                {journalsError && (
                  <Alert tone="bad">
                    {journalsError}{' '}
                    <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadJournals()}>
                      Try again
                    </button>
                  </Alert>
                )}

                <div className="card flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full sm:max-w-sm">
                    <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                    <input
                      className="input pl-10"
                      placeholder="Search journals by title, content, tag or student…"
                      value={journalQuery}
                      onChange={(event) => setJournalQuery(event.target.value)}
                      aria-label="Search journals"
                    />
                  </div>
                  <span className="chip chip-primary self-start sm:self-auto">
                    <BookHeart size={12} /> {filteredJournals.length} of {journals.length} entries
                  </span>
                </div>

                {journalsLoading && !journalsLoaded ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <Skeleton key={index} className="h-56 rounded-2xl" />
                    ))}
                  </div>
                ) : !journalsError && filteredJournals.length === 0 ? (
                  <div className="card">
                    <EmptyState
                      icon={BookHeart}
                      title={journals.length === 0 ? 'No journal entries yet' : 'No journals match your search'}
                      description={
                        journals.length === 0
                          ? 'When students write in their journal their entries will appear here.'
                          : 'Try a different title, tag, student name or keyword.'
                      }
                    />
                  </div>
                ) : !journalsError ? (
                  <div className="stagger grid gap-4 md:grid-cols-2">
                    {filteredJournals.map((entry) => {
                      const option = entry.mood ? moodOf(entry.mood) : null
                      const tags = entry.tags
                        .split(',')
                        .map((tag) => tag.trim())
                        .filter(Boolean)
                      return (
                        <article key={entry.id} className="card card-hover flex flex-col p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-[15px] font-bold leading-snug text-ink">{entry.title}</h3>
                                {option && (
                                  <span className={`chip border px-2 py-0.5 text-[10.5px] ${option.chip}`}>
                                    <MoodIcon mood={option} size={12} /> {option.label}
                                  </span>
                                )}
                              </div>
                              <div className="mt-2 flex items-center gap-2">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-[9.5px] font-bold text-white">
                                  {initials(entry.user_name)}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-[11.5px] font-semibold text-ink">{entry.user_name}</p>
                                  <p className="truncate text-[10.5px] text-muted">{entry.user_email}</p>
                                </div>
                                <span className="ml-auto shrink-0 text-[10.5px] text-muted/70">{formatShortDate(entry.updated_at)}</span>
                              </div>
                            </div>
                          </div>

                          <p className="mt-3 line-clamp-4 whitespace-pre-wrap text-[13px] leading-6 text-muted">{entry.content}</p>

                          <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-soft/70 pt-3.5">
                            {tags.map((tag) => (
                              <span key={tag} className="chip chip-neutral">
                                <Tag size={10} /> {tag}
                              </span>
                            ))}
                            <button
                              type="button"
                              onClick={() => setOpenJournal(entry)}
                              className="btn-soft ml-auto px-3 py-1.5 text-[11px]"
                            >
                              Read full entry
                            </button>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            )}

            {/* ============ STUDY DIARY ============ */}
            {tab === 'diary' && (
              <div className="space-y-6">
                {diaryError && (
                  <Alert tone="bad">
                    {diaryError}{' '}
                    <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadDiary()}>
                      Try again
                    </button>
                  </Alert>
                )}

                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                  <AdminStat
                    icon={NotebookPen}
                    value={diaryData ? diaryData.summary.total.toLocaleString() : '—'}
                    label="Total diary items"
                    hint="All students"
                    accent="from-[var(--grad-c)] to-[var(--grad-b)]"
                    loading={diaryLoading && !diaryData}
                  />
                  <AdminStat
                    icon={CalendarDays}
                    value={diaryData ? diaryData.summary.open.toLocaleString() : '—'}
                    label="Open items"
                    hint="Not completed yet"
                    accent="from-[var(--grad-b)] to-[var(--grad-c)]"
                    loading={diaryLoading && !diaryData}
                  />
                  <AdminStat
                    icon={ShieldCheck}
                    value={diaryData ? diaryData.summary.completed.toLocaleString() : '—'}
                    label="Completed"
                    hint="Marked done by students"
                    accent="from-[var(--grad-a)] to-[var(--grad-b)]"
                    loading={diaryLoading && !diaryData}
                  />
                  <AdminStat
                    icon={Sparkles}
                    value={diaryData ? String(diaryKinds.length) : '—'}
                    label="Types tracked"
                    hint="Quizzes, tasks, projects…"
                    accent="from-[var(--grad-c)] to-[var(--grad-a)]"
                    loading={diaryLoading && !diaryData}
                  />
                </div>

                <div className="card overflow-hidden">
                  <div className="space-y-3 border-b border-soft px-5 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                          <NotebookPen size={15} className="text-primary" /> Student diary items
                        </h3>
                        <p className="text-xs text-muted">
                          Deadlines and tasks detected in lectures, plus items students added manually.
                        </p>
                      </div>
                      <span className="chip chip-primary self-start sm:self-auto">
                        {filteredDiary.length} of {diaryData?.entries.length ?? 0} items
                      </span>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative w-full sm:max-w-sm">
                        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
                        <input
                          className="input pl-10"
                          placeholder="Search by student, title, subject or lecture…"
                          value={diaryQuery}
                          onChange={(event) => setDiaryQuery(event.target.value)}
                          aria-label="Search diary items"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { key: 'all', label: 'All' },
                            { key: 'open', label: 'Open' },
                            { key: 'completed', label: 'Completed' },
                          ] as const
                        ).map((option) => (
                          <button
                            key={option.key}
                            type="button"
                            onClick={() => setDiaryStatus(option.key)}
                            className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                              diaryStatus === option.key
                                ? 'border-transparent bg-brand-r text-white shadow-sm'
                                : 'border-soft bg-surface2/60 text-muted hover:border-lilac hover:text-ink'
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {diaryKinds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDiaryKind('all')}
                          className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                            diaryKind === 'all'
                              ? 'border-transparent bg-brand-r text-white shadow-sm'
                              : 'border-soft bg-surface2/60 text-muted hover:border-lilac hover:text-ink'
                          }`}
                        >
                          All types
                        </button>
                        {diaryKinds.map((kind) => {
                          const meta = kindMeta(kind)
                          return (
                            <button
                              key={kind}
                              type="button"
                              onClick={() => setDiaryKind(kind)}
                              className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                                diaryKind === kind
                                  ? 'border-transparent bg-brand-r text-white shadow-sm'
                                  : 'border-soft bg-surface2/60 text-muted hover:border-lilac hover:text-ink'
                              }`}
                            >
                              {meta.label} · {diaryData?.summary.by_kind[kind] ?? 0}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {diaryLoading && !diaryLoaded ? (
                    <div className="space-y-3 p-5">
                      {Array.from({ length: 5 }).map((_, index) => (
                        <Skeleton key={index} className="h-20 rounded-xl" />
                      ))}
                    </div>
                  ) : !diaryError && filteredDiary.length === 0 ? (
                    <EmptyState
                      icon={NotebookPen}
                      title={(diaryData?.entries.length ?? 0) === 0 ? 'No diary items yet' : 'No diary items match your filters'}
                      description={
                        (diaryData?.entries.length ?? 0) === 0
                          ? 'When students attend live lectures or upload recordings, quizzes, assignments and deadlines mentioned by the teacher are added here automatically.'
                          : 'Try another type, status or search keyword.'
                      }
                    />
                  ) : !diaryError ? (
                    <ul className="max-h-[680px] divide-y divide-soft/70 overflow-y-auto">
                      {filteredDiary.map((entry) => {
                        const meta = kindMeta(entry.kind)
                        const Icon = meta.icon
                        const due = dueMeta(entry.due_date, entry.completed)
                        const steps = Array.isArray(entry.steps) ? entry.steps : []
                        const doneSteps = (entry.done_steps ?? []).length
                        return (
                          <li key={entry.id} className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-lavender/40">
                            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${meta.solid} text-white shadow-sm`}>
                              <Icon size={17} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className={`text-[13px] font-bold text-ink ${entry.completed ? 'line-through opacity-70' : ''}`}>
                                  {entry.title}
                                </p>
                                <span className={`chip border px-2 py-0.5 text-[10.5px] ${meta.chip}`}>
                                  <Icon size={10} /> {meta.label}
                                </span>
                                {entry.subject && <span className="chip chip-neutral px-2 py-0.5 text-[10.5px]">{entry.subject}</span>}
                                {entry.due_date && (
                                  <span className={`chip px-2 py-0.5 text-[10.5px] ${DUE_TONE_CHIP[due.tone] ?? 'chip-neutral'}`}>
                                    <CalendarDays size={10} /> {entry.completed ? formatDueDate(entry.due_date) : due.label}
                                  </span>
                                )}
                                <span className={`chip px-2 py-0.5 text-[10.5px] ${entry.completed ? 'chip-ok' : 'chip-warn'}`}>
                                  {entry.completed ? 'Completed' : 'Open'}
                                </span>
                                <span className="ml-auto shrink-0 text-[10px] font-medium text-muted/70">
                                  {entry.source === 'lecture' ? 'From lecture' : 'Manual'}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-[11.5px] font-semibold text-primary-dark">
                                {entry.user_name} · <span className="font-normal text-muted">{entry.user_email}</span>
                                {entry.lecture_title ? (
                                  <span className="font-normal text-muted/80"> · {entry.lecture_title}</span>
                                ) : null}
                              </p>
                              {entry.details && <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{entry.details}</p>}
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted/80">
                                {entry.due_date && (
                                  <span>
                                    Due {formatDueDate(entry.due_date)}
                                    {entry.due_text ? ` · “${entry.due_text}”` : ''}
                                  </span>
                                )}
                                {steps.length > 0 && (
                                  <span>
                                    {doneSteps}/{steps.length} next steps done
                                  </span>
                                )}
                                <span>Added {formatShortDate(entry.created_at)}</span>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  ) : null}
                </div>
              </div>
            )}

            {/* ============ LANGUAGES ============ */}
            {tab === 'languages' && (
              <div className="space-y-6">
                <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-md">
                    <LanguagesIcon size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-ink">Languages students can choose</h3>
                    <p className="mt-1 max-w-3xl text-xs leading-6 text-muted">
                      Languages listed here appear across the student app — spoken language for live lectures, translation
                      language for explanations and AI notes, and recording uploads. Gemini translates and explains for every
                      language listed here. Changes take effect for students the next time they load the app.
                      {!canManageAdmins && ' Only super admins can add or remove languages.'}
                    </p>
                  </div>
                  {canManageAdmins ? (
                    <button type="button" className="btn-primary shrink-0 px-3.5 py-2 text-xs" onClick={openAddLanguage}>
                      <Plus size={14} /> Add language
                    </button>
                  ) : (
                    <span className="chip chip-neutral shrink-0 self-start px-3 py-1.5 text-[11px] sm:self-auto">
                      <Lock size={12} /> Super admin only
                    </span>
                  )}
                </div>

                <div className="card overflow-hidden">
                  <div className="flex flex-col gap-3 border-b border-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                        <LanguagesIcon size={15} className="text-primary" /> Active languages
                      </h3>
                      <p className="text-xs text-muted">Speech-capable languages can be used for live speech recognition.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                        <input
                          className="input h-9 w-full pl-8 text-xs sm:w-52"
                          placeholder="Search languages…"
                          value={languageQuery}
                          onChange={(event) => setLanguageQuery(event.target.value)}
                          aria-label="Search languages"
                        />
                      </div>
                      <span className="chip chip-primary shrink-0">
                        {adminLanguages.length} {adminLanguages.length === 1 ? 'language' : 'languages'}
                      </span>
                    </div>
                  </div>

                  {languagesError && (
                    <div className="p-5">
                      <Alert tone="bad">
                        {languagesError}{' '}
                        <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadLanguages()}>
                          Try again
                        </button>
                      </Alert>
                    </div>
                  )}

                  {languagesLoading && !languagesLoaded ? (
                    <div className="space-y-3 p-5">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <Skeleton key={index} className="h-14 rounded-xl" />
                      ))}
                    </div>
                  ) : !languagesError && filteredLanguages.length === 0 ? (
                    <EmptyState
                      icon={LanguagesIcon}
                      title={languageQuery.trim() ? 'No languages match your search' : 'No languages yet'}
                      description={
                        languageQuery.trim()
                          ? 'Try a different name or language code.'
                          : 'Add a language so students can use it for translation and live lectures.'
                      }
                    />
                  ) : !languagesError ? (
                    <ul className="divide-y divide-soft/70">
                      {filteredLanguages.map((language) => (
                        <li key={language.code} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-lavender/40">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-[11px] font-bold text-primary-dark">
                            {language.code.split('-')[0].slice(0, 3).toUpperCase()}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-[13px] font-bold text-ink">{language.name}</p>
                              <span className="font-mono text-[10.5px] text-muted">{language.code}</span>
                              {language.rtl && <span className="chip chip-neutral px-2 py-0.5 text-[10px]">RTL</span>}
                              {language.speech ? (
                                <span className="chip chip-ok px-2 py-0.5 text-[10px]">
                                  <Mic size={10} /> Speech
                                </span>
                              ) : (
                                <span className="chip chip-neutral px-2 py-0.5 text-[10px]">Translation only</span>
                              )}
                            </div>
                            <p className="truncate text-[12px] text-muted" dir={language.rtl ? 'rtl' : undefined}>
                              {language.native}
                            </p>
                          </div>
                          {canManageAdmins && (
                            <button
                              type="button"
                              onClick={() => setLanguageToDelete(language)}
                              disabled={adminLanguages.length <= 1}
                              className="btn-icon shrink-0 text-muted hover:bg-bad-soft hover:text-bad disabled:cursor-not-allowed disabled:opacity-40"
                              aria-label={`Remove ${language.name}`}
                              title={
                                adminLanguages.length <= 1
                                  ? 'At least one language must remain'
                                  : `Remove ${language.name}`
                              }
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            )}

            {/* ============ ADMINS ============ */}
            {tab === 'admins' && canManageAdmins && (
              <div className="space-y-6">
                <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-md">
                    <Lock size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-ink">Strict access control is active</h3>
                    <p className="mt-1 max-w-3xl text-xs leading-6 text-muted">
                      Only the admin accounts listed below can sign in at{' '}
                      <span className="font-semibold text-ink">/admin/login</span>. Any other email sees{' '}
                      <span className="font-semibold text-ink">“Access Denied. Only authorized admins allowed.”</span>{' '}
                      <span className="font-semibold text-ink">Every admin</span> has full access to manage students, teachers,
                      lectures, classrooms, languages, monitor activity and manage admin accounts.{' '}
                      <span className="font-semibold text-ink">Super admins</span> hold the same full rights and are the
                      server-configured accounts that stay locked. Additional admins you add below can sign in immediately and can
                      be promoted, demoted or removed at any time.
                    </p>
                  </div>
                  <button type="button" className="btn-primary shrink-0 px-3.5 py-2 text-xs" onClick={openAddAdmin}>
                    <UserPlus size={14} /> Add admin
                  </button>
                </div>

                <div className="card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-soft px-5 py-4">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                        <ShieldCheck size={15} className="text-primary" /> Authorized admin accounts
                      </h3>
                      <p className="text-xs text-muted">The only accounts allowed to access this console.</p>
                    </div>
                    <span className="chip chip-primary">
                      {admins.length} {admins.length === 1 ? 'admin' : 'admins'}
                    </span>
                  </div>

                  {adminsError && (
                    <div className="p-5">
                      <Alert tone="bad">
                        {adminsError}{' '}
                        <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadAdmins()}>
                          Try again
                        </button>
                      </Alert>
                    </div>
                  )}

                  {adminsLoading && !adminsLoaded ? (
                    <div className="space-y-3 p-5">
                      {Array.from({ length: 2 }).map((_, index) => (
                        <Skeleton key={index} className="h-16 rounded-xl" />
                      ))}
                    </div>
                  ) : !adminsError && admins.length === 0 ? (
                    <EmptyState
                      icon={ShieldCheck}
                      title="No authorized admins loaded"
                      description="Admin accounts are configured on the server."
                    />
                  ) : !adminsError ? (
                    <ul className="divide-y divide-soft/70">
                      {admins.map((account) => {
                        const isSelf = account.email.toLowerCase() === profile.email.toLowerCase()
                        const removable = account.id !== null && !isSelf
                        return (
                          <li
                            key={`${account.id ?? 'env'}-${account.email}`}
                            className="flex items-start gap-3 px-5 py-4 transition hover:bg-lavender/40"
                          >
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ${
                                account.is_primary
                                  ? 'bg-brand'
                                  : 'bg-brand'
                              }`}
                            >
                              {initials(account.name || account.email)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate text-[13px] font-bold text-ink">{account.name}</p>
                                {account.is_primary && (
                                  <span className="chip chip-primary px-2 py-0.5 text-[10px]">Primary</span>
                                )}
                                {isSelf && (
                                  <span className="chip chip-ok px-2 py-0.5 text-[10px]">You</span>
                                )}
                                {account.role === 'super_admin' ? (
                                  <span className="chip border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] text-amber-600">
                                    <Crown size={10} /> Super admin
                                  </span>
                                ) : (
                                  <span className="chip chip-neutral px-2 py-0.5 text-[10px]">
                                    <ShieldCheck size={10} /> Admin
                                  </span>
                                )}
                                {account.id === null ? (
                                  <span className="chip chip-neutral px-2 py-0.5 text-[10px]">
                                    <Lock size={10} /> Server config
                                  </span>
                                ) : (
                                  <span className="chip chip-neutral px-2 py-0.5 text-[10px]">Added in console</span>
                                )}
                              </div>
                              <p className="truncate text-[12px] text-muted">{account.email}</p>
                              <p className="mt-1 text-[10.5px] text-muted/70">
                                {account.id === null
                                  ? account.is_primary
                                    ? 'Primary super admin · configured on the server'
                                    : 'Super admin · configured on the server'
                                  : `Added by ${account.created_by || 'an admin'}${
                                      account.created_at ? ` · ${formatShortDate(account.created_at)}` : ''
                                    }`}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {account.id !== null && !isSelf && (
                                <button
                                  type="button"
                                  onClick={() => toggleAdminRole(account)}
                                  disabled={updatingAdminId !== null}
                                  className="btn-icon text-muted hover:bg-primary-soft hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                                  aria-label={
                                    account.role === 'super_admin'
                                      ? `Make ${account.email} a regular admin`
                                      : `Make ${account.email} a super admin`
                                  }
                                  title={account.role === 'super_admin' ? 'Demote to admin' : 'Promote to super admin'}
                                >
                                  {updatingAdminId === account.id ? (
                                    <Spinner size={14} />
                                  ) : account.role === 'super_admin' ? (
                                    <ArrowDownCircle size={15} />
                                  ) : (
                                    <ArrowUpCircle size={15} />
                                  )}
                                </button>
                              )}
                              {removable && (
                                <button
                                  type="button"
                                  onClick={() => setAdminToDelete(account)}
                                  className="btn-icon shrink-0 text-muted hover:bg-bad-soft hover:text-bad"
                                  aria-label={`Remove admin ${account.email}`}
                                  title={`Remove admin ${account.email}`}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  ) : null}
                </div>
              </div>
            )}
            {/* ============ TEACHERS ============ */}
            {tab === 'teachers' && <AdminTeachers notify={notify} refreshKey={sectionRefresh} />}

            {/* ============ LECTURES ============ */}
            {tab === 'lectures' && <AdminLectures notify={notify} refreshKey={sectionRefresh} />}

            {/* ============ CLASSROOMS ============ */}
            {tab === 'classes' && <AdminClasses notify={notify} refreshKey={sectionRefresh} />}

            {/* ============ LIVE CLASS (teacher console) ============ */}
            {tab === 'classroom' && <AdminLiveClass notify={notify} refreshKey={sectionRefresh} />}

            {/* ============ CONTACT MESSAGES ============ */}
            {tab === 'messages' && <AdminMessages notify={notify} refreshKey={sectionRefresh} />}
          </div>
        </main>
      </div>

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      <Modal
        open={studentModalOpen}
        onClose={closeStudentModal}
        title={editingStudent ? 'Edit student' : 'Add student'}
        subtitle={editingStudent ? editingStudent.email : 'Create a student account for EchoCare AI'}
        icon={editingStudent ? <Pencil size={17} /> : <UserPlus size={17} />}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={closeStudentModal} disabled={savingStudent}>
              Cancel
            </button>
            <button type="submit" form="student-form" className="btn-primary" disabled={savingStudent}>
              {savingStudent ? <Spinner size={15} /> : editingStudent ? <Pencil size={15} /> : <UserPlus size={15} />}
              {editingStudent ? 'Save changes' : 'Add student'}
            </button>
          </div>
        }
      >
        <form id="student-form" onSubmit={submitStudent} className="space-y-4">
          <div>
            <label className="label" htmlFor="student-name">
              Full name
            </label>
            <input
              id="student-name"
              className="input"
              value={studentName}
              onChange={(event) => setStudentName(event.target.value)}
              placeholder="Student name"
              maxLength={80}
              disabled={savingStudent}
            />
          </div>
          <div>
            <label className="label" htmlFor="student-email">
              Email
            </label>
            <input
              id="student-email"
              type="email"
              className="input"
              value={studentEmail}
              onChange={(event) => setStudentEmail(event.target.value)}
              placeholder="student@example.com"
              autoComplete="off"
              disabled={savingStudent}
            />
          </div>
          <div>
            <label className="label" htmlFor="student-password">
              {editingStudent ? 'New password (optional)' : 'Password'}
            </label>
            <input
              id="student-password"
              type="password"
              className="input"
              value={studentPassword}
              onChange={(event) => setStudentPassword(event.target.value)}
              placeholder={editingStudent ? 'Leave blank to keep the current password' : 'At least 6 characters'}
              autoComplete="new-password"
              disabled={savingStudent}
            />
            <p className="mt-1 text-[10.5px] text-muted/70">
              {editingStudent
                ? 'Set a new password only if the student needs one reset.'
                : 'The student signs in with this email and password at /login.'}
            </p>
          </div>
          {studentFormError && (
            <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{studentFormError}</p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={studentToDelete !== null}
        title="Remove this student?"
        message={
          studentToDelete
            ? `${studentToDelete.email} will be deleted along with their lectures, chats, notes, moods, journals and planner data. This cannot be undone.`
            : ''
        }
        confirmLabel="Remove student"
        busy={deletingStudent}
        onConfirm={confirmDeleteStudent}
        onCancel={() => setStudentToDelete(null)}
      />

      <Modal
        open={languageModalOpen}
        onClose={closeLanguageModal}
        title="Add language"
        subtitle="New languages appear in the student app immediately after they reload"
        icon={<LanguagesIcon size={17} />}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={closeLanguageModal} disabled={savingLanguage}>
              Cancel
            </button>
            <button type="submit" form="language-form" className="btn-primary" disabled={savingLanguage}>
              {savingLanguage ? <Spinner size={15} /> : <Plus size={15} />}
              Add language
            </button>
          </div>
        }
      >
        <form id="language-form" onSubmit={submitLanguage} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="language-code">
                Language code
              </label>
              <input
                id="language-code"
                className="input"
                value={newLangCode}
                onChange={(event) => setNewLangCode(event.target.value)}
                placeholder="e.g. ps-AF"
                maxLength={12}
                autoComplete="off"
                disabled={savingLanguage}
              />
            </div>
            <div>
              <label className="label" htmlFor="language-name">
                English name
              </label>
              <input
                id="language-name"
                className="input"
                value={newLangName}
                onChange={(event) => setNewLangName(event.target.value)}
                placeholder="e.g. Pashto"
                maxLength={40}
                disabled={savingLanguage}
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="language-native">
              Native name (optional)
            </label>
            <input
              id="language-native"
              className="input"
              value={newLangNative}
              onChange={(event) => setNewLangNative(event.target.value)}
              placeholder="e.g. پښتو"
              maxLength={60}
              disabled={savingLanguage}
            />
            <p className="mt-1 text-[10.5px] text-muted/70">
              Shown next to the English name in student language pickers. Defaults to the English name if left blank.
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-soft bg-surface2/40 px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Speech recognition</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  Students can select it as the spoken language for live lectures.
                </p>
              </div>
              <Toggle checked={newLangSpeech} onChange={setNewLangSpeech} disabled={savingLanguage} label="Speech recognition" />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-xl border border-soft bg-surface2/40 px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Right-to-left script</p>
                <p className="mt-0.5 text-[11px] text-muted">Use RTL text direction for this language (e.g. Pashto, Urdu, Arabic).</p>
              </div>
              <Toggle checked={newLangRtl} onChange={setNewLangRtl} disabled={savingLanguage} label="Right-to-left script" />
            </div>
          </div>
          {languageFormError && (
            <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{languageFormError}</p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={languageToDelete !== null}
        title="Remove this language?"
        message={
          languageToDelete
            ? `${languageToDelete.name} (${languageToDelete.code}) will no longer appear in student language pickers or new lecture defaults. Existing lectures keep their saved languages and history.`
            : ''
        }
        confirmLabel="Remove language"
        busy={deletingLanguage}
        onConfirm={confirmDeleteLanguage}
        onCancel={() => setLanguageToDelete(null)}
      />

      <Modal
        open={adminModalOpen}
        onClose={closeAdminModal}
        title="Add admin"
        subtitle="The new admin can sign in at /admin/login right away"
        icon={<UserPlus size={17} />}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={closeAdminModal} disabled={savingAdmin}>
              Cancel
            </button>
            <button type="submit" form="admin-form" className="btn-primary" disabled={savingAdmin}>
              {savingAdmin ? <Spinner size={15} /> : <UserPlus size={15} />}
              Add admin
            </button>
          </div>
        }
      >
        <form id="admin-form" onSubmit={submitAdmin} className="space-y-4">
          <div>
            <label className="label" htmlFor="admin-name">
              Full name
            </label>
            <input
              id="admin-name"
              className="input"
              value={adminName}
              onChange={(event) => setAdminName(event.target.value)}
              placeholder="Admin name"
              maxLength={80}
              disabled={savingAdmin}
            />
          </div>
          <div>
            <label className="label" htmlFor="admin-email">
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              className="input"
              value={adminEmail}
              onChange={(event) => setAdminEmail(event.target.value)}
              placeholder="admin@example.com"
              autoComplete="off"
              disabled={savingAdmin}
            />
          </div>
          <div>
            <label className="label" htmlFor="admin-password">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              className="input"
              value={adminPassword}
              onChange={(event) => setAdminPassword(event.target.value)}
              placeholder="At least 6 characters"
              autoComplete="new-password"
              disabled={savingAdmin}
            />
            <p className="mt-1 text-[10.5px] text-muted/70">
              Share this email and password privately with the new admin. They sign in at /admin/login.
            </p>
          </div>
          <div>
            <span className="label">Role</span>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setAdminRole('admin')}
                disabled={savingAdmin}
                aria-pressed={adminRole === 'admin'}
                className={`cursor-pointer rounded-xl border px-3.5 py-3 text-left transition ${
                  adminRole === 'admin'
                    ? 'border-transparent bg-primary-soft ring-2 ring-primary/50'
                    : 'border-soft bg-surface2/40 hover:border-lilac'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                  <ShieldCheck size={14} /> Admin
                </span>
                <span className="mt-0.5 block text-[11px] leading-5 text-muted">
                  Manages students and views monitoring data (chats, tracker, diary, languages).
                </span>
              </button>
              <button
                type="button"
                onClick={() => setAdminRole('super_admin')}
                disabled={savingAdmin}
                aria-pressed={adminRole === 'super_admin'}
                className={`cursor-pointer rounded-xl border px-3.5 py-3 text-left transition ${
                  adminRole === 'super_admin'
                    ? 'border-transparent bg-amber-400/15 ring-2 ring-amber-400/60'
                    : 'border-soft bg-surface2/40 hover:border-lilac'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                  <Crown size={14} /> Super admin
                </span>
                <span className="mt-0.5 block text-[11px] leading-5 text-muted">
                  All rights — manage admin accounts, promote or demote admins, add or remove languages.
                </span>
              </button>
            </div>
          </div>
          {adminFormError && (
            <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{adminFormError}</p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={adminToDelete !== null}
        title="Remove admin access?"
        message={
          adminToDelete
            ? `${adminToDelete.email} will no longer be able to sign in to the admin console. Their active sessions end immediately. This cannot be undone.`
            : ''
        }
        confirmLabel="Remove admin"
        busy={deletingAdmin}
        onConfirm={confirmDeleteAdmin}
        onCancel={() => setAdminToDelete(null)}
      />

      <Modal
        open={openJournal !== null}
        onClose={() => setOpenJournal(null)}
        title={openJournal?.title ?? ''}
        subtitle={openJournal ? `${openJournal.user_name} · ${openJournal.user_email}` : undefined}
        icon={<BookHeart size={17} />}
        footer={
          <div className="flex justify-end">
            <button type="button" className="btn-ghost" onClick={() => setOpenJournal(null)}>
              Close
            </button>
          </div>
        }
      >
        {openJournal && (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {openJournal.mood && (
                <span className={`chip border px-2 py-0.5 text-[10.5px] ${moodOf(openJournal.mood).chip}`}>
                  <MoodIcon mood={moodOf(openJournal.mood)} size={12} /> {moodOf(openJournal.mood).label}
                </span>
              )}
              {openJournal.tags
                .split(',')
                .map((tag) => tag.trim())
                .filter(Boolean)
                .map((tag) => (
                  <span key={tag} className="chip chip-neutral">
                    <Tag size={10} /> {tag}
                  </span>
                ))}
              <span className="ml-auto text-[11px] font-medium text-muted">
                {formatDate(openJournal.updated_at)}
                {openJournal.updated_at !== openJournal.created_at && ' · edited'}
              </span>
            </div>
            <div className="mt-4 whitespace-pre-wrap text-sm leading-7 text-ink">{openJournal.content}</div>
          </div>
        )}
      </Modal>
    </div>
  )
}
