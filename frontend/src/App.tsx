import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Logo } from './components/Logo'
import { PublicLayout } from './components/PublicLayout'
import { AssistantProvider } from './context/AssistantContext'
import { useAuth } from './context/AuthContext'
import { useTeacherAuth } from './context/TeacherAuthContext'
import { getAdminToken } from './lib/adminApi'
import { getAdminTeacherToken } from './lib/teacherApi'
import { TeacherShell } from './components/teacher/TeacherShell'
import About from './pages/About'
import AdminLogin from './pages/AdminLogin'
import AdminPanel from './pages/AdminPanel'
import Assistant from './pages/Assistant'
import ClassTests from './pages/ClassTests'
import { Contact } from './pages/Contact'
import Dashboard from './pages/Dashboard'
import Diary from './pages/Diary'
import Languages from './pages/Languages'
import Library from './pages/Library'
import LiveClassroom from './pages/LiveClassroom'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import Notes from './pages/Notes'
import Planner from './pages/Planner'
import { Privacy } from './pages/Privacy'
import SearchPage from './pages/SearchPage'
import Settings from './pages/Settings'
import StudentTracker from './pages/StudentTracker'
import { Terms } from './pages/Terms'
import TeacherLiveClass from './pages/teacher/TeacherLiveClass'
import TeacherLogin from './pages/teacher/TeacherLogin'
import TeacherOverview from './pages/teacher/TeacherOverview'
import TeacherSecurity from './pages/teacher/TeacherSecurity'
import TeacherStudents from './pages/teacher/TeacherStudents'
import TeacherSubjects from './pages/teacher/TeacherSubjects'
import TeacherTests from './pages/teacher/TeacherTests'
import Tools from './pages/Tools'
import { Translate } from './pages/Translate'
import Welcome from './pages/Welcome'

const PUBLIC_PATHS = ['/about', '/privacy', '/terms', '/contact']

function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/'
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
  if (!teacher) {
    // Super admins keep their Admin Console session and get a teacher workspace on demand.
    if (getAdminTeacherToken()) return <AdminTeacherGate />
    return <Navigate to="/teacher/login" replace />
  }
  return <TeacherShell />
}

export default function App() {
  return (
    <AssistantProvider>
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
        <Route path="/teacher/login" element={<TeacherLogin />} />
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
    </AssistantProvider>
  )
}
