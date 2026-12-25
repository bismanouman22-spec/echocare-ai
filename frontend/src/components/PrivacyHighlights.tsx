import type { ReactNode } from 'react'
import {
  Ban,
  CircleAlert,
  Cloud,
  Database,
  Eye,
  Globe2,
  Lock,
  Mic,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react'

function NoteCard({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-soft bg-surface2 p-3.5">
      <h3 className="flex items-center gap-2 text-[13px] font-bold text-ink">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
          {icon}
        </span>
        {title}
      </h3>
      <ul className="mt-2 space-y-1.5 text-[12.5px] leading-6 text-muted [&_code]:rounded [&_code]:bg-lavender [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[11px] [&_code]:font-semibold [&_code]:text-ink [&_li]:flex [&_li]:gap-2 [&_strong]:font-semibold [&_strong]:text-ink">
        {children}
      </ul>
    </section>
  )
}

function Bullet({ children }: { children: ReactNode }) {
  return (
    <li>
      <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden="true" />
      <span>{children}</span>
    </li>
  )
}

export function PrivacyHighlights() {
  return (
    <aside
      id="important-privacy-notes"
      aria-labelledby="important-privacy-notes-title"
      className="relative mb-6 scroll-mt-24 overflow-hidden rounded-3xl border-2 border-warn-border bg-surface-solid shadow-[0_18px_50px_-24px_rgba(180,83,9,0.45)]"
    >
      <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-fuchsia-500 to-primary" aria-hidden="true" />

      <div className="border-b border-warn-border bg-warn-soft px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warn px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-surface-solid">
            <CircleAlert size={12} /> Important note
          </span>
          <h2
            id="important-privacy-notes-title"
            className="flex items-center gap-2 text-lg font-black text-ink sm:text-xl"
          >
            <ShieldCheck className="text-warn" size={22} /> Privacy at a Glance
          </h2>
        </div>
        <p className="mt-2 max-w-4xl text-[12.5px] leading-6 text-muted">
          Plain-language answers to the questions people ask most about EchoCare AI. The full Privacy Policy continues
          below with complete details.
        </p>
      </div>

      <div className="p-5 sm:p-6">
        <p className="rounded-2xl border border-soft bg-primary-soft px-4 py-3 text-[13px] leading-6 text-ink">
          <strong>Short answer:</strong> EchoCare AI is cloud-hosted on Vercel and Railway. Your data lives in a{' '}
          <strong>SQLite database file</strong> and an uploads folder on Railway&rsquo;s persistent disk &mdash; not in
          a managed cloud database such as Firebase, Supabase or AWS S3. Voice is used only for captions,
          transcription, translation, voice commands, voice questions and spoken replies. EchoCare does not save raw
          clips from live captions, voice commands or voice chat, and does not record live classes. Uploaded lecture
          audio is saved and sent to Google Gemini for processing.
        </p>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <NoteCard icon={<Cloud size={15} />} title="Where data is stored">
            <Bullet>
              <strong>Cloud-hosted:</strong> the website runs on <strong>Vercel</strong>; the backend runs on{' '}
              <strong>Railway</strong> in Amsterdam.
            </Bullet>
            <Bullet>
              The database is <code>echocare.db</code>, a <strong>SQLite</strong> file stored at{' '}
              <code>/app/data/echocare.db</code> on Railway&rsquo;s persistent volume.
            </Bullet>
            <Bullet>
              Uploaded lecture audio and classroom files live at <code>/app/data/uploads</code> on the same volume.
            </Bullet>
            <Bullet>
              Self-hosted copies store the same SQLite file and uploads folder on that machine&rsquo;s disk.
            </Bullet>
            <Bullet>Not stored in PostgreSQL, Firebase, Supabase, MongoDB or an AWS S3 bucket.</Bullet>
          </NoteCard>

          <NoteCard icon={<Database size={15} />} title="Software & database">
            <Bullet>
              <strong>Backend:</strong> Python FastAPI, SQLite in WAL mode, and local disk storage for uploaded files.
            </Bullet>
            <Bullet>
              <strong>Browser:</strong> localStorage keeps sign-in tokens and preferences; IndexedDB keeps your local
              slide library; sessionStorage keeps temporary chat widget messages.
            </Bullet>
            <Bullet>
              <strong>Main tables:</strong> users, admins, teacher accounts, lectures and segments, conversations and
              messages, planner and study tools, moods, journals, diary entries, contact messages, classroom sessions,
              teacher subjects/students/tests/attempts, and teacher login events.
            </Bullet>
          </NoteCard>

          <NoteCard icon={<Eye size={15} />} title="What we store">
            <Bullet>Account: name, email, hashed password, account status and sign-up date.</Bullet>
            <Bullet>
              Lectures: uploaded audio, titles, subjects, transcripts, translations, explanations, summaries, notes and
              generated study tools.
            </Bullet>
            <Bullet>AI chats, study planner data, moods, journals, diary entries and contact messages.</Bullet>
            <Bullet>
              Hey Echo voice assistant questions and answers stay in page memory only and are not saved to your
              account.
            </Bullet>
            <Bullet>
              Teacher data: subjects, enrolled student details, tests, attempts, scores, and teacher login events (IP,
              browser/user-agent, time and result).
            </Bullet>
            <Bullet>
              Classroom: the current shared deck and session metadata. Live classroom speech translations stay in
              server memory only.
            </Bullet>
            <Bullet>Technical server/platform logs such as IP address, browser/device information and timestamps.</Bullet>
          </NoteCard>

          <NoteCard icon={<Ban size={15} />} title="What we never store">
            <Bullet>
              <strong>Plaintext passwords</strong> &mdash; only salted PBKDF2-HMAC-SHA256 hashes.
            </Bullet>
            <Bullet>
              Raw microphone audio from live captions, the voice assistant or voice chat. Only resulting lecture and
              voice chat text is kept; Hey Echo questions and answers are not saved.
            </Bullet>
            <Bullet>Live class recordings, teacher live speech recordings, or a history of who viewed which slide.</Bullet>
            <Bullet>Personal slide decks saved in your browser library &mdash; they stay on your device.</Bullet>
            <Bullet>Spoken text-to-speech replies as saved recording files.</Bullet>
            <Bullet>Advertising profiles or advertising cookies.</Bullet>
          </NoteCard>

          <NoteCard icon={<Mic size={15} />} title="How voice is handled">
            <Bullet>
              <strong>Live captions &amp; teacher speech:</strong> processed by the browser Web Speech API. Chrome/Edge
              may use Google or Microsoft&rsquo;s browser speech service; only final text reaches EchoCare. Student
              live transcripts are saved; teacher live translations stay in memory only.
            </Bullet>
            <Bullet>
              <strong>Uploaded/recorded lectures:</strong> stored on the server until you delete them, sent to Google
              Gemini for transcription/translation/notes, and accessible only to their owner.
            </Bullet>
            <Bullet>
              <strong>Voice assistant &amp; voice chat:</strong> audio clips are sent to Google Gemini for recognition;
              EchoCare does not save the audio. When you ask Hey Echo a question, the question and a short summary of
              the page you are viewing may be sent to Google Gemini to create the spoken answer; that short
              conversation stays in page memory only and is not saved. Voice chat text is saved in your conversation.
            </Bullet>
            <Bullet>
              <strong>Spoken replies:</strong> only text &mdash; not your microphone audio &mdash; goes to Google
              Translate TTS, Microsoft Edge TTS or Gemini TTS.
            </Bullet>
            <Bullet>No voice training, voice biometric identification or advertising use by EchoCare.</Bullet>
          </NoteCard>

          <NoteCard icon={<Lock size={15} />} title="Who can see your data">
            <Bullet>
              <strong>Students:</strong> only their own lectures, uploads, chats, planner, wellbeing records and tests.
            </Bullet>
            <Bullet>
              <strong>Administrators:</strong> profiles/status, AI chats/messages, moods, journals, diary, reminders,
              lecture list (with delete), contact messages and languages. They never see plaintext passwords.
            </Bullet>
            <Bullet>
              <strong>Teachers (separate Teacher Panel):</strong> only their own subjects, enrolled student roster,
              tests, attempts, scores and live class audience. Teacher endpoints do not expose student journals,
              moods, chats or lecture transcripts.
            </Bullet>
            <Bullet>Other students and the public cannot access your account data.</Bullet>
          </NoteCard>

          <NoteCard icon={<Globe2 size={15} />} title="Third parties that process data">
            <Bullet>
              <strong>Google Gemini</strong> &mdash; AI text, transcripts, uploaded lecture audio, voice assistant and
              voice chat clips, and some text-to-speech.
            </Bullet>
            <Bullet>
              <strong>Google Translate TTS</strong>, <strong>Microsoft Edge TTS</strong> and{' '}
              <strong>Gemini TTS</strong> &mdash; receive text to generate spoken replies.
            </Bullet>
            <Bullet>
              <strong>Browser Web Speech provider</strong> &mdash; processes microphone speech for captions and
              dictation in Chrome/Edge.
            </Bullet>
            <Bullet>
              <strong>Vercel and Railway</strong> &mdash; hosting, infrastructure and request/server logs.
            </Bullet>
            <Bullet>
              <strong>Gmail SMTP (optional)</strong> &mdash; sends teacher invitation emails when configured. It is
              currently disabled on the live backend, which opens a Gmail compose window instead.
            </Bullet>
            <Bullet>These providers may process data internationally under their own privacy terms.</Bullet>
          </NoteCard>

          <NoteCard icon={<Server size={15} />} title="How we protect data">
            <Bullet>Passwords are hashed with PBKDF2-HMAC-SHA256, a random salt and 120,000 iterations.</Bullet>
            <Bullet>
              Signed login tokens with separate student, teacher and admin sessions. Sessions last 30 days for students
              and 12 hours for teachers and admins.
            </Bullet>
            <Bullet>
              Per-account ownership checks, random upload filenames, an audio-only 20 MB upload limit, HTTPS in
              production, and server-side API keys and secrets.
            </Bullet>
            <Bullet>
              <strong>Honest limits:</strong> no end-to-end or zero-knowledge encryption; admins have privileged
              access; tokens live in browser localStorage; Google Gemini processes AI inputs; disk and backup security
              depends on Railway.
            </Bullet>
          </NoteCard>

          <NoteCard icon={<Trash2 size={15} />} title="Retention, deletion & ads">
            <Bullet>
              Account and study data are kept while your account is active. You can delete lectures, notes, tasks,
              diary entries, chats and slide decks inside the app.
            </Bullet>
            <Bullet>
              Deleting a lecture removes its audio file from disk. Starting a new class replaces the previous classroom
              deck. Contact messages stay until an admin deletes them.
            </Bullet>
            <Bullet>
              Request account deletion through the Contact form. No fixed automatic deletion schedule exists for all
              account data.
            </Bullet>
            <Bullet>
              We do <strong>not</strong> sell your data, show advertising, or use your notes, journals or recordings for
              advertising.
            </Bullet>
            <Bullet>Security and teacher login logs may be retained for troubleshooting and abuse prevention.</Bullet>
          </NoteCard>
        </div>

        <p className="mt-4 flex items-start gap-2 rounded-xl border border-warn-border bg-warn-soft px-3.5 py-3 text-[12px] font-medium leading-5 text-warn">
          <CircleAlert size={15} className="mt-0.5 shrink-0" />
          <span>
            <strong>Voice &amp; AI notice:</strong> voice features and AI tools send content to Google Gemini and,
            depending on your browser, your browser&rsquo;s speech provider. Do not say or upload sensitive personal
            information you do not want processed by those providers.
          </span>
        </p>
      </div>
    </aside>
  )
}
