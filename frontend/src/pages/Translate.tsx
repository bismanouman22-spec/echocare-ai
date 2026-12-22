import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Copy,
  Eraser,
  Languages,
  Lightbulb,
  Mic,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { Alert, Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLanguages } from '../context/LanguageContext'
import { api, ApiError } from '../lib/api'
import { findLanguage, isRtl } from '../lib/languages'

interface TranslateResponse {
  translation: string
  explanation: string
  source_lang: string
  target_lang: string
}

export function Translate() {
  const { user } = useAuth()
  const { languages } = useLanguages()
  const prefs = user?.preferences ?? {}
  const [sourceLang, setSourceLang] = useState(() => prefs.sourceLang ?? 'ur-PK')
  const [targetLang, setTargetLang] = useState(() => prefs.targetLang ?? 'en-US')
  const [text, setText] = useState('')
  const [result, setResult] = useState<TranslateResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<number | null>(null)

  useEffect(() => {
    setSourceLang((current) => (languages.some((lang) => lang.code === current) ? current : languages[0]?.code ?? 'ur-PK'))
    setTargetLang((current) => (languages.some((lang) => lang.code === current) ? current : languages[1]?.code ?? 'en-US'))
  }, [languages])

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
    },
    [],
  )

  const sourceLabel = useMemo(() => findLanguage(sourceLang)?.name ?? sourceLang, [sourceLang])
  const targetLabel = useMemo(() => findLanguage(targetLang)?.name ?? targetLang, [targetLang])

  const swap = () => {
    setSourceLang(targetLang)
    setTargetLang(sourceLang)
    setResult(null)
    setError('')
  }

  const onSubmit = async (event?: FormEvent) => {
    event?.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) {
      setError('Type or paste some text to translate first.')
      return
    }
    if (trimmed.length > 4000) {
      setError('Text is too long — please keep it under 4000 characters.')
      return
    }
    if (sourceLang === targetLang) {
      setError('Choose two different languages to translate between.')
      return
    }
    setBusy(true)
    setError('')
    setResult(null)
    setCopied(false)
    try {
      const data = await api<TranslateResponse>('/translate', {
        method: 'POST',
        body: JSON.stringify({ text: trimmed, source_lang: sourceLang, target_lang: targetLang }),
      })
      setResult(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Translation failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const copyTranslation = async () => {
    if (!result?.translation) return
    try {
      await navigator.clipboard.writeText(result.translation)
      setCopied(true)
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div>
      <PageHeader
        title="Translate"
        subtitle="Translate any text between the languages supported by EchoCare AI and get a short explanation."
        actions={
          <Link to="/live" className="btn-soft px-3.5 py-2 text-xs">
            <Mic size={14} /> Live Classroom <ArrowRight size={13} />
          </Link>
        }
      />

      <form onSubmit={onSubmit} className="card p-5 sm:p-6">
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="translate-source" className="mb-1.5 block text-xs font-semibold text-ink">
              From
            </label>
            <select
              id="translate-source"
              className="input"
              value={sourceLang}
              onChange={(event) => setSourceLang(event.target.value)}
              disabled={busy}
            >
              {languages.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name} — {language.native}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={swap}
            className="btn-soft h-[42px] shrink-0 self-end px-3"
            aria-label="Swap source and target languages"
            title="Swap languages"
            disabled={busy}
          >
            <ArrowLeftRight size={15} />
          </button>
          <div className="min-w-0 flex-1">
            <label htmlFor="translate-target" className="mb-1.5 block text-xs font-semibold text-ink">
              To
            </label>
            <select
              id="translate-target"
              className="input"
              value={targetLang}
              onChange={(event) => setTargetLang(event.target.value)}
              disabled={busy}
            >
              {languages.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name} — {language.native}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="translate-text" className="block text-xs font-semibold text-ink">
              Text to translate
            </label>
            <span className="text-[10.5px] font-medium text-muted">{text.length} / 4000</span>
          </div>
          <textarea
            id="translate-text"
            className="input min-h-[150px] resize-y"
            placeholder={`Type or paste ${sourceLabel} text here…`}
            maxLength={4000}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                event.preventDefault()
                void onSubmit()
              }
            }}
            dir={isRtl(sourceLang) ? 'rtl' : 'ltr'}
            disabled={busy}
          />
        </div>

        {error && (
          <div className="mt-4">
            <Alert tone="bad">{error}</Alert>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <ShieldCheck size={13} className="text-primary" /> Powered by Gemini · press Ctrl + Enter to translate
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-ghost px-3.5 py-2 text-xs"
              onClick={() => {
                setText('')
                setResult(null)
                setError('')
              }}
              disabled={busy || (!text && !result)}
            >
              <Eraser size={14} /> Clear
            </button>
            <button type="submit" className="btn-primary px-4 py-2.5 text-xs" disabled={busy || !text.trim()}>
              {busy ? <Spinner size={14} /> : <Languages size={14} />}
              {busy ? 'Translating…' : 'Translate'}
            </button>
          </div>
        </div>
      </form>

      {busy && !result && (
        <div className="card mt-5 space-y-3 p-5 sm:p-6" aria-live="polite">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted">
            <Spinner size={14} /> Translating from {sourceLabel} to {targetLabel}…
          </div>
          <div className="h-4 w-3/4 animate-pulse rounded-lg bg-soft" />
          <div className="h-4 w-1/2 animate-pulse rounded-lg bg-soft" />
        </div>
      )}

      {result && (
        <div className="mt-5 space-y-4">
          <div className="card overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft bg-surface2/50 px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-lavender text-primary">
                  <Languages size={15} />
                </span>
                <div>
                  <p className="text-[12.5px] font-bold text-ink">
                    {sourceLabel} → {targetLabel}
                  </p>
                  <p className="text-[10.5px] text-muted">Translation</p>
                </div>
              </div>
              <button type="button" onClick={copyTranslation} className="btn-soft px-3 py-1.5 text-[11.5px]">
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div
              className={`whitespace-pre-wrap px-5 py-4 text-[15px] leading-8 text-ink ${isRtl(result.target_lang) ? 'text-right' : ''}`}
              dir={isRtl(result.target_lang) ? 'rtl' : 'ltr'}
            >
              {result.translation}
            </div>
          </div>

          {result.explanation && result.explanation.trim() && (
            <div className="card p-5">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-warn-soft text-warn">
                  <Lightbulb size={15} />
                </span>
                <div>
                  <p className="text-[12.5px] font-bold text-ink">Explanation</p>
                  <p className="text-[10.5px] text-muted">Notes, tone and key phrases</p>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-7 text-muted">{result.explanation}</p>
            </div>
          )}
        </div>
      )}

      <p className="mt-6 text-[11.5px] leading-6 text-muted">
        Text you translate is processed by our AI provider to generate the response. Avoid entering passwords or
        sensitive personal information. See our <Link to="/privacy" className="font-semibold text-primary hover:underline">Privacy Policy</Link>.
      </p>
    </div>
  )
}
