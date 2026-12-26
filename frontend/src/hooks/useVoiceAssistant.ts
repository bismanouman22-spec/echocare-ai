import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { THEMES, useTheme } from '../context/ThemeContext'
import type { Theme } from '../context/ThemeContext'
import { useTeacherAuth } from '../context/TeacherAuthContext'
import { API_BASE, getToken } from '../lib/api'
import { setAdminProfile, setAdminToken, getAdminToken } from '../lib/adminApi'
import { getAdminTeacherToken, getTeacherToken } from '../lib/teacherApi'
import { isEmbeddedBrowser, liveMicBusy, speechSupported } from '../lib/speech'
import {
  cleanForSpeech,
  getBrowserVoices,
  pickBestVoice,
  readStoredVoiceGender,
  voiceSynthesisSupported,
} from '../lib/translationVoice'
import { DEFAULT_LANGUAGES } from '../lib/languages'
import { audioPlaybackSupported, NeuralSpeaker } from '../lib/neuralVoice'
import type { NeuralClip } from '../lib/neuralVoice'
import { useEffectiveAssistantContext } from '../context/AssistantContext'
import type { AssistantPageContext } from '../context/AssistantContext'
import {
  isEditableElement,
  normalizePhrase,
  parseVoiceCommand,
  resolveTarget,
  splitCompoundCommand,
  splitWakeWord,
} from '../lib/voiceCommands'
import type { ClassAction, NavigationAuth, ResolvedTarget, VoiceArea, VoiceCommandContext } from '../lib/voiceCommands'
import {
  LISTEN_LANGUAGE_LABELS,
  PRIMARY_LISTEN_LANGUAGE,
  foldText,
  fuzzyCorrectEnglish,
  hasNonAscii,
  localizeCommand,
  tokenSimilarity,
} from '../lib/voiceMultilingual'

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
  languages: string[]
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
  onspeechstart?: (() => void) | null
  onspeechend?: (() => void) | null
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
const COMMAND_WINDOW_MS = 15000
const EXAMPLES = [
  'What is photosynthesis?',
  'Explain gravity simply',
  'Open library',
  'Type Ayesha in name',
  'Start class',
  'ترتیبات کھولو',
  'Ouvre la bibliothèque',
  'ابدأ الحصة',
  'Librery kholo',
]
const HELP_MESSAGE =
  'I can do two things in any language. First, ask me anything, like what is photosynthesis, explain gravity, who wrote Hamlet, or what is on this slide, and I answer aloud like an AI using the page you are viewing when it helps. Second, I control the whole site: say Hey Echo then open any page or section, click buttons, start or end a class, type into any field, choose dropdowns, check boxes, scroll, change themes, or search. I also understand look-alike and mispronounced words. For example: what is gravity, open settings, type Ayesha in name, select Biology in subject, start class, end class, or click save changes.'
const USAGE_MESSAGE =
  "I'm not sure what to do. Try asking me any question, like what is photosynthesis or explain gravity, or say open library, start class, click save changes, or help."
const BLOCKED_MESSAGE =
  'Microphone permission is blocked. Allow microphone access in the address bar, then click the mic button to retry.'
const TAP_MESSAGE =
  'Click anywhere on the page once to allow the microphone. After that, Hey Echo listens automatically — no button needed.'
const CLASS_START_LABELS = ['start class', 'start live class', 'start session', 'start live session', 'start teaching', 'go live', 'start broadcast', 'start broadcasting', 'start live', 'begin class']
const CLASS_END_LABELS = ['end class', 'end session', 'stop class', 'stop session', 'stop broadcast', 'stop broadcasting', 'end live', 'stop live', 'finish class', 'go offline', 'end broadcast']
const TEACHER_START_LABELS = [...CLASS_START_LABELS, 'start class', 'start live class', 'start teaching', 'start broadcasting']
const TEACHER_END_LABELS = [...CLASS_END_LABELS, 'end class', 'stop broadcasting']
const STUDENT_START_LABELS = ['start live lecture', 'start lecture', 'start live class', 'start class', 'start a new lecture', 'start new lecture', 'join class', 'join live class', 'join lecture', 'join session', 'join live session']
const STUDENT_END_LABELS = ['stop', 'stop lecture', 'end lecture', 'end class', 'stop class', 'leave class', 'leave lecture', 'leave session', 'leave', 'exit class', 'finish lecture']

interface ExecutionResult {
  reply: string
  tone: 'ok' | 'bad' | 'info'
  speak?: boolean
  holdMs?: number
  lang?: string
}

interface AnswerTurn {
  role: 'user' | 'assistant'
  content: string
}

interface UniversalSpeechResult {
  english: string
  transcript: string
  language: string
  wake: boolean
  at: number
}

const LANGUAGE_ALIASES: Record<string, string> = {
  english: 'en-US',
  urdu: 'ur-PK',
  hindi: 'hi-IN',
  arabic: 'ar-SA',
  bengali: 'bn-IN',
  bangla: 'bn-IN',
  persian: 'fa-IR',
  farsi: 'fa-IR',
  turkish: 'tr-TR',
  indonesian: 'id-ID',
  french: 'fr-FR',
  spanish: 'es-ES',
  punjabi: 'pa-IN',
  sindhi: 'sd-PK',
  chinese: 'zh-CN',
  mandarin: 'zh-CN',
  pashto: 'ps-AF',
  pushto: 'ps-AF',
  saraiki: 'skr-PK',
  balochi: 'bal-PK',
  kashmiri: 'ks-IN',
  kurdish: 'ckb-IQ',
  sorani: 'ckb-IQ',
  nepali: 'ne-NP',
  tamil: 'ta-IN',
  swahili: 'sw-KE',
  german: 'de-DE',
  japanese: 'ja-JP',
  portuguese: 'pt-BR',
  russian: 'ru-RU',
}

function resolveSpeechLanguage(value: string): { code: string; name: string } {
  const raw = String(value ?? '').trim()
  if (!raw) return { code: 'en-US', name: 'English' }
  const lower = raw.toLowerCase()
  const alias = LANGUAGE_ALIASES[lower] ?? LANGUAGE_ALIASES[lower.split(/[\s(]/)[0]]
  const option =
    DEFAULT_LANGUAGES.find((language) => language.code.toLowerCase() === lower) ??
    DEFAULT_LANGUAGES.find((language) => language.name.toLowerCase() === lower) ??
    DEFAULT_LANGUAGES.find((language) => language.code.toLowerCase().split('-')[0] === lower) ??
    (alias ? DEFAULT_LANGUAGES.find((language) => language.code === alias) : undefined)
  if (option) return { code: option.code, name: option.name }
  return { code: alias ?? 'en-US', name: raw }
}

function compactAssistantContext(context: AssistantPageContext): Record<string, unknown> {
  const payload: Record<string, unknown> = { page: context.page, pageName: context.pageName }
  const title = context.title?.trim()
  if (title) payload.title = title.slice(0, 160)
  const summary = context.summary?.trim()
  if (summary) payload.summary = summary.slice(0, 2600)
  if (context.slides) {
    payload.slides = {
      name: context.slides.name.slice(0, 120),
      current: context.slides.current,
      total: context.slides.total,
      currentText: (context.slides.currentText || '').slice(0, 4000),
      relatedText: (context.slides.relatedText || '').slice(0, 5000),
    }
  }
  if (context.transcript && context.transcript.length > 0) {
    payload.transcript = context.transcript.slice(-14).map((line) => line.slice(0, 450))
  }
  return payload
}

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

function encodeWavBlob(samples: Float32Array, inputRate: number): Blob {
  const targetRate = 16000
  let pcm = samples
  if (inputRate > targetRate) {
    const ratio = inputRate / targetRate
    const length = Math.max(1, Math.floor(samples.length / ratio))
    const resampled = new Float32Array(length)
    for (let i = 0; i < length; i += 1) {
      const start = Math.floor(i * ratio)
      const end = Math.min(samples.length, Math.max(start + 1, Math.floor((i + 1) * ratio)))
      let total = 0
      for (let j = start; j < end; j += 1) total += samples[j]
      resampled[i] = total / (end - start)
    }
    pcm = resampled
  }
  const buffer = new ArrayBuffer(44 + pcm.length * 2)
  const view = new DataView(buffer)
  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
  }
  writeString(0, 'RIFF')
  view.setUint32(4, 36 + pcm.length * 2, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, targetRate, true)
  view.setUint32(28, targetRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, pcm.length * 2, true)
  let offset = 44
  for (let i = 0; i < pcm.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, pcm[i]))
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
    offset += 2
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

function isVisible(element: HTMLElement): boolean {
  if (!element.isConnected) return false
  if (element.closest('[aria-hidden="true"]')) return false
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false
  const style = window.getComputedStyle(element)
  return style.display !== 'none' && style.visibility !== 'hidden' && style.pointerEvents !== 'none'
}

const CLICKABLE_SELECTOR =
  'a[href], button, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="switch"], [role="checkbox"], [role="radio"], input[type="submit"], input[type="button"], summary, label'
const FIELD_SKIP_TYPES = new Set(['hidden', 'checkbox', 'radio', 'file', 'submit', 'button', 'reset', 'image', 'range', 'color'])
const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'to',
  'on',
  'in',
  'of',
  'for',
  'and',
  'or',
  'my',
  'me',
  'please',
  'now',
  'button',
  'link',
  'tab',
  'item',
  'icon',
  'this',
  'that',
  'it',
  'can',
  'you',
  'i',
  'want',
  'would',
  'like',
  'just',
  'simply',
  'some',
  'any',
])
const TOKEN_CANON: Record<string, string> = {
  begin: 'start',
  begins: 'start',
  starting: 'start',
  started: 'start',
  end: 'stop',
  ends: 'stop',
  ending: 'stop',
  ended: 'stop',
  finish: 'stop',
  finishes: 'stop',
  finished: 'stop',
  finishing: 'stop',
  complete: 'stop',
  completes: 'stop',
  completed: 'stop',
  completing: 'stop',
  done: 'stop',
  leave: 'stop',
  quit: 'stop',
  exit: 'stop',
  close: 'stop',
  remove: 'delete',
  removes: 'delete',
  trash: 'delete',
  erase: 'delete',
  change: 'edit',
  changes: 'edit',
  update: 'save',
  updates: 'save',
  create: 'add',
  new: 'add',
  show: 'open',
  view: 'open',
  expand: 'open',
  hide: 'close',
  sign: 'log',
  signing: 'log',
  logged: 'log',
  pause: 'pause',
  resume: 'resume',
  play: 'play',
}

function canonicalTokens(raw: string): string[] {
  let text = normalizePhrase(raw)
  text = text
    .replace(/\blog in\b/g, 'login')
    .replace(/\bsign in\b/g, 'login')
    .replace(/\bsignin\b/g, 'login')
    .replace(/\blog out\b/g, 'logout')
    .replace(/\bsign out\b/g, 'logout')
    .replace(/\bsignout\b/g, 'logout')
    .replace(/\bsign up\b/g, 'register')
  return text
    .split(' ')
    .filter((token) => token && !STOP_WORDS.has(token))
    .map((token) => TOKEN_CANON[token] ?? token)
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function scoreLabelText(labelRaw: string, targetRaw: string): number {
  const label = normalizePhrase(labelRaw)
  const target = normalizePhrase(targetRaw)
  if (!label || !target) return 0
  let score = 0
  if (label === target) score = 100
  else if (label.startsWith(`${target} `)) score = 84
  else if (target.startsWith(`${label} `) && label.length >= 3) score = 72 - Math.min(20, target.length - label.length)
  else if (label.includes(target) && target.length >= 3) score = 64 - Math.min(20, Math.max(0, label.length - target.length) / 2)
  else if (target.includes(label) && label.length >= 3) score = 54 - Math.min(20, Math.max(0, target.length - label.length) / 2)
  else if (new RegExp(`\\b${escapeRegExp(label)}\\b`).test(target) && label.length >= 3) score = 48
  if (score >= 100) return score
  const labelTokens = canonicalTokens(labelRaw)
  const targetTokens = canonicalTokens(targetRaw)
  if (!labelTokens.length || !targetTokens.length) return score
  const labelSet = new Set(labelTokens)
  const targetSet = new Set(targetTokens)
  if (labelTokens.length === targetTokens.length && labelTokens.every((token) => targetSet.has(token))) {
    score = Math.max(score, 98)
  }
  if (targetTokens.every((token) => labelSet.has(token))) {
    score = Math.max(score, 58 + Math.min(12, Math.round((12 * targetTokens.length) / labelTokens.length)))
  }
  if (labelTokens.every((token) => targetSet.has(token))) {
    score = Math.max(score, 50 + Math.min(8, Math.round((8 * labelTokens.length) / targetTokens.length)))
  }
  const overlap = targetTokens.filter((token) => labelSet.has(token)).length
  const ratio = overlap / targetTokens.length
  if (targetTokens.length >= 2 && overlap >= 1 && ratio >= 0.5) {
    score = Math.max(score, 28 + Math.round(ratio * 16))
  }
  let fuzzyMatched = 0
  let fuzzySum = 0
  for (const targetToken of targetTokens) {
    let best = 0
    for (const labelToken of labelTokens) {
      const similarity = tokenSimilarity(labelToken, targetToken)
      if (similarity > best) best = similarity
    }
    if (best >= 0.8) {
      fuzzyMatched += 1
      fuzzySum += best
    }
  }
  const fuzzyRatio = fuzzyMatched / targetTokens.length
  if (fuzzyMatched >= 1 && fuzzyRatio >= 0.6) {
    score = Math.max(score, Math.round(26 + fuzzyRatio * 20 + (fuzzySum / fuzzyMatched) * 20))
  }
  return score
}

function getClickableElements(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(CLICKABLE_SELECTOR)).filter((element) => {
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

function findClickable(targetRaw: string): { element: HTMLElement; label: string; score: number } | null {
  const target = normalizeClickTarget(targetRaw)
  if (!target) return null
  let best: { element: HTMLElement; label: string; score: number } | null = null
  let bestScore = 0
  for (const element of getClickableElements()) {
    const label = matchLabel(element)
    if (!label) continue
    let score = scoreLabelText(label, target)
    if (!score) continue
    const rect = element.getBoundingClientRect()
    const inView =
      rect.top < window.innerHeight && rect.bottom > 0 && rect.left < window.innerWidth && rect.right > 0
    if (inView) score += 6
    if (element.closest('[role="dialog"], [aria-modal="true"]')) score += 12
    if (element.tagName === 'BUTTON') score += 2
    if (score > bestScore) {
      bestScore = score
      best = { element, label: displayLabel(element) || targetRaw, score }
    }
  }
  return best
}

async function performClickByTarget(targetRaw: string): Promise<{ ok: boolean; label: string }> {
  let found = findClickable(targetRaw)
  if (!found || found.score < 88) {
    const menuTrigger = getClickableElements().find((element) => {
      if (element.getAttribute('aria-expanded') === 'true') return false
      const label = normalizePhrase(
        `${element.getAttribute('aria-label') ?? ''} ${element.getAttribute('title') ?? ''} ${element.innerText ?? ''}`,
      )
      return label === 'open menu' || label === 'menu' || element.classList.contains('menu-toggle')
    })
    if (menuTrigger) {
      menuTrigger.click()
      await sleep(420)
      const fromMenu = findClickable(targetRaw)
      if (fromMenu && (!found || fromMenu.score > found.score)) {
        found = fromMenu
      } else {
        menuTrigger.click()
        await sleep(120)
      }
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

function findActionButton(
  labels: string[],
  options?: { requireEnabled?: boolean },
): { element: HTMLElement; label: string; disabled: boolean } | null {
  const wanted = labels.flatMap((label) => canonicalTokens(label))
  let best: { element: HTMLElement; label: string; disabled: boolean } | null = null
  let bestScore = 0
  let bestDisabled: { element: HTMLElement; label: string; disabled: boolean } | null = null
  let bestDisabledScore = 0
  const elements = Array.from(
    document.querySelectorAll<HTMLElement>('button, a[href], [role="button"], [role="tab"], input[type="submit"], input[type="button"]'),
  ).filter((element) => !element.closest('[data-voice-assistant]') && isVisible(element))
  for (const element of elements) {
    const rawLabel = normalizePhrase(
      `${element.getAttribute('aria-label') ?? ''} ${element.getAttribute('title') ?? ''} ${element.innerText ?? ''} ${
        (element as HTMLInputElement).value ?? ''
      }`,
    )
    if (!rawLabel) continue
    const tokens = canonicalTokens(rawLabel)
    if (!tokens.length || !wanted.length) continue
    const exact = labels.some((label) => {
      const labelTokens = canonicalTokens(label)
      return labelTokens.length === tokens.length && labelTokens.every((token) => tokens.includes(token))
    })
    let score = exact ? 100 : 0
    if (!score) {
      for (const label of labels) {
        const labelTokens = canonicalTokens(label)
        if (!labelTokens.length) continue
        if (labelTokens.every((token) => tokens.includes(token))) {
          score = Math.max(score, 72 + Math.min(14, Math.round((10 * labelTokens.length) / tokens.length)))
        }
      }
      if (!score && tokens.length <= wanted.length && tokens.every((token) => wanted.includes(token))) {
        score = Math.max(score, 50 + Math.round((12 * tokens.length) / wanted.length))
      }
    }
    if (score < 40) continue
    const disabled = Boolean((element as HTMLButtonElement).disabled) || element.getAttribute('aria-disabled') === 'true'
    const rect = element.getBoundingClientRect()
    if (rect.top < window.innerHeight && rect.bottom > 0) score += 4
    const label = displayLabel(element) || 'button'
    if (disabled) {
      if (score > bestDisabledScore) {
        bestDisabledScore = score
        bestDisabled = { element, label, disabled }
      }
    } else if (score > bestScore) {
      bestScore = score
      best = { element, label, disabled }
    }
  }
  if (best) return best
  if (!options?.requireEnabled) return bestDisabled
  return null
}

async function waitForActionButton(
  labels: string[],
  timeout = 2400,
): Promise<{ element: HTMLElement; label: string; disabled: boolean } | null> {
  const start = Date.now()
  let disabledCandidate: { element: HTMLElement; label: string; disabled: boolean } | null = null
  while (Date.now() - start < timeout) {
    const enabled = findActionButton(labels, { requireEnabled: true })
    if (enabled) return enabled
    if (!disabledCandidate) disabledCandidate = findActionButton(labels)
    await sleep(130)
  }
  return disabledCandidate ?? findActionButton(labels)
}

interface FieldInfo {
  element: HTMLElement
  primary: string
  all: string
  type: string
}

function fieldInfo(element: HTMLElement): FieldInfo {
  const parts: string[] = []
  const push = (value: string | null | undefined) => {
    if (value && value.trim()) parts.push(value.trim())
  }
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
    if (element.labels) {
      for (const label of Array.from(element.labels)) push(label.innerText || label.textContent)
    }
  }
  const labelledBy = element.getAttribute('aria-labelledby')
  if (labelledBy) {
    for (const id of labelledBy.split(/\s+/)) {
      const node = document.getElementById(id)
      if (node) push(node.innerText)
    }
  }
  push(element.getAttribute('aria-label'))
  push(element.getAttribute('placeholder'))
  push(element.getAttribute('title'))
  push(element.getAttribute('name'))
  push(element.id ? element.id.replace(/[-_]+/g, ' ') : '')
  const wrapping = element.closest('label')
  if (wrapping) push(wrapping.innerText)
  if (!parts.length) {
    const nearby = element.parentElement?.querySelector('label')
    if (nearby) push(nearby.innerText)
  }
  const primary = parts[0] ?? 'the text box'
  return {
    element,
    primary: primary.slice(0, 50),
    all: normalizePhrase(parts.join(' ')),
    type: element instanceof HTMLInputElement ? (element.type || 'text').toLowerCase() : element.tagName.toLowerCase(),
  }
}

function cleanFieldTarget(raw: string): string {
  let target = normalizePhrase(raw)
  target = target.replace(/^(?:the|my|a|an|this|that)\s+/, '')
  for (let i = 0; i < 3; i += 1) {
    const next = target
      .replace(/\s+(?:field|box|input|textarea|text area|textbox|dropdown|select|menu|list|bar)$/, '')
      .replace(/^(?:field|box|input|textarea)\s+/, '')
      .trim()
    if (next === target) break
    target = next
  }
  return target.trim()
}

function getFieldElements(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('input, textarea, select, [contenteditable="true"]')).filter(
    (element) => {
      if (element.closest('[data-voice-assistant]')) return false
      if (element instanceof HTMLInputElement) {
        const type = (element.type || 'text').toLowerCase()
        if (FIELD_SKIP_TYPES.has(type)) return false
        if (element.disabled || element.readOnly) return false
      } else if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
        if (element.disabled || (element as HTMLTextAreaElement).readOnly) return false
      }
      return isVisible(element)
    },
  )
}

function findField(targetRaw: string): FieldInfo | null {
  const target = cleanFieldTarget(targetRaw)
  if (!target) return null
  let best: FieldInfo | null = null
  let bestScore = 0
  for (const element of getFieldElements()) {
    const info = fieldInfo(element)
    let score = scoreLabelText(info.all, target)
    if (!score) score = scoreLabelText(info.primary, target)
    if (!score) continue
    const rect = element.getBoundingClientRect()
    if (rect.top < window.innerHeight && rect.bottom > 0) score += 4
    if (element === document.activeElement) score += 3
    if (score > bestScore) {
      bestScore = score
      best = info
    }
  }
  return bestScore >= 30 ? best : null
}

function availableFieldNames(): string {
  const names: string[] = []
  for (const element of getFieldElements()) {
    const name = fieldInfo(element).primary
    if (name && !names.includes(name)) names.push(name)
    if (names.length >= 6) break
  }
  return names.length ? ` Fields on this page: ${names.join(', ')}.` : ''
}

function normalizeDateValue(raw: string): string {
  const text = normalizePhrase(raw)
  const date = new Date()
  if (text === 'today' || text === 'now') {
    // local date string
  } else if (text === 'tomorrow') {
    date.setDate(date.getDate() + 1)
  } else if (text === 'yesterday') {
    date.setDate(date.getDate() - 1)
  } else {
    return raw
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function fillFieldElement(element: HTMLElement, value: string): void {
  if (element instanceof HTMLInputElement && element.type === 'date') {
    fillElement(element, normalizeDateValue(value))
    return
  }
  fillElement(element, value)
}

function findSelectOption(select: HTMLSelectElement, optionRaw: string): { index: number; label: string } | null {
  let bestIndex = -1
  let bestLabel = ''
  let bestScore = 0
  for (let index = 0; index < select.options.length; index += 1) {
    const option = select.options[index]
    if (!option) continue
    const text = (option.label || option.textContent || option.value || '').trim()
    if (!text) continue
    let score = scoreLabelText(`${text} ${option.value}`, optionRaw)
    if (normalizePhrase(text) === normalizePhrase(optionRaw)) score = Math.max(score, 100)
    if (option.value && normalizePhrase(option.value) === normalizePhrase(optionRaw)) score = Math.max(score, 95)
    if (score > bestScore) {
      bestScore = score
      bestIndex = index
      bestLabel = text
    }
  }
  return bestScore >= 34 && bestIndex >= 0 ? { index: bestIndex, label: bestLabel } : null
}

function setSelectOption(select: HTMLSelectElement, option: { index: number; label: string }): void {
  const target = select.options[option.index]
  if (!target) return
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
  if (setter) setter.call(select, target.value)
  else select.value = target.value
  select.dispatchEvent(new Event('input', { bubbles: true }))
  select.dispatchEvent(new Event('change', { bubbles: true }))
  try {
    select.focus({ preventScroll: true })
  } catch {
    /* ignore */
  }
}

function chooseOptionInSelect(
  select: HTMLSelectElement,
  optionRaw: string,
  fieldLabel: string,
): { ok: boolean; message: string } {
  const option = findSelectOption(select, optionRaw)
  if (!option) {
    const names = Array.from(select.options)
      .map((item) => (item.label || item.textContent || '').trim())
      .filter(Boolean)
      .slice(0, 6)
    return {
      ok: false,
      message: `I couldn't find ${optionRaw} in ${fieldLabel}. Available options: ${names.join(', ')}.`,
    }
  }
  setSelectOption(select, option)
  return { ok: true, message: `Selected ${option.label} in ${fieldLabel}.` }
}

async function fillFieldTarget(fieldRaw: string, value: string, allowEmpty = false): Promise<{ ok: boolean; message: string }> {
  const found = findField(fieldRaw)
  if (!found) {
    return { ok: false, message: `I couldn't find a field called ${fieldRaw} on this page.${availableFieldNames()}` }
  }
  const element = found.element
  if (element instanceof HTMLSelectElement) {
    if (!allowEmpty) return chooseOptionInSelect(element, value, found.primary)
    element.dispatchEvent(new Event('change', { bubbles: true }))
    return { ok: true, message: `Cleared ${found.primary}.` }
  }
  fillFieldElement(element, value)
  try {
    element.focus({ preventScroll: true })
  } catch {
    /* ignore */
  }
  if (!value) return { ok: true, message: `Cleared ${found.primary}.` }
  const shown = value.length > 70 ? `${value.slice(0, 70)}…` : value
  return { ok: true, message: `Typed ${shown} into ${found.primary}.` }
}

function findSelectByOption(optionRaw: string): { select: HTMLSelectElement; option: { index: number; label: string }; label: string; score: number } | null {
  let best: { select: HTMLSelectElement; option: { index: number; label: string }; label: string; score: number } | null = null
  for (const element of getFieldElements()) {
    if (!(element instanceof HTMLSelectElement)) continue
    const option = findSelectOption(element, optionRaw)
    if (!option) continue
    const field = fieldInfo(element)
    const optionLabel = normalizePhrase(option.label)
    let score = 60
    if (optionLabel === normalizePhrase(optionRaw)) score += 25
    else if (optionLabel.startsWith(normalizePhrase(optionRaw))) score += 15
    const rect = element.getBoundingClientRect()
    if (rect.top < window.innerHeight && rect.bottom > 0) score += 4
    if (!best || score > best.score) best = { select: element, option, label: field.primary, score }
  }
  return best
}

function toggleCheckTarget(labelRaw: string, checked?: boolean): { ok: boolean; message: string; label: string } | null {
  const inputs = Array.from(
    document.querySelectorAll<HTMLElement>('input[type="checkbox"], input[type="radio"], [role="switch"], [role="checkbox"]'),
  ).filter((input) => {
    if (input.closest('[data-voice-assistant]')) return false
    if ((input as HTMLInputElement).disabled) return false
    return input.getAttribute('aria-disabled') !== 'true'
  })
  let best: { input: HTMLElement; label: string; score: number } | null = null
  for (const input of inputs) {
    const associated = input instanceof HTMLInputElement && input.labels ? Array.from(input.labels).map((label) => label.innerText).join(' ') : ''
    const wrapping = input.closest('label')?.innerText ?? ''
    const text = [associated, wrapping, input.getAttribute('aria-label'), input.getAttribute('title'), (input as HTMLInputElement).value]
      .filter(Boolean)
      .join(' ')
    if (!normalizePhrase(text)) continue
    const labelled = input instanceof HTMLInputElement && input.labels && input.labels.length > 0
    const inputVisible = isVisible(input)
    if (!labelled && !inputVisible && !isVisible(input)) continue
    let score = scoreLabelText(text, labelRaw)
    if (!score) continue
    if (inputVisible) score += 4
    if (!best || score > best.score) best = { input, label: displayLabel(input) || labelRaw, score }
  }
  if (!best || best.score < 34) return null
  const input = best.input
  const isRadio = input instanceof HTMLInputElement && input.type === 'radio'
  const isChecked =
    input instanceof HTMLInputElement ? input.checked : input.getAttribute('aria-checked') === 'true'
  const desired = checked ?? (isRadio ? true : !isChecked)
  const label = fieldInfo(input).primary !== 'the text box' ? fieldInfo(input).primary : labelRaw
  if (isRadio) {
    if (isChecked) return { ok: true, message: `${label} is already selected.`, label }
    input.click()
    return { ok: true, message: `Selected ${label}.`, label }
  }
  if (isChecked === desired) {
    return { ok: true, message: `${label} is already ${desired ? 'checked' : 'unchecked'}.`, label }
  }
  input.scrollIntoView({ block: 'center', behavior: 'auto' })
  input.click()
  return { ok: true, message: `${desired ? 'Checked' : 'Unchecked'} ${label}.`, label }
}

interface ScrollCandidate {
  element: HTMLElement
  label: string
  score: number
}

function findSectionElement(targetRaw: string): ScrollCandidate | null {
  const target = normalizePhrase(targetRaw)
  if (!target) return null
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, [role="heading"], section, [role="tabpanel"], [data-section], [aria-label]'),
  ).filter((element) => {
    if (element.closest('[data-voice-assistant]')) return false
    if (element.matches('h1,h2,h3,h4,h5,[role="heading"]')) return isVisible(element) || Boolean(element.getClientRects().length)
    return isVisible(element)
  })
  let best: ScrollCandidate | null = null
  for (const element of nodes) {
    let label = ''
    if (/^H[1-5]$/.test(element.tagName) || element.getAttribute('role') === 'heading') {
      label = element.innerText || element.textContent || ''
    } else {
      const heading = element.querySelector<HTMLElement>('h1, h2, h3, h4, h5')
      label = element.getAttribute('aria-label') || heading?.innerText || ''
      if (!label) {
        const text = (element.innerText || '').trim()
        if (text.length > 90) continue
        label = text
      }
    }
    label = label.replace(/\s+/g, ' ').trim()
    if (!label || label.length > 110) continue
    let score = scoreLabelText(label, target)
    if (normalizePhrase(label) === target) score = Math.max(score, 100)
    if (!score) continue
    const rect = element.getBoundingClientRect()
    if (rect.top >= -20 && rect.top <= window.innerHeight * 0.85) score += 2
    if (!best || score > best.score) best = { element, label: label.slice(0, 60), score }
  }
  return best && best.score >= 30 ? best : null
}

function scrollToTarget(targetRaw: string): { ok: boolean; label: string } {
  const found = findSectionElement(targetRaw)
  if (!found) return { ok: false, label: '' }
  try {
    found.element.scrollIntoView({ block: 'center', behavior: 'smooth' })
  } catch {
    /* ignore */
  }
  return { ok: true, label: found.label }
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
  const pageContext = useEffectiveAssistantContext()
  const pageContextRef = useRef(pageContext)
  pageContextRef.current = pageContext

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
  const recStartFailuresRef = useRef(0)
  const micPromptPendingRef = useRef(false)
  const startRecognitionRef = useRef<() => void>(() => {})
  const handleFinalRef = useRef<(text: string, lang?: string) => void>(() => {})
  const activeCommandLangRef = useRef(PRIMARY_LISTEN_LANGUAGE)
  const translationCacheRef = useRef<Map<string, string>>(new Map())
  const replySpeakerRef = useRef<NeuralSpeaker | null>(null)
  const answerHistoryRef = useRef<AnswerTurn[]>([])
  const lastRawInputRef = useRef('')
  const lastSpokenTranscriptRef = useRef('')
  const spokenLanguageNameRef = useRef('')
  const lastReplyLangRef = useRef('en-US')
  const captureActiveRef = useRef(false)
  const captureStartRef = useRef(false)
  const captureGenerationRef = useRef(0)
  const captureBusyRef = useRef(false)
  const captureSpeakingRef = useRef(false)
  const captureSpeechRunRef = useRef(0)
  const captureSilenceMsRef = useRef(0)
  const captureSpeechMsRef = useRef(0)
  const captureBlockMsRef = useRef(80)
  const captureNoiseRef = useRef(0.006)
  const captureBargeRunRef = useRef(0)
  const captureBargeGuardRef = useRef(0)
  const cancelSpeechRef = useRef<(() => void) | null>(null)
  const capturePreRef = useRef<Float32Array[]>([])
  const captureFramesRef = useRef<Float32Array[]>([])
  const captureStreamRef = useRef<MediaStream | null>(null)
  const captureSourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const captureProcessorRef = useRef<ScriptProcessorNode | null>(null)
  const captureSinkRef = useRef<GainNode | null>(null)
  const captureAudioCtxRef = useRef<AudioContext | null>(null)
  const lastDispatchRef = useRef<{ text: string; at: number } | null>(null)
  const universalResultRef = useRef<UniversalSpeechResult | null>(null)
  const universalWaitersRef = useRef<Array<(result: UniversalSpeechResult) => void>>([])

  function hasUserActivation(): boolean {
    const activation = (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } }).userActivation
    if (!activation) return true
    return Boolean(activation.hasBeenActive)
  }

  function blockForMicrophone(message: string): void {
    blockedRef.current = true
    stopUniversalCapture()
    activeRecRef.current = null
    setStatusBoth('blocked')
    setErrorState(message)
  }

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

  function stopBrowserRecognition(): void {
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

  function stopRecognition(): void {
    stopBrowserRecognition()
    stopUniversalCapture()
  }

  function stopUniversalCapture(): void {
    captureGenerationRef.current += 1
    captureStartRef.current = false
    captureActiveRef.current = false
    captureSpeakingRef.current = false
    captureSpeechRunRef.current = 0
    captureSilenceMsRef.current = 0
    captureSpeechMsRef.current = 0
    capturePreRef.current = []
    captureFramesRef.current = []
    captureBargeRunRef.current = 0
    captureBusyRef.current = false
    const processor = captureProcessorRef.current
    captureProcessorRef.current = null
    if (processor) {
      processor.onaudioprocess = null
      try {
        processor.disconnect()
      } catch {
        /* ignore */
      }
    }
    const source = captureSourceRef.current
    captureSourceRef.current = null
    if (source) {
      try {
        source.disconnect()
      } catch {
        /* ignore */
      }
    }
    const sink = captureSinkRef.current
    captureSinkRef.current = null
    if (sink) {
      try {
        sink.disconnect()
      } catch {
        /* ignore */
      }
    }
    const context = captureAudioCtxRef.current
    captureAudioCtxRef.current = null
    if (context) {
      try {
        void context.close().catch(() => undefined)
      } catch {
        /* ignore */
      }
    }
    const stream = captureStreamRef.current
    captureStreamRef.current = null
    if (stream) {
      try {
        stream.getTracks().forEach((track) => track.stop())
      } catch {
        /* ignore */
      }
    }
  }

  function handleBargeFrame(frame: Float32Array, rms: number): void {
    if (performance.now() < captureBargeGuardRef.current) {
      captureBargeRunRef.current = 0
      return
    }
    const pre = capturePreRef.current
    pre.push(frame)
    while (pre.length > 8) pre.shift()
    const threshold = Math.min(0.09, Math.max(0.018, captureNoiseRef.current * 3.0))
    if (rms <= threshold) {
      captureBargeRunRef.current = 0
      return
    }
    captureBargeRunRef.current += 1
    if (captureBargeRunRef.current < 2) return
    captureBargeRunRef.current = 0
    // The user started speaking over the assistant: stop the reply at once and
    // capture this utterance as the next command without needing the wake word.
    cancelSpeechRef.current?.()
    cancelSpeechRef.current = null
    speakingRef.current = false
    modeRef.current = 'command'
    setModeState('command')
    openPanel()
    clearCommandTimer()
    armCommandTimer()
    setStatusBoth('awake')
    setErrorState('')
    capturePreRef.current = []
    captureSpeakingRef.current = true
    captureFramesRef.current = [...pre]
    captureSpeechRunRef.current = 0
    captureSilenceMsRef.current = 0
    captureSpeechMsRef.current = pre.length * captureBlockMsRef.current
  }

  function processCaptureFrame(frame: Float32Array, rms: number): void {
    if (!captureActiveRef.current) return
    if (captureBusyRef.current || processingRef.current) {
      captureFramesRef.current = []
      captureSpeechRunRef.current = 0
      captureBargeRunRef.current = 0
      return
    }
    if (speakingRef.current) {
      handleBargeFrame(frame, rms)
      return
    }
    const noise = captureNoiseRef.current
    const threshold = Math.min(0.06, Math.max(0.007, noise * 2.0))
    const loud = rms > threshold
    const blockMs = captureBlockMsRef.current
    if (!captureSpeakingRef.current) {
      const pre = capturePreRef.current
      pre.push(frame)
      while (pre.length > 8) pre.shift()
      if (loud) {
        captureSpeechRunRef.current += 1
      } else {
        captureSpeechRunRef.current = 0
        captureNoiseRef.current = Math.max(0.003, Math.min(0.05, noise * 0.94 + rms * 0.06))
      }
      if (captureSpeechRunRef.current < 2) return
      captureSpeakingRef.current = true
      captureFramesRef.current = [...pre]
      capturePreRef.current = []
      captureSpeechRunRef.current = 0
      captureSilenceMsRef.current = 0
      captureSpeechMsRef.current = pre.length * blockMs
      return
    }
    captureFramesRef.current.push(frame)
    captureSpeechMsRef.current += blockMs
    if (loud) captureSilenceMsRef.current = 0
    else captureSilenceMsRef.current += blockMs
    if (captureSilenceMsRef.current < 460 && captureSpeechMsRef.current < 9000) return
    const frames = captureFramesRef.current
    const speechMs = captureSpeechMsRef.current
    const silenceMs = captureSilenceMsRef.current
    captureSpeakingRef.current = false
    captureFramesRef.current = []
    captureSilenceMsRef.current = 0
    captureSpeechMsRef.current = 0
    capturePreRef.current = []
    if (frames.length < 5 || speechMs - silenceMs < 180) return
    let total = 0
    for (const part of frames) total += part.length
    const merged = new Float32Array(total)
    let offset = 0
    for (const part of frames) {
      merged.set(part, offset)
      offset += part.length
    }
    const blob = encodeWavBlob(merged, captureAudioCtxRef.current?.sampleRate ?? 48000)
    captureBusyRef.current = true
    void sendUniversalAudio(blob)
  }

  async function ensureUniversalCapture(): Promise<void> {
    if (
      !supportedRef.current ||
      !enabledRef.current ||
      !voiceAuthToken() ||
      processingRef.current ||
      liveBusyRef.current ||
      blockedRef.current ||
      document.hidden
    ) {
      return
    }
    if (captureActiveRef.current) {
      const active = captureAudioCtxRef.current
      if (active && active.state === 'suspended') {
        try {
          await active.resume()
        } catch {
          /* ignore */
        }
      }
      return
    }
    if (captureStartRef.current) return
    const media = navigator.mediaDevices
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!media?.getUserMedia || !AudioCtor) return
    captureStartRef.current = true
    const generation = ++captureGenerationRef.current
    let stream: MediaStream | null = null
    try {
      stream = await media.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (
        generation !== captureGenerationRef.current ||
        !mountedRef.current ||
        !enabledRef.current ||
        processingRef.current ||
        liveBusyRef.current ||
        blockedRef.current ||
        document.hidden
      ) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const context = new AudioCtor()
      try {
        if (context.state === 'suspended') await context.resume()
      } catch {
        /* ignore */
      }
      const source = context.createMediaStreamSource(stream)
      const processor = context.createScriptProcessor(2048, 1, 1)
      const sink = context.createGain()
      sink.gain.value = 0
      captureBlockMsRef.current = (2048 / context.sampleRate) * 1000
      captureNoiseRef.current = 0.006
      captureBargeRunRef.current = 0
      captureSpeakingRef.current = false
      captureSpeechRunRef.current = 0
      captureSilenceMsRef.current = 0
      captureSpeechMsRef.current = 0
      capturePreRef.current = []
      captureFramesRef.current = []
      processor.onaudioprocess = (event) => {
        if (!captureActiveRef.current) return
        const input = event.inputBuffer.getChannelData(0)
        const frame = new Float32Array(input.length)
        frame.set(input)
        let sum = 0
        for (let i = 0; i < frame.length; i += 1) sum += frame[i] * frame[i]
        processCaptureFrame(frame, Math.sqrt(sum / frame.length))
      }
      source.connect(processor)
      processor.connect(sink)
      sink.connect(context.destination)
      captureStreamRef.current = stream
      captureAudioCtxRef.current = context
      captureSourceRef.current = source
      captureProcessorRef.current = processor
      captureSinkRef.current = sink
      captureActiveRef.current = true
    } catch {
      if (stream) {
        try {
          stream.getTracks().forEach((track) => track.stop())
        } catch {
          /* ignore */
        }
      }
    } finally {
      if (generation === captureGenerationRef.current) captureStartRef.current = false
    }
  }

  function waitForUniversalCommand(since: number, timeoutMs = 1800): Promise<UniversalSpeechResult | null> {
    const existing = universalResultRef.current
    if (existing && existing.english && existing.at >= since - 400) return Promise.resolve(existing)
    const captureWorking =
      captureSpeakingRef.current || captureBusyRef.current || captureSpeechMsRef.current > 0
    if (!captureWorking) return Promise.resolve(null)
    return new Promise((resolve) => {
      let settled = false
      const onResult = (result: UniversalSpeechResult) => {
        if (settled || !result.english || result.at < since - 400) return
        settled = true
        window.clearTimeout(timer)
        const waiters = universalWaitersRef.current
        const index = waiters.indexOf(onResult)
        if (index >= 0) waiters.splice(index, 1)
        resolve(result)
      }
      const timer = window.setTimeout(() => {
        if (settled) return
        settled = true
        const waiters = universalWaitersRef.current
        const index = waiters.indexOf(onResult)
        if (index >= 0) waiters.splice(index, 1)
        resolve(null)
      }, timeoutMs)
      universalWaitersRef.current.push(onResult)
    })
  }

  async function sendUniversalAudio(blob: Blob): Promise<void> {
    const token = voiceAuthToken()
    if (!token || !enabledRef.current) {
      captureBusyRef.current = false
      return
    }
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 9000)
    try {
      const form = new FormData()
      form.append('file', blob, 'echo-command.wav')
      const base = import.meta.env.VITE_API_URL ?? ''
      const response = await fetch(`${base}/api/assistant/voice-command-audio`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        signal: controller.signal,
      })
      if (!response.ok) return
      const data = (await response.json()) as {
        english?: unknown
        transcript?: unknown
        language?: unknown
        wake?: unknown
      }
      if (!mountedRef.current || !enabledRef.current || document.hidden || liveBusyRef.current) return
      const english = typeof data.english === 'string' ? data.english.replace(/\s+/g, ' ').trim() : ''
      const transcript = typeof data.transcript === 'string' ? data.transcript.replace(/\s+/g, ' ').trim() : ''
      const language = typeof data.language === 'string' ? data.language.trim().slice(0, 40) : ''
      const result: UniversalSpeechResult = { english, transcript, language, wake: Boolean(data.wake), at: Date.now() }
      universalResultRef.current = result
      for (const waiter of [...universalWaitersRef.current]) waiter(result)
      handleUniversalResult(english, transcript, language, result.wake)
    } catch {
      /* browser recognition still handles English commands */
    } finally {
      window.clearTimeout(timeout)
      captureBusyRef.current = false
      capturePreRef.current = []
      captureSpeechRunRef.current = 0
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
    rec.lang = PRIMARY_LISTEN_LANGUAGE
    rec.continuous = true
    rec.interimResults = true
    rec.maxAlternatives = 1
    let cursor = 0
    let startWatchdog = 0
    let earlyTimer = 0
    let latestInterim = ''
    let suppressFinal = false
    let recentFinals: Array<{ text: string; at: number }> = []
    const clearStartWatchdog = () => {
      if (startWatchdog) {
        window.clearTimeout(startWatchdog)
        startWatchdog = 0
      }
    }
    const clearEarlyTimer = () => {
      if (earlyTimer) {
        window.clearTimeout(earlyTimer)
        earlyTimer = 0
      }
    }
    const emitFinal = (value: string) => {
      const clean = value.replace(/\s+/g, ' ').trim()
      if (!clean) return
      const now = Date.now()
      recentFinals = recentFinals.filter((item) => now - item.at < 4000)
      if (recentFinals.some((item) => item.text === clean)) return
      recentFinals.push({ text: clean, at: now })
      handleFinalRef.current(clean, PRIMARY_LISTEN_LANGUAGE)
    }
    activeRecRef.current = rec

    rec.onstart = () => {
      if (activeRecRef.current !== rec) return
      clearStartWatchdog()
      recStartFailuresRef.current = 0
      blockedRef.current = false
      if (!enabledRef.current || speakingRef.current || liveBusyRef.current) return
      setErrorState('')
      setStatusBoth(modeRef.current === 'command' ? 'awake' : 'listening')
      void ensureUniversalCapture()
    }

    rec.onspeechstart = () => {
      if (activeRecRef.current !== rec) return
      suppressFinal = false
      latestInterim = ''
      clearEarlyTimer()
    }

    rec.onspeechend = () => {
      if (activeRecRef.current !== rec || speakingRef.current) return
      clearEarlyTimer()
      earlyTimer = window.setTimeout(() => {
        earlyTimer = 0
        if (activeRecRef.current !== rec || speakingRef.current || suppressFinal) return
        const candidate = latestInterim.replace(/\s+/g, ' ').trim()
        if (!candidate) return
        if (candidate.split(' ').length < 2 && candidate.length < 6) return
        suppressFinal = true
        latestInterim = ''
        setInterimState('')
        emitFinal(candidate)
      }, 150)
    }

    rec.onresult = (event) => {
      if (activeRecRef.current !== rec || speakingRef.current) return
      const results = event.results
      let sawFinal = false
      while (cursor < results.length && results[cursor]?.isFinal) {
        const transcript = String(results[cursor]?.[0]?.transcript ?? '').trim()
        cursor += 1
        sawFinal = true
        if (suppressFinal) {
          suppressFinal = false
          continue
        }
        if (transcript) emitFinal(transcript)
      }
      if (sawFinal) clearEarlyTimer()
      let interimText = ''
      for (let i = cursor; i < results.length; i += 1) {
        const result = results[i]
        if (!result) continue
        interimText += `${String(result[0]?.transcript ?? '')} `
      }
      interimText = interimText.trim()
      if (!suppressFinal) latestInterim = interimText
      if (interimText) {
        setInterimState(interimText)
        if (modeRef.current === 'command') armCommandTimer()
      } else if (cursor >= results.length) setInterimState('')
    }

    rec.onerror = (event) => {
      if (activeRecRef.current !== rec) return
      clearStartWatchdog()
      const code = String(event?.error ?? 'unknown')
      if (code === 'aborted' || code === 'no-speech') return
      if (code === 'service-not-allowed') {
        activeRecRef.current = null
        try {
          rec.abort()
        } catch {
          /* ignore */
        }
        blockForMicrophone(
          isEmbeddedBrowser()
            ? 'Speech recognition is blocked inside this in-app browser. Open the site in Google Chrome or Microsoft Edge.'
            : 'Speech recognition is blocked by this browser. Open the site in Google Chrome or Microsoft Edge.',
        )
        openPanel()
        return
      }
      if (code === 'not-allowed') {
        activeRecRef.current = null
        try {
          rec.abort()
        } catch {
          /* ignore */
        }
        if (permissionStateRef.current === 'denied' || isEmbeddedBrowser()) {
          blockForMicrophone(
            isEmbeddedBrowser()
              ? 'Speech recognition is blocked inside this in-app browser. Open the site in Google Chrome or Microsoft Edge.'
              : BLOCKED_MESSAGE,
          )
          openPanel()
          return
        }
        recStartFailuresRef.current += 1
        if (!hasUserActivation() || permissionStateRef.current !== 'granted') {
          blockForMicrophone(TAP_MESSAGE)
          return
        }
        if (recStartFailuresRef.current <= 3) {
          scheduleRestart(1400)
          return
        }
        blockForMicrophone(TAP_MESSAGE)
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
        setErrorState('This browser cannot recognise speech.')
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
      clearEarlyTimer()
      latestInterim = ''
      suppressFinal = false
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
        activeRecRef.current = null
        try {
          rec.abort()
        } catch {
          /* ignore */
        }
        if (micPromptPendingRef.current) {
          scheduleRestart(900)
          return
        }
        recStartFailuresRef.current += 1
        if (permissionStateRef.current === 'denied') {
          blockForMicrophone(BLOCKED_MESSAGE)
          return
        }
        if (!hasUserActivation() || permissionStateRef.current !== 'granted' || recStartFailuresRef.current >= 2) {
          if (!blockedRef.current) blockForMicrophone(TAP_MESSAGE)
          return
        }
        scheduleRestart(700)
      }, 6500)
    } catch (error) {
      if (activeRecRef.current === rec) activeRecRef.current = null
      const name = (error as { name?: string } | null)?.name ?? ''
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        if (permissionStateRef.current === 'denied' || isEmbeddedBrowser()) {
          blockForMicrophone(isEmbeddedBrowser() ? 'Open this site in Google Chrome or Microsoft Edge so Hey Echo can use the microphone.' : BLOCKED_MESSAGE)
        } else if (!hasUserActivation() || permissionStateRef.current !== 'granted') {
          blockForMicrophone(TAP_MESSAGE)
        } else {
          scheduleRestart(1400)
        }
      } else {
        scheduleRestart(1200)
      }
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

  function dispatchKey(command: string): string {
    const localized = localizeCommand(command)
    const english = localized.changed ? localized.text : command
    return foldText(fuzzyCorrectEnglish(english))
  }

  function wakeWithCommand(
    command: string,
    lang: string = activeCommandLangRef.current,
    heardLabel?: string,
    prepared = false,
  ): void {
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
    activeCommandLangRef.current = lang
    if (!prepared) {
      lastSpokenTranscriptRef.current = ''
      spokenLanguageNameRef.current = ''
    }
    setInterimState('')
    setHeardState(heardLabel || command)
    setReplyState('')
    setReplyToneState('info')
    setErrorState('')
    if (enabledRef.current && !speakingRef.current && !liveBusyRef.current && !blockedRef.current) {
      setStatusBoth('awake')
    }
    lastDispatchRef.current = { text: dispatchKey(command), at: Date.now() }
    void runCommandText(command, { followUp: true, lang, prepared })
  }

  function processFinal(rawText: string, lang: string = PRIMARY_LISTEN_LANGUAGE): void {
    const text = rawText.replace(/\s+/g, ' ').trim()
    if (!text || document.hidden) return
    lastSpokenTranscriptRef.current = ''
    spokenLanguageNameRef.current = ''
    if (modeRef.current === 'command') {
      const wake = splitWakeWord(text)
      const command = wake.hasWake ? wake.remainder : text
      if (!command) {
        armCommandTimer()
        setInterimState('')
        return
      }
      const commandLang = wake.hasWake
        ? lang
        : lang === PRIMARY_LISTEN_LANGUAGE
          ? activeCommandLangRef.current
          : lang
      activeCommandLangRef.current = commandLang
      clearCommandTimer()
      modeRef.current = 'idle'
      setModeState('idle')
      setInterimState('')
      setHeardState(command)
      setReplyState('')
      setErrorState('')
      lastDispatchRef.current = { text: dispatchKey(command), at: Date.now() }
      void runCommandText(command, { followUp: true, lang: commandLang })
      return
    }
    const wake = splitWakeWord(text)
    if (!wake.hasWake) return
    activeCommandLangRef.current = lang
    if (!wake.remainder) {
      enterCommandMode()
      return
    }
    wakeWithCommand(wake.remainder, lang)
  }

  function handleUniversalResult(englishRaw: string, transcript: string, language: string, wakeFlag: boolean): void {
    if (!enabledRef.current || document.hidden || liveBusyRef.current || processingRef.current) return
    lastSpokenTranscriptRef.current = transcript || ''
    spokenLanguageNameRef.current = language || ''
    const cleaned = englishRaw.replace(/\s+/g, ' ').trim()
    let english = cleaned
    if (english) {
      const localized = localizeCommand(english)
      english = fuzzyCorrectEnglish(localized.changed ? localized.text : english)
    }
    const wake = splitWakeWord(english)
    const wakeWordHit = wakeFlag || wake.hasWake
    const commandText = (wake.hasWake ? wake.remainder : english).trim()
    const inCommand = modeRef.current === 'command'
    if (!commandText) {
      if (wakeWordHit && !inCommand) {
        activeCommandLangRef.current = language || activeCommandLangRef.current
        if (transcript) setHeardState(transcript)
        enterCommandMode()
      }
      return
    }
    if (!wakeWordHit && !inCommand) return
    const last = lastDispatchRef.current
    if (last && Date.now() - last.at < 4500) {
      const key = dispatchKey(commandText)
      if (key && key === last.text) return
      const a = key.split(' ').filter(Boolean)
      const b = last.text.split(' ').filter(Boolean)
      if (a.length && b.length) {
        const common = a.filter((token) => b.includes(token)).length
        const ratio = common / Math.max(a.length, b.length)
        if (ratio >= 0.6 && Math.abs(a.length - b.length) <= 1) return
      }
    }
    const lang = language || activeCommandLangRef.current || PRIMARY_LISTEN_LANGUAGE
    activeCommandLangRef.current = lang
    const heardLabel = transcript || commandText
    if (!inCommand) {
      wakeWithCommand(commandText, lang, heardLabel, true)
      return
    }
    clearCommandTimer()
    modeRef.current = 'idle'
    setModeState('idle')
    setInterimState('')
    setHeardState(heardLabel)
    setReplyState('')
    setReplyToneState('info')
    setErrorState('')
    lastDispatchRef.current = { text: dispatchKey(commandText), at: Date.now() }
    if (enabledRef.current && !speakingRef.current && !liveBusyRef.current && !blockedRef.current) {
      setStatusBoth('awake')
    }
    void runCommandText(commandText, { followUp: true, lang, prepared: true })
  }

  handleFinalRef.current = (text: string, lang: string = PRIMARY_LISTEN_LANGUAGE) => processFinal(text, lang)

  function getReplySpeaker(): NeuralSpeaker | null {
    if (typeof window === 'undefined' || !audioPlaybackSupported()) return null
    if (!replySpeakerRef.current) replySpeakerRef.current = new NeuralSpeaker()
    return replySpeakerRef.current
  }

  async function requestReplySpeech(text: string, lang: string): Promise<NeuralClip | null> {
    if (!getReplySpeaker()) return null
    const token = voiceAuthToken()
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 9000)
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (token) headers.Authorization = `Bearer ${token}`
      const response = await fetch(`${API_BASE}/api/tts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text, lang, voice_gender: readStoredVoiceGender() }),
        signal: controller.signal,
      })
      if (!response.ok) return null
      const data = (await response.json()) as Partial<NeuralClip>
      if (typeof data.audio !== 'string' || !data.audio) return null
      return {
        audio: data.audio,
        mime: data.mime,
        provider: data.provider,
        voice: data.voice,
        lang: data.lang,
      }
    } catch {
      return null
    } finally {
      window.clearTimeout(timeout)
    }
  }

  async function answerVoiceQuestion(
    question: string,
    options?: { fromFallback?: boolean },
  ): Promise<ExecutionResult> {
    const query = question.replace(/\s+/g, ' ').trim()
    if (!query) return { reply: '', tone: 'info', speak: false }
    const token = voiceAuthToken()
    if (!token) {
      if (options?.fromFallback) return { reply: '', tone: 'info', speak: false }
      const path = `/assistant?q=${encodeURIComponent(query)}`
      runtimeRef.current.navigate(`/login?next=${encodeURIComponent(path)}`)
      return {
        reply: 'Please sign in first so Echo AI can answer that. Opening the login page.',
        tone: 'info',
      }
    }
    openPanel()
    setReplyState('Thinking…')
    setReplyToneState('info')
    setErrorState('')
    const spoken = resolveSpeechLanguage(spokenLanguageNameRef.current)
    const languageHint = spoken.code !== 'en-US' ? spoken.name : ''
    const transcript = lastSpokenTranscriptRef.current.trim()
    const tapped = lastRawInputRef.current.trim()
    let original = ''
    if (transcript && transcript !== query) {
      original = transcript
    } else if (tapped && tapped !== query) {
      original = tapped
    }
    const history = answerHistoryRef.current.slice(-8)
    const messages: AnswerTurn[] = [...history, { role: 'user', content: query }]
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 32000)
    try {
      const response = await fetch(`${API_BASE}/api/assistant/voice-answer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messages,
          context: compactAssistantContext(pageContextRef.current),
          language: languageHint,
          original,
        }),
        signal: controller.signal,
      })
      if (response.status === 401) {
        return { reply: 'Your session expired. Please sign in again and ask me once more.', tone: 'bad' }
      }
      if (!response.ok) {
        let detail = ''
        try {
          const errorData = (await response.json()) as { detail?: unknown }
          if (typeof errorData.detail === 'string') detail = errorData.detail
        } catch {
          /* non-JSON error */
        }
        return { reply: detail || 'Hey Echo could not answer right now. Please try again.', tone: 'bad' }
      }
      const data = (await response.json()) as { reply?: unknown; language?: unknown }
      const replyText = typeof data.reply === 'string' ? data.reply.replace(/\s+/g, ' ').trim() : ''
      if (!replyText) {
        return { reply: 'Hey Echo returned an empty answer. Please try again.', tone: 'bad' }
      }
      const answerLanguage = typeof data.language === 'string' ? data.language.trim() : ''
      const replyLang = resolveSpeechLanguage(
        answerLanguage || (spoken.code !== 'en-US' ? spoken.name : 'English'),
      )
      const nextHistory: AnswerTurn[] = [
        ...history,
        { role: 'user', content: query },
        { role: 'assistant', content: replyText.slice(0, 1500) },
      ]
      answerHistoryRef.current = nextHistory.slice(-8)
      return {
        reply: replyText,
        tone: 'ok',
        lang: replyLang.code,
        holdMs: Math.min(30000, 7000 + replyText.length * 55),
      }
    } catch {
      return {
        reply: 'I could not reach Echo AI just now. Please check your connection and try again.',
        tone: 'bad',
      }
    } finally {
      window.clearTimeout(timeout)
    }
  }

  function speakReply(text: string, options?: { silent?: boolean; lang?: string }): void {
    const clean = cleanForSpeech(text).replace(/\s+/g, ' ').trim().slice(0, 900)
    if (!clean || options?.silent || !enabledRef.current) {
      speakingRef.current = false
      resumeListeningIfPossible()
      return
    }
    const speechLang = resolveSpeechLanguage(options?.lang || 'en-US').code
    const canBrowser = voiceSynthesisSupported()
    const speaker = getReplySpeaker()
    if (!speaker && !canBrowser) {
      speakingRef.current = false
      resumeListeningIfPossible()
      return
    }
    const synth = window.speechSynthesis
    stopBrowserRecognition()
    speakingRef.current = true
    setStatusBoth('speaking')
    const gen = ++speakGenerationRef.current
    try {
      synth?.cancel()
    } catch {
      /* ignore */
    }
    speaker?.stop()
    let finished = false
    let hardTimer = 0
    let pollTimer = 0
    let browserStarted = false
    let neuralPlayed = false
    let cancelForBarge: (() => void) | null = null
    const clearTimers = () => {
      if (hardTimer) window.clearTimeout(hardTimer)
      if (pollTimer) window.clearInterval(pollTimer)
      hardTimer = 0
      pollTimer = 0
    }
    const finish = () => {
      if (finished || !mountedRef.current || speakGenerationRef.current !== gen) return
      finished = true
      clearTimers()
      speaker?.setOnChange(null)
      speakingRef.current = false
      if (cancelSpeechRef.current === cancelForBarge) cancelSpeechRef.current = null
      captureBargeGuardRef.current = 0
      resumeListeningIfPossible()
    }
    cancelForBarge = () => {
      if (finished) return
      finished = true
      clearTimers()
      speaker?.setOnChange(null)
      try {
        speaker?.stop()
      } catch {
        /* ignore */
      }
      try {
        synth?.cancel()
      } catch {
        /* ignore */
      }
      speakingRef.current = false
      if (cancelSpeechRef.current === cancelForBarge) cancelSpeechRef.current = null
    }
    cancelSpeechRef.current = cancelForBarge
    captureBargeGuardRef.current = performance.now() + 220
    captureBargeRunRef.current = 0
    // Keep listening while the assistant speaks so the user can interrupt it.
    void ensureUniversalCapture()
    window.setTimeout(() => {
      if (!finished && speakingRef.current && speakGenerationRef.current === gen) void ensureUniversalCapture()
    }, 0)
    const startBrowserVoice = () => {
      if (finished || browserStarted || speakGenerationRef.current !== gen) return
      if (!canBrowser) {
        finish()
        return
      }
      browserStarted = true
      captureBargeGuardRef.current = performance.now() + 220
      captureBargeRunRef.current = 0
      void ensureUniversalCapture()
      try {
        synth?.cancel()
      } catch {
        /* ignore */
      }
      if (hardTimer) window.clearTimeout(hardTimer)
      // Chromium can leave speechSynthesis.speaking stuck true and never fire onend;
      // always release the listener once the utterance is done or the time is up.
      hardTimer = window.setTimeout(() => {
        if (finished || !mountedRef.current || speakGenerationRef.current !== gen) return
        try {
          synth?.cancel()
        } catch {
          /* ignore */
        }
        finish()
      }, Math.max(5000, Math.min(90000, 2600 + clean.length * 100)))
      pollTimer = window.setInterval(() => {
        if (finished || !mountedRef.current || speakGenerationRef.current !== gen) {
          window.clearInterval(pollTimer)
          pollTimer = 0
          return
        }
        if (!synth?.speaking && !synth?.pending) {
          window.clearInterval(pollTimer)
          pollTimer = 0
          window.setTimeout(finish, 350)
        }
      }, 400)
      try {
        const utterance = new SpeechSynthesisUtterance(clean)
        utterance.lang = speechLang
        utterance.rate = 1.03
        utterance.pitch = 1
        const voices = getBrowserVoices()
        const voice = pickBestVoice(speechLang, voices) ?? pickBestVoice('en-US', voices)
        if (voice) utterance.voice = voice
        utterance.onend = finish
        utterance.onerror = finish
        synth?.speak(utterance)
        try {
          if (synth?.paused) synth.resume()
        } catch {
          /* ignore */
        }
      } catch {
        finish()
      }
    }
    if (speaker) {
      speaker.setOnChange((playing) => {
        if (speakGenerationRef.current !== gen || finished) return
        if (playing) {
          neuralPlayed = true
          captureBargeGuardRef.current = performance.now() + 220
          captureBargeRunRef.current = 0
          void ensureUniversalCapture()
          if (hardTimer) window.clearTimeout(hardTimer)
          hardTimer = window.setTimeout(finish, 90000)
          return
        }
        if (browserStarted) return
        window.setTimeout(() => {
          if (finished || !mountedRef.current || speakGenerationRef.current !== gen) return
          if (speaker.isSpeaking || browserStarted) return
          finish()
        }, 180)
      })
      hardTimer = window.setTimeout(() => {
        if (finished || !mountedRef.current || speakGenerationRef.current !== gen) return
        if (!neuralPlayed && !browserStarted) {
          speaker.stop()
          startBrowserVoice()
          return
        }
        try {
          synth?.cancel()
        } catch {
          /* ignore */
        }
        speaker.stop()
        finish()
      }, 3200)
      void requestReplySpeech(clean, speechLang)
        .then((clip) => {
          if (finished || browserStarted || !mountedRef.current || speakGenerationRef.current !== gen) return
          if (!clip) {
            startBrowserVoice()
            return
          }
          speaker.speak(clip, { interrupt: true, rate: 1, fallback: startBrowserVoice })
        })
        .catch(() => {
          if (finished || browserStarted || speakGenerationRef.current !== gen) return
          startBrowserVoice()
        })
    } else {
      startBrowserVoice()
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
    cancelSpeechRef.current?.()
    cancelSpeechRef.current = null
    speakGenerationRef.current += 1
    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* ignore */
    }
    replySpeakerRef.current?.stop()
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

  async function primeMicrophone(): Promise<void> {
    if (!enabledRef.current || !supportedRef.current || liveBusyRef.current) return
    if (blockedRef.current) return
    if (permissionStateRef.current === 'denied') {
      blockForMicrophone(BLOCKED_MESSAGE)
      openPanel()
      return
    }
    if (permissionStateRef.current === 'granted') {
      ensureListening()
      void ensureUniversalCapture()
      return
    }
    const media = navigator.mediaDevices
    if (!media?.getUserMedia || micPromptPendingRef.current) {
      ensureListening()
      return
    }
    // Asking for microphone permission on load lets Hey Echo start listening
    // hands-free as soon as the user allows it.
    micPromptPendingRef.current = true
    try {
      const stream = await media.getUserMedia({ audio: true })
      stream.getTracks().forEach((track) => track.stop())
      permissionStateRef.current = 'granted'
      if (mountedRef.current && enabledRef.current) {
        blockedRef.current = false
        setErrorState('')
        ensureListening()
        void ensureUniversalCapture()
      }
    } catch (error) {
      if (!mountedRef.current) return
      const name = (error as { name?: string } | null)?.name ?? ''
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        if (permissionStateRef.current === 'denied') {
          blockForMicrophone(BLOCKED_MESSAGE)
          openPanel()
        } else if (!blockedRef.current && enabledRef.current) {
          blockForMicrophone(TAP_MESSAGE)
        }
      } else {
        // No microphone or another device error: let speech recognition report it.
        ensureListening()
      }
    } finally {
      micPromptPendingRef.current = false
      if (
        mountedRef.current &&
        enabledRef.current &&
        !blockedRef.current &&
        permissionStateRef.current === 'granted' &&
        !liveBusyRef.current
      ) {
        ensureListening()
        void ensureUniversalCapture()
      }
    }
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
    return { area, pathname, studentAuthed, teacherAuthed, adminAuthed }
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
    if (target.kind === 'features-menu') return openFeaturesMenu()
    const clicked = await performClickByTarget(target.target)
    if (clicked.ok) return { reply: `Clicked ${clicked.label}.`, tone: 'ok' }
    return { reply: `I couldn't find ${target.target} on this page.`, tone: 'bad' }
  }

  async function ensureAreaPath(
    path: string,
    label: string,
    auth: NavigationAuth,
    ctx: VoiceCommandContext,
  ): Promise<ExecutionResult | null> {
    const current = runtimeRef.current.location.pathname
    if (current === path) return null
    const result = performNavigate(path, label, auth, ctx)
    if (result.tone === 'bad' || result.tone === 'info') return result
    await sleep(540)
    return null
  }

  async function clickLiveTab(): Promise<void> {
    const tab = findActionButton(['live class', 'live classroom'], { requireEnabled: true })
    if (tab) {
      tab.element.click()
      await sleep(520)
      return
    }
    await performClickByTarget('live class')
    await sleep(420)
  }

  async function executeClassAction(action: ClassAction, title: string | undefined, ctx: VoiceCommandContext): Promise<ExecutionResult> {
    const safeTitle = title?.trim()
    if (ctx.area === 'admin') {
      if (!ctx.adminAuthed) {
        return { reply: 'Please sign in to the Admin Panel first so I can control the live class.', tone: 'info' }
      }
      const blocked = await ensureAreaPath('/admin', 'Admin Panel', 'admin', ctx)
      if (blocked) return blocked
      if (runtimeRef.current.location.pathname.startsWith('/admin')) {
        await clickLiveTab()
      }
      if (action === 'pause' || action === 'resume') {
        const button = findActionButton(action === 'pause' ? ['pause class', 'pause'] : ['resume class', 'resume'], {
          requireEnabled: true,
        })
        if (!button) return { reply: 'The admin live class only supports start and end.', tone: 'info' }
        button.element.click()
        return { reply: action === 'pause' ? 'Paused the live class.' : 'Resumed the live class.', tone: 'ok' }
      }
      if (action === 'join') return { reply: 'Admins broadcast the class from the Live Class tab. Say start class to go live.', tone: 'info' }
      if (action === 'start') {
        const live = findActionButton(TEACHER_END_LABELS, { requireEnabled: true })
        if (live) return { reply: 'A live class is already running. Say end class to stop it.', tone: 'info' }
        if (safeTitle) await fillFieldTarget('class title', safeTitle)
        const start = await waitForActionButton(TEACHER_START_LABELS, 2600)
        if (!start) return { reply: "I couldn't find the Start class button in the admin Live Class panel.", tone: 'bad' }
        if (start.disabled) {
          return {
            reply: 'Start class is disabled. Open a document first with Open document, then say start class again.',
            tone: 'bad',
            holdMs: 6500,
          }
        }
        start.element.click()
        await sleep(350)
        return { reply: 'Starting the live class.', tone: 'ok' }
      }
      const end = findActionButton(TEACHER_END_LABELS, { requireEnabled: true })
      if (!end) return { reply: 'No live class is running right now.', tone: 'info' }
      end.element.click()
      await sleep(350)
      return { reply: 'Ended the live class.', tone: 'ok' }
    }

    if (ctx.area === 'teacher') {
      if (!ctx.teacherAuthed && !ctx.adminAuthed) {
        if (ctx.studentAuthed) {
          return { reply: 'The Teacher Panel is only for teacher accounts. Student accounts cannot start a teacher class.', tone: 'bad' }
        }
        return { reply: 'Please sign in to the Teacher Panel first so I can control your live class.', tone: 'info' }
      }
      const blocked = await ensureAreaPath('/teacher/live', 'Teacher Live Class', 'teacher', ctx)
      if (blocked) return blocked
      if (action === 'join') {
        return { reply: 'You are the teacher for this class. Say start class to go live.', tone: 'info' }
      }
      if (action === 'pause' || action === 'resume') {
        const button = findActionButton(action === 'pause' ? ['pause class', 'pause'] : ['resume class', 'resume'], {
          requireEnabled: true,
        })
        if (!button) return { reply: 'The teacher live class only supports start and end.', tone: 'info' }
        button.element.click()
        return { reply: action === 'pause' ? 'Paused the live class.' : 'Resumed the live class.', tone: 'ok' }
      }
      if (action === 'start') {
        const live = findActionButton(['end class', 'stop broadcasting'], { requireEnabled: true })
        if (live) {
          if (safeTitle) await fillFieldTarget('class title', safeTitle)
          return { reply: 'Your class is already live. Say end class to stop it.', tone: 'info' }
        }
        const start = await waitForActionButton(TEACHER_START_LABELS, 2800)
        if (!start) return { reply: "I couldn't find the Start class button on this page.", tone: 'bad' }
        if (safeTitle) await fillFieldTarget('class title', safeTitle)
        if (start.disabled) {
          return {
            reply: 'Start class is disabled because no document is open yet. Say click open document, choose a file, then say start class again.',
            tone: 'bad',
            holdMs: 7000,
          }
        }
        start.element.click()
        await sleep(350)
        return { reply: safeTitle ? `Starting the live class ${safeTitle}.` : 'Starting the live class.', tone: 'ok' }
      }
      const end = findActionButton(TEACHER_END_LABELS, { requireEnabled: true })
      if (!end) return { reply: 'No live class is running right now.', tone: 'info' }
      end.element.click()
      await sleep(350)
      return { reply: 'Ended the live class.', tone: 'ok' }
    }

    // Student Live Classroom
    const blocked = await ensureAreaPath('/live', 'Live Classroom', 'student', ctx)
    if (blocked) return blocked
    if (action === 'join') {
      const join = findActionButton(['join class', 'join live class', 'join lecture', 'join session', 'join live session', 'join now', 'join'], {
        requireEnabled: true,
      })
      if (join) {
        join.element.click()
        await sleep(300)
        return { reply: `Joined ${join.label}.`, tone: 'ok' }
      }
      return { reply: 'Opened Live Classroom.', tone: 'ok' }
    }
    const liveNow = Boolean(findActionButton(['pause'], { requireEnabled: true }))
    const pausedNow = Boolean(findActionButton(['resume', 'unpause'], { requireEnabled: true }))
    if (action === 'start') {
      if (liveNow) return { reply: 'A live lecture is already running. Say pause class to pause it or end class to stop it.', tone: 'info' }
      if (pausedNow) return { reply: 'The lecture is paused. Say resume class to continue.', tone: 'info' }
      if (safeTitle) await fillFieldTarget('lecture title', safeTitle)
      let start = await waitForActionButton(STUDENT_START_LABELS, 1200)
      if (!start) {
        const fresh = findActionButton(['start a new lecture', 'new lecture'], { requireEnabled: true })
        if (fresh) {
          fresh.element.click()
          await sleep(380)
          start = await waitForActionButton(STUDENT_START_LABELS, 1800)
        }
      }
      if (!start) {
        const micStart = findActionButton(['start live lecture', 'start lecture', 'start a new lecture', 'start new lecture'], {
          requireEnabled: true,
        })
        start = micStart
      }
      if (!start) return { reply: "I couldn't find the Start live lecture button on this page.", tone: 'bad' }
      if (start.disabled) return { reply: 'Start live lecture is disabled right now. Check the microphone or page settings and try again.', tone: 'bad' }
      start.element.click()
      await sleep(350)
      return { reply: safeTitle ? `Starting the live lecture ${safeTitle}.` : 'Starting the live lecture.', tone: 'ok' }
    }
    if (action === 'pause') {
      const pause = findActionButton(['pause', 'pause lecture'], { requireEnabled: true })
      if (pause) {
        pause.element.click()
        return { reply: 'Paused the lecture.', tone: 'ok' }
      }
      if (pausedNow) return { reply: 'The lecture is already paused.', tone: 'info' }
      return { reply: 'No live lecture is running right now.', tone: 'info' }
    }
    if (action === 'resume') {
      const resume = findActionButton(['resume', 'unpause', 'continue lecture'], { requireEnabled: true })
      if (resume) {
        resume.element.click()
        return { reply: 'Resumed the lecture.', tone: 'ok' }
      }
      if (liveNow) return { reply: 'The lecture is already running.', tone: 'info' }
      return { reply: 'No paused lecture to resume.', tone: 'info' }
    }
    if (!liveNow && !pausedNow) return { reply: 'No live lecture is running right now.', tone: 'info' }
    const stop = findActionButton(STUDENT_END_LABELS, { requireEnabled: true })
    if (!stop) return { reply: "I couldn't find the Stop button on this page.", tone: 'bad' }
    stop.element.click()
    await sleep(350)
    return { reply: 'Ended the live lecture.', tone: 'ok' }
  }

  async function openAnything(target: string, ctx: VoiceCommandContext): Promise<ExecutionResult> {
    const clicked = await performClickByTarget(target)
    if (clicked.ok) return { reply: `Clicked ${clicked.label}.`, tone: 'ok' }
    const scrolled = scrollToTarget(target)
    if (scrolled.ok) return { reply: `Scrolled to ${scrolled.label}.`, tone: 'ok' }
    const resolved = resolveTarget(target, ctx)
    if (resolved) {
      const fallback = await resolveTargetAsCommand(resolved, ctx)
      if (fallback.tone !== 'bad') return fallback
    }
    return { reply: `I couldn't find ${target} on this page.`, tone: 'bad' }
  }

  async function openFeaturesMenu(): Promise<ExecutionResult> {
    const toggle = Array.from(document.querySelectorAll<HTMLElement>('[data-site-features-toggle]')).find(isVisible)
    if (toggle) {
      if (toggle.getAttribute('aria-expanded') !== 'true') {
        toggle.click()
        await sleep(180)
      }
      if (!document.getElementById('site-features-menu')) {
        return { reply: "I couldn't open the Features menu.", tone: 'bad' }
      }
      return { reply: 'Opened the Features menu.', tone: 'ok' }
    }
    const menuToggle = Array.from(document.querySelectorAll<HTMLElement>('.menu-toggle')).find(isVisible)
    if (menuToggle) {
      const drawer = document.getElementById('site-menu-drawer')
      if (!drawer?.classList.contains('is-open')) {
        menuToggle.click()
        await sleep(420)
      }
      if (document.getElementById('site-menu-drawer')?.classList.contains('is-open')) {
        return { reply: 'Opened the menu with all features.', tone: 'ok' }
      }
    }
    return { reply: "I couldn't find the Features menu on this page.", tone: 'bad' }
  }

  async function executeSingle(rawCommand: string): Promise<ExecutionResult> {
    const rt = runtimeRef.current
    const ctx = currentContext()
    const command = parseVoiceCommand(rawCommand, ctx)
    openPanel()

    switch (command.kind) {
      case 'none':
        return { reply: '', tone: 'info', speak: false }
      case 'unknown': {
        const fallback = await openAnything(rawCommand, ctx)
        if (fallback.tone !== 'bad') return fallback
        const answer = await answerVoiceQuestion(rawCommand, { fromFallback: true })
        if (answer.reply || answer.tone === 'bad') return answer
        return { reply: USAGE_MESSAGE, tone: 'info' }
      }
      case 'help':
        return { reply: HELP_MESSAGE, tone: 'ok', holdMs: 7500 }
      case 'navigate':
        return performNavigate(command.path, command.label, command.auth, ctx)
      case 'open-features':
        return openFeaturesMenu()
      case 'open-section': {
        const nav = performNavigate(command.path, command.label, command.auth, ctx)
        if (nav.tone !== 'ok') return nav
        await sleep(460)
        const clicked = await performClickByTarget(command.section)
        if (clicked.ok) {
          await sleep(220)
          return { reply: `Opened ${command.label} and clicked ${clicked.label}.`, tone: 'ok' }
        }
        const scrolled = scrollToTarget(command.section)
        if (scrolled.ok) return { reply: `Opened ${command.label} and scrolled to ${scrolled.label}.`, tone: 'ok' }
        const nested = resolveTarget(command.section, currentContext())
        if (nested) {
          const result = await resolveTargetAsCommand(nested, currentContext())
          if (result.tone !== 'bad') return result
        }
        return { reply: `Opened ${command.label}. I couldn't find a ${command.section} section there.`, tone: 'info' }
      }
      case 'class-action':
        return executeClassAction(command.action, command.title, ctx)
      case 'fill': {
        if (command.field) {
          const result = await fillFieldTarget(command.field, command.text)
          return { reply: result.message, tone: result.ok ? 'ok' : 'bad' }
        }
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
        if (command.field) {
          const result = await fillFieldTarget(command.field, '', true)
          return { reply: result.message, tone: result.ok ? 'ok' : 'bad' }
        }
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
      case 'select-option': {
        if (command.field) {
          const found = findField(command.field)
          if (found && found.element instanceof HTMLSelectElement) {
            const chosen = chooseOptionInSelect(found.element, command.option, found.primary)
            return { reply: chosen.message, tone: chosen.ok ? 'ok' : 'bad' }
          }
          if (found) {
            const result = await fillFieldTarget(command.field, command.option)
            return { reply: result.message, tone: result.ok ? 'ok' : 'bad' }
          }
        }
        const selectMatch = findSelectByOption(command.option)
        if (selectMatch) {
          setSelectOption(selectMatch.select, selectMatch.option)
          return { reply: `Selected ${selectMatch.option.label} in ${selectMatch.label}.`, tone: 'ok' }
        }
        const clicked = await performClickByTarget(command.option)
        if (clicked.ok) return { reply: `Selected ${clicked.label}.`, tone: 'ok' }
        return {
          reply: `I couldn't find an option called ${command.option} on this page.${availableFieldNames()}`,
          tone: 'bad',
        }
      }
      case 'toggle-check': {
        const toggled = toggleCheckTarget(command.label, command.checked)
        if (toggled) return { reply: toggled.message, tone: 'ok' }
        const clicked = await performClickByTarget(command.label)
        if (clicked.ok) return { reply: `Clicked ${clicked.label}.`, tone: 'ok' }
        return { reply: `I couldn't find a checkbox called ${command.label}.`, tone: 'bad' }
      }
      case 'scroll-to': {
        const scrolled = scrollToTarget(command.target)
        if (scrolled.ok) return { reply: `Scrolled to ${scrolled.label}.`, tone: 'ok' }
        const resolved = resolveTarget(command.target, ctx)
        if (resolved) {
          const result = await resolveTargetAsCommand(resolved, ctx)
          if (result.tone !== 'bad') return result
        }
        const probe = parseVoiceCommand(`open ${command.target}`, ctx)
        if (probe.kind === 'navigate' || probe.kind === 'open-section') return executeSingle(`open ${command.target}`)
        const clicked = await performClickByTarget(command.target)
        if (clicked.ok) return { reply: `Clicked ${clicked.label}.`, tone: 'ok' }
        return { reply: `I couldn't find a ${command.target} section on this page.`, tone: 'bad' }
      }
      case 'click': {
        const clicked = await performClickByTarget(command.target)
        if (clicked.ok) return { reply: `Clicked ${clicked.label}.`, tone: 'ok' }
        const resolved = resolveTarget(command.target, ctx)
        if (resolved) {
          const fallback = await resolveTargetAsCommand(resolved, ctx)
          if (fallback.tone !== 'bad') return fallback
        }
        const scrolled = scrollToTarget(command.target)
        if (scrolled.ok) return { reply: `Scrolled to ${scrolled.label}.`, tone: 'ok' }
        return { reply: `I couldn't find ${command.target} on this page.`, tone: 'bad' }
      }
      case 'open-fallback':
        return openAnything(command.target, ctx)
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
          reply: 'Voice assistant turned off. Say Hey Echo or use the voice button to turn it back on.',
          tone: 'ok',
          speak: false,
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
        replySpeakerRef.current?.stop()
        return { reply: 'Stopped speaking.', tone: 'ok', speak: false }
      }
      case 'repeat': {
        const last = lastReplyRef.current
        if (!last) return { reply: "I haven't said anything yet.", tone: 'info' }
        return { reply: last, tone: 'ok', lang: lastReplyLangRef.current || undefined }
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
        return answerVoiceQuestion(command.query)
      }
      default:
        return { reply: USAGE_MESSAGE, tone: 'info' }
    }
  }

  function voiceAuthToken(): string {
    return getToken() || getAdminTeacherToken() || getTeacherToken() || getAdminToken() || ''
  }

  async function translateViaServer(text: string, lang: string): Promise<string> {
    const token = voiceAuthToken()
    if (!token) return ''
    const key = `${lang}:${foldText(text)}`
    const cached = translationCacheRef.current.get(key)
    if (cached) return cached
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 4200)
    try {
      const base = import.meta.env.VITE_API_URL ?? ''
      const response = await fetch(`${base}/api/assistant/voice-command`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: text.slice(0, 500), language: lang }),
        signal: controller.signal,
      })
      if (!response.ok) return ''
      const data = (await response.json()) as { english?: unknown }
      const english = typeof data.english === 'string' ? data.english.replace(/\s+/g, ' ').trim() : ''
      if (!english || hasNonAscii(english) || english.length > 300) return ''
      translationCacheRef.current.set(key, english)
      return english
    } catch {
      return ''
    } finally {
      window.clearTimeout(timeout)
    }
  }

  async function prepareCommandText(raw: string, lang: string = PRIMARY_LISTEN_LANGUAGE): Promise<string> {
    let text = raw.replace(/\s+/g, ' ').trim()
    if (!text) return ''
    const wake = splitWakeWord(text)
    if (wake.hasWake && wake.remainder) text = wake.remainder
    const localized = localizeCommand(text)
    if (localized.changed) text = localized.text
    const english = fuzzyCorrectEnglish(text)
    const parsed = parseVoiceCommand(english, currentContext())
    const shouldTranslate =
      parsed.kind === 'unknown' &&
      (hasNonAscii(text) || (lang !== PRIMARY_LISTEN_LANGUAGE && !localized.changed))
    if (shouldTranslate) {
      const translated = await translateViaServer(raw.trim(), lang)
      if (translated) return fuzzyCorrectEnglish(translated)
    }
    return english
  }

  async function runCommandText(
    rawCommand: string,
    options?: { followUp?: boolean; lang?: string; prepared?: boolean },
  ): Promise<void> {
    const command = rawCommand.trim()
    if (!command || processingRef.current) return
    processingRef.current = true
    const startedAt = Date.now()
    lastRawInputRef.current = command
    clearCommandTimer()
    stopBrowserRecognition()
    try {
      let prepared = options?.prepared
        ? command
        : await prepareCommandText(command, options?.lang ?? activeCommandLangRef.current)
      if (!prepared) return
      let parts = splitCompoundCommand(prepared)
      if (!options?.prepared && parts.length === 1) {
        const parsed = parseVoiceCommand(parts[0], currentContext())
        if (parsed.kind === 'unknown' || parsed.kind === 'none') {
          const refined = await waitForUniversalCommand(startedAt)
          if (refined?.english) {
            const localized = localizeCommand(refined.english)
            const refinedEnglish = fuzzyCorrectEnglish(localized.changed ? localized.text : refined.english)
            const wake = splitWakeWord(refinedEnglish)
            const refinedText = (wake.hasWake ? wake.remainder : refinedEnglish).trim()
            lastSpokenTranscriptRef.current = refined.transcript || ''
            spokenLanguageNameRef.current = refined.language || ''
            if (refined.transcript) setHeardState(refined.transcript)
            if (refinedText && refinedText !== parts[0]) {
              prepared = refinedText
              parts = splitCompoundCommand(prepared)
              lastRawInputRef.current = refinedText
            }
          }
        }
      }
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
      const answerLang = results.map((result) => result.lang).find((lang) => Boolean(lang))
      lastReplyLangRef.current = answerLang || 'en-US'
      if (shouldSpeak && combined) speakReply(combined, { lang: lastReplyLangRef.current })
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
    lastSpokenTranscriptRef.current = ''
    spokenLanguageNameRef.current = ''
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
        void ensureUniversalCapture()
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
      if (!supportedRef.current || !enabledRef.current || speakingRef.current || liveBusyRef.current || document.hidden) {
        return
      }
      if (blockedRef.current && permissionStateRef.current === 'denied') return
      const wasBlocked = blockedRef.current
      if (wasBlocked) {
        blockedRef.current = false
        setErrorState('')
      }
      if (permissionStateRef.current === 'prompt') {
        // Any tap or key press counts as the gesture needed to ask for the microphone.
        clearRestartTimer()
        void primeMicrophone()
        return
      }
      if (activeRecRef.current) {
        void ensureUniversalCapture()
        if (!wasBlocked && (statusRef.current === 'listening' || statusRef.current === 'awake')) return
        if (!wasBlocked && statusRef.current !== 'starting' && statusRef.current !== 'blocked') return
        clearRestartTimer()
        stopRecognition()
      }
      if (statusRef.current !== 'listening' && statusRef.current !== 'awake') setStatusBoth('starting')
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
      const state = permissionStatus?.state ?? 'prompt'
      permissionStateRef.current = state
      if (!enabledRef.current || !supportedRef.current) return
      if (state === 'granted') {
        blockedRef.current = false
        setErrorState('')
        if (statusRef.current === 'blocked') setStatusBoth('starting')
        ensureListening()
        void ensureUniversalCapture()
      } else if (state === 'denied') {
        blockForMicrophone(BLOCKED_MESSAGE)
        openPanel()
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
          if (!enabledRef.current || !supportedRef.current) return
          if (statusResult.state === 'granted') {
            ensureListening()
            void ensureUniversalCapture()
          } else if (statusResult.state === 'denied') {
            blockForMicrophone(BLOCKED_MESSAGE)
            openPanel()
          }
        })
        .catch(() => undefined)
    }

    let startTimer = 0
    if (supportedRef.current && enabledRef.current) {
      startTimer = window.setTimeout(() => {
        void primeMicrophone()
      }, 650)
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
        replySpeakerRef.current?.dispose()
      } catch {
        /* ignore */
      }
      replySpeakerRef.current = null
      try {
        audioCtxRef.current?.close()
      } catch {
        /* ignore */
      }
      audioCtxRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sessionKey = `${location.pathname}:${auth.user ? 'u' : ''}:${teacherAuth.teacher ? 't' : ''}`
  useEffect(() => {
    void ensureUniversalCapture()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey])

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
    languages: LISTEN_LANGUAGE_LABELS,
    onPillClick: handlePillClick,
    toggleEnabled,
    retry: retryVoice,
    hidePanel,
    runText,
  }
}
