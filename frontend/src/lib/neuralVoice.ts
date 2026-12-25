import { API_BASE, getToken } from './api'
import { getTeacherRequestToken } from './teacherApi'
import { sameLanguage, type VoiceGender } from './translationVoice'

export interface NeuralClip {
  audio: string
  mime?: string
  provider?: string
  voice?: string
  lang?: string
}

export interface NeuralSpeakOptions {
  rate?: number
  interrupt?: boolean
  fallback?: () => void
}

interface QueuedClip {
  audio: string
  rate: number
  generation: number
  fallback?: () => void
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function audioPlaybackSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext) &&
    typeof window.atob === 'function'
  )
}

function decodeBase64(base64: string): Uint8Array {
  const binary = window.atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export async function requestSpeech(
  text: string,
  lang: string,
  voiceGender: VoiceGender = 'female',
): Promise<NeuralClip> {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  const token = getToken() || getTeacherRequestToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${API_BASE}/api/tts`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text, lang, voice_gender: voiceGender }),
  })
  if (!response.ok) {
    let message = `Speech request failed (${response.status})`
    try {
      const data = await response.json()
      if (typeof data?.detail === 'string') message = data.detail
    } catch {
      /* non-JSON error */
    }
    throw new Error(message)
  }
  const clip = (await response.json()) as NeuralClip
  if (!clip?.audio) throw new Error('Speech response contained no audio')
  if (clip.lang && lang && !sameLanguage(clip.lang, lang)) {
    throw new Error('Speech response was in a different language')
  }
  return clip
}

/**
 * Plays server-generated neural speech (MP3/WAV) with the Web Audio API.
 * Browsers can play any language this way without needing an installed OS voice.
 */
export class NeuralSpeaker {
  private ctx: AudioContext | null = null
  private generation = 0
  private queue: QueuedClip[] = []
  private draining = false
  private speaking = false
  private currentSource: AudioBufferSourceNode | null = null
  private onChange: ((speaking: boolean) => void) | null = null
  private disposed = false
  private maxQueued = 3

  constructor(onChange?: (speaking: boolean) => void) {
    this.onChange = onChange ?? null
  }

  setOnChange(onChange: ((speaking: boolean) => void) | null): void {
    this.onChange = onChange
  }

  private setSpeaking(next: boolean): void {
    if (this.speaking === next) return
    this.speaking = next
    this.onChange?.(next)
  }

  get isSpeaking(): boolean {
    return this.speaking
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    try {
      this.ctx = new Ctor()
    } catch {
      this.ctx = null
    }
    return this.ctx
  }

  unlock(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      try {
        void ctx.resume().catch(() => undefined)
      } catch {
        /* guard */
      }
    }
  }

  speak(clip: NeuralClip, options: NeuralSpeakOptions = {}): void {
    if (this.disposed || !clip?.audio) return
    const ctx = this.ensureContext()
    if (!ctx) {
      options.fallback?.()
      return
    }
    if (options.interrupt) this.stop()
    this.unlock()
    const entry: QueuedClip = {
      audio: clip.audio,
      rate: clamp(options.rate ?? 1, 0.6, 1.6),
      generation: this.generation,
      fallback: options.fallback,
    }
    if (this.queue.length >= this.maxQueued) {
      // Live speech should stay close to real time; drop the oldest waiting clips.
      this.queue = [...this.queue.slice(-(this.maxQueued - 1)), entry]
    } else {
      this.queue.push(entry)
    }
    void this.drain()
  }

  private async decode(base64: string): Promise<AudioBuffer | null> {
    const ctx = this.ensureContext()
    if (!ctx) return null
    const bytes = decodeBase64(base64)
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    return new Promise<AudioBuffer | null>((resolve) => {
      let settled = false
      const finish = (decoded: AudioBuffer | null) => {
        if (settled) return
        settled = true
        resolve(decoded)
      }
      try {
        const maybe = ctx.decodeAudioData(
          buffer,
          (decoded) => finish(decoded),
          () => finish(null),
        )
        if (maybe && typeof (maybe as Promise<AudioBuffer>).then === 'function') {
          ;(maybe as Promise<AudioBuffer>).then((decoded) => finish(decoded)).catch(() => finish(null))
        }
      } catch {
        finish(null)
      }
    })
  }

  private async playBuffer(buffer: AudioBuffer, rate: number, generation: number): Promise<boolean> {
    const ctx = this.ensureContext()
    if (!ctx || generation !== this.generation) return false
    if (ctx.state === 'suspended') {
      try {
        await Promise.race([
          ctx.resume().catch(() => undefined),
          new Promise<void>((resolve) => window.setTimeout(resolve, 350)),
        ])
      } catch {
        /* guard */
      }
    }
    if (ctx.state !== 'running' || generation !== this.generation) return false

    return new Promise<boolean>((resolve) => {
      let source: AudioBufferSourceNode
      try {
        source = ctx.createBufferSource()
        source.buffer = buffer
        source.playbackRate.value = rate
        source.connect(ctx.destination)
      } catch {
        resolve(false)
        return
      }
      let done = false
      const finish = (played: boolean) => {
        if (done) return
        done = true
        if (this.currentSource === source) this.currentSource = null
        try {
          source.disconnect()
        } catch {
          /* guard */
        }
        resolve(played)
      }
      this.currentSource = source
      source.onended = () => finish(true)
      try {
        source.start()
      } catch {
        finish(false)
      }
    })
  }

  private async drain(): Promise<void> {
    if (this.draining) return
    this.draining = true
    try {
      while (this.queue.length > 0) {
        const entry = this.queue.shift()!
        if (entry.generation !== this.generation) continue
        const buffer = await this.decode(entry.audio)
        if (entry.generation !== this.generation) continue
        if (!buffer) {
          entry.fallback?.()
          continue
        }
        this.setSpeaking(true)
        const played = await this.playBuffer(buffer, entry.rate, entry.generation)
        if (!played && entry.generation === this.generation) entry.fallback?.()
      }
    } finally {
      this.draining = false
      this.setSpeaking(false)
      // A clip may have arrived while the loop was finishing.
      if (this.queue.length > 0 && !this.disposed) void this.drain()
    }
  }

  stop(): void {
    this.generation += 1
    this.queue = []
    this.setSpeaking(false)
    const source = this.currentSource
    this.currentSource = null
    if (source) {
      try {
        source.stop()
      } catch {
        /* already stopped */
      }
    }
  }

  dispose(): void {
    this.disposed = true
    this.stop()
    this.onChange = null
    const ctx = this.ctx
    this.ctx = null
    if (ctx) {
      try {
        void ctx.close().catch(() => undefined)
      } catch {
        /* guard */
      }
    }
  }
}
