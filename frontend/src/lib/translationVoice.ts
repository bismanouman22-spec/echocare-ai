export const VOICE_STORAGE_KEYS = {
  enabled: 'echocare.voice.enabled',
  name: 'echocare.voice.name',
  rate: 'echocare.voice.rate',
  gender: 'echocare.voice.gender',
}

export type VoiceGender = 'female' | 'male'

export const VOICE_GENDERS: { value: VoiceGender; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
]

export function normalizeVoiceGender(value: unknown): VoiceGender {
  return value === 'male' ? 'male' : 'female'
}

export function readStoredVoiceGender(): VoiceGender {
  try {
    return normalizeVoiceGender(localStorage.getItem(VOICE_STORAGE_KEYS.gender))
  } catch {
    return 'female'
  }
}

export function storeVoiceGender(gender: VoiceGender): void {
  try {
    localStorage.setItem(VOICE_STORAGE_KEYS.gender, normalizeVoiceGender(gender))
  } catch {
    /* storage unavailable */
  }
}

export const VOICE_RATES = [
  { value: 0.85, label: 'Calm' },
  { value: 0.95, label: 'Clear' },
  { value: 1, label: 'Natural' },
  { value: 1.15, label: 'Lively' },
]

const LOW_QUALITY = /espeak|robot|compact|novelty|whisper|zarvox|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|wobble|grandma|grandpa|rocko|shelley|sandy|flo|eddy|reed|junior|ralph|fred|kathy|novelty/i
const HIGH_QUALITY = /natural|neural|online|premium|enhanced|studio|siri|samantha|ava|allison|serena|daniel|karen|moira|tessa|zoe|aria|jenny|guy|emma|brian|libby|sonia|ryan/i

export function voiceSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  )
}

export function getBrowserVoices(): SpeechSynthesisVoice[] {
  if (!voiceSynthesisSupported()) return []
  try {
    return window.speechSynthesis.getVoices()
  } catch {
    return []
  }
}

function normalizeLang(lang: string): string {
  return (lang || '').trim().toLowerCase().replace(/_/g, '-')
}

function baseLang(lang: string): string {
  return normalizeLang(lang).split('-')[0]
}

function region(lang: string): string {
  return normalizeLang(lang).split('-')[1] || ''
}

export function sameLanguage(a: string, b: string): boolean {
  const first = baseLang(a)
  const second = baseLang(b)
  return Boolean(first && second) && first === second
}

export function voiceQualityScore(voice: SpeechSynthesisVoice, lang: string): number {
  const want = normalizeLang(lang)
  const have = normalizeLang(voice.lang)
  if (!want || !have) return -1
  let score = 0
  if (have === want) score += 80
  else if (baseLang(have) === baseLang(want)) {
    score += 45
    if (region(have) && region(have) === region(want)) score += 12
  } else {
    return -1
  }
  const name = voice.name || ''
  if (HIGH_QUALITY.test(name)) score += 45
  if (/natural|neural/i.test(name)) score += 30
  if (/google/i.test(name)) score += 26
  if (/microsoft/i.test(name)) score += 12
  if (/enhanced|premium/i.test(name)) score += 20
  if (!voice.localService) score += 8
  if (voice.default) score += 2
  if (LOW_QUALITY.test(name)) score -= 90
  return score
}

export function voicesForLanguage(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice[] {
  return voices
    .map((voice) => ({ voice, score: voiceQualityScore(voice, lang) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || a.voice.name.localeCompare(b.voice.name))
    .map((entry) => entry.voice)
}

export function pickBestVoice(
  lang: string,
  voices: SpeechSynthesisVoice[],
  preferredName?: string,
): SpeechSynthesisVoice | null {
  const candidates = voicesForLanguage(voices, lang)
  if (!candidates.length) return null
  if (preferredName) {
    const preferred = candidates.find((voice) => voice.name === preferredName)
    if (preferred) return preferred
  }
  return candidates[0] ?? null
}

export function cleanForSpeech(text: string): string {
  return (text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`#>~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function longSentenceCut(piece: string, maxLength: number): number {
  const head = piece.slice(0, Math.min(maxLength, piece.length))
  const floor = Math.floor(maxLength * 0.5)
  const punctuation = Math.max(
    head.lastIndexOf(', '),
    head.lastIndexOf('; '),
    head.lastIndexOf(': '),
    head.lastIndexOf('، '),
    head.lastIndexOf(' - '),
    head.lastIndexOf(' — '),
  )
  if (punctuation >= floor) return punctuation + 1
  const space = head.lastIndexOf(' ')
  if (space >= floor) return space
  return head.length
}

export function chunkForSpeech(text: string, maxLength = 190): string[] {
  const clean = cleanForSpeech(text)
  if (!clean) return []
  if (clean.length <= maxLength) return [clean]

  const sentences = clean.match(/[^.!?۔؟。！？]+[.!?۔؟。！？]*/g) ?? [clean]
  const chunks: string[] = []
  let current = ''
  const flush = () => {
    if (current.trim()) chunks.push(current.trim())
    current = ''
  }

  for (const raw of sentences) {
    const sentence = raw.trim()
    if (!sentence) continue
    if (sentence.length > maxLength) {
      flush()
      let rest = sentence
      while (rest.length > maxLength) {
        const cut = longSentenceCut(rest, maxLength)
        chunks.push(rest.slice(0, cut).trim())
        rest = rest.slice(cut).trim()
      }
      current = rest
      continue
    }
    if ((current ? `${current} ${sentence}` : sentence).length > maxLength) {
      flush()
      current = sentence
    } else {
      current = current ? `${current} ${sentence}` : sentence
    }
  }
  flush()
  return chunks
}

export interface SpeakOptions {
  lang: string
  voice?: SpeechSynthesisVoice | null
  rate?: number
  volume?: number
  interrupt?: boolean
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Wraps the browser SpeechSynthesis API for live lecture playback:
 * keeps utterances alive (Chrome GC bug), bounds the backlog so speech stays
 * close to real time, and chunks long text around sentence boundaries.
 */
export class TranslationSpeaker {
  private synth: SpeechSynthesis | null
  private generation = 0
  private pending = 0
  private keepAlive: SpeechSynthesisUtterance[] = []
  private speaking = false
  private onChange: ((speaking: boolean) => void) | null = null
  private maxPending = 4
  private disposed = false

  constructor(onChange?: (speaking: boolean) => void) {
    this.synth = voiceSynthesisSupported() ? window.speechSynthesis : null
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

  unlock(): void {
    if (!this.synth) return
    try {
      if (this.synth.paused) this.synth.resume()
    } catch {
      /* guard */
    }
  }

  get isSpeaking(): boolean {
    return this.speaking
  }

  speak(text: string, options: SpeakOptions): void {
    if (!this.synth || this.disposed) return
    const chunks = chunkForSpeech(text)
    if (!chunks.length) return

    if (options.interrupt) {
      this.stop()
      window.setTimeout(() => {
        if (this.synth && !this.disposed) this.speak(text, { ...options, interrupt: false })
      }, 90)
      return
    }

    this.unlock()
    // If speech is far behind the live lecture, drop stale audio and speak the newest line.
    if (this.pending >= this.maxPending || (!this.synth.speaking && this.pending > 0)) {
      this.generation += 1
      this.pending = 0
      this.keepAlive = []
      this.setSpeaking(false)
      try {
        this.synth.cancel()
      } catch {
        /* guard */
      }
    }

    const generation = this.generation
    const rate = clamp(options.rate ?? 1, 0.6, 1.6)
    const volume = clamp(options.volume ?? 1, 0, 1)
    const lang = options.lang || 'en-US'

    for (const chunk of chunks) {
      const utterance = new SpeechSynthesisUtterance(chunk)
      if (options.voice) utterance.voice = options.voice
      utterance.lang = options.voice?.lang || lang
      utterance.rate = rate
      utterance.pitch = 1
      utterance.volume = volume
      this.pending += 1
      this.keepAlive.push(utterance)

      const settle = () => {
        if (generation !== this.generation) return
        this.pending = Math.max(0, this.pending - 1)
        const index = this.keepAlive.indexOf(utterance)
        if (index >= 0) this.keepAlive.splice(index, 1)
        if (this.pending === 0) this.setSpeaking(false)
      }
      utterance.onstart = () => {
        if (generation !== this.generation) return
        this.setSpeaking(true)
      }
      utterance.onend = settle
      utterance.onerror = settle
      try {
        this.synth.speak(utterance)
      } catch {
        settle()
      }
    }
  }

  stop(): void {
    if (!this.synth) return
    this.generation += 1
    this.pending = 0
    this.keepAlive = []
    this.setSpeaking(false)
    try {
      this.synth.cancel()
    } catch {
      /* guard */
    }
  }

  dispose(): void {
    this.disposed = true
    this.stop()
    this.onChange = null
  }
}
