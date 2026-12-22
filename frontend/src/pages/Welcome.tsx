import {
  ArrowRight,
  BookOpenCheck,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  FileAudio,
  FileText,
  GraduationCap,
  HeartPulse,
  Info,
  Languages as LanguagesIcon,
  Layers,
  Mail,
  MessageSquareText,
  Mic,
  NotebookPen,
  Play,
  Presentation,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Waves,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Ambient } from '../components/Ambient'
import { FloatingChatbot } from '../components/FloatingChatbot'
import { LanguagePair } from '../components/LanguagePair'
import { Logo } from '../components/Logo'
import { ScrollProgress } from '../components/ScrollProgress'
import { SiteNav } from '../components/SiteNav'
import { ThemePicker } from '../components/ThemePicker'
import { useLanguages } from '../context/LanguageContext'
import { useRevealOnScroll } from '../hooks/useReveal'

const NAV_LINKS = [
  { href: '#about', label: 'About' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#languages', label: 'Languages' },
  { href: '#faq', label: 'FAQ' },
]

const ABOUT_LINKS = [
  {
    to: '/contact',
    label: 'Contact Us',
    text: 'Questions, feedback or a privacy request? Send a message straight to the EchoCare admin team inbox.',
    icon: Mail,
    tone: 'bg-ok-soft text-ok',
  },
  {
    to: '/privacy',
    label: 'Privacy Policy',
    text: 'What we collect, how AI processes it, and exactly what the Admin Panel can — and cannot — see.',
    icon: ShieldCheck,
    tone: 'bg-lavender text-primary',
  },
  {
    to: '/terms',
    label: 'Terms & Conditions',
    text: 'The rules for using EchoCare AI, including Live Classroom broadcasts and your own content.',
    icon: FileText,
    tone: 'bg-primary-soft text-primary',
  },
  {
    to: '/teacher/login',
    label: 'Teacher Panel',
    text: 'Enroll classes with Gmail, present slides live in fullscreen projector mode, manage subjects & students and run auto-graded tests.',
    icon: GraduationCap,
    tone: 'bg-ok-soft text-ok',
  },
  {
    to: '/admin/login',
    label: 'Admin Panel',
    text: 'Platform console for students, messages, chats, diary, languages and admin accounts.',
    icon: Presentation,
    tone: 'bg-warn-soft text-warn',
  },
]

const PREVIEW = [
  {
    urdu: 'آج ہم پودوں میں فوٹو سنتھیسس کے عمل کا مطالعہ کریں گے۔',
    english: 'Today we will study the process of photosynthesis in plants.',
    explanation: 'Photosynthesis is how green plants use sunlight to turn water and carbon dioxide into food.',
    slideTitle: 'Photosynthesis',
    slidePoint: 'Plants convert light energy into chemical energy.',
  },
  {
    urdu: 'کلوروفل سبز رنگ کا وہ مادہ ہے جو روشنی جذب کرتا ہے۔',
    english: 'Chlorophyll is the green substance that absorbs sunlight.',
    explanation: 'Chlorophyll gives leaves their green colour and captures light for photosynthesis.',
    slideTitle: 'Chlorophyll',
    slidePoint: 'Absorbs red and blue light; reflects green.',
  },
  {
    urdu: 'اس عمل سے آکسیجن اور گلوکوز پیدا ہوتے ہیں۔',
    english: 'This process produces oxygen and glucose.',
    explanation: 'Glucose feeds the plant, while oxygen is released into the air for us to breathe.',
    slideTitle: 'Products of photosynthesis',
    slidePoint: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂',
  },
]

const STEPS = [
  {
    icon: Mic,
    title: 'Listen',
    text: 'Your teacher speaks into your microphone. EchoCare transcribes the lecture sentence by sentence while the class is happening.',
  },
  {
    icon: LanguagesIcon,
    title: 'Translate',
    text: 'The moment a sentence finishes, it is translated into your chosen language and shown right beside the original.',
  },
  {
    icon: Layers,
    title: 'Understand',
    text: 'A short, simple explanation follows every segment. Open your PDF or PowerPoint slides on the right to follow along.',
  },
  {
    icon: GraduationCap,
    title: 'Practice',
    text: 'EchoCare saves the lecture, writes AI notes and turns it into flashcards, quizzes and revision packs you can keep.',
  },
]

const FEATURES = [
  {
    icon: Mic,
    title: 'Live Classroom',
    text: 'Real-time transcription, translation and explanations as your teacher speaks — pause and resume whenever you need.',
    accent: 'from-[var(--grad-a)] to-[var(--grad-b)]',
  },
  {
    icon: Layers,
    title: 'Slides beside the translation',
    text: 'Open PDF or PowerPoint slides right next to the live translation, with previous/next controls and resizable panels.',
    accent: 'from-[var(--grad-a)] to-[var(--grad-c)]',
  },
  {
    icon: FileAudio,
    title: 'Recorded lectures',
    text: 'Upload an MP3, WAV or M4A recording and EchoCare transcribes, translates and builds notes from it.',
    accent: 'from-[var(--c-primary)] to-[var(--grad-a)]',
  },
  {
    icon: BookOpenCheck,
    title: 'AI Notes Helper',
    text: 'Short, detailed, bullet, definition or exam-question notes from any transcript — editable and ready to export.',
    accent: 'from-[var(--grad-b)] to-[var(--grad-c)]',
  },
  {
    icon: MessageSquareText,
    title: 'Echo AI on every page',
    text: 'A floating study assistant in the corner of your screen that sees the slide or page you are on and explains it simply.',
    accent: 'from-[var(--grad-b)] to-[var(--grad-c)]',
  },
  {
    icon: GraduationCap,
    title: 'Study tools that work',
    text: 'MCQ quizzes, flip flashcards, summaries, vocabulary and revision packs generated from your real lectures.',
    accent: 'from-[var(--grad-c)] to-[var(--grad-b)]',
  },
  {
    icon: LanguagesIcon,
    title: 'A growing language list',
    text: 'Urdu, Hindi, Arabic, Persian, Pashto, Saraiki, Sindhi, Balochi, English and more — admins can add or remove languages any time.',
    accent: 'from-[var(--grad-a)] to-[var(--grad-c)]',
  },
  {
    icon: CalendarCheck,
    title: 'Study planner',
    text: 'Organise subjects and tasks with due dates, tick them off and see exactly what is due today.',
    accent: 'from-[#0d9488] to-[#7c3aed]',
  },
  {
    icon: NotebookPen,
    title: 'Study diary that listens',
    text: 'EchoCare spots quizzes, assignments, projects, presentations and deadlines in your lectures, dates them and reminds you 2 days before, 1 day before and on the day.',
    accent: 'from-[var(--grad-c)] to-[var(--grad-b)]',
  },
  {
    icon: HeartPulse,
    title: 'Student tracker',
    text: 'Log how you feel each study day, spot mood patterns and keep a private journal — all in one calm tracker.',
    accent: 'from-[#f59e0b] to-[#db2777]',
  },
  {
    icon: Search,
    title: 'Smart search & bookmarks',
    text: 'Search across lecture transcripts, notes and titles, and bookmark the moments worth revisiting.',
    accent: 'from-[#4f46e5] to-[#2563eb]',
  },
  {
    icon: ShieldCheck,
    title: 'Your own private library',
    text: 'Every account keeps its own lectures, audio, notes, chats and planner — protected by your login.',
    accent: 'from-[#059669] to-[#0d9488]',
  },
]

function CountUp({ value, suffix = '', duration = 1300 }: { value: number; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    let raf = 0
    let started = false
    const run = () => {
      if (started) return
      started = true
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      if (reduce || value <= 0) {
        setDisplay(value)
        return
      }
      const start = performance.now()
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration)
        const eased = 1 - Math.pow(1 - progress, 3)
        setDisplay(Math.round(eased * value))
        if (progress < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }
    if (!('IntersectionObserver' in window)) {
      run()
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          run()
          observer.disconnect()
        }
      },
      { threshold: 0.4 },
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [value, duration])

  return (
    <span ref={ref}>
      {display}
      {suffix}
    </span>
  )
}

function LivePreview() {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % PREVIEW.length), 4600)
    return () => window.clearInterval(timer)
  }, [])

  const segment = PREVIEW[index]

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/12 bg-white/[0.055] p-3 shadow-[0_30px_80px_-30px_rgba(10,5,22,0.9)] backdrop-blur-xl sm:p-4">
      <span className="scan-line" aria-hidden="true" />
      <div className="flex items-center justify-between gap-2 px-1 pb-3">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#fb7185]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#34d399]/80" />
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold text-[#e9d5ff]">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-mint" /> Live Classroom preview
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-2xl border border-white/10 bg-[#120a24]/80 p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#c4b5fd]/60">
            <span>Teacher · Urdu</span>
            <span className="inline-flex items-center gap-1.5 text-[#c4b5fd]/80">
              <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                {[7, 12, 9, 5].map((height, bar) => (
                  <span
                    key={bar}
                    className="soundbar"
                    style={{ height, width: 2, animationDelay: `${bar * 0.14}s` }}
                  />
                ))}
              </span>
              listening
            </span>
          </div>
          <div key={`ur-${index}`} className="animate-fade-up mt-2">
            <p className="urdu text-right text-[15px] leading-[2.15] text-white" dir="rtl" lang="ur">
              {segment.urdu}
            </p>
          </div>
          <div className="my-3.5 h-px bg-white/10" />
          <div key={`en-${index}`} className="animate-fade-up" style={{ animationDelay: '120ms' }}>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#c4b5fd]/60">English translation</p>
            <p className="mt-1 text-sm font-semibold leading-6 text-white">{segment.english}</p>
            <p className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-5 text-[#cbbcf0]/80">
              <Sparkles size={12} className="mt-1 shrink-0 text-[#e879f9]" /> {segment.explanation}
            </p>
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-white/10 bg-gradient-to-br from-[#241247] to-[#140a2b] p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#c4b5fd]/60">
            <span>Lecture slides</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[#e9d5ff]">
              {index + 2} / 12
            </span>
          </div>
          <div key={`slide-${index}`} className="animate-fade-up mt-3 flex-1 rounded-xl border border-white/10 bg-white/[0.05] p-3.5">
            <div className="bg-brand flex h-7 w-7 items-center justify-center rounded-lg text-white">
              <Layers size={14} />
            </div>
            <p className="mt-2.5 text-[13px] font-bold leading-5 text-white">{segment.slideTitle}</p>
            <p className="mt-1 text-[11px] leading-5 text-[#cbbcf0]/75">{segment.slidePoint}</p>
          </div>
          <div className="mt-3 flex gap-1">
            {PREVIEW.map((_, dot) => (
              <span
                key={dot}
                className={`h-1 flex-1 rounded-full transition-all duration-500 ${
                  dot === index ? 'bg-gradient-to-r from-[var(--hero-grad-a)] to-[var(--hero-grad-b)]' : 'bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function revealDelay(index: number, step = 70): CSSProperties {
  return { '--reveal-delay': `${index * step}ms` } as CSSProperties
}

export default function Welcome() {
  useRevealOnScroll('.landing-root', 'welcome')
  const { languages, speechLanguages } = useLanguages()
  const totalLanguages = languages.length
  const speechCount = speechLanguages.length

  const faqs = [
    {
      q: 'Do I need to install anything?',
      a: 'No. EchoCare AI runs entirely in your web browser. Create a free account, open the Live Classroom and press start — your phone, tablet or laptop microphone is all you need for a live lecture.',
    },
    {
      q: 'How does live translation work?',
      a: 'While your teacher speaks, your browser converts the speech into text sentence by sentence. EchoCare then translates each finished sentence into your chosen language and adds a short, simple explanation — so you can follow the class in real time.',
    },
    {
      q: 'Which languages can I use?',
      a: `${totalLanguages} languages are available today, including Urdu, English, Hindi, Arabic, Persian, Pashto, Saraiki, Sindhi, Balochi, Turkish, Spanish and more. ${speechCount} of them support live speech recognition, and administrators can add or remove languages from the Admin Console.`,
    },
    {
      q: 'Can I follow along with my own slides?',
      a: 'Yes. Open PDF or PowerPoint slides right inside the Live Classroom. They appear on the right side of the translation in a resizable panel, with previous/next buttons and a slide counter — changing slides never interrupts the live translation.',
    },
    {
      q: 'Is my data private?',
      a: 'Every account has its own private library of lectures, audio, transcripts, notes, chats and planner entries. API keys stay on the server and are never exposed to the browser.',
    },
  ]

  return (
    <div className="landing-root relative min-h-screen overflow-x-hidden bg-app text-ink">
      <Ambient />
      <ScrollProgress />

      {/* Top navigation */}
      <header className="header-live sticky top-0 z-40 border-b border-soft/70 bg-app/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="EchoCare AI home">
            <Logo size={34} />
            <span className="hidden sm:block">
              <span className="block text-sm font-extrabold leading-tight tracking-tight">EchoCare AI</span>
              <span className="hidden text-[9px] font-semibold uppercase tracking-[0.18em] text-muted 2xl:block">
                Understand Every Lecture
              </span>
            </span>
          </Link>
          <SiteNav className="ml-1 sm:ml-2" />
          <div className="ml-auto flex items-center gap-2">
            <ThemePicker />
            <Link to="/login" className="btn-ghost hidden px-3.5 py-2 text-xs sm:inline-flex">
              Sign in
            </Link>
            <Link to="/login?mode=register" className="btn-primary px-3.5 py-2 text-xs">
              Get started <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            className="orb -left-24 top-10 h-80 w-80 opacity-45"
            style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }}
            aria-hidden="true"
          />
          <div
            className="orb -right-28 top-40 h-96 w-96 opacity-40"
            style={{ background: 'radial-gradient(circle, var(--grad-c) 0%, transparent 70%)', animationDelay: '-5s' }}
            aria-hidden="true"
          />
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.02fr_0.98fr] lg:pb-24 lg:pt-20">
            <div>
              <p className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-soft bg-surface px-3.5 py-1.5 text-[11px] font-semibold text-primary-dark shadow-sm backdrop-blur">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-mint" />
                AI learning platform · Version 2.0
              </p>
              <h1
                className="animate-fade-up mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[54px]"
                style={{ animationDelay: '80ms' }}
              >
                Understand every lecture, in the language{' '}
                <span className="text-gradient-light">you learn best.</span>
              </h1>
              <p
                className="animate-fade-up mt-5 max-w-xl text-[15px] leading-7 text-muted sm:text-base"
                style={{ animationDelay: '160ms' }}
              >
                Your teacher speaks Urdu or another language — EchoCare listens in real time, translates each sentence,
                explains it simply, shows your slides beside the translation, and turns every class into notes,
                flashcards and quizzes.
              </p>

              <div
                className="animate-fade-up mt-8 flex flex-wrap items-center gap-3"
                style={{ animationDelay: '240ms' }}
              >
                <Link to="/login?mode=register" className="btn-primary px-5 py-3 text-sm">
                  Get started free <ArrowRight size={16} />
                </Link>
                <a href="#how-it-works" className="btn-ghost px-5 py-3 text-sm">
                  <Play size={15} /> See how it works
                </a>
              </div>

              <div
                className="animate-fade-up mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted"
                style={{ animationDelay: '320ms' }}
              >
                {['Works right in your browser', 'No install needed', 'Your own private library'].map((point) => (
                  <span key={point} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="text-ok" /> {point}
                  </span>
                ))}
              </div>
            </div>

            <div className="animate-fade-up relative" style={{ animationDelay: '180ms' }}>
              <div
                className="animate-glow hero-glow absolute -inset-6 -z-10 rounded-[2.5rem] blur-2xl"
                aria-hidden="true"
              />
              <div className="hero-panel hero-accent mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-semibold shadow-lg">
                <Sparkles size={12} className="animate-sparkle" /> A real preview of the Live Classroom
              </div>
              <div className="hero-panel animated-border shadow-brand-lg rounded-[1.75rem] p-2">
                <LivePreview />
              </div>
              <div className="animate-float-soft pointer-events-none absolute -left-10 top-28 z-10 hidden items-center gap-2 rounded-2xl border border-soft bg-surface-solid/95 px-3 py-2 text-[11px] font-bold text-ink shadow-lg backdrop-blur xl:flex">
                <span className="bg-brand flex h-6 w-6 items-center justify-center rounded-lg text-white">
                  <Mic size={12} />
                </span>
                Live translated
              </div>
              <div
                className="animate-float-soft pointer-events-none absolute -bottom-5 -right-5 z-10 hidden items-center gap-2 rounded-2xl border border-soft bg-surface-solid/95 px-3 py-2 text-[11px] font-bold text-ink shadow-lg backdrop-blur sm:flex"
                style={{ animationDelay: '-2.6s' }}
              >
                <span className="bg-brand flex h-6 w-6 items-center justify-center rounded-lg text-white">
                  <BookOpenCheck size={12} />
                </span>
                Notes &amp; slides ready
              </div>
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-4 left-1/2 hidden -translate-x-1/2 sm:block">
            <a
              href="#how-it-works"
              aria-label="Scroll to how it works"
              className="animate-bob pointer-events-auto inline-flex h-9 w-9 items-center justify-center rounded-full border border-soft bg-surface-solid/80 text-primary shadow-md backdrop-blur transition hover:border-lilac hover:text-primary-dark"
            >
              <ChevronDown size={17} />
            </a>
          </div>
        </section>

        {/* Stats */}
        <section className="relative mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-20">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[
              { value: totalLanguages || 25, suffix: '', label: 'Languages supported', hint: 'Urdu, Pashto, Arabic, English & more' },
              { value: speechCount || 20, suffix: '', label: 'Live speech languages', hint: 'Ready for real-time classrooms' },
              { value: 10, suffix: '+', label: 'Integrated tools', hint: 'Notes, flashcards, planner & wellbeing' },
              { value: 100, suffix: '%', label: 'Your own library', hint: 'Private lectures, notes and chats' },
            ].map((stat, index) => (
              <div
                key={stat.label}
                data-reveal
                style={revealDelay(index, 80)}
                className="card card-hover relative overflow-hidden p-5"
              >
                <div
                  className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-brand opacity-[0.14] blur-2xl"
                  aria-hidden="true"
                />
                <p className="relative text-3xl font-extrabold tracking-tight text-ink">
                  <CountUp value={stat.value} suffix={stat.suffix} />
                </p>
                <p className="relative mt-1 text-xs font-bold text-ink">{stat.label}</p>
                <p className="relative mt-0.5 text-[11px] leading-5 text-muted">{stat.hint}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6 lg:pb-24">
          <div className="max-w-2xl" data-reveal>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-soft bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-dark">
              <Waves size={12} className="animate-sparkle" /> How it works
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              From spoken lecture to study material in <span className="text-gradient-light">four steps.</span>
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted">
              EchoCare runs continuously during your class, so you can stop decoding and start learning.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <div
                key={step.title}
                data-reveal="zoom"
                style={revealDelay(index, 90)}
                className="card card-hover group relative overflow-hidden p-5"
              >
                <div className="flex items-center justify-between">
                  <div className="bg-brand shadow-brand flex h-11 w-11 items-center justify-center rounded-2xl text-white transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-3">
                    <step.icon size={19} />
                  </div>
                  <span className="text-3xl font-extrabold text-soft transition-colors duration-300 group-hover:text-lilac">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-bold text-ink">{step.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-6 text-muted">{step.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* About */}
        <section id="about" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6 lg:pb-24">
          <div
            className="orb -left-24 top-10 h-72 w-72 opacity-30"
            style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }}
            aria-hidden="true"
          />
          <div className="relative grid gap-8 lg:grid-cols-[1.02fr_0.98fr] lg:items-center">
            <div data-reveal>
              <p className="inline-flex items-center gap-1.5 rounded-full border border-soft bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-dark">
                <Info size={12} className="animate-sparkle" /> About EchoCare AI
              </p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                Built so the language of the lecture never <span className="text-gradient-light">holds a student back.</span>
              </h2>
              <p className="mt-3 text-sm leading-7 text-muted">
                Millions of students sit in classrooms where the lecture is delivered in a language they cannot fully follow.
                EchoCare AI listens while the teacher speaks, translates each sentence into the language you learn best,
                explains it simply and keeps your slides right beside it — so you can focus on understanding instead of decoding.
              </p>
              <p className="mt-3 text-sm leading-7 text-muted">
                Teachers and administrators run live classes from the <strong className="font-semibold text-ink">Admin Panel</strong>:
                open a PDF or PowerPoint from your desktop, press start, and every student&apos;s Live Classroom activates,
                downloads the deck and follows your slides automatically. Clear policies, a private library for every account
                and a direct line to the admin team keep the whole platform transparent.
              </p>
              <ul className="mt-5 space-y-2.5">
                {[
                  `${totalLanguages} languages for translation and explanations — ${speechCount} with live speech recognition.`,
                  'Teacher-hosted Live Classes with automatic slide sync on every student screen.',
                  'A private library per account: lectures, transcripts, notes, slides, diary and chats.',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2 text-[13px] leading-6 text-muted">
                    <CheckCircle2 size={15} className="mt-1 shrink-0 text-ok" /> {point}
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link to="/about" className="btn-primary px-4 py-2.5 text-xs">
                  Read the full About page <ArrowRight size={14} />
                </Link>
                <Link to="/contact" className="btn-ghost px-4 py-2.5 text-xs">
                  <Mail size={14} /> Contact Us
                </Link>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2" data-reveal="zoom">
              {ABOUT_LINKS.map((item, index) => (
                <Link
                  key={item.label}
                  to={item.to}
                  data-reveal
                  style={revealDelay(index, 70)}
                  className="card card-hover group relative block overflow-hidden p-5"
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.tone} transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110`}
                  >
                    <item.icon size={18} />
                  </div>
                  <h3 className="mt-3.5 flex items-center gap-1.5 text-[14px] font-bold text-ink">
                    {item.label}
                    <ArrowRight
                      size={13}
                      className="text-primary opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
                    />
                  </h3>
                  <p className="mt-1.5 text-[12px] leading-5 text-muted">{item.text}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6 lg:pb-24">
          <div className="max-w-2xl" data-reveal>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-soft bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-dark">
              <Sparkles size={12} className="animate-sparkle" /> Everything in one place
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              One workspace for lectures, notes and <span className="text-gradient-light">wellbeing.</span>
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted">
              Built around real transcripts and powered by Gemini — every tool uses the lectures you actually attend.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, index) => (
              <article
                key={feature.title}
                data-reveal
                style={revealDelay(index % 3, 80)}
                className="card card-hover group relative overflow-hidden p-5"
              >
                <div
                  className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-primary opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-20"
                  aria-hidden="true"
                />
                <div
                  className={`relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${feature.accent} text-white shadow-[0_8px_18px_-8px_rgba(124,58,237,0.85)] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110`}
                >
                  <feature.icon size={18} />
                </div>
                <h3 className="relative mt-3.5 text-[14px] font-bold text-ink">{feature.title}</h3>
                <p className="relative mt-1.5 text-[12.5px] leading-6 text-muted">{feature.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Languages */}
        <section id="languages" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6 lg:pb-24">
          <div
            data-reveal
            className="hero-panel shadow-brand-lg relative overflow-hidden rounded-3xl px-5 py-9 text-white sm:px-9 sm:py-11"
          >
            <div
              className="orb -right-20 -top-20 h-80 w-80 opacity-50"
              style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }}
              aria-hidden="true"
            />
            <div
              className="orb -bottom-28 -left-16 h-72 w-72 opacity-45"
              style={{ background: 'radial-gradient(circle, var(--grad-c) 0%, transparent 70%)', animationDelay: '-5s' }}
              aria-hidden="true"
            />
            <div className="animate-spin-slow pointer-events-none absolute -right-32 -top-36 h-96 w-96 rounded-full border border-dashed border-white/15" aria-hidden="true" />
            <div className="relative mx-auto max-w-2xl text-center">
              <p className="hero-accent inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[11px] font-semibold backdrop-blur">
                <LanguagesIcon size={13} className="animate-sparkle" /> {totalLanguages} languages and growing
              </p>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Learn in the language <span className="text-shine">that feels like home.</span>
              </h2>
              <p className="hero-accent mt-3 text-sm leading-7 opacity-80">
                {speechCount} languages work with live speech recognition, and every language works for translation and
                explanations. Administrators can add new languages or retire old ones from the Admin Console at any time.
              </p>
            </div>
            <div className="marquee relative mt-8" style={{ ['--marquee-duration' as string]: '34s' } as CSSProperties}>
              <div className="marquee-track">
                {[0, 1].map((copy) => (
                  <div
                    key={copy}
                    className={`flex shrink-0 items-center gap-3 pr-3 ${copy === 1 ? 'marquee-dup' : ''}`}
                    aria-hidden={copy === 1 ? 'true' : undefined}
                  >
                    {languages.map((language) => (
                      <span
                        key={`${copy}-${language.code}`}
                        className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/12 bg-white/[0.07] px-3.5 py-2 text-[12px] font-semibold text-white backdrop-blur transition hover:border-white/40 hover:bg-white/[0.13]"
                      >
                        <span>{language.name}</span>
                        {language.native && language.native !== language.name && (
                          <span className="hero-accent text-[11px] font-medium opacity-70">{language.native}</span>
                        )}
                        {language.speech && <Mic size={11} className="text-[color:var(--hero-grad-b)]" aria-label="speech ready" />}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to="/login?mode=register" className="btn bg-white px-5 py-2.5 text-sm text-[color:var(--hero-from)] hover:bg-white/90">
                Pick your languages <ArrowRight size={15} />
              </Link>
              <span className="hero-accent inline-flex items-center gap-1.5 text-[11px] opacity-70">
                <Upload size={12} /> Defaults to <LanguagePair source="Urdu" target="English" />, change anytime
              </span>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="relative mx-auto max-w-3xl scroll-mt-24 px-4 pb-16 sm:px-6 lg:pb-24">
          <div className="text-center" data-reveal>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-soft bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-dark">
              <MessageSquareText size={12} className="animate-sparkle" /> Frequently asked questions
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Everything you might be <span className="text-gradient-light">wondering.</span>
            </h2>
          </div>
          <div className="mt-7 space-y-3">
            {faqs.map((faq, index) => (
              <details
                key={faq.q}
                data-reveal
                style={revealDelay(index, 60)}
                className="faq-item card group overflow-hidden"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-ink transition hover:bg-lavender/60">
                  {faq.q}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-lavender text-primary transition-colors group-open:bg-primary group-open:text-white">
                    <ChevronDown size={15} className="faq-chevron transition-transform duration-300" />
                  </span>
                </summary>
                <div className="faq-answer px-5 pb-4 text-[13px] leading-6 text-muted">{faq.a}</div>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="relative mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:pb-24">
          <div
            data-reveal="zoom"
            className="hero-panel shadow-brand-lg relative overflow-hidden rounded-3xl px-6 py-12 text-center text-white sm:px-10"
          >
            <div
              className="orb -left-16 -top-20 h-72 w-72 opacity-50"
              style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }}
              aria-hidden="true"
            />
            <div
              className="orb -bottom-24 -right-16 h-72 w-72 opacity-50"
              style={{ background: 'radial-gradient(circle, var(--grad-c) 0%, transparent 70%)', animationDelay: '-6s' }}
              aria-hidden="true"
            />
            <div
              className="animate-spin-slow pointer-events-none absolute -bottom-40 -left-32 h-96 w-96 rounded-full border border-dashed border-white/15"
              style={{ animationDirection: 'reverse' }}
              aria-hidden="true"
            />
            <div className="relative mx-auto flex max-w-2xl flex-col items-center">
              <div className="animate-float">
                <Logo size={52} />
              </div>
              <h2 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Ready to <span className="text-shine">understand every lecture?</span>
              </h2>
              <p className="hero-accent mt-3 text-sm leading-7 opacity-80">
                Create your free account, set your languages, and bring your next class into EchoCare AI.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link to="/login?mode=register" className="btn bg-white px-6 py-3 text-sm text-[color:var(--hero-from)] hover:bg-white/90">
                  Create free account <ArrowRight size={16} />
                </Link>
                <Link to="/login" className="btn border border-white/20 bg-white/5 px-6 py-3 text-sm text-white hover:bg-white/10">
                  Sign in
                </Link>
              </div>
              <p className="hero-accent mt-5 text-[11px] opacity-60">
                Already have an account? Jump straight in from the sign-in page.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-soft bg-surface/50 backdrop-blur-xl">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <Logo size={34} />
              <div>
                <p className="text-sm font-extrabold leading-tight tracking-tight">EchoCare AI</p>
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-muted">Understand Every Lecture</p>
              </div>
            </div>
            <p className="mt-3 max-w-sm text-xs leading-6 text-muted">
              A study companion for students who learn in a second language — live translation, AI notes, slides,
              flashcards, planning and wellbeing in one place.
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Explore</p>
            <ul className="mt-3 space-y-2 text-[13px] font-medium">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-muted transition hover:text-primary">
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <Link to="/about" className="text-muted transition hover:text-primary">
                  About EchoCare
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Account</p>
            <ul className="mt-3 space-y-2 text-[13px] font-medium">
              <li>
                <Link to="/login" className="text-muted transition hover:text-primary">
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/login?mode=register" className="text-muted transition hover:text-primary">
                  Create free account
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Legal &amp; help</p>
            <ul className="mt-3 space-y-2 text-[13px] font-medium">
              <li>
                <Link to="/contact" className="text-muted transition hover:text-primary">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="text-muted transition hover:text-primary">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="text-muted transition hover:text-primary">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link to="/admin/login" className="text-muted transition hover:text-primary">
                  Admin Panel
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-soft/70">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-[11px] text-muted sm:flex-row sm:px-6">
            <span>© {new Date().getFullYear()} EchoCare AI. Built for students who learn in a second language.</span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles size={12} className="text-primary" /> Powered by Gemini
            </span>
          </div>
        </div>
      </footer>

      <FloatingChatbot />
    </div>
  )
}
