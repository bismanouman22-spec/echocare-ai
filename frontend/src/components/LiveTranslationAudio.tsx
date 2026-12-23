import { AudioLines, CircleAlert, Play, Square, Volume2, VolumeX } from 'lucide-react'
import { useMemo } from 'react'
import type { TranslationVoiceController } from '../hooks/useTranslationVoice'
import { languageName } from '../lib/languages'
import { VOICE_RATES, voicesForLanguage } from '../lib/translationVoice'

interface LiveTranslationAudioProps {
  voice: TranslationVoiceController
  language: string
  sourceLanguage?: string
  context: 'class' | 'own'
  active: boolean
}

export function LiveTranslationAudio({
  voice,
  language,
  sourceLanguage,
  context,
  active,
}: LiveTranslationAudioProps) {
  const options = useMemo(() => voicesForLanguage(voice.voices, language), [voice.voices, language])
  const selectedName = options.some((option) => option.name === voice.voiceName) ? voice.voiceName : ''
  const targetName = languageName(language)
  const sourceName = sourceLanguage ? languageName(sourceLanguage) : ''
  const statusLabel = voice.speaking ? `Speaking ${targetName}…` : active ? 'Waiting for next sentence…' : 'Ready for class'

  return (
    <section
      className="card relative mb-5 overflow-hidden p-4 sm:p-5"
      aria-label="Live spoken translation"
      data-voice-enabled={voice.enabled ? 'true' : 'false'}
    >
      <div
        className="orb -right-16 -top-20 h-52 w-52 opacity-35"
        style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.75) 0%, transparent 70%)' }}
        aria-hidden="true"
      />
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md transition ${
              voice.speaking
                ? 'bg-gradient-to-br from-violet-500 via-fuchsia-500 to-teal-400 shadow-fuchsia-500/30'
                : 'bg-gradient-to-br from-violet-500 to-teal-500 shadow-violet-500/25'
            }`}
          >
            {voice.enabled ? <Volume2 size={19} className={voice.speaking ? 'animate-pulse' : ''} /> : <AudioLines size={19} />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold tracking-tight text-ink">Hear live translation</h2>
              {voice.enabled && voice.supported && (
                <span className={`chip ${voice.speaking ? 'chip-primary' : 'chip-ok'}`}>
                  {voice.speaking ? (
                    <>
                      <AudioLines size={11} /> {statusLabel}
                    </>
                  ) : active ? (
                    <>
                      <span className="live-dot h-1.5 w-1.5 rounded-full bg-ok" /> {statusLabel}
                    </>
                  ) : (
                    <>
                      <Volume2 size={11} /> {statusLabel}
                    </>
                  )}
                </span>
              )}
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">
              {voice.supported ? (
                context === 'class' ? (
                  <>
                    When your teacher speaks{sourceName ? ` in ${sourceName}` : ''}, every sentence is translated and read
                    aloud here automatically in a clear, natural <strong className="font-semibold text-ink">{targetName}</strong>{' '}
                    voice. Turn this on once — it keeps listening for the whole class.
                  </>
                ) : (
                  <>
                    Every sentence translated to <strong className="font-semibold text-ink">{targetName}</strong> is read
                    aloud automatically in a clear, natural voice while your lecture runs. Turn this on before you start.
                  </>
                )
              ) : (
                <>
                  Your browser does not support spoken translation. Open EchoCare AI in Google Chrome, Microsoft Edge, or
                  Safari to hear the live translation.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          {voice.supported ? (
            <>
              <button
                type="button"
                onClick={voice.toggle}
                aria-pressed={voice.enabled}
                className={
                  voice.enabled
                    ? 'btn-soft px-4 py-2.5 text-xs'
                    : 'btn px-4 py-2.5 text-xs text-white shadow-[0_8px_22px_-8px_rgba(124,58,237,0.85)]'
                }
                style={voice.enabled ? undefined : { background: 'linear-gradient(120deg, #7c3aed, #0d9488)' }}
              >
                {voice.enabled ? <Square size={13} /> : <Play size={13} />}
                {voice.enabled ? 'Stop listening' : 'Listen live'}
              </button>
              {voice.enabled && (
                <button type="button" className="btn-ghost px-3 py-2.5 text-xs" onClick={() => voice.test(language)}>
                  <Volume2 size={13} /> Test voice
                </button>
              )}
            </>
          ) : (
            <span className="chip chip-warn">
              <CircleAlert size={11} /> Voice unavailable
            </span>
          )}
        </div>
      </div>

      {voice.supported && voice.enabled && (
        <div className="relative mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-soft pt-4">
          <label className="flex min-w-[210px] flex-1 items-center gap-2 text-[11px] font-semibold text-muted sm:flex-none">
            <span className="shrink-0">Voice</span>
            <select
              className="input !py-2 text-xs"
              value={selectedName}
              onChange={(event) => voice.setVoiceName(event.target.value)}
              aria-label="Speech voice"
            >
              <option value="">Auto — best natural voice</option>
              {options.map((option) => (
                <option key={option.name} value={option.name}>
                  {option.name} ({option.lang})
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[11px] font-semibold text-muted">
            <span className="shrink-0">Speed</span>
            <select
              className="input !w-28 !py-2 text-xs"
              value={String(voice.rate)}
              onChange={(event) => voice.setRate(Number(event.target.value))}
              aria-label="Speech speed"
            >
              {VOICE_RATES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            {voice.speaking ? (
              <div className="hero-accent flex h-5 items-end gap-1" aria-hidden="true">
                {[8, 16, 11, 20, 13, 18, 9].map((height, index) => (
                  <span key={index} className="soundbar" style={{ height, animationDelay: `${index * 0.08}s` }} />
                ))}
              </div>
            ) : (
              <VolumeX size={14} className="text-muted/70" aria-hidden="true" />
            )}
            <span className="truncate text-[11px] leading-5 text-muted">
              {options.length > 0
                ? `${options.length} ${targetName} ${options.length === 1 ? 'voice' : 'voices'} found — best natural voice selected automatically.`
                : `No ${targetName} voice is installed in this browser; the system default voice will be used.`}
            </span>
          </div>
        </div>
      )}
    </section>
  )
}
