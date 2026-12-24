import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import {
  getAdminTeacherToken,
  getTeacherProfile,
  getTeacherToken,
  setTeacherProfile,
  setTeacherToken,
  teacherApi,
} from '../lib/teacherApi'
import type { TeacherAuthResponse, TeacherProfile } from '../lib/types'

interface TeacherAuthContextValue {
  teacher: TeacherProfile | null
  loading: boolean
  login: (email: string, password: string) => Promise<TeacherProfile>
  setup: (payload: { name: string; email: string; password: string; school: string }) => Promise<TeacherProfile>
  register: (payload: { name: string; email: string; password: string; school: string }) => Promise<TeacherProfile>
  logout: () => void
  refresh: () => Promise<TeacherProfile | null>
  updateTeacher: (profile: TeacherProfile | null) => void
}

const TeacherAuthContext = createContext<TeacherAuthContextValue | null>(null)

export function TeacherAuthProvider({ children }: { children: ReactNode }) {
  const inTeacherLogin = useLocation().pathname === '/teacher/login'
  const [teacher, setTeacher] = useState<TeacherProfile | null>(() => (getTeacherToken() ? getTeacherProfile() : null))
  const [loading, setLoading] = useState(() => Boolean(getTeacherToken()))

  const updateTeacher = useCallback((profile: TeacherProfile | null) => {
    setTeacher(profile)
    setTeacherProfile(profile)
  }, [])

  const refresh = useCallback(async () => {
    if (!getTeacherToken() && !getAdminTeacherToken()) {
      updateTeacher(null)
      return null
    }
    try {
      const profile = await teacherApi<TeacherProfile>('/me')
      updateTeacher(profile)
      return profile
    } catch {
      if (getTeacherToken()) setTeacherToken(null)
      updateTeacher(null)
      return null
    }
  }, [updateTeacher])

  useEffect(() => {
    let cancelled = false
    const teacherToken = getTeacherToken()
    const adminToken = getAdminTeacherToken()
    // Admins get a teacher workspace through their admin session; protected teacher pages hydrate on demand.
    if (!teacherToken && !(adminToken && inTeacherLogin)) {
      setLoading(false)
      if (!teacherToken && !adminToken) updateTeacher(null)
      return
    }
    setLoading(true)
    teacherApi<TeacherProfile>('/me')
      .then((profile) => {
        if (!cancelled) updateTeacher(profile)
      })
      .catch(() => {
        if (!cancelled) {
          if (teacherToken) setTeacherToken(null)
          updateTeacher(null)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [inTeacherLogin, updateTeacher])

  useEffect(() => {
    const onTeacherUnauthorized = () => {
      setTeacherToken(null)
      updateTeacher(null)
    }
    const onAdminUnauthorized = () => {
      if (!getTeacherToken()) updateTeacher(null)
    }
    window.addEventListener('echocare:teacher-unauthorized', onTeacherUnauthorized)
    window.addEventListener('echocare:admin-unauthorized', onAdminUnauthorized)
    return () => {
      window.removeEventListener('echocare:teacher-unauthorized', onTeacherUnauthorized)
      window.removeEventListener('echocare:admin-unauthorized', onAdminUnauthorized)
    }
  }, [updateTeacher])

  const finishAuth = useCallback(
    (result: TeacherAuthResponse) => {
      setTeacherToken(result.token)
      updateTeacher(result.teacher)
      return result.teacher
    },
    [updateTeacher],
  )

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await teacherApi<TeacherAuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      })
      return finishAuth(result)
    },
    [finishAuth],
  )

  const setup = useCallback(
    async (payload: { name: string; email: string; password: string; school: string }) => {
      const result = await teacherApi<TeacherAuthResponse>('/auth/setup', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      return finishAuth(result)
    },
    [finishAuth],
  )

  const register = useCallback(
    async (payload: { name: string; email: string; password: string; school: string }) => {
      const result = await teacherApi<TeacherAuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      return finishAuth(result)
    },
    [finishAuth],
  )

  const logout = useCallback(() => {
    setTeacherToken(null)
    updateTeacher(null)
  }, [updateTeacher])

  const value = useMemo(
    () => ({ teacher, loading, login, setup, register, logout, refresh, updateTeacher }),
    [teacher, loading, login, setup, register, logout, refresh, updateTeacher],
  )

  return <TeacherAuthContext.Provider value={value}>{children}</TeacherAuthContext.Provider>
}

export function useTeacherAuth(): TeacherAuthContextValue {
  const context = useContext(TeacherAuthContext)
  if (!context) throw new Error('useTeacherAuth must be used inside TeacherAuthProvider')
  return context
}
