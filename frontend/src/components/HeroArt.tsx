import { AudioLines, Check, Languages, Layers, NotebookText, Sparkles } from 'lucide-react'

const WAVE_BARS = [0.7, 1.4, 1, 1.7, 1.2, 1.9, 0.9, 1.5, 0.8]

const DEFAULT_STATS = [
  { Icon: AudioLines, value: '3.0k', label: 'Words Heard' },
  { Icon: NotebookText, value: '141', label: 'Sentences' },
  { Icon: Layers, value: '0', label: 'Subjects' },
]

export function HeroArt({
  theme,
  stats,
}: {
  theme: string
  stats?: { words: string; sentences: string; subjects: string }
}) {
  const statValues = stats
    ? [
        { Icon: AudioLines, value: stats.words, label: 'Words Heard' },
        { Icon: NotebookText, value: stats.sentences, label: 'Sentences' },
        { Icon: Layers, value: stats.subjects, label: 'Subjects' },
      ]
    : DEFAULT_STATS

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
        {statValues.map((stat) => (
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
