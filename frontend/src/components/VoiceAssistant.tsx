import { CheckCircle2, CircleAlert, Info, Mic, MicOff, Power, Sparkles, X } from 'lucide-react'
import { useScrollDock } from '../hooks/useScrollDock'
import { useVoiceAssistant } from '../hooks/useVoiceAssistant'
import type { VoiceStatus } from '../hooks/useVoiceAssistant'

function statusTitle(status: VoiceStatus, mode: 'idle' | 'command'): string {
  switch (status) {
    case 'unsupported':
      return 'Hey Echo'
    case 'starting':
      return 'Starting voice…'
    case 'listening':
      return 'Say “Hey Echo”'
    case 'awake':
      return mode === 'command' ? 'Listening…' : 'Hey Echo'
    case 'speaking':
      return 'Hey Echo'
    case 'paused':
      return 'Voice paused'
    case 'blocked':
      return 'Enable Hey Echo'
    case 'off':
      return 'Voice assistant off'
    default:
      return 'Hey Echo'
  }
}

function statusSubtitle(status: VoiceStatus, enabled: boolean, mode: 'idle' | 'command'): string {
  switch (status) {
    case 'unsupported':
      return 'Open in Chrome or Edge'
    case 'starting':
      return 'Allow microphone if asked'
    case 'listening':
      return 'Voice assistant is on'
    case 'awake':
      return mode === 'command' ? 'Say a command or question' : 'Listening for “Hey Echo”'
    case 'speaking':
      return 'Speaking your answer'
    case 'paused':
      return 'Live class is using the mic'
    case 'blocked':
      return 'Click to allow the microphone'
    case 'off':
      return enabled ? 'Voice assistant off' : 'Click to turn voice on'
    default:
      return ''
  }
}

function panelStatusLine(status: VoiceStatus, enabled: boolean, liveBusy: boolean): string {
  if (status === 'unsupported') return 'Voice commands work in Google Chrome or Microsoft Edge with a microphone.'
  if (!enabled) return 'Voice assistant is turned off. Use the power button to turn it on.'
  if (status === 'paused' || liveBusy) return 'Microphone is busy in live class. I will resume when it ends.'
  if (status === 'blocked') return 'Microphone access is needed to hear “Hey Echo”.'
  if (status === 'starting') return 'Starting the microphone listener…'
  if (status === 'awake') return 'Listening for your command or question…'
  if (status === 'speaking') return 'Speaking your answer…'
  return 'Ask me anything or give a command in any language. No button needed.'
}

export default function VoiceAssistant() {
  const voice = useVoiceAssistant()
  const { supported, enabled, status, liveBusy, interim, heard, reply, replyTone, error, panelOpen } = voice
  const docked = useScrollDock(!panelOpen)
  const tucked = docked && !panelOpen

  const mode = status === 'awake' ? 'command' : 'idle'
  const isActive = status === 'listening' || status === 'awake' || status === 'speaking' || status === 'starting'
  const showTranscript = status === 'awake' || (Boolean(heard) && status !== 'listening' && status !== 'off' && status !== 'blocked')
  const transcript = interim || heard
  const pillTitle = statusTitle(status, mode)
  const pillSubtitle = statusSubtitle(status, enabled, mode)
  const pillIcon =
    status === 'off' || status === 'blocked' || status === 'unsupported' || status === 'paused' ? (
      <MicOff size={14} />
    ) : (
      <Mic size={14} />
    )
  const pillAria = panelOpen ? 'Hide Hey Echo voice assistant controls' : 'Open Hey Echo voice assistant'
  const ReplyIcon = replyTone === 'bad' ? CircleAlert : replyTone === 'ok' ? CheckCircle2 : Info

  return (
    <div
      data-voice-assistant
      className={`voice-assistant fixed bottom-4 left-3 z-40 flex flex-col items-start gap-2 transition-[translate,opacity] duration-300 ease-out sm:bottom-6 sm:left-6 ${
        docked && !panelOpen ? 'pointer-events-none translate-y-[calc(100%+1.5rem)] opacity-0' : 'translate-y-0 opacity-100'
      }`}
    >
      {panelOpen && (
        <section
          id="echo-voice-panel"
          role="region"
          aria-label="Hey Echo voice assistant"
          className="voice-panel w-[min(360px,calc(100vw-1.5rem))] max-h-[min(72vh,480px)] overflow-y-auto rounded-2xl border border-soft bg-surface-solid p-3.5 text-ink shadow-2xl"
        >
          <div className="flex items-start gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isActive && status !== 'starting' ? 'bg-primary text-white' : 'bg-surface2 text-muted'
              }`}
            >
              {pillIcon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <Sparkles size={13} className="text-primary" />
                Hey Echo
              </p>
              <p className="mt-0.5 text-[11.5px] font-medium leading-4 text-muted">
                {panelStatusLine(status, enabled, liveBusy)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={voice.toggleEnabled}
                className="btn-icon h-8 w-8"
                title={enabled ? 'Turn off voice assistant' : 'Turn on voice assistant'}
                aria-label={enabled ? 'Turn off voice assistant' : 'Turn on voice assistant'}
                aria-pressed={enabled}
              >
                <Power size={14} />
              </button>
              <button
                type="button"
                onClick={voice.hidePanel}
                className="btn-icon h-8 w-8"
                title="Close voice assistant panel"
                aria-label="Close voice assistant panel"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {status === 'unsupported' ? (
            <p className="mt-3 rounded-xl bg-surface2 px-3 py-2.5 text-xs leading-5 text-muted">
              Voice commands work in Google Chrome or Microsoft Edge with a microphone. Open this website there to use
              Hey Echo hands-free.
            </p>
          ) : null}

          {status === 'blocked' ? (
            <div className="mt-3 rounded-xl border border-soft bg-surface2 px-3 py-2.5">
              <p className="text-xs leading-5 text-ink">{error || 'Microphone access is blocked.'}</p>
              <button type="button" onClick={voice.retry} className="btn-primary mt-2.5 px-3 py-1.5 text-xs">
                <Mic size={13} /> Try microphone again
              </button>
            </div>
          ) : null}

          {status === 'off' && !reply ? (
            <div className="mt-3 rounded-xl border border-soft bg-surface2 px-3 py-2.5">
              <p className="text-xs leading-5 text-muted">
                Turn Hey Echo back on to ask questions and control the whole website with your voice.
              </p>
              <button type="button" onClick={voice.toggleEnabled} className="btn-primary mt-2.5 px-3 py-1.5 text-xs">
                <Mic size={13} /> Turn voice assistant on
              </button>
            </div>
          ) : null}

          {status === 'paused' || liveBusy ? (
            <p className="mt-3 rounded-xl border border-soft bg-surface2 px-3 py-2 text-[11.5px] leading-5 text-muted">
              Live class is using the microphone. Hey Echo will listen again when you leave live class.
            </p>
          ) : null}

          {showTranscript ? (
            <div className="mt-3 rounded-xl border border-soft bg-surface2 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">You said</p>
              <p className="mt-1 text-[13px] font-medium leading-5 text-ink">
                {transcript || (status === 'awake' ? 'Listening…' : '')}
              </p>
            </div>
          ) : null}

          {reply ? (
            <div
              className={`alert mt-3 px-3 py-2.5 text-[12px] leading-5 ${
                replyTone === 'bad' ? 'alert-bad' : replyTone === 'ok' ? 'alert-ok' : 'alert-info'
              }`}
              aria-live="polite"
            >
              <ReplyIcon size={14} className="mt-0.5 shrink-0" />
              <span>{reply}</span>
            </div>
          ) : null}

          {status !== 'unsupported' && status !== 'blocked' ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {voice.examples.slice(0, 5).map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => voice.runText(example)}
                  className="rounded-full border border-soft bg-surface2 px-2.5 py-1 text-[10.5px] font-semibold text-muted transition hover:bg-lavender hover:text-ink"
                >
                  {example}
                </button>
              ))}
            </div>
          ) : null}

          {voice.languages.length > 0 ? (
            <p className="mt-2.5 rounded-xl bg-surface2 px-2.5 py-1.5 text-[10px] leading-4 text-muted">
              <span className="font-semibold text-ink">Speak any language:</span> {voice.languages.join(' · ')} and more
            </p>
          ) : null}

          <p className="mt-2.5 flex items-center gap-1.5 text-[10.5px] leading-4 text-muted">
            <span className={`voice-live-dot ${isActive && status !== 'starting' ? '' : 'opacity-40'}`} aria-hidden="true" />
            Say “Hey Echo” in any language, then ask any question or give a command. No button needed.
          </p>
        </section>
      )}

      <button
        type="button"
        onClick={voice.onPillClick}
        aria-label={pillAria}
        aria-expanded={panelOpen}
        aria-controls="echo-voice-panel"
        className={`flex items-center gap-2 rounded-full border bg-surface-solid px-2.5 py-1.5 text-left shadow-lg transition ${
          isActive ? 'border-primary/40 hover:border-primary/70' : 'border-soft hover:border-primary/40'
        }`}
      >
        <span
          className={`relative flex h-8 w-8 items-center justify-center rounded-full ${
            status === 'listening'
              ? 'bg-primary text-white'
              : status === 'awake'
                ? 'bg-emerald-500 text-white'
                : status === 'speaking' || status === 'starting'
                  ? 'bg-primary text-white'
                  : 'bg-surface2 text-muted'
          }`}
        >
          {pillIcon}
          {status === 'listening' ? (
            <span className="voice-live-dot absolute -right-0.5 -top-0.5 border-2 border-surface-solid" aria-hidden="true" />
          ) : null}
        </span>
        <span className="min-w-0 pr-1">
          <span className="block max-w-[190px] truncate text-[11.5px] font-bold leading-tight text-ink">{pillTitle}</span>
          <span className="block max-w-[190px] truncate text-[9.5px] font-medium leading-tight text-muted">
            {pillSubtitle}
          </span>
        </span>
        {status === 'awake' || status === 'speaking' ? (
          <span className="voice-wave mr-1.5 text-primary" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        ) : null}
      </button>

      {supported ? null : <span className="sr-only">Hey Echo voice commands are unavailable in this browser.</span>}
    </div>
  )
}
