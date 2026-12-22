import { API_BASE, ApiError } from './api'

const ADMIN_TOKEN_KEY = 'echocare.admin_token'
const ADMIN_PROFILE_KEY = 'echocare.admin_profile'

export interface AdminProfile {
  id?: number | null
  email: string
  name: string
  role: string
  is_primary?: boolean
}

export function getAdminToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY)
  } catch {
    return null
  }
}

export function setAdminToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token)
    else localStorage.removeItem(ADMIN_TOKEN_KEY)
  } catch {
    /* storage unavailable */
  }
}

export function getAdminProfile(): AdminProfile | null {
  try {
    const raw = localStorage.getItem(ADMIN_PROFILE_KEY)
    return raw ? (JSON.parse(raw) as AdminProfile) : null
  } catch {
    return null
  }
}

export function setAdminProfile(profile: AdminProfile | null): void {
  try {
    if (profile) localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(profile))
    else localStorage.removeItem(ADMIN_PROFILE_KEY)
  } catch {
    /* storage unavailable */
  }
}

export async function adminApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getAdminToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${API_BASE}/api/admin${path}`, { ...options, headers })
  } catch {
    throw new ApiError('Cannot reach the EchoCare server. Is the backend running?', 0)
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const data = await response.json()
      if (typeof data.detail === 'string') message = data.detail
      else if (data.detail) message = JSON.stringify(data.detail)
    } catch {
      /* non-JSON error */
    }
    if (response.status === 401 && path !== '/login') {
      setAdminToken(null)
      setAdminProfile(null)
      window.dispatchEvent(new Event('echocare:admin-unauthorized'))
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export async function adminFetchBlob(path: string): Promise<Blob> {
  const headers = new Headers()
  const token = getAdminToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let response: Response
  try {
    response = await fetch(`${API_BASE}/api${path}`, { headers })
  } catch {
    throw new ApiError('Cannot reach the EchoCare server. Is the backend running?', 0)
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const data = await response.json()
      if (typeof data.detail === 'string') message = data.detail
    } catch {
      /* non-JSON error */
    }
    if (response.status === 401) {
      setAdminToken(null)
      setAdminProfile(null)
      window.dispatchEvent(new Event('echocare:admin-unauthorized'))
    }
    throw new ApiError(message, response.status)
  }
  return response.blob()
}
