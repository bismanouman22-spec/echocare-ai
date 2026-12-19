import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Logo } from './components/Logo'
import { useAuth } from './context/AuthContext'
import About from './pages/About'
import Dashboard from './pages/Dashboard'
import History from './pages/History'
import Languages from './pages/Languages'
import LiveClassroom from './pages/LiveClassroom'
import Login from './pages/Login'
import Notes from './pages/Notes'
import Settings from './pages/Settings'

function Splash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-lavender">
      <Logo size={52} />
      <p className="text-sm font-medium text-muted">Loading EchoCare AI…</p>
    </div>
  )
}

function Protected() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace />
  return <Layout />
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (user) return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnly>
            <Login />
          </PublicOnly>
        }
      />
      <Route element={<Protected />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/live" element={<LiveClassroom />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/history" element={<History />} />
        <Route path="/languages" element={<Languages />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/about" element={<About />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}