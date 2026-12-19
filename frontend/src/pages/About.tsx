import {
  BookOpenCheck,
  Bookmark,
  BrainCircuit,
  CircuitBoard,
  Database,
  FileAudio,
  Languages as LanguagesIcon,
  ListChecks,
  MessageSquareText,
  Mic,
  NotebookPen,
  ShieldCheck,
  Sparkles,
  Waves,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'

const STEPS = [
  {
    icon: Mic,
    title: 'Listen',
    text: 'Your teacher speaks Urdu into your microphone. EchoCare transcribes the lecture live, sentence by sentence, using the browser’s streaming speech engine.',
  },
  {
    icon: LanguagesIcon,
    title: 'Translate',
    text: 'The moment a sentence is finished, Gemini translates it into your chosen language — the English text appears right beside the Urdu.',
  },
  {
    icon: NotebookPen,
    title: 'Understand',
    text: 'A short, simple AI explanation follows each segment. When the lecture ends, EchoCare saves the transcript and prepares structured study notes.',
  },
]

const FEATURES = [
  {
    icon: Waves,
    title: 'True real-time classroom',
    text: 'Speech is processed while the lecturer is still talking — partial words appear immediately, finalized sentences get translated. Pause and resume any time.',
  },
  {
    icon: FileAudio,
    title: 'Recorded lecture uploads',
    text: 'Upload an MP3, WAV, M4A and more. EchoCare transcribes, translates and builds notes, and you can replay or download the audio any time.',
  },
  {
    icon: Sparkles,
    title: 'Plain-language explanations',
    text: 'Not just a translation: each segment gets a beginner-friendly explanation so concepts actually click.',
  },
  {
    icon: NotebookPen,
    title: 'AI Notes Helper',
    text: 'Generate short, detailed, bullet, definition, key-concept or exam-question notes from any transcript — then edit and export them as PDF.',
  },
  {
    icon: MessageSquareText,
    title: 'Echo AI Assistant',
    text: 'Ask any educational question, translate Urdu ↔ English, or ask questions grounded in one of your saved lectures with clear source separation.',
  },
  {
    icon: ListChecks,
    title: 'Study tools that work',
    text: 'MCQ quizzes, flip flashcards, lecture summariser, vocabulary builder and a revision assistant — all generated from your real transcripts.',
  },
  {
    icon: BrainCircuit,
    title: 'Study planner & smart search',
    text: 'Organize subjects and tasks with deadlines, search titles, transcripts and notes, and bookmark important lecture moments.',
  },
  {
    icon: Database,
    title: 'Your private library',
    text: 'Every account has its own lectures, audio, transcripts, notes, conversations and planner stored in the EchoCare database.',
  },
  {
    icon: ShieldCheck,
    title: 'Transparent about limits',
    text: 'Speech recognition quality depends on your browser and microphone. EchoCare shows its connection status honestly at all times.',
  },
]

export default function About() {
  return (
    <div>
      <PageHeader
        title="About Us"
        subtitle="Why EchoCare AI exists, and how it helps students keep up with every lecture."
      />

      <section className="card relative overflow-hidden border-white/10 bg-gradient-to-br from-[#2c1754] via-[#1d1036] to-[#140a26] px-6 py-10 text-white sm:px-10">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, #8b5cf6 0%, transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute -bottom-28 -left-16 h-72 w-72 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #c026d3 0%, transparent 70%)' }}
        />
        <div className="relative max-w-3xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-lilac/80">
            <Mic size={12} /> EchoCare AI · Version 2.0
          </p>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Understand Every Lecture.
          </h2>
          <p className="mt-4 max-w-2xl text-[15px] leading-7 text-lilac/75">
            Millions of students sit in classrooms where the lecture is delivered in a language they cannot fully
            follow. By the time they translate a sentence in their head, the teacher has moved on. EchoCare AI was
            built to close that gap: it listens live, translates instantly, and explains simply — so the student
            can finally focus on learning instead of decoding.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/live" className="btn bg-white text-primary-dark hover:bg-lilac/30">
              <Mic size={15} /> Try the Live Classroom
            </Link>
            <Link to="/notes" className="btn border border-white/20 bg-white/5 text-white hover:bg-white/10">
              <BookOpenCheck size={15} /> See AI notes
            </Link>
          </div>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-bold text-ink">How it works</h2>
        <p className="mt-1 text-sm text-muted">Three steps, running continuously during a live lecture.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <div key={step.title} className="card card-hover p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-[#a855f7] text-white shadow-md">
                  <step.icon size={18} />
                </div>
                <span className="text-2xl font-extrabold text-soft">0{index + 1}</span>
              </div>
              <h3 className="mt-3 text-sm font-bold text-ink">{step.title}</h3>
              <p className="mt-1.5 text-[12.5px] leading-6 text-muted">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-ink">What EchoCare 2.0 does for you</h2>
            <p className="mt-1 text-sm text-muted">Everything is powered by your real transcripts and Gemini — no simulated responses.</p>
          </div>
          <Link to="/" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
            <Bookmark size={13} /> Open the dashboard
          </Link>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="card card-hover p-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lavender text-primary">
                <feature.icon size={16} />
              </div>
              <h3 className="mt-3 text-[13px] font-bold text-ink">{feature.title}</h3>
              <p className="mt-1 text-[12px] leading-5 text-muted">{feature.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card mt-6 p-6">
        <div className="flex items-center gap-2">
          <CircuitBoard size={16} className="text-primary" />
          <h2 className="text-sm font-bold text-ink">Built with</h2>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            'React + TypeScript',
            'Vite',
            'Tailwind CSS',
            'FastAPI',
            'WebSockets',
            'SQLite',
            'Google Gemini',
            'Web Speech API',
            'Lucide Icons',
          ].map((tech) => (
            <span
              key={tech}
              className="rounded-full border border-soft bg-lavender px-3 py-1 text-[11px] font-semibold text-primary-dark"
            >
              {tech}
            </span>
          ))}
        </div>
        <p className="mt-4 text-xs leading-6 text-muted">
          EchoCare AI runs on your own backend and database: live classroom transcripts are text-only, while uploaded
          recordings are stored privately in your account and served only to you. API keys stay on the server in{' '}
          <code className="rounded bg-surface2 px-1 py-0.5">backend/.env</code> and are never exposed to the browser.
        </p>
      </section>
    </div>
  )
}
