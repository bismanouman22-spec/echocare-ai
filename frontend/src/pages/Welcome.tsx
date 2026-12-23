import {
  ArrowRight,
  AudioLines,
  Check,
  CheckCircle2,
  ChevronDown,
  Heart,
  Info,
  Languages,
  LanguagesIcon,
  Layers,
  Mail,
  MessageSquareText,
  Mic,
  NotebookText,
  Play,
  Sparkles,
  Upload,
  UserRound,
  Waves,
  Zap,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Ambient } from '../components/Ambient'
import { FloatingChatbot } from '../components/FloatingChatbot'
import { LanguagePair } from '../components/LanguagePair'
import { Logo } from '../components/Logo'
import { PictoIcon } from '../components/PictoIcon'
import { ScrollProgress } from '../components/ScrollProgress'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { useAuth } from '../context/AuthContext'
import { useLanguages } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import { useRevealOnScroll } from '../hooks/useReveal'

const ABOUT_LINKS = [
  {
    to: '/contact',
    label: 'Contact Us',
    text: 'Questions, feedback or a privacy request? Send a message straight to the EchoCare admin team inbox.',
    picto: 'contact' as const,
  },
  {
    to: '/privacy',
    label: 'Privacy Policy',
    text: 'What we collect, how AI processes it, and exactly what the Admin Panel can — and cannot — see.',
    picto: 'privacy' as const,
  },
  {
    to: '/terms',
    label: 'Terms & Conditions',
    text: 'The rules for using EchoCare AI, including Live Classroom broadcasts and your own content.',
    picto: 'terms' as const,
  },
  {
    to: '/teacher/login',
    label: 'Teacher Panel',
    text: 'Enroll classes with Gmail, present slides live in fullscreen projector mode, manage subjects & students and run auto-graded tests.',
    picto: 'teacherPanel' as const,
  },
  {
    to: '/admin/login',
    label: 'Admin Panel',
    text: 'Platform console for students, messages, chats, diary, languages and admin accounts.',
    picto: 'adminOverview' as const,
  },
]

const HERO_FEATURES = [
  { Icon: Zap, label: 'Live Transcription' },
  { Icon: Languages, label: 'Real-Time Translation' },
  { Icon: NotebookText, label: 'Smart Notes' },
  { Icon: Sparkles, label: 'AI Assistant' },
]

const STEPS = [
  {
    picto: 'mic' as const,
    title: 'Listen',
    text: 'Your teacher speaks into your microphone. EchoCare transcribes the lecture sentence by sentence while the class is happening.',
  },
  {
    picto: 'translate' as const,
    title: 'Translate',
    text: 'The moment a sentence finishes, it is translated into your chosen language and shown right beside the original.',
  },
  {
    picto: 'layers' as const,
    title: 'Understand',
    text: 'A short, simple explanation follows every segment. Open your PDF or PowerPoint slides on the right to follow along.',
  },
  {
    picto: 'tools' as const,
    title: 'Practice',
    text: 'EchoCare saves the lecture, writes AI notes and turns it into flashcards, quizzes and revision packs you can keep.',
  },
]

const FEATURES = [
  {
    picto: 'live' as const,
    title: 'Live Classroom',
    text: 'Real-time transcription, translation and explanations as your teacher speaks — pause and resume whenever you need.',
  },
  {
    picto: 'layers' as const,
    title: 'Slides beside the translation',
    text: 'Open PDF or PowerPoint slides right next to the live translation, with previous/next controls and resizable panels.',
  },
  {
    picto: 'audio' as const,
    title: 'Recorded lectures',
    text: 'Upload an MP3, WAV or M4A recording and EchoCare transcribes, translates and builds notes from it.',
  },
  {
    picto: 'notes' as const,
    title: 'AI Notes Helper',
    text: 'Short, detailed, bullet, definition or exam-question notes from any transcript — editable and ready to export.',
  },
  {
    picto: 'assistant' as const,
    title: 'Echo AI on every page',
    text: 'A floating study assistant in the corner of your screen that sees the slide or page you are on and explains it simply.',
  },
  {
    picto: 'tools' as const,
    title: 'Study tools that work',
    text: 'MCQ quizzes, flip flashcards, summaries, vocabulary and revision packs generated from your real lectures.',
  },
  {
    picto: 'languages' as const,
    title: 'A growing language list',
    text: 'Urdu, Hindi, Arabic, Persian, Pashto, Saraiki, Sindhi, Balochi, English and more — admins can add or remove languages any time.',
  },
  {
    picto: 'planner' as const,
    title: 'Study planner',
    text: 'Organise subjects and tasks with due dates, tick them off and see exactly what is due today.',
  },
  {
    picto: 'diary' as const,
    title: 'Study diary that listens',
    text: 'EchoCare spots quizzes, assignments, projects, presentations and deadlines in your lectures, dates them and reminds you 2 days before, 1 day before and on the day.',
  },
  {
    picto: 'tracker' as const,
    title: 'Student tracker',
    text: 'Log how you feel each study day, spot mood patterns and keep a private journal — all in one calm tracker.',
  },
  {
    picto: 'search' as const,
    title: 'Smart search & bookmarks',
    text: 'Search across lecture transcripts, notes and titles, and bookmark the moments worth revisiting.',
  },
  {
    picto: 'privacy' as const,
    title: 'Your own private library',
    text: 'Every account keeps its own lectures, audio, notes, chats and planner — protected by your login.',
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

const WAVE_BARS = [0.7, 1.4, 1, 1.7, 1.2, 1.9, 0.9, 1.5, 0.8]

function HeroArt({ theme }: { theme: string }) {
  return (
    <div className="home-hero-visual" aria-hidden="true">
      <div className="home-hero-stage">
        <img
          src={`/images/hero-art-${theme}.webp`}
          alt=""
          width={1400}
          height={734}
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
      </div>

      <div className="home-art-card home-art-translate animate-float-soft">
        <div className="home-art-head">
          <span className="home-art-icon">
            <Languages size={13} />
          </span>
          <span className="home-art-title">
            Urdu <span className="home-art-arrow">→</span> English
          </span>
          <span className="home-art-live" />
        </div>
        <div className="home-art-translate-body">
          <span className="home-art-wave">
            {WAVE_BARS.map((height, bar) => (
              <i key={bar} style={{ height: `${height}em`, animationDelay: `${bar * 0.11}s` }} />
            ))}
          </span>
          <p>Lecture ka main point yahaan hai...</p>
        </div>
        <span className="home-art-pill">
          <Check size={10} strokeWidth={3.2} /> Translated
        </span>
      </div>

      <div className="home-art-card home-art-notes animate-float-soft" style={{ animationDelay: '-2.6s' }}>
        <div className="home-art-head">
          <span className="home-art-icon">
            <Sparkles size={13} />
          </span>
          <span className="home-art-title">AI Notes Helper</span>
        </div>
        <ul>
          {['Key Points', 'Summary', 'Study Guide'].map((item) => (
            <li key={item}>
              <span className="home-art-check">
                <Check size={9} strokeWidth={3.4} />
              </span>
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="home-art-card home-art-stats">
        {[
          { Icon: AudioLines, value: '3.0k', label: 'Words Heard' },
          { Icon: NotebookText, value: '141', label: 'Sentences' },
          { Icon: Layers, value: '0', label: 'Subjects' },
        ].map((stat) => (
          <div key={stat.label} className="home-art-stat">
            <span className="home-art-stat-icon">
              <stat.Icon size={13} />
            </span>
            <span className="min-w-0">
              <strong>{stat.value}</strong>
              <small>{stat.label}</small>
            </span>
          </div>
        ))}
      </div>

      <span className="home-hero-script">
        Learn
        <br />
        Without
        <br />
        Limits
      </span>
    </div>
  )
}

function revealDelay(index: number, step = 70): CSSProperties {
  return { '--reveal-delay': `${index * step}ms` } as CSSProperties
}

export default function Welcome() {
  useRevealOnScroll('.landing-root', 'welcome')
  const { user } = useAuth()
  const { theme } = useTheme()
  const { languages, speechLanguages } = useLanguages()
  const totalLanguages = languages.length
  const speechCount = speechLanguages.length
  const liveHref = user ? '/live' : `/login?mode=register&next=${encodeURIComponent('/live')}`
  const assistantHref = user ? '/assistant' : `/login?next=${encodeURIComponent('/assistant')}`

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
      <SiteHeader />

      <main className="relative z-10">
        {/* Hero */}
        <section className="home-hero relative overflow-hidden">
          <div className="home-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="home-hero-orb home-hero-orb-a" aria-hidden="true" />
          <div className="home-hero-orb home-hero-orb-b" aria-hidden="true" />
          <svg className="home-hero-waves" viewBox="0 0 1440 200" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="hero-wave-grad-a" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" style={{ stopColor: 'var(--grad-a)' }} />
                <stop offset="50%" style={{ stopColor: 'var(--grad-b)' }} />
                <stop offset="100%" style={{ stopColor: 'var(--grad-c)' }} />
              </linearGradient>
              <linearGradient id="hero-wave-grad-b" x1="1" y1="0" x2="0" y2="0">
                <stop offset="0%" style={{ stopColor: 'var(--grad-c)' }} />
                <stop offset="100%" style={{ stopColor: 'var(--grad-a)' }} />
              </linearGradient>
            </defs>
            <path
              d="M0 96 C 180 150 360 40 600 82 C 840 124 980 20 1220 72 C 1340 96 1400 84 1440 62 L1440 200 L0 200 Z"
              fill="url(#hero-wave-grad-a)"
              opacity="0.2"
            />
            <path
              d="M0 132 C 240 96 420 168 700 132 C 980 96 1120 168 1440 118 L1440 200 L0 200 Z"
              fill="url(#hero-wave-grad-b)"
              opacity="0.16"
            />
          </svg>

          <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 pb-24 pt-8 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-6 lg:pb-28 lg:pt-12">
            <div>
              <p className="home-hero-badge animate-fade-up">
                <span className="home-hero-badge-icon">
                  <Zap size={11} strokeWidth={2.8} fill="currentColor" />
                </span>
                Your Smart Learning Partner
              </p>

              <h1
                className="home-hero-title animate-fade-up mt-5 text-balance text-[2.4rem] sm:text-[3.05rem] lg:text-[3.35rem] xl:text-[3.85rem]"
                style={{ animationDelay: '70ms' }}
              >
                Everything from today&apos;s lecture,{' '}
                <span className="home-hero-highlight">
                  made simple.
                  <svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                      <linearGradient id="hero-underline" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" style={{ stopColor: 'var(--grad-a)' }} />
                        <stop offset="55%" style={{ stopColor: 'var(--grad-b)' }} />
                        <stop offset="100%" style={{ stopColor: 'var(--grad-c)' }} />
                      </linearGradient>
                    </defs>
                    <path
                      className="home-hero-underline"
                      d="M6 13 C 78 5 190 5 294 10"
                      fill="none"
                      stroke="url(#hero-underline)"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p
                className="animate-fade-up mt-5 max-w-xl text-[15px] leading-7 text-muted sm:text-base"
                style={{ animationDelay: '140ms' }}
              >
                Record a class or upload an audio file. EchoCare writes the transcript, translates it, explains the
                difficult parts and builds your notes — automatically.
              </p>

              <div
                className="animate-fade-up mt-7 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-2.5"
                style={{ animationDelay: '210ms' }}
              >
                {HERO_FEATURES.map(({ Icon, label }) => (
                  <div key={label} className="home-hero-feature">
                    <span className="home-hero-feature-icon">
                      <Icon size={17} strokeWidth={2.1} />
                    </span>
                    <span className="home-hero-feature-label">{label}</span>
                  </div>
                ))}
              </div>

              <div
                className="animate-fade-up mt-8 flex flex-wrap items-center gap-3"
                style={{ animationDelay: '280ms' }}
              >
                <Link to={liveHref} className="btn-primary home-hero-cta group">
                  <Play size={16} fill="currentColor" className="transition-transform duration-200 group-hover:scale-110" />
                  Start Live Lecture
                </Link>
                <Link to={assistantHref} className="home-hero-cta home-hero-cta-ghost group">
                  <Sparkles size={16} className="animate-sparkle" />
                  Ask Echo AI
                </Link>
              </div>

              <div
                className="animate-fade-up mt-7 flex flex-wrap items-center gap-x-5 gap-y-3"
                style={{ animationDelay: '340ms' }}
              >
                <span className="flex items-center gap-2.5">
                  <span className="home-hero-avatars" aria-hidden="true">
                    {[0, 1, 2, 3].map((avatar) => (
                      <span key={avatar} className="home-hero-avatar">
                        <UserRound size={12} />
                      </span>
                    ))}
                  </span>
                  <span className="text-[11.5px] font-semibold text-muted">Trusted by 10K+ Students Worldwide</span>
                </span>
                <span className="hidden h-4 w-px bg-soft sm:block" aria-hidden="true" />
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
                  <Heart size={13} className="text-primary" fill="currentColor" /> Learn Smarter, Not Harder
                </span>
              </div>
            </div>

            <div className="animate-fade-up" style={{ animationDelay: '160ms' }}>
              <HeroArt theme={theme} />
            </div>
          </div>

          <div className="home-hero-scroll">
            <a
              href="#how-it-works"
              aria-label="Scroll to how it works"
              className="animate-bob inline-flex h-10 w-10 items-center justify-center rounded-full border border-soft bg-surface-solid/80 text-primary shadow-md backdrop-blur transition hover:border-lilac hover:text-primary-dark"
            >
              <ChevronDown size={18} />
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
                className="card card-hover calm-panel relative overflow-hidden p-5"
              >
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
                  <PictoIcon name={step.picto} size={44} className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-3" />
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
                  <PictoIcon name={item.picto} size={42} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110" />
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
                <PictoIcon
                  name={feature.picto}
                  size={44}
                  className="relative transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110"
                />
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
      <SiteFooter />

      <FloatingChatbot />
    </div>
  )
}
