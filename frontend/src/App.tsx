import { Suspense, lazy, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { CursorFx } from './components/CursorFx'
import { Layout } from './components/Layout'
import { Logo } from './components/Logo'
import { TapRipple } from './components/TapRipple'
import VoiceAssistant from './components/VoiceAssistant'
import { AssistantProvider } from './context/AssistantContext'
import { useAuth } from './context/AuthContext'
import { useTeacherAuth } from './context/TeacherAuthContext'
import { getAdminToken } from './lib/adminApi'
import { getAdminTeacherToken } from './lib/teacherApi'
import { TeacherShell } from './components/teacher/TeacherShell'

const PublicLayout = lazy(() => import('./components/PublicLayout').then((m) => ({ default: m.PublicLayout })))
const About = lazy(() => import('./pages/About'))
const AdminLogin = lazy(() => import('./pages/AdminLogin'))
const AdminPanel = lazy(() => import('./pages/AdminPanel'))
const Assistant = lazy(() => import('./pages/Assistant'))
const ClassTests = lazy(() => import('./pages/ClassTests'))
const Contact = lazy(() => import('./pages/Contact').then((m) => ({ default: m.Contact })))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Diary = lazy(() => import('./pages/Diary'))
const Languages = lazy(() => import('./pages/Languages'))
const Library = lazy(() => import('./pages/Library'))
const LiveClassroom = lazy(() => import('./pages/LiveClassroom'))
const Login = lazy(() => import('./pages/Login'))
const NotFound = lazy(() => import('./pages/NotFound'))
const Notes = lazy(() => import('./pages/Notes'))
const Planner = lazy(() => import('./pages/Planner'))
const Privacy = lazy(() => import('./pages/Privacy').then((m) => ({ default: m.Privacy })))
const SearchPage = lazy(() => import('./pages/SearchPage'))
const Settings = lazy(() => import('./pages/Settings'))
const StudentTracker = lazy(() => import('./pages/StudentTracker'))
const Terms = lazy(() => import('./pages/Terms').then((m) => ({ default: m.Terms })))
const TeacherLiveClass = lazy(() => import('./pages/teacher/TeacherLiveClass'))
const TeacherLogin = lazy(() => import('./pages/teacher/TeacherLogin'))
const TeacherOverview = lazy(() => import('./pages/teacher/TeacherOverview'))
const TeacherSecurity = lazy(() => import('./pages/teacher/TeacherSecurity'))
const TeacherStudents = lazy(() => import('./pages/teacher/TeacherStudents'))
const TeacherSubjects = lazy(() => import('./pages/teacher/TeacherSubjects'))
const TeacherTests = lazy(() => import('./pages/teacher/TeacherTests'))
const Tools = lazy(() => import('./pages/Tools'))
const Translate = lazy(() => import('./pages/Translate').then((m) => ({ default: m.Translate })))
const Welcome = lazy(() => import('./pages/Welcome'))

const PUBLIC_PATHS = ['/about', '/privacy', '/terms', '/contact']

function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'EchoCare AI — Understand Every Lecture',
  '/login': 'Sign In — EchoCare AI',
  '/about': 'About Us — EchoCare AI',
  '/contact': 'Contact Us — EchoCare AI',
  '/privacy': 'Privacy Policy — EchoCare AI',
  '/terms': 'Terms & Conditions — EchoCare AI',
  '/live': 'Live Classroom — EchoCare AI',
  '/library': 'Lecture Library — EchoCare AI',
  '/notes': 'AI Notes — EchoCare AI',
  '/assistant': 'Echo AI Assistant — EchoCare AI',
  '/tools': 'Study Tools — EchoCare AI',
  '/translate': 'Translate — EchoCare AI',
  '/tests': 'Class Tests — EchoCare AI',
  '/planner': 'Study Planner — EchoCare AI',
  '/tracker': 'Student Tracker — EchoCare AI',
  '/diary': 'Study Diary — EchoCare AI',
  '/search': 'Search & Bookmarks — EchoCare AI',
  '/languages': 'Languages — EchoCare AI',
  '/settings': 'Settings — EchoCare AI',
  '/teacher/login': 'Teacher Sign In — EchoCare AI',
  '/admin/login': 'Admin Console — EchoCare AI',
}

function RouteTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    const title =
      ROUTE_TITLES[pathname] ??
      (pathname.startsWith('/teacher') ? 'Teacher Panel — EchoCare AI' : pathname.startsWith('/admin') ? 'Admin Console — EchoCare AI' : 'EchoCare AI — Understand Every Lecture')
    document.title = title
  }, [pathname])
  return null
}

function Splash() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-5 overflow-hidden bg-app">
      <div className="aurora" aria-hidden="true">
        <span />
      </div>
      <div className="relative flex flex-col items-center gap-4">
        <div className="animate-pop-in">
          <Logo size={56} />
        </div>
        <div className="flex items-center gap-1.5 text-primary">
          {[10, 18, 26, 14, 22, 12].map((height, index) => (
            <span key={index} className="soundbar" style={{ height, animationDelay: `${index * 0.09}s` }} />
          ))}
        </div>
        <p className="text-sm font-medium text-muted">Loading EchoCare AI…</p>
      </div>
    </div>
  )
}

function LegacyHistoryRedirect() {
  const location = useLocation()
  return <Navigate to={{ pathname: '/library', search: location.search }} replace />
}

function Protected() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Splash />
  if (!user) {
    // Legal and contact pages are readable before signing in, inside the public site shell.
    if (PUBLIC_PATHS.includes(location.pathname)) return <PublicLayout />
    // Visitors who land on the home page see the intro site instead of being sent straight to login.
    if (location.pathname === '/') return <Welcome />
    const target = `${location.pathname}${location.search}${location.hash}`
    return <Navigate to={`/login?next=${encodeURIComponent(target)}`} replace />
  }
  // Signed-in home shows the full landing-style dashboard without the app sidebar shell.
  if (location.pathname === '/') return <Dashboard />
  return <Layout />
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const [searchParams] = useSearchParams()
  if (loading) return <Splash />
  if (user && !searchParams.get('invite')) return <Navigate to={safeNext(searchParams.get('next'))} replace />
  return <>{children}</>
}

function AdminProtected() {
  if (!getAdminToken()) return <Navigate to="/admin/login" replace />
  return <AdminPanel />
}

function AdminGuestOnly() {
  if (getAdminToken()) return <Navigate to="/admin" replace />
  return <AdminLogin />
}

function AdminTeacherGate() {
  const { teacher, refresh } = useTeacherAuth()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (teacher) return
    let cancelled = false
    refresh().finally(() => {
      if (!cancelled) setFailed(true)
    })
    return () => {
      cancelled = true
    }
  }, [teacher, refresh])

  if (teacher) return <TeacherShell />
  if (failed) return <Navigate to={getAdminTeacherToken() ? '/admin' : '/teacher/login'} replace />
  return <Splash />
}

function TeacherProtected() {
  const { teacher, loading } = useTeacherAuth()
  if (loading) return <Splash />
  if (teacher) return <TeacherShell />
  // Super admins keep their Admin Console session and get a teacher workspace on demand.
  if (getAdminTeacherToken()) return <AdminTeacherGate />
  // Teacher auth is separate from student auth, so a student session must never hide the teacher login.
  return <Navigate to="/teacher/login" replace />
}

function TeacherGuestOnly() {
  const { teacher, loading } = useTeacherAuth()
  if (loading) return <Splash />
  if (teacher) return <Navigate to={teacher.must_change_password ? '/teacher/security' : '/teacher'} replace />
  return <TeacherLogin />
}

export default function App() {
  return (
    <AssistantProvider>
      <Suspense fallback={<Splash />}>
        <Routes>
        <Route
          path="/login"
          element={
            <PublicOnly>
              <Login />
            </PublicOnly>
          }
        />
        <Route path="/admin/login" element={<AdminGuestOnly />} />
        <Route path="/admin" element={<AdminProtected />} />
        <Route path="/teacher/login" element={<TeacherGuestOnly />} />
        <Route path="/teacher" element={<TeacherProtected />}>
          <Route index element={<TeacherOverview />} />
          <Route path="live" element={<TeacherLiveClass />} />
          <Route path="students" element={<TeacherStudents />} />
          <Route path="subjects" element={<TeacherSubjects />} />
          <Route path="tests" element={<TeacherTests />} />
          <Route path="security" element={<TeacherSecurity />} />
        </Route>
        <Route element={<Protected />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/live" element={<LiveClassroom />} />
          <Route path="/tests" element={<ClassTests />} />
          <Route path="/translate" element={<Translate />} />
          <Route path="/library" element={<Library />} />
          <Route path="/history" element={<LegacyHistoryRedirect />} />
          <Route path="/notes" element={<Notes />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/tools" element={<Tools />} />
          <Route path="/planner" element={<Planner />} />
          <Route path="/tracker" element={<StudentTracker />} />
          <Route path="/diary" element={<Diary />} />
          <Route path="/mood" element={<Navigate to="/tracker" replace />} />
          <Route path="/journal" element={<Navigate to="/tracker" replace />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/languages" element={<Languages />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        </Routes>
      </Suspense>
      <VoiceAssistant />
      <TapRipple />
      <CursorFx />
      <RouteTitle />
    </AssistantProvider>
  )
}
