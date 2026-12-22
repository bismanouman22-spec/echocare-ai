import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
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
  logout: () => void
  refresh: () => Promise<TeacherProfile | null>
  updateTeacher: (profile: TeacherProfile | null) => void
}

const TeacherAuthContext = createContext<TeacherAuthContextValue | null>(null)

export function TeacherAuthProvider({ children }: { children: ReactNode }) {
  const [teacher, setTeacher] = useState<TeacherProfile | null>(() => getTeacherProfile())
  const [loading, setLoading] = useState(() => Boolean(getTeacherToken()))

  const updateTeacher = useCallback((profile: TeacherProfile | null) => {
    setTeacher(profile)
    setTeacherProfile(profile)
  }, [])

  const refresh = useCallback(async () => {
    if (!getTeacherToken()) {
      updateTeacher(null)
      return null
    }
    try {
      const profile = await teacherApi<TeacherProfile>('/me')
      updateTeacher(profile)
      return profile
    } catch {
      setTeacherToken(null)
      updateTeacher(null)
      return null
    }
  }, [updateTeacher])

  useEffect(() => {
    let cancelled = false
    if (!getTeacherToken()) {
      setLoading(false)
      return
    }
    teacherApi<TeacherProfile>('/me')
      .then((profile) => {
        if (!cancelled) updateTeacher(profile)
      })
      .catch(() => {
        if (!cancelled) {
          setTeacherToken(null)
          updateTeacher(null)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [updateTeacher])

  useEffect(() => {
    const onUnauthorized = () => {
      setTeacherToken(null)
      updateTeacher(null)
    }
    window.addEventListener('echocare:teacher-unauthorized', onUnauthorized)
    return () => window.removeEventListener('echocare:teacher-unauthorized', onUnauthorized)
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

  const logout = useCallback(() => {
    setTeacherToken(null)
    updateTeacher(null)
  }, [updateTeacher])

  const value = useMemo(
    () => ({ teacher, loading, login, setup, logout, refresh, updateTeacher }),
    [teacher, loading, login, setup, logout, refresh, updateTeacher],
  )

  return <TeacherAuthContext.Provider value={value}>{children}</TeacherAuthContext.Provider>
}

export function useTeacherAuth(): TeacherAuthContextValue {
  const context = useContext(TeacherAuthContext)
  if (!context) throw new Error('useTeacherAuth must be used inside TeacherAuthProvider')
  return context
}
