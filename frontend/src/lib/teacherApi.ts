import { API_BASE, ApiError } from './api'
import { getAdminProfile, getAdminToken, setAdminProfile, setAdminToken } from './adminApi'
import type { TeacherProfile } from './types'

const TEACHER_TOKEN_KEY = 'echocare.teacher_token'
const TEACHER_PROFILE_KEY = 'echocare.teacher_profile'

export function getTeacherToken(): string | null {
  try {
    return localStorage.getItem(TEACHER_TOKEN_KEY)
  } catch {
    return null
  }
}

export function setTeacherToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TEACHER_TOKEN_KEY, token)
    else localStorage.removeItem(TEACHER_TOKEN_KEY)
  } catch {
    /* storage unavailable */
  }
}

export function getTeacherProfile(): TeacherProfile | null {
  try {
    const raw = localStorage.getItem(TEACHER_PROFILE_KEY)
    return raw ? (JSON.parse(raw) as TeacherProfile) : null
  } catch {
    return null
  }
}

export function setTeacherProfile(profile: TeacherProfile | null): void {
  try {
    if (profile) localStorage.setItem(TEACHER_PROFILE_KEY, JSON.stringify(profile))
    else localStorage.removeItem(TEACHER_PROFILE_KEY)
  } catch {
    /* storage unavailable */
  }
}

function handleTeacherUnauthorized(path: string) {
  if (path.startsWith('/auth/')) return
  window.dispatchEvent(new Event('echocare:teacher-unauthorized'))
}

function handleAdminSessionExpired() {
  setAdminToken(null)
  setAdminProfile(null)
  window.dispatchEvent(new Event('echocare:admin-unauthorized'))
}

/** Admins signed in to the Admin Console can use the Teacher Panel without a separate teacher login. */
export function getAdminTeacherToken(): string | null {
  const token = getAdminToken()
  const profile = getAdminProfile()
  return token && profile ? token : null
}

export function getTeacherRequestToken(): string | null {
  return getTeacherToken() || getAdminTeacherToken()
}

export function isAdminTeacherSession(): boolean {
  return !getTeacherToken() && Boolean(getAdminTeacherToken())
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.json()
    if (typeof data.detail === 'string') return data.detail
    if (data.detail) return JSON.stringify(data.detail)
  } catch {
    /* non-JSON error */
  }
  return fallback
}

export async function teacherApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getTeacherRequestToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const viaAdmin = !getTeacherToken() && Boolean(token)

  let response: Response
  try {
    response = await fetch(`${API_BASE}/api/teacher${path}`, { ...options, headers })
  } catch {
    throw new ApiError('Cannot reach the EchoCare server. Is the backend running?', 0)
  }

  if (!response.ok) {
    const message = await readError(response, `Request failed (${response.status})`)
    if (response.status === 401 && !path.startsWith('/auth/')) {
      if (viaAdmin) handleAdminSessionExpired()
      else handleTeacherUnauthorized(path)
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export async function teacherFetchBlob(path: string): Promise<Blob> {
  const headers = new Headers()
  const token = getTeacherRequestToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const viaAdmin = !getTeacherToken() && Boolean(token)
  let response: Response
  try {
    response = await fetch(`${API_BASE}/api${path}`, { headers })
  } catch {
    throw new ApiError('Cannot reach the EchoCare server. Is the backend running?', 0)
  }
  if (!response.ok) {
    const message = await readError(response, `Request failed (${response.status})`)
    if (response.status === 401) {
      if (viaAdmin) handleAdminSessionExpired()
      else handleTeacherUnauthorized('/classroom/deck')
    }
    throw new ApiError(message, response.status)
  }
  return response.blob()
}

export function inviteLinkFor(code: string): string {
  return `${window.location.origin}/login?invite=${encodeURIComponent(code)}`
}

export function inviteMessage(teacherName: string, student: { name: string; class_name?: string; invite_code: string | null }): string {
  const classLine = student.class_name ? ` for ${student.class_name}` : ''
  return (
    `Hi ${student.name},\n\n` +
    `${teacherName} has enrolled you in their class${classLine} on EchoCare AI.\n\n` +
    `Accept your enrollment and set your password here:\n${inviteLinkFor(student.invite_code || '')}\n\n` +
    `Your enrollment code: ${student.invite_code}\n\n` +
    'With EchoCare AI you can join live classes, follow your teacher\'s slides, take class tests and study with AI notes.\n'
  )
}

export function gmailComposeUrl(
  teacherName: string,
  student: { name: string; email: string; class_name?: string; invite_code: string | null },
): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: student.email,
    su: `Join ${teacherName}'s class on EchoCare AI`,
    body: inviteMessage(teacherName, student),
  })
  return `https://mail.google.com/mail/?${params.toString()}`
}
