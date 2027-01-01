import { Check, ChevronDown, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { THEMES, getThemeOption, useTheme } from '../context/ThemeContext'
import type { ThemeOption } from '../context/ThemeContext'
import { PictoIcon } from './PictoIcon'

const DARK_THEMES = THEMES.filter((option) => option.mode === 'dark')
const LIGHT_THEMES = THEMES.filter((option) => option.mode === 'light')

function ThemeTile({
  option,
  active,
  onSelect,
}: {
  option: ThemeOption
  active: boolean
  onSelect: (origin: { x: number; y: number }) => void
}) {
  return (
    <button
      type="button"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        onSelect({
          x: event.clientX || rect.left + rect.width / 2,
          y: event.clientY || rect.top + rect.height / 2,
        })
      }}
      aria-pressed={active}
      title={option.hint}
      className={`group cursor-pointer rounded-xl border-2 p-1.5 text-left transition ${
        active ? 'border-primary bg-primary-soft/60 shadow-sm' : 'border-soft hover:border-primary/50 hover:bg-lavender/60'
      }`}
    >
      <span
        className="relative block h-12 overflow-hidden rounded-lg border border-black/10"
        style={{ background: `linear-gradient(135deg, ${option.swatch[0]} 0%, ${option.swatch[1]} 100%)` }}
      >
        <span className="absolute inset-y-0 left-0 w-2.5 opacity-80" style={{ background: option.accent[0] }} />
        <span
          className="absolute left-4 right-2 top-2 h-1.5 rounded-full"
          style={{ backgroundImage: `linear-gradient(90deg, ${option.accent[0]}, ${option.accent[1]})` }}
        />
        <span className="absolute bottom-2 left-4 right-2 h-3 rounded" style={{ background: option.swatch[2], opacity: 0.75 }} />
        <span
          className="absolute bottom-2 right-2 h-3 w-3 rounded-full border border-white/50"
          style={{ backgroundImage: `linear-gradient(135deg, ${option.accent[0]}, ${option.accent[1]})` }}
        />
        {active && (
          <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-white shadow">
            <Check size={10} />
          </span>
        )}
      </span>
      <span className="mt-1.5 block truncate text-[10.5px] font-bold leading-tight text-ink">{option.label}</span>
    </button>
  )
}

function ThemeGroup({
  title,
  subtitle,
  mode,
  options,
  current,
  onSelect,
}: {
  title: string
  subtitle: string
  mode: 'dark' | 'light'
  options: ThemeOption[]
  current: string
  onSelect: (id: ThemeOption['id'], origin: { x: number; y: number }) => void
}) {
  return (
    <section>
      <div className="mb-1.5 flex items-center gap-2 px-0.5">
        <PictoIcon name={mode === 'dark' ? 'moon' : 'sun'} size={20} />
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink">{title}</p>
        <span className="rounded-full bg-surface2 px-1.5 py-0.5 text-[9.5px] font-semibold text-muted">{options.length}</span>
        <span className="ml-auto truncate text-[10px] text-muted">{subtitle}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {options.map((option) => (
          <ThemeTile key={option.id} option={option} active={option.id === current} onSelect={(origin) => onSelect(option.id, origin)} />
        ))}
      </div>
    </section>
  )
}

export function ThemePicker({ className = '' }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const current = getThemeOption(theme) ?? THEMES[0]

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Change theme (current: ${current.label})`}
        title="Change theme"
        className="group inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-soft bg-surface2 pl-1.5 pr-2.5 text-xs font-semibold text-ink transition-colors hover:border-lilac hover:bg-lavender sm:pr-3"
      >
        <PictoIcon name="palette" size={26} className="transition-transform duration-300 group-hover:rotate-12" />
        <span className="theme-picker-label hidden max-w-[104px] truncate md:inline">{current.label}</span>
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2 ring-white/70"
          style={{ backgroundImage: `linear-gradient(135deg, ${current.accent[0]}, ${current.accent[1]})` }}
          title={current.mode === 'dark' ? 'Dark theme' : 'Light theme'}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white/90" />
        </span>
        <ChevronDown size={13} className={`text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose a theme"
          className="theme-picker-dialog animate-modal-in absolute right-0 top-[calc(100%+0.6rem)] z-50 w-[min(388px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-soft bg-surface-solid p-3 shadow-[0_24px_60px_-20px_rgba(10,5,22,0.55)]"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2">
              <PictoIcon name="palette" size={30} />
              <div>
                <p className="text-[13px] font-bold text-ink">Choose a theme</p>
                <p className="text-[10.5px] text-muted">
                  {THEMES.length} palettes · {DARK_THEMES.length} dark · {LIGHT_THEMES.length} light
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close theme picker"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-lavender hover:text-ink"
            >
              <X size={14} />
            </button>
          </div>
          <div className="max-h-[min(64vh,560px)] space-y-3.5 overflow-y-auto pr-1">
            <ThemeGroup
              title="Dark themes"
              subtitle="Easy on the eyes at night"
              mode="dark"
              options={DARK_THEMES}
              current={theme}
              onSelect={(id, origin) => setTheme(id, { origin })}
            />
            <ThemeGroup
              title="Light themes"
              subtitle="Bright & airy for daytime"
              mode="light"
              options={LIGHT_THEMES}
              current={theme}
              onSelect={(id, origin) => setTheme(id, { origin })}
            />
          </div>
          <p className="mt-2.5 border-t border-soft px-0.5 pt-2 text-[10px] leading-4 text-muted">
            Saved on this device and to your account when you are signed in.
          </p>
        </div>
      )}
    </div>
  )
}
