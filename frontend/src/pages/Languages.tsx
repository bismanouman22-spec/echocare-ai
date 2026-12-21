import { Check, Info, Languages as LanguagesIcon, Mic, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { Alert, Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useLanguages } from '../context/LanguageContext'
import { api } from '../lib/api'
import { canonicalLanguage } from '../lib/languages'
import type { User } from '../lib/types'

export default function Languages() {
  const { user, updateUser } = useAuth()
  const { languages, speechLanguages, ready } = useLanguages()

  const defaultSource = speechLanguages[0]?.code ?? languages[0]?.code ?? 'ur-PK'
  const defaultTarget =
    languages.find((language) => language.code === 'en-US')?.code ??
    languages.find((language) => language.code !== defaultSource)?.code ??
    languages[0]?.code ??
    'en-US'

  const pickSource = (code?: string) => {
    const canonical = canonicalLanguage(code ?? '')
    return speechLanguages.some((language) => language.code === canonical) ? canonical : defaultSource
  }
  const pickTarget = (code?: string) => {
    const canonical = canonicalLanguage(code ?? '')
    return languages.some((language) => language.code === canonical) ? canonical : defaultTarget
  }

  const [source, setSource] = useState(() => pickSource(user?.preferences.sourceLang))
  const [target, setTarget] = useState(() => pickTarget(user?.preferences.targetLang))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const languageCount = languages.map((language) => language.code).join(',')

  useEffect(() => {
    if (!ready) return
    setSource(pickSource(user?.preferences.sourceLang))
    setTarget(pickTarget(user?.preferences.targetLang))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user?.id, languageCount])

  const savedSource = pickSource(user?.preferences.sourceLang)
  const savedTarget = pickTarget(user?.preferences.targetLang)
  const dirty = source !== savedSource || target !== savedTarget
  const sameLanguage = source === target

  const save = async () => {
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const updated = await api<User>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: { sourceLang: source, targetLang: target } }),
      })
      updateUser(updated)
      setMessage('Language preferences saved. The Live Classroom will start with these languages.')
    } catch (err: any) {
      setError(err?.message ?? 'Could not save your language preferences.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Languages"
        subtitle="Choose the language your lectures are spoken in and the language you want to learn in."
        actions={
          <button className="btn-primary" onClick={save} disabled={saving || !dirty || sameLanguage}>
            {saving ? <Spinner size={15} /> : <Check size={15} />}
            {dirty ? 'Save preferences' : 'Saved'}
          </button>
        }
      />

      {message && (
        <Alert tone="ok" className="mb-4" onDismiss={() => setMessage('')}>
          {message}
        </Alert>
      )}
      {error && (
        <Alert tone="bad" className="mb-4" onDismiss={() => setError('')}>
          {error}
        </Alert>
      )}
      {sameLanguage && (
        <Alert tone="warn" className="mb-4">
          Source and target languages are the same — choose two different languages for translation.
        </Alert>
      )}

      <div className="mb-5 flex flex-col gap-2 rounded-2xl border border-soft bg-surface-solid px-4 py-3 text-xs text-muted shadow-sm sm:flex-row sm:items-center sm:gap-6">
        <span className="flex items-center gap-2">
          <Mic size={14} className="text-primary" />
          Spoken in: <span className="font-semibold text-ink">{languages.find((l) => l.code === source)?.name}</span>
        </span>
        <span className="flex items-center gap-2">
          <Sparkles size={14} className="text-primary" />
          Translated &amp; explained in:{' '}
          <span className="font-semibold text-ink">{languages.find((l) => l.code === target)?.name}</span>
        </span>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="card p-5">
          <div className="mb-1 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <Mic size={15} />
            </div>
            <h2 className="text-sm font-bold text-ink">Lecture language (spoken)</h2>
          </div>
          <p className="mb-4 text-xs leading-5 text-muted">
            Recognized live from your microphone. Only languages marked as speech-capable are listed here; the
            accuracy depends on your browser's speech engine.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {speechLanguages.map((language) => {
              const active = source === language.code
              return (
                <button
                  key={language.code}
                  type="button"
                  onClick={() => setSource(language.code)}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                    active
                      ? 'border-primary bg-primary-soft/70 shadow-sm'
                      : 'border-soft bg-surface-solid hover:border-primary/40 hover:bg-lavender/60'
                  }`}
                >
                  <div>
                    <p className={`text-[13px] font-semibold ${active ? 'text-primary-dark' : 'text-ink'}`}>
                      {language.name}
                    </p>
                    <p className="text-[11px] text-muted">{language.native}</p>
                  </div>
                  {active && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white shadow-sm">
                      <Check size={12} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </section>

        <section className="card p-5">
          <div className="mb-1 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <LanguagesIcon size={15} />
            </div>
            <h2 className="text-sm font-bold text-ink">Translation language</h2>
          </div>
          <p className="mb-4 text-xs leading-5 text-muted">
            The language for translations, explanations, summaries and AI notes.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {languages.map((language) => {
              const active = target === language.code
              return (
                <button
                  key={language.code}
                  type="button"
                  onClick={() => setTarget(language.code)}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                    active
                      ? 'border-primary bg-primary-soft/70 shadow-sm'
                      : 'border-soft bg-surface-solid hover:border-primary/40 hover:bg-lavender/60'
                  }`}
                >
                  <div>
                    <p className={`text-[13px] font-semibold ${active ? 'text-primary-dark' : 'text-ink'}`}>
                      {language.name}
                    </p>
                    <p className="text-[11px] text-muted">{language.native}</p>
                  </div>
                  {active && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white shadow-sm">
                      <Check size={12} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </section>
      </div>

      <div className="mt-5 flex items-start gap-3 rounded-2xl border border-soft bg-surface-solid p-4 text-xs leading-6 text-muted shadow-sm">
        <Info size={15} className="mt-0.5 shrink-0 text-primary" />
        <p>
          Live speech recognition uses the Web Speech API built into Google Chrome and Microsoft Edge. The list
          of available languages is managed by your EchoCare administrator and may be updated at any time.
          Translations, explanations, notes and chat replies are produced by Gemini, so they work for every
          language pair listed here.
        </p>
      </div>
    </div>
  )
}
