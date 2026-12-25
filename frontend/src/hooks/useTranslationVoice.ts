import { useCallback, useEffect, useRef, useState } from 'react'
import { NeuralSpeaker, audioPlaybackSupported, requestSpeech } from '../lib/neuralVoice'
import {
  TranslationSpeaker,
  VOICE_RATES,
  VOICE_STORAGE_KEYS,
  getBrowserVoices,
  normalizeVoiceGender,
  pickBestVoice,
  readStoredVoiceGender,
  sameLanguage,
  storeVoiceGender,
  voiceSynthesisSupported,
} from '../lib/translationVoice'
import type { VoiceGender } from '../lib/translationVoice'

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
  skr: 'لائیو ترجمہ تیار ہے۔ تُساں ہر جملہ صاف سُݨ سڳدے ہو۔',
  bal: 'لایو ترجمہ تیار اِنت۔ شما ہر جملہ پاک بیبیں کن اِنت۔',
  ks: 'لائیو ترجمہ چھُ تیار۔ تُہہ ہر جملہ صاف سُنان ہیٖوگ۔',
  ckb: 'وەرگێڕانی ڕاستەوخۆ ئامادەیە. دەتوانیت هەموو ڕستەیەک بە ڕوونی بیبیستیت.',
  ps: 'ژوندی ژباړه چمتو ده. تاسو کولی شئ هر جمله په روښانه ډول واورئ.',
  ne: 'प्रत्यक्ष अनुवाद तयार छ। तपाईं हरेक वाक्य स्पष्ट सुन्न सक्नुहुन्छ।',
  ta: 'நேரடி மொழிபெயர்ப்பு தயாராக உள்ளது. ஒவ்வொரு வாக்கியத்தையும் தெளிவாகக் கேட்கலாம்.',
  sw: 'Tafsiri ya moja kwa moja iko tayari. Unaweza kusikia kila sentensi kwa uwazi.',
  de: 'Die Live-Übersetzung ist bereit. Sie können jeden Satz klar hören.',
  ja: 'ライブ翻訳の準備ができました。すべての文をはっきり聞くことができます。',
  pt: 'A tradução ao vivo está pronta. Você pode ouvir cada frase com clareza.',
  ru: 'Прямой перевод готов. Вы можете чётко слышать каждое предложение.',
  zh: '实时翻译已准备就绪。您可以清楚地听到每一句话。',
}

export interface SpeechClip {
  audio?: string
  audio_mime?: string
  audio_provider?: string
  audio_voice?: string
  audio_lang?: string
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(VOICE_STORAGE_KEYS.enabled) === '1'
  } catch {
    return false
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
  rate: number
  gender: VoiceGender
  setEnabled: (next: boolean) => void
  toggle: () => void
  setRate: (rate: number) => void
  setGender: (gender: VoiceGender) => void
  speak: (text: string, lang?: string, clip?: SpeechClip) => void
  test: (lang?: string) => void
  stop: () => void
}

export function useTranslationVoice(): TranslationVoiceController {
  const [supported] = useState(() => audioPlaybackSupported() || voiceSynthesisSupported())
  const [enabled, setEnabledState] = useState(readEnabled)
  const [speaking, setSpeaking] = useState(false)
  const [rate, setRateState] = useState(readRate)
  const [gender, setGenderState] = useState<VoiceGender>(readStoredVoiceGender)

  const enabledRef = useRef(enabled)
  const rateRef = useRef(rate)
  const genderRef = useRef(gender)
  const neuralRef = useRef<NeuralSpeaker | null>(null)
  const browserRef = useRef<TranslationSpeaker | null>(null)
  const requestGenRef = useRef(0)
  enabledRef.current = enabled
  rateRef.current = rate
  genderRef.current = gender

  const neural = useCallback((): NeuralSpeaker | null => {
    if (!audioPlaybackSupported()) return null
    if (!neuralRef.current) neuralRef.current = new NeuralSpeaker(setSpeaking)
    return neuralRef.current
  }, [])

  const browser = useCallback((): TranslationSpeaker | null => {
    if (!voiceSynthesisSupported()) return null
    if (!browserRef.current) browserRef.current = new TranslationSpeaker(setSpeaking)
    return browserRef.current
  }, [])

  useEffect(() => {
    if (!supported) return
    const neuralSpeaker = neural()
    const browserSpeaker = browser()
    neuralSpeaker?.setOnChange(setSpeaking)
    browserSpeaker?.setOnChange(setSpeaking)
    return () => {
      neuralSpeaker?.dispose()
      browserSpeaker?.dispose()
      neuralRef.current = null
      browserRef.current = null
    }
  }, [browser, neural, supported])

  useEffect(() => {
    if (!supported || !enabled) return
    // Browsers only allow audio after a user gesture; resume on the first interaction.
    const unlock = () => {
      neural()?.unlock()
      browser()?.unlock()
    }
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [browser, enabled, neural, supported])

  const stop = useCallback(() => {
    requestGenRef.current += 1
    neural()?.stop()
    browser()?.stop()
  }, [browser, neural])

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
      if (next) {
        neural()?.unlock()
        browser()?.unlock()
      } else {
        stop()
      }
    },
    [browser, neural, stop, supported],
  )

  const toggle = useCallback(() => {
    setEnabled(!enabledRef.current)
  }, [setEnabled])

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

  const setGender = useCallback((next: VoiceGender) => {
    const safe = normalizeVoiceGender(next)
    genderRef.current = safe
    setGenderState(safe)
    storeVoiceGender(safe)
  }, [])

  const speakWithBrowser = useCallback(
    (text: string, language: string, interrupt = false) => {
      const speaker = browser()
      if (!speaker) return
      const voice = pickBestVoice(language, getBrowserVoices())
      // Never let the browser read a language with a default/English voice.
      if (!voice) return
      speaker.speak(text, { lang: language, voice, rate: rateRef.current, interrupt })
    },
    [browser],
  )

  const speak = useCallback(
    (text: string, lang?: string, clip?: SpeechClip) => {
      if (!supported || !enabledRef.current) return
      const clean = (text || '').trim()
      if (!clean) return
      const language = lang || 'en-US'
      const speaker = neural()
      const clipMatches = Boolean(clip?.audio) && (!clip?.audio_lang || sameLanguage(clip.audio_lang, language))
      if (clip?.audio && speaker && clipMatches) {
        speaker.unlock()
        speaker.speak(
          { audio: clip.audio, mime: clip.audio_mime, provider: clip.audio_provider, lang: clip.audio_lang },
          {
            rate: rateRef.current,
            fallback: () => {
              if (enabledRef.current) speakWithBrowser(clean, language)
            },
          },
        )
        return
      }
      speakWithBrowser(clean, language)
    },
    [neural, speakWithBrowser, supported],
  )

  const test = useCallback(
    (lang?: string) => {
      if (!supported) return
      const language = lang || 'en-US'
      const base = language.toLowerCase().split(/[-_]/)[0]
      const phrase = SAMPLE_PHRASES[base] ?? SAMPLE_PHRASES.en
      const speaker = neural()
      const generation = (requestGenRef.current += 1)
      const fallback = () => {
        if (generation === requestGenRef.current) speakWithBrowser(phrase, language, true)
      }
      if (!speaker) {
        fallback()
        return
      }
      speaker.unlock()
      speaker.stop()
      void requestSpeech(phrase, language, genderRef.current)
        .then((clip) => {
          if (generation !== requestGenRef.current || !enabledRef.current) return
          speaker.speak(clip, { rate: rateRef.current, interrupt: true, fallback })
        })
        .catch(() => {
          if (generation !== requestGenRef.current) return
          fallback()
        })
    },
    [speakWithBrowser, supported],
  )

  return {
    supported,
    enabled,
    speaking,
    rate,
    gender,
    setEnabled,
    toggle,
    setRate,
    setGender,
    speak,
    test,
    stop,
  }
}
