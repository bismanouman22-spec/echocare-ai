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
export class LiveTranscriber {
  private recognition: SpeechRecognitionLike | null = null
  private running = false
  private restartTimer: number | null = null
  private holdingMic = false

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

    recognition.onresult = (event: any) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        const transcript = String(result[0]?.transcript ?? '').trim()
        if (!transcript) continue
        if (result.isFinal) this.callbacks.onFinal(transcript)
        else interim += `${transcript} `
      }
      this.callbacks.onInterim(interim.trim())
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