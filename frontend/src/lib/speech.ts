export interface TranscriberCallbacks {
  onInterim: (text: string) => void
  onFinal: (text: string) => void
  onError: (code: string, message: string) => void
  onListeningChange?: (listening: boolean) => void
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed':
    'Speech recognition was blocked. Allow the microphone in the address bar. If you are inside an in-app browser, open the app in Microsoft Edge or Google Chrome.',
  'service-not-allowed': 'Speech recognition is blocked by the browser. Open the app in Microsoft Edge or Google Chrome.',
  'audio-capture': 'No microphone was found. Connect a microphone and try again.',
  network: 'Speech recognition lost its network connection. Check your internet and try again.',
  'no-speech': 'No speech detected — keep speaking near the microphone.',
  'language-not-supported': 'This language is not supported by your browser speech engine.',
}

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: any) => void) | null
  onerror: ((event: any) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
  onspeechstart?: (() => void) | null
  onspeechend?: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

function recognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null
  const w = window as any
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

export const speechSupported = (): boolean => recognitionCtor() !== null

let activeLiveTranscribers = 0

export function liveMicBusy(): boolean {
  return activeLiveTranscribers > 0
}

function emitLiveMicBusy(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('echocare:live-mic', { detail: { busy: liveMicBusy() } }))
}

/**
 * Electron-based shells (the IDE's in-app browser) expose SpeechRecognition but
 * cannot reach a speech backend, so recognition fails with "not-allowed".
 */
export const isEmbeddedBrowser = (): boolean => {
  if (typeof navigator === 'undefined') return false
  return /Electron/i.test(navigator.userAgent)
}

/**
 * Continuous browser speech recognition (Chrome/Edge use Google's streaming engine).
 * Restarts itself when Chrome ends the session after a pause, so transcription
 * continues until stop() is called.
 */
function normalizeTranscript(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export class LiveTranscriber {
  private recognition: SpeechRecognitionLike | null = null
  private running = false
  private restartTimer: number | null = null
  private holdingMic = false
  private earlyFinalTimer: number | null = null
  private latestInterim = ''
  private suppressFinal = false
  private recentFinals: { text: string; at: number }[] = []

  constructor(
    private lang: string,
    private callbacks: TranscriberCallbacks,
  ) {}

  private holdMic(next: boolean): void {
    if (this.holdingMic === next) return
    this.holdingMic = next
    activeLiveTranscribers = Math.max(0, activeLiveTranscribers + (next ? 1 : -1))
    emitLiveMicBusy()
  }

  start(): void {
    const Ctor = recognitionCtor()
    if (!Ctor) {
      this.callbacks.onError('unsupported', 'Live speech recognition needs Google Chrome or Microsoft Edge.')
      return
    }

    const recognition = new Ctor()
    recognition.lang = this.lang
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    recognition.onspeechstart = () => {
      this.suppressFinal = false
      this.clearEarlyFinal()
    }

    recognition.onspeechend = () => {
      if (!this.running) return
      this.clearEarlyFinal()
      // Chrome finalizes speech only after a noticeable pause. If the interim text
      // is already a full phrase, submit it right away and let the final result be
      // swallowed, so translation and voice start sooner.
      this.earlyFinalTimer = window.setTimeout(() => {
        this.earlyFinalTimer = null
        if (!this.running || this.suppressFinal) return
        const text = this.latestInterim.trim()
        if (!text) return
        const words = text.split(/\s+/).filter(Boolean)
        if (words.length < 2 && text.length < 6) return
        this.suppressFinal = true
        this.latestInterim = ''
        this.callbacks.onInterim('')
        this.emitFinal(text)
      }, 160)
    }

    recognition.onresult = (event: any) => {
      let interim = ''
      let sawFinal = false
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        const transcript = String(result[0]?.transcript ?? '').trim()
        if (!transcript) continue
        if (result.isFinal) {
          sawFinal = true
          if (this.suppressFinal) {
            this.suppressFinal = false
          } else {
            this.emitFinal(transcript)
          }
        } else {
          interim += `${transcript} `
        }
      }
      if (sawFinal) this.clearEarlyFinal()
      this.latestInterim = interim.trim()
      this.callbacks.onInterim(this.latestInterim)
    }

    recognition.onerror = (event: any) => {
      const code = String(event.error ?? 'unknown')
      if (code === 'no-speech' || code === 'aborted') return
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
        this.running = false
        this.holdMic(false)
      }
      this.callbacks.onError(code, ERROR_MESSAGES[code] ?? `Speech recognition error: ${code}`)
    }

    recognition.onend = () => {
      this.clearEarlyFinal()
      if (!this.running) {
        this.holdMic(false)
        this.callbacks.onListeningChange?.(false)
        return
      }
      // Chrome ends recognition after silence — restart to keep the lecture live.
      this.restartTimer = window.setTimeout(() => {
        if (!this.running) return
        try {
          recognition.start()
        } catch {
          this.running = false
          this.holdMic(false)
          this.callbacks.onListeningChange?.(false)
        }
      }, 250)
    }

    recognition.onstart = () => this.callbacks.onListeningChange?.(true)

    this.recognition = recognition
    this.running = true
    this.holdMic(true)
    try {
      recognition.start()
    } catch {
      this.callbacks.onError('unsupported', 'Could not start microphone recognition. Close other tabs using the microphone and retry.')
      this.running = false
      this.holdMic(false)
    }
  }

  private clearEarlyFinal(): void {
    if (this.earlyFinalTimer !== null) {
      window.clearTimeout(this.earlyFinalTimer)
      this.earlyFinalTimer = null
    }
  }

  private emitFinal(text: string): void {
    const normalized = normalizeTranscript(text)
    if (!normalized) return
    const now = Date.now()
    this.recentFinals = this.recentFinals.filter((item) => now - item.at < 5000)
    if (this.recentFinals.some((item) => item.text === normalized)) return
    this.recentFinals.push({ text: normalized, at: now })
    this.callbacks.onFinal(text)
  }

  setLanguage(lang: string): void {
    this.lang = lang
    if (this.recognition && this.running) {
      this.recognition.stop()
      this.restartTimer = window.setTimeout(() => {
        if (this.running && this.recognition) {
          try {
            this.recognition.start()
          } catch {
            /* guard */
          }
        }
      }, 300)
    }
  }

  stop(): void {
    this.running = false
    this.holdMic(false)
    this.clearEarlyFinal()
    this.latestInterim = ''
    this.suppressFinal = false
    if (this.restartTimer) window.clearTimeout(this.restartTimer)
    try {
      this.recognition?.abort()
    } catch {
      /* guard */
    }
    this.recognition = null
    this.callbacks.onListeningChange?.(false)
  }
}

export async function requestMicrophone(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is not available in this browser.')
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((track) => track.stop())
  } catch (error: any) {
    if (error?.name === 'NotAllowedError') {
      throw new Error('Microphone permission was denied. Allow microphone access in the browser address bar, then try again.')
    }
    if (error?.name === 'NotFoundError') {
      throw new Error('No microphone was found. Connect a microphone and try again.')
    }
    throw new Error('Could not access the microphone. Check your device settings.')
  }
}