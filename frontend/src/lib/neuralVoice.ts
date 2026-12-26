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
  private pumping = false
  private speaking = false
  private activeSources = new Set<AudioBufferSourceNode>()
  private nextStartAt = 0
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
    void this.pump()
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

  private async pump(): Promise<void> {
    if (this.pumping) return
    this.pumping = true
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
        const ctx = this.ensureContext()
        if (!ctx) {
          entry.fallback?.()
          continue
        }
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
        if (entry.generation !== this.generation) continue
        if (ctx.state !== 'running') {
          entry.fallback?.()
          continue
        }
        const rate = clamp(entry.rate, 0.6, 1.6)
        // Decode all queued clips ahead of time and schedule them back-to-back on the
        // audio clock so there is no silent gap between consecutive sentences.
        const when = Math.max(ctx.currentTime + 0.006, this.nextStartAt)
        let source: AudioBufferSourceNode
        try {
          source = ctx.createBufferSource()
          source.buffer = buffer
          source.playbackRate.value = rate
          source.connect(ctx.destination)
        } catch {
          entry.fallback?.()
          continue
        }
        const generation = entry.generation
        this.setSpeaking(true)
        this.activeSources.add(source)
        this.nextStartAt = when + buffer.duration / rate
        let released = false
        const release = (played: boolean) => {
          if (released) return
          released = true
          this.activeSources.delete(source)
          try {
            source.disconnect()
          } catch {
            /* guard */
          }
          if (generation !== this.generation) return
          if (!played) entry.fallback?.()
          if (this.activeSources.size === 0 && this.queue.length === 0) this.setSpeaking(false)
        }
        source.onended = () => release(true)
        try {
          source.start(when)
        } catch {
          release(false)
        }
      }
    } finally {
      this.pumping = false
      if (this.queue.length > 0 && !this.disposed) {
        void this.pump()
      } else if (this.activeSources.size === 0) {
        this.setSpeaking(false)
      }
    }
  }

  stop(): void {
    this.generation += 1
    this.queue = []
    this.nextStartAt = 0
    const sources = Array.from(this.activeSources)
    this.activeSources.clear()
    this.setSpeaking(false)
    for (const source of sources) {
      source.onended = null
      try {
        source.stop()
      } catch {
        /* already stopped */
      }
      try {
        source.disconnect()
      } catch {
        /* guard */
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
