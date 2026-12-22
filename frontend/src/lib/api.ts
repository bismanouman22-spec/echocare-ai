const TOKEN_KEY = 'echocare.token'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage unavailable */
  }
}

export const API_BASE = import.meta.env.VITE_API_URL ?? ''

function handleUnauthorized(path: string, status: number) {
  if (status === 401 && !path.startsWith('/auth')) {
    window.dispatchEvent(new Event('echocare:unauthorized'))
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${API_BASE}/api${path}`, { ...options, headers })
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
    handleUnauthorized(path, response.status)
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress: (percent: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}/api${path}`)
    const token = getToken()
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)))
    }
    xhr.onload = () => {
      let data: any = null
      try {
        data = JSON.parse(xhr.responseText)
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100)
        resolve(data as T)
      } else {
        const message = typeof data?.detail === 'string' ? data.detail : `Upload failed (${xhr.status})`
        handleUnauthorized(path, xhr.status)
        reject(new ApiError(message, xhr.status))
      }
    }
    xhr.onerror = () => reject(new ApiError('Cannot reach the EchoCare server. Is the backend running?', 0))
    xhr.onabort = () => reject(new ApiError('Upload was cancelled.', 0))
    xhr.send(formData)
  })
}

export async function fetchBlob(path: string): Promise<Blob> {
  const headers = new Headers()
  const token = getToken()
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
    handleUnauthorized(path, response.status)
    throw new ApiError(message, response.status)
  }
  return response.blob()
}

export function wsUrl(token: string): string {
  const configured = import.meta.env.VITE_WS_URL
  if (configured) return `${configured}/ws/live?token=${encodeURIComponent(token)}`
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/live?token=${encodeURIComponent(token)}`
}

export function classroomWsUrl(token: string): string {
  const configured = import.meta.env.VITE_WS_URL
  if (configured) return `${configured}/ws/classroom?token=${encodeURIComponent(token)}`
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/classroom?token=${encodeURIComponent(token)}`
}
