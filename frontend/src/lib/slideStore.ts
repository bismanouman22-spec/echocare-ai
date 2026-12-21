import type { SlideDeckKind } from './slides'

const DB_NAME = 'echocare-slides'
const DB_VERSION = 1
const STORE = 'decks'
const MAX_SAVED_DECKS = 6
const LAST_DECK_KEY = 'echocare.slides.last'
const POSITION_PREFIX = 'echocare.slides.pos.'

export interface StoredDeckMeta {
  id: string
  name: string
  kind: SlideDeckKind
  size: number
  createdAt: number
}

export interface StoredDeckRecord extends StoredDeckMeta {
  file: Blob
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open slide storage.'))
    request.onblocked = () => reject(new Error('Slide storage is blocked by another tab.'))
  })
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Slide storage request failed.'))
  })
}

export async function listStoredDecks(): Promise<StoredDeckMeta[]> {
  try {
    const db = await openDb()
    try {
      const tx = db.transaction(STORE, 'readonly')
      const records = await requestResult(tx.objectStore(STORE).getAll() as IDBRequest<StoredDeckRecord[]>)
      return records
        .map(({ id, name, kind, size, createdAt }) => ({ id, name, kind, size, createdAt }))
        .sort((a, b) => b.createdAt - a.createdAt)
    } finally {
      db.close()
    }
  } catch {
    return []
  }
}

export async function getStoredDeck(id: string): Promise<StoredDeckRecord | null> {
  try {
    const db = await openDb()
    try {
      const tx = db.transaction(STORE, 'readonly')
      const record = await requestResult(tx.objectStore(STORE).get(id) as IDBRequest<StoredDeckRecord | undefined>)
      if (!record || !(record.file instanceof Blob)) return null
      return record
    } finally {
      db.close()
    }
  } catch {
    return null
  }
}

export async function saveStoredDeck(record: StoredDeckRecord): Promise<boolean> {
  try {
    const db = await openDb()
    let staleIds: string[] = []
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        const store = tx.objectStore(STORE)
        store.put(record)
        // Keep only the most recent decks so browser storage stays small.
        const allRequest = store.getAll() as IDBRequest<StoredDeckRecord[]>
        allRequest.onsuccess = () => {
          const sorted = [...allRequest.result].sort((a, b) => b.createdAt - a.createdAt)
          staleIds = sorted.slice(MAX_SAVED_DECKS).map((stale) => stale.id)
          for (const id of staleIds) store.delete(id)
        }
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('Could not save slides.'))
        tx.onabort = () => reject(tx.error ?? new Error('Could not save slides.'))
      })
    } finally {
      db.close()
    }
    for (const id of staleIds) {
      if (getRememberedDeckId() === id) rememberLastDeck(null)
      try {
        localStorage.removeItem(`${POSITION_PREFIX}${id}`)
      } catch {
        /* storage unavailable */
      }
    }
    return true
  } catch {
    return false
  }
}

export async function deleteStoredDeck(id: string): Promise<void> {
  try {
    const db = await openDb()
    try {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(id)
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
        tx.onabort = () => resolve()
      })
    } finally {
      db.close()
    }
  } catch {
    /* storage unavailable */
  }
  if (getRememberedDeckId() === id) rememberLastDeck(null)
  try {
    localStorage.removeItem(`${POSITION_PREFIX}${id}`)
  } catch {
    /* storage unavailable */
  }
}

export function getRememberedDeckId(): string | null {
  try {
    return localStorage.getItem(LAST_DECK_KEY)
  } catch {
    return null
  }
}

export function rememberLastDeck(id: string | null): void {
  try {
    if (id) localStorage.setItem(LAST_DECK_KEY, id)
    else localStorage.removeItem(LAST_DECK_KEY)
  } catch {
    /* storage unavailable */
  }
}

export function getDeckPosition(id: string): number {
  try {
    const raw = localStorage.getItem(`${POSITION_PREFIX}${id}`)
    const value = raw ? Number(raw) : 0
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0
  } catch {
    return 0
  }
}

export function rememberDeckPosition(id: string, index: number): void {
  try {
    localStorage.setItem(`${POSITION_PREFIX}${id}`, String(Math.max(0, Math.floor(index))))
  } catch {
    /* storage unavailable */
  }
}
