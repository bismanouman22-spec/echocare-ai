import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { THEMES, useTheme } from '../context/ThemeContext'
import type { Theme } from '../context/ThemeContext'
import { useTeacherAuth } from '../context/TeacherAuthContext'
import { getToken } from '../lib/api'
import { setAdminProfile, setAdminToken, getAdminToken } from '../lib/adminApi'
import { getAdminTeacherToken, getTeacherToken } from '../lib/teacherApi'
import { liveMicBusy, speechSupported } from '../lib/speech'
import {
  cleanForSpeech,
  getBrowserVoices,
  pickBestVoice,
  voiceSynthesisSupported,
} from '../lib/translationVoice'
import {
  isEditableElement,
  normalizePhrase,
  parseVoiceCommand,
  resolveTarget,
  splitCompoundCommand,
  splitWakeWord,
} from '../lib/voiceCommands'
import type { NavigationAuth, ResolvedTarget, VoiceArea, VoiceCommandContext } from '../lib/voiceCommands'

export type VoiceStatus = 'unsupported' | 'starting' | 'listening' | 'awake' | 'speaking' | 'paused' | 'blocked' | 'off'

export interface VoiceAssistantState {
  supported: boolean
  enabled: boolean
  status: VoiceStatus
  liveBusy: boolean
  interim: string
  heard: string
  reply: string
  replyTone: 'ok' | 'bad' | 'info'
  error: string
  panelOpen: boolean
  examples: string[]
  onPillClick: () => void
  toggleEnabled: () => void
  retry: () => void
  hidePanel: () => void
  runText: (text: string) => void
}

interface RecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: { transcript?: string } | undefined
}

interface RecognitionEventLike {
  resultIndex?: number
  results: ArrayLike<RecognitionResultLike>
}

interface RecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: RecognitionEventLike) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type RecognitionCtor = new () => RecognitionLike

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor
    webkitSpeechRecognition?: RecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const ENABLED_KEY = 'echocare.heyecho.enabled'
const COMMAND_WINDOW_MS = 12000
const EXAMPLES = ['Open library', 'Go to settings', 'Start live class', 'Click sign in', 'Switch to light mode', 'Help']
const HELP_MESSAGE =
  'I can open any page, click buttons, type, scroll, change themes, search, and ask Echo AI. Try saying: open library, start live class, go to settings, click sign in, or scroll down.'
const USAGE_MESSAGE =
  "I'm not sure what to do. Try saying open library, go to settings, click sign in, or help."
const BLOCKED_MESSAGE =
  'Microphone permission is blocked. Allow microphone access in the address bar, then click the mic button to retry.'

interface ExecutionResult {
  reply: string
  tone: 'ok' | 'bad' | 'info'
  speak?: boolean
  holdMs?: number
}

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

function isVisible(element: HTMLElement): boolean {
  if (!element.isConnected) return false
  if (element.closest('[aria-hidden="true"]')) return false
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false
  const style = window.getComputedStyle(element)
  return style.display !== 'none' && style.visibility !== 'hidden' && style.pointerEvents !== 'none'
}

function getClickableElements(): HTMLElement[] {
  const selector =
    'a[href], button, [role="button"], [role="tab"], [role="menuitem"], [role="option"], input[type="submit"], input[type="button"], summary, label'
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter((element) => {
    if (element.closest('[data-voice-assistant]')) return false
    if ((element as HTMLButtonElement).disabled) return false
    if (element.getAttribute('aria-disabled') === 'true') return false
    return isVisible(element)
  })
}

function displayLabel(element: HTMLElement): string {
  const aria = element.getAttribute('aria-label')
  if (aria && aria.trim()) return aria.trim().slice(0, 60)
  const text = (element.innerText || (element as HTMLInputElement).value || '').trim()
  const line = text
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find(Boolean)
  return (line ?? '').slice(0, 60)
}

function matchLabel(element: HTMLElement): string {
  return normalizePhrase(
    [
      element.getAttribute('aria-label'),
      element.getAttribute('title'),
      (element as HTMLInputElement).value,
      element.innerText,
      element.getAttribute('alt'),
    ]
      .filter(Boolean)
      .join(' '),
  )
}

function normalizeClickTarget(raw: string): string {
  let target = normalizePhrase(raw)
  target = target.replace(/^on\s+/, '')
  target = target.replace(/^(?:the|a|an|my)\s+/, '')
  target = target.replace(/^(?:button|link|tab|option|menu item|item|icon)\s+/, '')
  target = target.replace(/\s+(?:button|link|tab|option|menu item|item|icon|for me|please|now)$/, '')
  return target.trim()
}

function findClickable(targetRaw: string): { element: HTMLElement; label: string } | null {
  const target = normalizeClickTarget(targetRaw)
  if (!target) return null
  let best: { element: HTMLElement; label: string } | null = null
  let bestScore = 0
  for (const element of getClickableElements()) {
    const label = matchLabel(element)
    if (!label) continue
    let score = 0
    if (label === target) score = 100
    else if (label.startsWith(`${target} `)) score = 82
    else if (target.startsWith(`${label} `) && label.length >= 3) score = 72 - Math.min(20, target.length - label.length)
    else if (label.includes(target)) score = 64 - Math.min(20, label.length - target.length)
    else if (target.includes(label) && label.length >= 3) score = 54 - Math.min(20, target.length - label.length)
    if (!score) continue
    const rect = element.getBoundingClientRect()
    const inView =
      rect.top < window.innerHeight && rect.bottom > 0 && rect.left < window.innerWidth && rect.right > 0
    if (inView) score += 6
    if (element.tagName === 'BUTTON') score += 2
    if (score > bestScore) {
      bestScore = score
      best = { element, label: displayLabel(element) || targetRaw }
    }
  }
  return best
}

async function performClickByTarget(targetRaw: string): Promise<{ ok: boolean; label: string }> {
  let found = findClickable(targetRaw)
  if (!found) {
    const menuTrigger = getClickableElements().find((element) => {
      const label = normalizePhrase(
        `${element.getAttribute('aria-label') ?? ''} ${element.getAttribute('title') ?? ''} ${element.innerText ?? ''}`,
      )
      return label === 'open menu' || label === 'menu' || element.classList.contains('menu-toggle')
    })
    if (menuTrigger) {
      menuTrigger.click()
      await sleep(420)
      found = findClickable(targetRaw)
    }
  }
  if (!found) return { ok: false, label: '' }
  const label = found.label
  try {
    found.element.scrollIntoView({ block: 'center', behavior: 'auto' })
  } catch {
    /* ignore */
  }
  await sleep(50)
  try {
    found.element.focus({ preventScroll: true })
  } catch {
    /* ignore */
  }
  found.element.click()
  return { ok: true, label }
}

function isUsableEditable(element: HTMLElement): boolean {
  if (!isEditableElement(element)) return false
  if (element.closest('[data-voice-assistant]')) return false
  if ((element as HTMLInputElement).disabled) return false
  if ((element as HTMLInputElement).readOnly) return false
  return isVisible(element)
}

function describeEditable(element: HTMLElement): string {
  const label =
    element.getAttribute('aria-label') ||
    element.getAttribute('placeholder') ||
    element.getAttribute('name') ||
    element.getAttribute('title')
  return label ? label.slice(0, 40) : 'the text box'
}

function fillElement(element: HTMLElement, value: string): void {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
    if (setter) setter.call(element, value)
    else element.value = value
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
  } else if (element.isContentEditable) {
    element.textContent = value
    element.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }))
  }
}

function computeArea(pathname: string): VoiceArea {
  if (pathname.startsWith('/admin')) return 'admin'
  if (pathname.startsWith('/teacher')) return 'teacher'
  return 'student'
}

export function useVoiceAssistant(): VoiceAssistantState {
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  const teacherAuth = useTeacherAuth()
  const theme = useTheme()
  const runtimeRef = useRef({ navigate, location, auth, teacherAuth, theme })
  runtimeRef.current = { navigate, location, auth, teacherAuth, theme }

  const supported = Boolean(recognitionCtor()) && speechSupported()
  const supportedRef = useRef(supported)
  supportedRef.current = supported

  const initialEnabled = (() => {
    try {
      return localStorage.getItem(ENABLED_KEY) !== '0'
    } catch {
      return true
    }
  })()
  const [enabled, setEnabledState] = useState(initialEnabled)
  const enabledRef = useRef(initialEnabled)
  const [status, setStatusState] = useState<VoiceStatus>(() =>
    !supported ? 'unsupported' : initialEnabled ? 'starting' : 'off',
  )
  const statusRef = useRef(status)
  const [mode, setModeState] = useState<'idle' | 'command'>('idle')
  const modeRef = useRef(mode)
  const [interim, setInterimState] = useState('')
  const [heard, setHeardState] = useState('')
  const [reply, setReplyState] = useState('')
  const [replyTone, setReplyToneState] = useState<'ok' | 'bad' | 'info'>('info')
  const [error, setErrorState] = useState('')
  const [panelOpen, setPanelOpen] = useState(false)
  const panelOpenRef = useRef(panelOpen)
  panelOpenRef.current = panelOpen
  const [liveBusy, setLiveBusyState] = useState(() => liveMicBusy())
  const liveBusyRef = useRef(liveBusy)

  const activeRecRef = useRef<RecognitionLike | null>(null)
  const restartTimerRef = useRef<number | null>(null)
  const commandTimerRef = useRef<number | null>(null)
  const collapseTimerRef = useRef<number | null>(null)
  const speakingRef = useRef(false)
  const blockedRef = useRef(false)
  const permissionStateRef = useRef<string>('prompt')
  const lastInputRef = useRef<HTMLElement | null>(null)
  const lastReplyRef = useRef('')
  const audioCtxRef = useRef<AudioContext | null>(null)
  const speakGenerationRef = useRef(0)
  const mountedRef = useRef(true)
  const processingRef = useRef(false)
  const startRecognitionRef = useRef<() => void>(() => {})
  const handleFinalRef = useRef<(text: string) => void>(() => {})

  function setStatusBoth(next: VoiceStatus): void {
    statusRef.current = next
    setStatusState(next)
  }

  function clearRestartTimer(): void {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }
  }

  function clearCommandTimer(): void {
    if (commandTimerRef.current !== null) {
      window.clearTimeout(commandTimerRef.current)
      commandTimerRef.current = null
    }
  }

  function clearCollapseTimer(): void {
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current)
      collapseTimerRef.current = null
    }
  }

  function openPanel(): void {
    clearCollapseTimer()
    setPanelOpen(true)
  }

  function closePanel(): void {
    clearCollapseTimer()
    setPanelOpen(false)
  }

  function scheduleCollapse(ms = 4800): void {
    clearCollapseTimer()
    collapseTimerRef.current = window.setTimeout(() => {
      collapseTimerRef.current = null
      if (modeRef.current === 'idle' && !speakingRef.current) setPanelOpen(false)
    }, ms)
  }

  function resumeListeningIfPossible(): void {
    if (!supportedRef.current) {
      setStatusBoth('unsupported')
      return
    }
    if (!enabledRef.current) {
      setStatusBoth('off')
      return
    }
    if (liveBusyRef.current) {
      setStatusBoth('paused')
      return
    }
    if (blockedRef.current) {
      setStatusBoth('blocked')
      return
    }
    if (speakingRef.current) {
      setStatusBoth('speaking')
      return
    }
    setStatusBoth(modeRef.current === 'command' ? 'awake' : 'listening')
    scheduleRestart(220)
  }

  function stopRecognition(): void {
    clearRestartTimer()
    const rec = activeRecRef.current
    activeRecRef.current = null
    if (!rec) return
    rec.onresult = null
    rec.onerror = null
    rec.onend = null
    rec.onstart = null
    try {
      rec.abort()
    } catch {
      /* ignore */
    }
  }

  function scheduleRestart(delay = 300): void {
    clearRestartTimer()
    if (
      !enabledRef.current ||
      speakingRef.current ||
      liveBusyRef.current ||
      blockedRef.current ||
      !supportedRef.current ||
      document.hidden
    ) {
      return
    }
    restartTimerRef.current = window.setTimeout(() => {
      restartTimerRef.current = null
      startRecognitionRef.current()
    }, delay)
  }

  function ensureListening(): void {
    if (
      !supportedRef.current ||
      !enabledRef.current ||
      blockedRef.current ||
      speakingRef.current ||
      liveBusyRef.current ||
      activeRecRef.current ||
      document.hidden
    ) {
      return
    }
    startRecognitionRef.current()
  }

  function playChime(): void {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return
      const context = audioCtxRef.current ?? new AudioCtor()
      audioCtxRef.current = context
      if (context.state === 'suspended') void context.resume().catch(() => undefined)
      const now = context.currentTime
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(660, now)
      oscillator.frequency.exponentialRampToValueAtTime(920, now + 0.12)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(now)
      oscillator.stop(now + 0.25)
      oscillator.onended = () => {
        try {
          oscillator.disconnect()
          gain.disconnect()
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* audio unavailable */
    }
  }

  function startRecognition(): void {
    if (
      !supportedRef.current ||
      !enabledRef.current ||
      speakingRef.current ||
      liveBusyRef.current ||
      blockedRef.current ||
      document.hidden ||
      activeRecRef.current
    ) {
      return
    }
    const Ctor = recognitionCtor()
    if (!Ctor) return
    clearRestartTimer()
    let rec: RecognitionLike
    try {
      rec = new Ctor()
    } catch {
      return
    }
    rec.lang = 'en-US'
    rec.continuous = true
    rec.interimResults = true
    rec.maxAlternatives = 1
    let cursor = 0
    let startWatchdog = 0
    const clearStartWatchdog = () => {
      if (startWatchdog) {
        window.clearTimeout(startWatchdog)
        startWatchdog = 0
      }
    }
    activeRecRef.current = rec

    rec.onstart = () => {
      if (activeRecRef.current !== rec) return
      clearStartWatchdog()
      if (blockedRef.current || !enabledRef.current || speakingRef.current || liveBusyRef.current) return
      setErrorState('')
      setStatusBoth(modeRef.current === 'command' ? 'awake' : 'listening')
    }

    rec.onresult = (event) => {
      if (activeRecRef.current !== rec || speakingRef.current) return
      const results = event.results
      while (cursor < results.length && results[cursor]?.isFinal) {
        const transcript = String(results[cursor]?.[0]?.transcript ?? '').trim()
        cursor += 1
        if (transcript) handleFinalRef.current(transcript)
      }
      let interimText = ''
      for (let i = cursor; i < results.length; i += 1) {
        const result = results[i]
        if (!result) continue
        interimText += `${String(result[0]?.transcript ?? '')} `
      }
      interimText = interimText.trim()
      if (interimText) setInterimState(interimText)
      else if (cursor >= results.length) setInterimState('')
    }

    rec.onerror = (event) => {
      if (activeRecRef.current !== rec) return
      clearStartWatchdog()
      const code = String(event?.error ?? 'unknown')
      if (code === 'aborted' || code === 'no-speech') return
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        blockedRef.current = true
        activeRecRef.current = null
        setStatusBoth('blocked')
        setErrorState(BLOCKED_MESSAGE)
        openPanel()
        return
      }
      if (code === 'audio-capture') {
        blockedRef.current = true
        activeRecRef.current = null
        setStatusBoth('blocked')
        setErrorState('No microphone was found. Connect a microphone, then click the mic button to retry.')
        openPanel()
        return
      }
      if (code === 'language-not-supported') {
        blockedRef.current = true
        activeRecRef.current = null
        setStatusBoth('blocked')
        setErrorState('This browser cannot recognise English speech.')
        openPanel()
        return
      }
      if (code === 'network') {
        activeRecRef.current = null
        setErrorState('Voice recognition lost its connection. Reconnecting…')
        setStatusBoth('starting')
        try {
          rec.abort()
        } catch {
          /* ignore */
        }
        scheduleRestart(2400)
      }
    }

    rec.onend = () => {
      clearStartWatchdog()
      if (activeRecRef.current === rec) activeRecRef.current = null
      if (
        !enabledRef.current ||
        speakingRef.current ||
        liveBusyRef.current ||
        blockedRef.current ||
        document.hidden
      ) {
        return
      }
      scheduleRestart(280)
    }

    try {
      rec.start()
      startWatchdog = window.setTimeout(() => {
        startWatchdog = 0
        if (activeRecRef.current !== rec) return
        if (permissionStateRef.current === 'prompt') return
        activeRecRef.current = null
        try {
          rec.abort()
        } catch {
          /* ignore */
        }
        scheduleRestart(600)
      }, 7000)
    } catch {
      if (activeRecRef.current === rec) activeRecRef.current = null
      scheduleRestart(1200)
    }
  }
  startRecognitionRef.current = startRecognition

  function armCommandTimer(): void {
    clearCommandTimer()
    commandTimerRef.current = window.setTimeout(() => {
      commandTimerRef.current = null
      if (modeRef.current !== 'command') return
      modeRef.current = 'idle'
      setModeState('idle')
      setInterimState('')
      setHeardState('')
      if (enabledRef.current && !blockedRef.current) {
        setStatusBoth(speakingRef.current ? 'speaking' : liveBusyRef.current ? 'paused' : 'listening')
      }
      scheduleCollapse(1600)
    }, COMMAND_WINDOW_MS)
  }

  function enterCommandMode(): void {
    clearCollapseTimer()
    if (modeRef.current !== 'command') {
      modeRef.current = 'command'
      setModeState('command')
      setInterimState('')
      setHeardState('')
      setReplyState('')
      setReplyToneState('info')
      setErrorState('')
      openPanel()
      playChime()
    }
    if (enabledRef.current && !speakingRef.current && !liveBusyRef.current && !blockedRef.current) {
      setStatusBoth('awake')
    }
    armCommandTimer()
  }

  function armFollowUpWindow(): void {
    if (!enabledRef.current || liveBusyRef.current || blockedRef.current) return
    clearCollapseTimer()
    modeRef.current = 'command'
    setModeState('command')
    openPanel()
    if (!speakingRef.current) setStatusBoth('awake')
    armCommandTimer()
  }

  function wakeWithCommand(command: string): void {
    if (modeRef.current !== 'command') {
      clearCollapseTimer()
      modeRef.current = 'command'
      setModeState('command')
      openPanel()
      playChime()
    }
    clearCommandTimer()
    modeRef.current = 'idle'
    setModeState('idle')
    setInterimState('')
    setHeardState(command)
    setReplyState('')
    setReplyToneState('info')
    setErrorState('')
    if (enabledRef.current && !speakingRef.current && !liveBusyRef.current && !blockedRef.current) {
      setStatusBoth('awake')
    }
    void runCommandText(command, { followUp: true })
  }

  function processFinal(rawText: string): void {
    const text = rawText.replace(/\s+/g, ' ').trim()
    if (!text || document.hidden) return
    if (modeRef.current === 'command') {
      const wake = splitWakeWord(text)
      const command = wake.hasWake ? wake.remainder : text
      if (!command) {
        armCommandTimer()
        setInterimState('')
        return
      }
      clearCommandTimer()
      modeRef.current = 'idle'
      setModeState('idle')
      setInterimState('')
      setHeardState(command)
      setReplyState('')
      setErrorState('')
      void runCommandText(command, { followUp: true })
      return
    }
    const wake = splitWakeWord(text)
    if (!wake.hasWake) return
    if (!wake.remainder) {
      enterCommandMode()
      return
    }
    wakeWithCommand(wake.remainder)
  }
  handleFinalRef.current = processFinal

  function speakReply(text: string, options?: { silent?: boolean }): void {
    const clean = cleanForSpeech(text).slice(0, 700)
    if (!clean || options?.silent || !voiceSynthesisSupported()) {
      speakingRef.current = false
      resumeListeningIfPossible()
      return
    }
    const synth = window.speechSynthesis
    try {
      synth.cancel()
    } catch {
      /* ignore */
    }
    stopRecognition()
    speakingRef.current = true
    setStatusBoth('speaking')
    const gen = ++speakGenerationRef.current
    let finished = false
    let hardTimer = 0
    let pollTimer = 0
    const finish = () => {
      if (finished || !mountedRef.current || speakGenerationRef.current !== gen) return
      finished = true
      if (hardTimer) window.clearTimeout(hardTimer)
      if (pollTimer) window.clearInterval(pollTimer)
      speakingRef.current = false
      resumeListeningIfPossible()
    }
    // Chrome can leave speechSynthesis.speaking stuck true and never fire onend;
    // always release the listener once the utterance is done or the time is up.
    hardTimer = window.setTimeout(() => {
      if (finished || !mountedRef.current || speakGenerationRef.current !== gen) return
      try {
        synth.cancel()
      } catch {
        /* ignore */
      }
      finish()
    }, Math.max(3500, Math.min(12000, 1800 + clean.length * 75)))
    pollTimer = window.setInterval(() => {
      if (finished || !mountedRef.current || speakGenerationRef.current !== gen) {
        window.clearInterval(pollTimer)
        pollTimer = 0
        return
      }
      if (!synth.speaking && !synth.pending) {
        window.clearInterval(pollTimer)
        pollTimer = 0
        window.setTimeout(finish, 350)
      }
    }, 400)
    try {
      const utterance = new SpeechSynthesisUtterance(clean)
      utterance.lang = 'en-US'
      utterance.rate = 1.05
      utterance.pitch = 1
      const voice = pickBestVoice('en-US', getBrowserVoices())
      if (voice) utterance.voice = voice
      utterance.onend = finish
      utterance.onerror = finish
      synth.speak(utterance)
      try {
        if (synth.paused) synth.resume()
      } catch {
        /* ignore */
      }
    } catch {
      finish()
    }
  }

  function disableVoice(): void {
    enabledRef.current = false
    setEnabledState(false)
    try {
      localStorage.setItem(ENABLED_KEY, '0')
    } catch {
      /* storage unavailable */
    }
    blockedRef.current = false
    clearCommandTimer()
    clearRestartTimer()
    stopRecognition()
    if (modeRef.current !== 'idle') {
      modeRef.current = 'idle'
      setModeState('idle')
    }
    speakingRef.current = false
    speakGenerationRef.current += 1
    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* ignore */
    }
    setInterimState('')
    setHeardState('')
    setErrorState('')
    setStatusBoth('off')
  }

  function enableVoice(autoCollapse = false): void {
    blockedRef.current = false
    enabledRef.current = true
    setEnabledState(true)
    try {
      localStorage.setItem(ENABLED_KEY, '1')
    } catch {
      /* storage unavailable */
    }
    setErrorState('')
    openPanel()
    if (!supportedRef.current) {
      setStatusBoth('unsupported')
      return
    }
    clearCommandTimer()
    clearRestartTimer()
    stopRecognition()
    setStatusBoth('starting')
    startRecognitionRef.current()
    if (autoCollapse) scheduleCollapse(4800)
  }

  function retryVoice(): void {
    blockedRef.current = false
    setErrorState('')
    openPanel()
    if (!enabledRef.current) {
      enableVoice(true)
      return
    }
    if (!supportedRef.current) {
      setStatusBoth('unsupported')
      return
    }
    clearRestartTimer()
    stopRecognition()
    setStatusBoth('starting')
    startRecognitionRef.current()
  }

  function findEditableInput(): HTMLElement | null {
    const last = lastInputRef.current
    if (last && isUsableEditable(last)) return last
    const candidates = Array.from(document.querySelectorAll<HTMLElement>('textarea, input, [contenteditable="true"]'))
    const usable = candidates.filter(isUsableEditable)
    return (
      usable.find((element) => element instanceof HTMLTextAreaElement) ??
      usable.find((element) => {
        if (!(element instanceof HTMLInputElement)) return false
        return ['text', 'search', 'email', 'url', 'tel', 'number'].includes((element.type || 'text').toLowerCase())
      }) ??
      usable[0] ??
      null
    )
  }

  function currentContext(): VoiceCommandContext {
    const rt = runtimeRef.current
    const pathname = rt.location.pathname
    const area = computeArea(pathname)
    const studentAuthed = Boolean(rt.auth.user || getToken())
    const adminAuthed = Boolean(getAdminToken())
    const teacherAuthed = Boolean(
      rt.teacherAuth.teacher || getTeacherToken() || getAdminTeacherToken() || adminAuthed,
    )
    return { area, studentAuthed, teacherAuthed, adminAuthed }
  }

  function performNavigate(
    path: string,
    label: string,
    authLevel: NavigationAuth,
    ctx: VoiceCommandContext,
  ): ExecutionResult {
    const rt = runtimeRef.current
    const pathname = path.split('?')[0]
    if (pathname === '/login') {
      if (ctx.studentAuthed) {
        return {
          reply: "You're already signed in. Say log out if you want to switch accounts.",
          tone: 'info',
        }
      }
      rt.navigate(path)
      return {
        reply: path.includes('mode=register') ? 'Opening the sign up page.' : 'Opening the login page.',
        tone: 'ok',
      }
    }
    if (pathname === '/admin/login') {
      if (ctx.adminAuthed) {
        rt.navigate('/admin')
        return { reply: 'You are already signed in. Opening the Admin Panel.', tone: 'ok' }
      }
      rt.navigate(path)
      return { reply: 'Opening Admin Login.', tone: 'ok' }
    }
    if (authLevel === 'admin') {
      if (ctx.adminAuthed) {
        rt.navigate(path)
        return { reply: `Opening ${label}.`, tone: 'ok' }
      }
      rt.navigate('/admin')
      return { reply: 'Please sign in to the admin console. Opening Admin Login.', tone: 'info' }
    }
    if (authLevel === 'teacher') {
      if (ctx.teacherAuthed || ctx.adminAuthed) {
        rt.navigate(path)
        return { reply: `Opening ${label}.`, tone: 'ok' }
      }
      if (ctx.studentAuthed) {
        return {
          reply: 'The Teacher Panel is only for teacher accounts. Student accounts cannot open it.',
          tone: 'bad',
        }
      }
      rt.navigate('/teacher/login')
      return { reply: 'Please sign in to the teacher panel first. Opening Teacher Login.', tone: 'info' }
    }
    if (authLevel === 'student' && !ctx.studentAuthed) {
      rt.navigate(`/login?next=${encodeURIComponent(path)}`)
      return {
        reply: `Please sign in first. Opening the login page for ${label}.`,
        tone: 'info',
      }
    }
    rt.navigate(path)
    return { reply: `Opening ${label}.`, tone: 'ok' }
  }

  async function resolveTargetAsCommand(
    target: ResolvedTarget,
    ctx: VoiceCommandContext,
  ): Promise<ExecutionResult> {
    if (target.kind === 'navigate') {
      return performNavigate(target.path, target.label, target.auth, ctx)
    }
    const clicked = await performClickByTarget(target.target)
    if (clicked.ok) return { reply: `Clicked ${clicked.label}.`, tone: 'ok' }
    return { reply: `I couldn't find ${target.target} on this page.`, tone: 'bad' }
  }

  async function executeSingle(rawCommand: string): Promise<ExecutionResult> {
    const rt = runtimeRef.current
    const ctx = currentContext()
    const command = parseVoiceCommand(rawCommand, ctx)
    openPanel()

    switch (command.kind) {
      case 'none':
        return { reply: '', tone: 'info', speak: false }
      case 'unknown':
        return { reply: USAGE_MESSAGE, tone: 'info' }
      case 'help':
        return { reply: HELP_MESSAGE, tone: 'ok', holdMs: 7500 }
      case 'navigate':
        return performNavigate(command.path, command.label, command.auth, ctx)
      case 'click': {
        const clicked = await performClickByTarget(command.target)
        if (clicked.ok) return { reply: `Clicked ${clicked.label}.`, tone: 'ok' }
        const resolved = resolveTarget(command.target, ctx)
        if (resolved) {
          const fallback = await resolveTargetAsCommand(resolved, ctx)
          if (fallback.tone !== 'bad') return fallback
        }
        return { reply: `I couldn't find ${command.target} on this page.`, tone: 'bad' }
      }
      case 'open-fallback': {
        const clicked = await performClickByTarget(command.target)
        if (clicked.ok) return { reply: `Clicked ${clicked.label}.`, tone: 'ok' }
        return { reply: `I couldn't find ${command.target} on this page.`, tone: 'bad' }
      }
      case 'type': {
        const element = findEditableInput()
        if (!element) return { reply: 'There is no text box on this page to type into.', tone: 'bad' }
        fillElement(element, command.text)
        try {
          element.focus({ preventScroll: true })
        } catch {
          /* ignore */
        }
        const shown = command.text.length > 70 ? `${command.text.slice(0, 70)}…` : command.text
        return { reply: `Typed ${shown} into ${describeEditable(element)}.`, tone: 'ok' }
      }
      case 'clear-input': {
        const element = findEditableInput()
        if (!element) return { reply: 'There is no text box on this page to clear.', tone: 'bad' }
        fillElement(element, '')
        try {
          element.focus({ preventScroll: true })
        } catch {
          /* ignore */
        }
        return { reply: 'Cleared the text box.', tone: 'ok' }
      }
      case 'enter': {
        const activeElement = document.activeElement
        const active =
          activeElement instanceof HTMLElement && !activeElement.closest('[data-voice-assistant]')
            ? activeElement
            : null
        let element: HTMLElement | null = null
        if (active) {
          const tag = active.tagName
          if (isEditableElement(active) || tag === 'BUTTON' || tag === 'A') element = active
        }
        if (!element) element = findEditableInput()
        if (!element) {
          const button =
            findClickable('submit') ??
            findClickable('send') ??
            findClickable('search') ??
            findClickable('login') ??
            findClickable('save') ??
            findClickable('continue')
          if (!button) return { reply: "There's nothing to submit on this page.", tone: 'bad' }
          button.element.click()
          return { reply: `Clicked ${button.label}.`, tone: 'ok' }
        }
        if (
          element instanceof HTMLButtonElement ||
          element instanceof HTMLAnchorElement ||
          (element instanceof HTMLInputElement && ['submit', 'button'].includes(element.type))
        ) {
          element.click()
          return { reply: `Clicked ${displayLabel(element) || 'the button'}.`, tone: 'ok' }
        }
        try {
          element.focus({ preventScroll: true })
        } catch {
          /* ignore */
        }
        const keyEvent = new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true,
        })
        const notCancelled = element.dispatchEvent(keyEvent)
        if (notCancelled && element instanceof HTMLInputElement) {
          const form = element.closest('form')
          if (form) {
            await sleep(30)
            form.requestSubmit()
          }
        }
        return { reply: 'Pressed Enter.', tone: 'ok' }
      }
      case 'back': {
        if (window.history.length > 1) rt.navigate(-1)
        else rt.navigate('/')
        return { reply: 'Going back.', tone: 'ok' }
      }
      case 'forward': {
        rt.navigate(1)
        return { reply: 'Going forward.', tone: 'ok' }
      }
      case 'refresh': {
        window.setTimeout(() => window.location.reload(), 650)
        return { reply: 'Refreshing the page.', tone: 'ok', speak: false }
      }
      case 'scroll': {
        const direction = command.direction
        if (direction === 'top') window.scrollTo({ top: 0, behavior: 'smooth' })
        else if (direction === 'bottom') {
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
        } else {
          const delta = Math.round(window.innerHeight * 0.72) * (direction === 'down' ? 1 : -1)
          window.scrollBy({ top: delta, behavior: 'smooth' })
        }
        const replyText =
          direction === 'top'
            ? 'Scrolling to the top.'
            : direction === 'bottom'
              ? 'Scrolling to the bottom.'
              : direction === 'down'
                ? 'Scrolling down.'
                : 'Scrolling up.'
        return { reply: replyText, tone: 'ok' }
      }
      case 'escape': {
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            code: 'Escape',
            keyCode: 27,
            which: 27,
            bubbles: true,
            cancelable: true,
          }),
        )
        return { reply: 'Closed.', tone: 'ok' }
      }
      case 'fullscreen': {
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen()
            return { reply: 'Exited full screen.', tone: 'ok' }
          }
          await document.documentElement.requestFullscreen()
          return { reply: 'Full screen on.', tone: 'ok' }
        } catch {
          return { reply: 'Your browser blocked full screen. Try clicking the full screen button.', tone: 'bad' }
        }
      }
      case 'toggle-menu': {
        const trigger = getClickableElements().find((element) => {
          const label = normalizePhrase(
            `${element.getAttribute('aria-label') ?? ''} ${element.getAttribute('title') ?? ''} ${element.innerText ?? ''}`,
          )
          return element.classList.contains('menu-toggle') || label === 'open menu' || label === 'close menu' || label.includes('sidebar')
        })
        if (!trigger) return { reply: "I couldn't find a menu on this page.", tone: 'bad' }
        trigger.click()
        return { reply: 'Toggled the menu.', tone: 'ok' }
      }
      case 'time': {
        const now = new Date()
        return {
          reply: `It's ${now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`,
          tone: 'ok',
        }
      }
      case 'date': {
        const now = new Date()
        return {
          reply: `Today is ${now.toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          })}.`,
          tone: 'ok',
        }
      }
      case 'read-page': {
        const main = document.querySelector('main') ?? document.body
        const heading = document.querySelector<HTMLElement>('main h1, main h2, h1, h2')?.innerText?.trim()
        const paragraph = main.querySelector<HTMLElement>('p')?.innerText?.trim()
        const text = [heading, paragraph].filter(Boolean).join('. ').replace(/\s+/g, ' ')
        const trimmed = text.length > 220 ? `${text.slice(0, 220)}…` : text
        return {
          reply: trimmed ? `This page is ${trimmed}` : `This page is ${document.title}.`,
          tone: 'ok',
        }
      }
      case 'logout': {
        const area = ctx.area
        rt.auth.logout()
        rt.teacherAuth.logout()
        setAdminToken(null)
        setAdminProfile(null)
        const destination = area === 'admin' ? '/admin/login' : area === 'teacher' ? '/teacher/login' : '/login'
        rt.navigate(destination, { replace: true })
        return { reply: 'You have been logged out.', tone: 'ok' }
      }
      case 'disable': {
        disableVoice()
        return {
          reply: 'Voice assistant muted. Click the microphone button to turn it back on.',
          tone: 'ok',
        }
      }
      case 'enable': {
        enableVoice(false)
        return { reply: 'Voice assistant is on. Just say Hey Echo.', tone: 'ok' }
      }
      case 'hush': {
        speakGenerationRef.current += 1
        speakingRef.current = false
        try {
          window.speechSynthesis?.cancel()
        } catch {
          /* ignore */
        }
        return { reply: 'Stopped speaking.', tone: 'ok', speak: false }
      }
      case 'repeat': {
        const last = lastReplyRef.current
        if (!last) return { reply: "I haven't said anything yet.", tone: 'info' }
        return { reply: last, tone: 'ok' }
      }
      case 'theme-toggle': {
        const currentMode = rt.theme.mode
        rt.theme.toggleTheme()
        return {
          reply: `Switched to ${currentMode === 'dark' ? 'light' : 'dark'} mode.`,
          tone: 'ok',
        }
      }
      case 'theme-mode': {
        if (rt.theme.mode === command.mode) {
          return { reply: `It's already in ${command.mode} mode.`, tone: 'info' }
        }
        rt.theme.setTheme((command.mode === 'dark' ? 'dark' : 'light') as Theme)
        return { reply: `Switched to ${command.mode} mode.`, tone: 'ok' }
      }
      case 'theme-name': {
        const target = normalizePhrase(command.name)
        const labelMatch = (label: string) => normalizePhrase(label)
        const found =
          THEMES.find((item) => item.id === target) ??
          THEMES.find((item) => labelMatch(item.label) === target) ??
          THEMES.find(
            (item) =>
              labelMatch(item.label).includes(target) ||
              target.includes(labelMatch(item.label)) ||
              target.split(' ').some((word) => word.length >= 4 && labelMatch(item.label).split(' ').includes(word)),
          )
        if (!found) return { reply: `I couldn't find a theme called ${command.name}.`, tone: 'bad' }
        rt.theme.setTheme(found.id as Theme)
        return { reply: `Switched to ${found.label} theme.`, tone: 'ok' }
      }
      case 'search': {
        const path = `/search?q=${encodeURIComponent(command.query)}`
        if (!ctx.studentAuthed) {
          rt.navigate(`/login?next=${encodeURIComponent(path)}`)
          return {
            reply: `Please sign in first. Opening the login page, then I can search for ${command.query}.`,
            tone: 'info',
          }
        }
        rt.navigate(path)
        return { reply: `Searching for ${command.query}.`, tone: 'ok' }
      }
      case 'ask': {
        const path = `/assistant?q=${encodeURIComponent(command.query)}`
        if (!ctx.studentAuthed) {
          rt.navigate(`/login?next=${encodeURIComponent(path)}`)
          return {
            reply: 'Please sign in first so Echo AI can answer that. Opening the login page.',
            tone: 'info',
          }
        }
        rt.navigate(path)
        return { reply: 'Opening Echo AI Assistant.', tone: 'ok' }
      }
      default:
        return { reply: USAGE_MESSAGE, tone: 'info' }
    }
  }

  async function runCommandText(rawCommand: string, options?: { followUp?: boolean }): Promise<void> {
    const command = rawCommand.trim()
    if (!command || processingRef.current) return
    processingRef.current = true
    clearCommandTimer()
    stopRecognition()
    try {
      const parts = splitCompoundCommand(command)
      const results: ExecutionResult[] = []
      for (let i = 0; i < parts.length; i += 1) {
        if (i > 0) await sleep(850)
        results.push(await executeSingle(parts[i]))
      }
      if (!mountedRef.current) return
      const combined = results
        .map((result) => result.reply)
        .filter(Boolean)
        .join(' ')
      const tone: 'ok' | 'bad' | 'info' = results.some((result) => result.tone === 'bad')
        ? 'bad'
        : results.some((result) => result.tone === 'ok')
          ? 'ok'
          : 'info'
      if (combined) {
        setReplyState(combined)
        setReplyToneState(tone)
        lastReplyRef.current = combined
      }
      setInterimState('')
      setErrorState('')
      const holdMs = Math.max(4800, ...results.map((result) => result.holdMs ?? 0))
      const shouldSpeak = results.some((result) => result.speak !== false)
      if (shouldSpeak && combined) speakReply(combined)
      else resumeListeningIfPossible()
      if (options?.followUp) armFollowUpWindow()
      else if (modeRef.current === 'idle') scheduleCollapse(holdMs)
    } catch {
      const message = 'Something went wrong while doing that. Please try again.'
      if (mountedRef.current) {
        setReplyState(message)
        setReplyToneState('bad')
        lastReplyRef.current = message
        speakReply(message)
      }
    } finally {
      processingRef.current = false
    }
  }

  function exitCommandMode(): void {
    if (modeRef.current !== 'command') return
    clearCommandTimer()
    modeRef.current = 'idle'
    setModeState('idle')
    setInterimState('')
    resumeListeningIfPossible()
  }

  function handlePillClick(): void {
    if (!supportedRef.current) {
      openPanel()
      return
    }
    if (!enabledRef.current) {
      enableVoice(false)
      enterCommandMode()
      return
    }
    if (blockedRef.current) {
      retryVoice()
      if (!blockedRef.current) enterCommandMode()
      return
    }
    if (panelOpenRef.current) {
      closePanel()
      exitCommandMode()
      return
    }
    openPanel()
    if (!processingRef.current && !speakingRef.current && !liveBusyRef.current && !blockedRef.current) {
      enterCommandMode()
    }
  }

  function toggleEnabled(): void {
    if (enabledRef.current) disableVoice()
    else enableVoice(false)
  }

  function hidePanel(): void {
    closePanel()
    exitCommandMode()
  }

  function runText(text: string): void {
    clearCommandTimer()
    if (modeRef.current !== 'idle') {
      modeRef.current = 'idle'
      setModeState('idle')
    }
    setInterimState('')
    setHeardState(text)
    setReplyState('')
    setErrorState('')
    openPanel()
    void runCommandText(text)
  }

  useEffect(() => {
    mountedRef.current = true
    liveBusyRef.current = liveMicBusy()
    setLiveBusyState(liveMicBusy())

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearRestartTimer()
        stopRecognition()
      } else {
        ensureListening()
      }
    }

    const onLiveMic = (event: Event) => {
      const busy = Boolean((event as CustomEvent<{ busy?: boolean }>).detail?.busy)
      liveBusyRef.current = busy
      setLiveBusyState(busy)
      if (busy) {
        clearRestartTimer()
        clearCommandTimer()
        stopRecognition()
        if (modeRef.current !== 'idle') {
          modeRef.current = 'idle'
          setModeState('idle')
        }
        setInterimState('')
        setHeardState('')
        if (enabledRef.current) setStatusBoth('paused')
      } else if (enabledRef.current && !blockedRef.current) {
        setStatusBoth(speakingRef.current ? 'speaking' : modeRef.current === 'command' ? 'awake' : 'starting')
        scheduleRestart(180)
      }
    }

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && !target.closest('[data-voice-assistant]') && isEditableElement(target)) {
        lastInputRef.current = target
      }
    }

    const onVoiceCommand = (event: Event) => {
      const detail = (event as CustomEvent).detail
      const text =
        typeof detail === 'string'
          ? detail
          : detail && typeof detail === 'object' && typeof (detail as { text?: unknown }).text === 'string'
            ? (detail as { text: string }).text
            : ''
      if (text.trim()) {
        const trimmed = text.trim()
        handleFinalRef.current(splitWakeWord(trimmed).hasWake ? trimmed : `Hey Echo ${trimmed}`)
      }
    }

    const onGesture = () => {
      if (
        !supportedRef.current ||
        !enabledRef.current ||
        speakingRef.current ||
        liveBusyRef.current ||
        activeRecRef.current ||
        document.hidden
      ) {
        return
      }
      if (blockedRef.current) {
        if (permissionStateRef.current === 'denied') return
        blockedRef.current = false
        setErrorState('')
      }
      startRecognitionRef.current()
    }

    const synth = window.speechSynthesis
    const primeVoices = () => {
      try {
        getBrowserVoices()
      } catch {
        /* optional */
      }
    }
    primeVoices()
    if (synth && typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', primeVoices)
    }

    let permissionStatus: PermissionStatus | null = null
    const onPermissionChange = () => {
      permissionStateRef.current = permissionStatus?.state ?? 'prompt'
      if (permissionStatus?.state === 'granted') {
        ensureListening()
      } else if (permissionStatus?.state === 'denied' && blockedRef.current) {
        setErrorState(BLOCKED_MESSAGE)
      }
    }
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((statusResult) => {
          if (!mountedRef.current) return
          permissionStatus = statusResult
          permissionStateRef.current = statusResult.state
          statusResult.onchange = onPermissionChange
          if (statusResult.state === 'granted' && enabledRef.current && supportedRef.current) {
            ensureListening()
          }
        })
        .catch(() => undefined)
    }

    let startTimer = 0
    if (supportedRef.current && enabledRef.current) {
      startTimer = window.setTimeout(() => {
        ensureListening()
      }, 900)
    }

    window.addEventListener('echocare:live-mic', onLiveMic)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('echocare:voice-command', onVoiceCommand)
    window.addEventListener('pointerdown', onGesture, true)
    window.addEventListener('keydown', onGesture, true)
    document.addEventListener('focusin', onFocusIn)

    return () => {
      mountedRef.current = false
      window.clearTimeout(startTimer)
      window.removeEventListener('echocare:live-mic', onLiveMic)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('echocare:voice-command', onVoiceCommand)
      window.removeEventListener('pointerdown', onGesture, true)
      window.removeEventListener('keydown', onGesture, true)
      document.removeEventListener('focusin', onFocusIn)
      if (synth && typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', primeVoices)
      }
      if (permissionStatus) permissionStatus.onchange = null
      clearRestartTimer()
      clearCommandTimer()
      clearCollapseTimer()
      stopRecognition()
      speakingRef.current = false
      speakGenerationRef.current += 1
      try {
        window.speechSynthesis?.cancel()
      } catch {
        /* ignore */
      }
      try {
        audioCtxRef.current?.close()
      } catch {
        /* ignore */
      }
      audioCtxRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    supported,
    enabled,
    status,
    liveBusy,
    interim,
    heard,
    reply,
    replyTone,
    error,
    panelOpen,
    examples: EXAMPLES,
    onPillClick: handlePillClick,
    toggleEnabled,
    retry: retryVoice,
    hidePanel,
    runText,
  }
}
