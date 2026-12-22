import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  ClipboardList,
  Clock,
  MonitorPlay,
  Radio,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { PictoIcon } from '../../components/PictoIcon'
import { Alert, Skeleton, Spinner } from '../../components/ui'
import type { TeacherOutletContext } from '../../components/teacher/TeacherShell'
import { useTeacherAuth } from '../../context/TeacherAuthContext'
import { formatDayTime, relativeTime, subjectColor, testStatusMeta } from '../../lib/teacher'
import { teacherApi } from '../../lib/teacherApi'
import type { TeacherOverview as TeacherOverviewData } from '../../lib/types'

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  accent,
  loading,
}: {
  icon: typeof Users
  label: string
  value: string
  hint: string
  accent: string
  loading: boolean
}) {
  return (
    <div className="card card-hover relative overflow-hidden p-5">
      <div className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br ${accent} opacity-[0.18] blur-2xl`} />
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg">
        <span className={`absolute inset-0 rounded-xl bg-gradient-to-br ${accent}`} aria-hidden="true" />
        <Icon size={18} className="relative" />
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-4 h-7 w-20" />
          <Skeleton className="mt-2 h-3 w-28" />
        </>
      ) : (
        <>
          <p className="relative mt-4 text-2xl font-extrabold tracking-tight text-ink">{value}</p>
          <p className="mt-0.5 text-xs font-semibold text-ink/80">{label}</p>
          <p className="mt-0.5 text-[11px] text-muted">{hint}</p>
        </>
      )}
    </div>
  )
}

export default function TeacherOverview() {
  const { teacher } = useTeacherAuth()
  const { notify } = useOutletContext<TeacherOutletContext>()
  const [data, setData] = useState<TeacherOverviewData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    try {
      const overview = await teacherApi<TeacherOverviewData>('/overview')
      setData(overview)
      setError('')
    } catch (err: any) {
      if (!silent) setError(err?.message ?? 'Could not load your overview.')
      else notify(err?.message ?? 'Could not refresh the overview.', 'bad')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [notify])

  useEffect(() => {
    void load()
  }, [load])

  const totals = data?.totals
  const live = data?.live
  const checklist = [
    { done: (totals?.subjects ?? 0) > 0, label: 'Create your first subject', hint: 'Subjects group your students and tests.', to: '/teacher/subjects', cta: 'Subjects' },
    { done: (totals?.students ?? 0) > 0, label: 'Enroll students with Gmail', hint: 'Add one student or paste a whole class list.', to: '/teacher/students', cta: 'Students' },
    { done: (totals?.tests ?? 0) > 0, label: 'Prepare a test', hint: 'Add MCQ or true/false questions and publish it.', to: '/teacher/tests', cta: 'Tests' },
    { done: Boolean(live?.active), label: 'Start a live class', hint: 'Open a document and share it on the projector.', to: '/teacher/live', cta: 'Live Class' },
  ]
  const allDone = checklist.every((item) => item.done)

  return (
    <div>
      <PageHeader
        title={`Welcome back${teacher?.name ? `, ${teacher.name}` : ''}`}
        subtitle="Your classes, students and tests in one place. Start a live class, enroll students with Gmail or check the latest submissions."
        actions={
          <>
            <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => void load(true)} disabled={refreshing}>
              {refreshing ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh
            </button>
            <Link to="/teacher/live" className="btn px-4 py-2 text-xs text-white shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]" style={{ background: 'linear-gradient(120deg, #0d9488, #06b6d4)' }}>
              <PictoIcon name="teacherLive" size={20} /> Start live class
            </Link>
          </>
        }
      />

      {error && (
        <div className="mb-5">
          <Alert tone="bad" onDismiss={() => setError('')}>
            {error}
          </Alert>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Users}
          label="Enrolled students"
          value={String(totals?.students ?? 0)}
          hint={`${totals?.active_students ?? 0} active · ${totals?.pending_invites ?? 0} pending invite${(totals?.pending_invites ?? 0) === 1 ? '' : 's'}`}
          accent="from-teal-400 to-cyan-500"
          loading={loading}
        />
        <StatCard
          icon={BookMarked}
          label="Subjects"
          value={String(totals?.subjects ?? 0)}
          hint="Classes you organise"
          accent="from-sky-400 to-blue-500"
          loading={loading}
        />
        <StatCard
          icon={ClipboardList}
          label="Tests"
          value={String(totals?.tests ?? 0)}
          hint={`${totals?.published_tests ?? 0} published`}
          accent="from-violet-400 to-fuchsia-500"
          loading={loading}
        />
        <StatCard
          icon={TrendingUp}
          label="Average score"
          value={`${totals?.avg_score_percent ?? 0}%`}
          hint={`${totals?.submissions ?? 0} submission${(totals?.submissions ?? 0) === 1 ? '' : 's'}`}
          accent="from-amber-400 to-orange-500"
          loading={loading}
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Live class card */}
        <div
          className="card relative overflow-hidden p-5"
          style={live?.active ? { borderColor: 'rgba(20,184,166,0.45)' } : undefined}
        >
          <div
            className="orb -right-12 -top-16 h-52 w-52 opacity-35"
            style={{ background: 'radial-gradient(circle, rgba(45,212,191,0.8) 0%, transparent 70%)' }}
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${
                  live?.active ? 'bg-gradient-to-br from-teal-500 to-cyan-500' : 'bg-teal-500/10 text-teal-600 dark:text-teal-300'
                }`}
              >
                {live?.active ? <Radio size={19} className="animate-pulse" /> : <MonitorPlay size={19} />}
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-600 dark:text-teal-400">Live classroom</p>
                <h2 className="mt-0.5 text-base font-extrabold tracking-tight text-ink">
                  {live?.active ? live.title || 'Live class is running' : 'Ready to present?'}
                </h2>
                <p className="mt-1 max-w-xl text-xs leading-6 text-muted">
                  {live?.active ? (
                    <>
                      <strong className="font-semibold text-ink">{live.deck_name || 'A document'}</strong> is being shared with
                      your enrolled students. Open the live console to change slides or use fullscreen projector mode.
                    </>
                  ) : (
                    'Open a PDF, PowerPoint, Word, Excel, text or image file, preview it, then go fullscreen for the projector. Your enrolled students follow your slides automatically.'
                  )}
                </p>
              </div>
            </div>
            <Link
              to="/teacher/live"
              className={`btn shrink-0 px-4 py-2.5 text-xs text-white ${
                live?.active ? '' : 'shadow-[0_8px_22px_-8px_rgba(20,184,166,0.85)]'
              }`}
              style={{ background: live?.active ? 'linear-gradient(120deg, #0d9488, #06b6d4)' : undefined }}
            >
              {live?.active ? (
                <>
                  <Radio size={14} className="animate-pulse" /> Open live console
                </>
              ) : (
                <>
                  <MonitorPlay size={14} /> Start live class
                </>
              )}
            </Link>
          </div>
          {live?.active && (
            <div className="relative mt-4 flex flex-wrap gap-2">
              <span className="chip chip-ok">
                <Radio size={11} className="animate-pulse" /> Live now
              </span>
              {live.deck_name && (
                <span className="chip chip-neutral">
                  {live.deck_kind?.toUpperCase()} · {live.deck_name}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Getting-started checklist */}
        <div className="card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Sparkles size={15} className="text-teal-500" /> Getting started
            </h2>
            <span className={`chip ${allDone ? 'chip-ok' : 'chip-primary'}`}>
              {checklist.filter((item) => item.done).length} / {checklist.length} done
            </span>
          </div>
          <ul className="mt-3 divide-y divide-soft/70">
            {checklist.map((item) => (
              <li key={item.label} className="flex items-center gap-3 py-2.5">
                {item.done ? (
                  <CheckCircle2 size={17} className="shrink-0 text-ok" />
                ) : (
                  <Circle size={17} className="shrink-0 text-muted/50" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={`text-[13px] font-semibold ${item.done ? 'text-muted line-through decoration-muted/40' : 'text-ink'}`}>
                    {item.label}
                  </p>
                  <p className="text-[11px] leading-5 text-muted">{item.hint}</p>
                </div>
                <Link
                  to={item.to}
                  className="btn-soft shrink-0 px-2.5 py-1.5 text-[11px]"
                >
                  {item.cta} <ArrowRight size={12} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        {/* Recent students */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-soft px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Users size={15} className="text-teal-500" /> Recent students
            </h2>
            <Link to="/teacher/students" className="text-[11px] font-semibold text-teal-600 transition hover:underline dark:text-teal-400">
              Manage all
            </Link>
          </div>
          {loading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : (data?.recent_students.length ?? 0) === 0 ? (
            <EmptyState
              compact
              icon={UserPlus}
              title="No students yet"
              description="Enroll your class using their Gmail addresses to get started."
              action={
                <Link to="/teacher/students" className="btn-primary px-4 py-2 text-xs">
                  <UserPlus size={14} /> Enroll students
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-soft/70">
              {data?.recent_students.map((student) => (
                <li key={student.id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-500/15 text-[11px] font-bold text-teal-700 dark:text-teal-300">
                    {student.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">{student.name}</p>
                    <p className="truncate text-[11px] text-muted">{student.email}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`chip ${student.status === 'active' ? 'chip-ok' : 'chip-warn'} py-0.5 text-[10px]`}>
                      {student.status === 'active' ? 'Active' : 'Invited'}
                    </span>
                    <p className="mt-0.5 text-[10px] text-muted">{relativeTime(student.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent tests */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-soft px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <ClipboardCheck size={15} className="text-violet-500" /> Recent tests
            </h2>
            <Link to="/teacher/tests" className="text-[11px] font-semibold text-teal-600 transition hover:underline dark:text-teal-400">
              All tests
            </Link>
          </div>
          {loading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : (data?.recent_tests.length ?? 0) === 0 ? (
            <EmptyState
              compact
              icon={ClipboardList}
              title="No tests yet"
              description="Create your first test with MCQ or true/false questions."
              action={
                <Link to="/teacher/tests" className="btn-primary px-4 py-2 text-xs">
                  <ClipboardList size={14} /> Create a test
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-soft/70">
              {data?.recent_tests.map((test) => {
                const status = testStatusMeta(test.status)
                return (
                  <li key={test.id} className="flex items-center gap-3 px-5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{test.title}</p>
                      <p className="truncate text-[11px] text-muted">
                        {test.subject_name || 'General'}
                        {test.question_count ? ` · ${test.question_count} Q` : ''}
                        {test.duration_minutes ? ` · ${test.duration_minutes} min` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className={`chip ${status.chip} py-0.5 text-[10px]`}>{status.label}</span>
                      <p className="mt-0.5 text-[10px] text-muted">{test.submission_count} submitted</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Recent attempts */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-soft px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Clock size={15} className="text-amber-500" /> Latest submissions
            </h2>
          </div>
          {loading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : (data?.recent_attempts.length ?? 0) === 0 ? (
            <EmptyState
              compact
              icon={ClipboardCheck}
              title="No submissions yet"
              description="Once students take your published tests, their scores appear here."
            />
          ) : (
            <ul className="divide-y divide-soft/70">
              {data?.recent_attempts.map((attempt) => {
                const percent = attempt.max_score > 0 ? Math.round((attempt.score / attempt.max_score) * 100) : 0
                return (
                  <li key={attempt.id} className="flex items-center gap-3 px-5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{attempt.student_name}</p>
                      <p className="truncate text-[11px] text-muted">{attempt.test_title}</p>
                      <p className="text-[10px] text-muted">{formatDayTime(attempt.submitted_at)}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`text-sm font-extrabold ${percent >= 80 ? 'text-ok' : percent >= 50 ? 'text-warn' : 'text-bad'}`}>
                        {percent}%
                      </p>
                      <p className="text-[10px] text-muted">
                        {attempt.score} / {attempt.max_score}
                        {attempt.tab_switches > 0 ? ` · ${attempt.tab_switches} tab switch${attempt.tab_switches === 1 ? '' : 'es'}` : ''}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {[
          { to: '/teacher/students', picto: 'teacherStudents' as const, title: 'Enroll students', text: 'Paste Gmail addresses and invite a whole class in one step.' },
          { to: '/teacher/subjects', picto: 'teacherSubjects' as const, title: 'Organise subjects', text: 'Colour-code the subjects you teach and attach them to students.' },
          { to: '/teacher/security', picto: 'teacherSecurity' as const, title: 'Account security', text: 'Change your password, review sign-ins and end all sessions.' },
        ].map((item) => (
          <Link key={item.to} to={item.to} className="card card-hover flex items-start gap-3 p-4">
            <PictoIcon name={item.picto} size={40} className="transition-transform duration-200 group-hover:scale-105" />
            <span className="min-w-0">
              <span className="block text-[13px] font-bold text-ink">{item.title}</span>
              <span className="mt-0.5 block text-[11.5px] leading-5 text-muted">{item.text}</span>
            </span>
            <ArrowRight size={14} className="ml-auto mt-1 shrink-0 text-muted/60" />
          </Link>
        ))}
      </div>
    </div>
  )
}
