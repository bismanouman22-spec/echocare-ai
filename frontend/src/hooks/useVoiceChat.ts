import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { NeuralSpeaker, audioPlaybackSupported, requestSpeech } from '../lib/neuralVoice'
import {
  TranslationSpeaker,
  cleanForSpeech,
  getBrowserVoices,
  pickBestVoice,
  sameLanguage,
  voiceSynthesisSupported,
} from '../lib/translationVoice'

const MAX_RECORDING_SECONDS = 90

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

function pickRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return ''
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? ''
}

function extensionFor(mime: string): string {
  if (mime.includes('mp4')) return 'm4a'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mpeg')) return 'mp3'
  if (mime.includes('wav')) return 'wav'
  return 'webm'
}

/** Picks the best neural voice language for a piece of text based on its script. */
export function detectSpeechLanguage(text: string): string {
  if (/[\uac00-\ud7af]/.test(text)) return 'ko-KR'
  if (/[\u3040-\u30ff]/.test(text)) return 'ja-JP'
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh-CN'
  if (/[\u0900-\u097f]/.test(text)) return 'hi-IN'
  if (/[\u0a00-\u0a7f]/.test(text)) return 'pa-IN'
  if (/[\u0980-\u09ff]/.test(text)) return 'bn-IN'
  if (/[\u0b80-\u0bff]/.test(text)) return 'ta-IN'
  if (/[\u0600-\u06ff]/.test(text)) {
    if (/[ګڼړږښټډځڅ]/.test(text)) return 'ps-AF'
    if (/[پچژگکیےٹڈڑںہھ]/.test(text)) return 'ur-PK'
    return 'ar-SA'
  }
  if (/[\u0400-\u04ff]/.test(text)) return 'ru-RU'
  return 'en-US'
}

interface VoiceChatOptions {
  onTranscript: (text: string) => void
}

/**
 * Voice messages for the chat assistants:
 * microphone recording → server transcription, plus spoken replies through the neural voice.
 */
export function useVoiceChat({ onTranscript }: VoiceChatOptions) {
  const [recordingSupported, setRecordingSupported] = useState(false)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [transcribing, setTranscribing] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [speakingId, setSpeakingId] = useState<string | number | null>(null)

  const onTranscriptRef = useRef(onTranscript)
  onTranscriptRef.current = onTranscript

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const discardRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

  const speakerRef = useRef<NeuralSpeaker | null>(null)
  const browserRef = useRef<TranslationSpeaker | null>(null)
  const activeRef = useRef<string | number | null>(null)
  const speechSeqRef = useRef(0)

  useEffect(() => {
    mountedRef.current = true
    setRecordingSupported(
      typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== 'undefined',
    )
    return () => {
      mountedRef.current = false
      if (timerRef.current) window.clearInterval(timerRef.current)
      discardRef.current = true
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
      } catch {
        /* guard */
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
      speechSeqRef.current += 1
      speakerRef.current?.dispose()
      browserRef.current?.dispose()
      speakerRef.current = null
      browserRef.current = null
    }
  }, [])

  const ensureSpeaker = useCallback((): NeuralSpeaker | null => {
    if (!audioPlaybackSupported()) return null
    if (!speakerRef.current) {
      const speaker = new NeuralSpeaker((speaking) => {
        if (!mountedRef.current) return
        if (speaking) {
          if (activeRef.current !== null) setSpeakingId(activeRef.current)
        } else if (activeRef.current !== null) {
          activeRef.current = null
          setSpeakingId(null)
        }
      })
      speakerRef.current = speaker
    }
    return speakerRef.current
  }, [])

  const ensureBrowserSpeaker = useCallback((): TranslationSpeaker | null => {
    if (!voiceSynthesisSupported()) return null
    if (!browserRef.current) {
      browserRef.current = new TranslationSpeaker((speaking) => {
        if (!mountedRef.current) return
        if (speaking) {
          if (activeRef.current !== null) setSpeakingId(activeRef.current)
        } else if (activeRef.current !== null) {
          activeRef.current = null
          setSpeakingId(null)
        }
      })
    }
    return browserRef.current
  }, [])

  const stopSpeaking = useCallback(() => {
    speechSeqRef.current += 1
    activeRef.current = null
    setSpeakingId(null)
    speakerRef.current?.stop()
    browserRef.current?.stop()
  }, [])

  const speakWithBrowser = useCallback(
    (clean: string, lang: string) => {
      const speaker = ensureBrowserSpeaker()
      if (!speaker) {
        activeRef.current = null
        setSpeakingId(null)
        setVoiceError('Voice playback is not supported in this browser.')
        return
      }
      const voice = pickBestVoice(lang, getBrowserVoices())
      if (!voice) {
        activeRef.current = null
        setSpeakingId(null)
        return
      }
      speaker.speak(clean, { lang, voice, rate: 1, interrupt: true })
    },
    [ensureBrowserSpeaker],
  )

  const toggleSpeak = useCallback(
    (text: string, key: string | number) => {
      if (String(activeRef.current) === String(key)) {
        stopSpeaking()
        return
      }
      const clean = cleanForSpeech(text || '').slice(0, 1800)
      if (!clean) return
      setVoiceError('')
      const lang = detectSpeechLanguage(text || '')
      const seq = (speechSeqRef.current += 1)
      activeRef.current = null
      speakerRef.current?.stop()
      browserRef.current?.stop()
      activeRef.current = key
      setSpeakingId(key)

      const speaker = ensureSpeaker()
      if (!speaker) {
        speakWithBrowser(clean, lang)
        return
      }
      speaker.unlock()
      requestSpeech(clean, lang)
        .then((clip) => {
          if (seq !== speechSeqRef.current || !mountedRef.current) return
          if (clip.lang && !sameLanguage(clip.lang, lang)) {
            activeRef.current = null
            setSpeakingId(null)
            speakWithBrowser(clean, lang)
            return
          }
          speaker.speak(clip, {
            interrupt: false,
            fallback: () => {
              if (seq === speechSeqRef.current) speakWithBrowser(clean, lang)
            },
          })
        })
        .catch(() => {
          if (seq !== speechSeqRef.current || !mountedRef.current) return
          speakWithBrowser(clean, lang)
        })
    },
    [ensureSpeaker, speakWithBrowser, stopSpeaking],
  )

  const stopRecording = useCallback((discard = false) => {
    discardRef.current = discard
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop()
      } else {
        if (timerRef.current) window.clearInterval(timerRef.current)
        timerRef.current = null
        setRecording(false)
        discardRef.current = false
      }
    } catch {
      /* guard */
    }
  }, [])

  const startRecording = useCallback(async () => {
    if (recording || transcribing) return
    setVoiceError('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Voice recording is not supported in this browser. Please type your message instead.')
      return
    }
    stopSpeaking()
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
    } catch (err: any) {
      const name = err?.name || ''
      setVoiceError(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Microphone access was blocked. Allow microphone permission in your browser and try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found on this device.'
            : 'Could not start the microphone. Please try again.',
      )
      return
    }
    if (!mountedRef.current) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    const mime = pickRecorderMime()
    let recorder: MediaRecorder
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
    } catch {
      stream.getTracks().forEach((track) => track.stop())
      setVoiceError('Could not start voice recording on this device.')
      return
    }
    recorderRef.current = recorder
    streamRef.current = stream
    chunksRef.current = []
    discardRef.current = false
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data)
    }
    recorder.onstop = () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      timerRef.current = null
      if (mountedRef.current) {
        setRecording(false)
        setSeconds(0)
      }
      stream.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      recorderRef.current = null
      const discarded = discardRef.current
      discardRef.current = false
      const chunks = chunksRef.current
      chunksRef.current = []
      if (discarded || !chunks.length) return
      const type = (recorder.mimeType || mime || 'audio/webm').split(';')[0]
      const blob = new Blob(chunks, { type })
      if (blob.size < 800) {
        if (mountedRef.current) setVoiceError('That recording was too short. Hold the mic and speak your message.')
        return
      }
      const form = new FormData()
      form.append('file', blob, `voice-message.${extensionFor(type)}`)
      if (mountedRef.current) setTranscribing(true)
      api<{ text: string }>('/assistant/transcribe', { method: 'POST', body: form })
        .then((result) => {
          if (!mountedRef.current) return
          const text = (result?.text || '').trim()
          if (!text) {
            setVoiceError('No speech was detected. Please try again and speak clearly.')
            return
          }
          onTranscriptRef.current(text)
        })
        .catch((err: any) => {
          if (!mountedRef.current) return
          setVoiceError(err?.message ?? 'Could not transcribe the recording. Please try again.')
        })
        .finally(() => {
          if (mountedRef.current) setTranscribing(false)
        })
    }
    recorder.onerror = () => {
      if (mountedRef.current) setVoiceError('Recording failed. Please try again.')
    }
    setSeconds(0)
    setRecording(true)
    recorder.start()
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = window.setInterval(() => {
      setSeconds((current) => {
        if (current + 1 >= MAX_RECORDING_SECONDS) {
          stopRecording(false)
          return MAX_RECORDING_SECONDS
        }
        return current + 1
      })
    }, 1000)
  }, [recording, stopRecording, stopSpeaking, transcribing])

  const toggleRecording = useCallback(() => {
    if (transcribing) return
    if (recording) stopRecording(false)
    else void startRecording()
  }, [recording, startRecording, stopRecording, transcribing])

  return {
    recordingSupported,
    recording,
    seconds,
    transcribing,
    voiceError,
    clearVoiceError: () => setVoiceError(''),
    speakingId,
    toggleRecording,
    cancelRecording: () => stopRecording(true),
    toggleSpeak,
    stopSpeaking,
  }
}
