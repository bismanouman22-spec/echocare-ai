import { useCallback, useEffect, useRef, useState } from 'react'
import {
  TranslationSpeaker,
  VOICE_RATES,
  VOICE_STORAGE_KEYS,
  getBrowserVoices,
  pickBestVoice,
  voiceSynthesisSupported,
} from '../lib/translationVoice'

const SAMPLE_PHRASES: Record<string, string> = {
  en: 'Live translation is ready. You can hear every sentence clearly.',
  ur: 'لائیو ترجمہ تیار ہے۔ آپ ہر جملہ صاف سن سکتے ہیں۔',
  hi: 'लाइव अनुवाद तैयार है। आप हर वाक्य साफ़ सुन सकते हैं।',
  ar: 'الترجمة المباشرة جاهزة. يمكنك سماع كل جملة بوضوح.',
  bn: 'লাইভ অনুবাদ প্রস্তুত। আপনি প্রতিটি বাক্য স্পষ্ট শুনতে পারেন।',
  fa: 'ترجمه زنده آماده است. شما می‌توانید هر جمله را واضح بشنوید.',
  tr: 'Canlı çeviri hazır. Her cümleyi net bir şekilde duyabilirsiniz.',
  id: 'Terjemahan langsung sudah siap. Anda dapat mendengar setiap kalimat dengan jelas.',
  fr: 'La traduction en direct est prête. Vous pouvez entendre chaque phrase clairement.',
  es: 'La traducción en vivo está lista. Puedes escuchar cada frase con claridad.',
  pa: 'ਲਾਈਵ ਅਨੁਵਾਦ ਤਿਆਰ ਹੈ। ਤੁਸੀਂ ਹਰ ਵਾਕ ਸਾਫ਼ ਸੁਣ ਸਕਦੇ ਹੋ।',
  sd: 'لائيو ترجمو تيار آهي. توهان هر جملو صاف ٻڌي سگهو ٿا.',
  ps: 'ژوندی ژباړه چمتو ده. تاسو کولی شئ هر جمله په روښانه ډول واورئ.',
  ne: 'प्रत्यक्ष अनुवाद तयार छ। तपाईं हरेक वाक्य स्पष्ट सुन्न सक्नुहुन्छ।',
  ta: 'நேரடி மொழிபெயர்ப்பு தயாராக உள்ளது. ஒவ்வொரு வாக்கியத்தையும் தெளிவாகக் கேட்கலாம்.',
  sw: 'Tafsiri ya moja kwa moja iko tayari. Unaweza kusikia kila sentensi kwa uwazi.',
  de: 'Die Live-Übersetzung ist bereit. Sie können jeden Satz klar hören.',
  ja: 'ライブ翻訳の準備ができました。すべての文をはっきり聞くことができます。',
  pt: 'A tradução ao vivo está pronta. Você pode ouvir cada frase com clareza.',
  ru: 'Прямой перевод готов. Вы можете чётко слышать каждое предложение.',
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(VOICE_STORAGE_KEYS.enabled) === '1'
  } catch {
    return false
  }
}

function readVoiceName(): string {
  try {
    return localStorage.getItem(VOICE_STORAGE_KEYS.name) ?? ''
  } catch {
    return ''
  }
}

function readRate(): number {
  try {
    const stored = Number(localStorage.getItem(VOICE_STORAGE_KEYS.rate))
    if (Number.isFinite(stored) && VOICE_RATES.some((option) => option.value === stored)) return stored
  } catch {
    /* storage unavailable */
  }
  return 1
}

export interface TranslationVoiceController {
  supported: boolean
  enabled: boolean
  speaking: boolean
  voices: SpeechSynthesisVoice[]
  voiceName: string
  rate: number
  setEnabled: (next: boolean) => void
  toggle: () => void
  setVoiceName: (name: string) => void
  setRate: (rate: number) => void
  speak: (text: string, lang?: string) => void
  test: (lang?: string) => void
  stop: () => void
}

export function useTranslationVoice(): TranslationVoiceController {
  const [supported] = useState(() => voiceSynthesisSupported())
  const [enabled, setEnabledState] = useState(readEnabled)
  const [speaking, setSpeaking] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getBrowserVoices())
  const [voiceName, setVoiceNameState] = useState(readVoiceName)
  const [rate, setRateState] = useState(readRate)

  const enabledRef = useRef(enabled)
  const voicesRef = useRef(voices)
  const voiceNameRef = useRef(voiceName)
  const rateRef = useRef(rate)
  const speakerRef = useRef<TranslationSpeaker | null>(null)
  enabledRef.current = enabled
  voicesRef.current = voices
  voiceNameRef.current = voiceName
  rateRef.current = rate

  const speaker = useCallback((): TranslationSpeaker | null => {
    if (!supported) return null
    if (!speakerRef.current) speakerRef.current = new TranslationSpeaker(setSpeaking)
    return speakerRef.current
  }, [supported])

  useEffect(() => {
    if (!supported) return
    const active = speaker()
    active?.setOnChange(setSpeaking)
    return () => {
      active?.dispose()
      speakerRef.current = null
    }
  }, [speaker, supported])

  useEffect(() => {
    if (!supported) return
    const emit = () => setVoices(getBrowserVoices())
    emit()
    const synth = window.speechSynthesis
    const onVoices = () => emit()
    try {
      synth.addEventListener('voiceschanged', onVoices)
    } catch {
      /* older browsers */
    }
    const first = window.setTimeout(emit, 500)
    const second = window.setTimeout(emit, 1600)
    return () => {
      window.clearTimeout(first)
      window.clearTimeout(second)
      try {
        synth.removeEventListener('voiceschanged', onVoices)
      } catch {
        /* older browsers */
      }
    }
  }, [supported])

  const stop = useCallback(() => {
    speaker()?.stop()
  }, [speaker])

  const setEnabled = useCallback(
    (next: boolean) => {
      if (!supported) return
      enabledRef.current = next
      setEnabledState(next)
      try {
        localStorage.setItem(VOICE_STORAGE_KEYS.enabled, next ? '1' : '0')
      } catch {
        /* storage unavailable */
      }
      if (next) speaker()?.unlock()
      else speaker()?.stop()
    },
    [speaker, supported],
  )

  const toggle = useCallback(() => {
    setEnabled(!enabledRef.current)
  }, [setEnabled])

  const setVoiceName = useCallback((name: string) => {
    voiceNameRef.current = name
    setVoiceNameState(name)
    try {
      if (name) localStorage.setItem(VOICE_STORAGE_KEYS.name, name)
      else localStorage.removeItem(VOICE_STORAGE_KEYS.name)
    } catch {
      /* storage unavailable */
    }
  }, [])

  const setRate = useCallback((next: number) => {
    const safe = VOICE_RATES.some((option) => option.value === next) ? next : 1
    rateRef.current = safe
    setRateState(safe)
    try {
      localStorage.setItem(VOICE_STORAGE_KEYS.rate, String(safe))
    } catch {
      /* storage unavailable */
    }
  }, [])

  const speak = useCallback(
    (text: string, lang?: string) => {
      if (!supported || !enabledRef.current) return
      const clean = (text || '').trim()
      if (!clean) return
      const language = lang || 'en-US'
      const voice = pickBestVoice(language, voicesRef.current, voiceNameRef.current || undefined)
      speaker()?.speak(clean, { lang: language, voice, rate: rateRef.current })
    },
    [speaker, supported],
  )

  const test = useCallback(
    (lang?: string) => {
      if (!supported) return
      const language = lang || 'en-US'
      const base = language.toLowerCase().split(/[-_]/)[0]
      const phrase = SAMPLE_PHRASES[base] ?? SAMPLE_PHRASES.en
      const voice = pickBestVoice(language, voicesRef.current, voiceNameRef.current || undefined)
      speaker()?.speak(phrase, { lang: language, voice, rate: rateRef.current, interrupt: true })
    },
    [speaker, supported],
  )

  return {
    supported,
    enabled,
    speaking,
    voices,
    voiceName,
    rate,
    setEnabled,
    toggle,
    setVoiceName,
    setRate,
    speak,
    test,
    stop,
  }
}
