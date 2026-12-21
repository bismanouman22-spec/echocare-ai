import { Check, ChevronDown, Moon, Palette, Sun, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { THEMES, getThemeOption, useTheme } from '../context/ThemeContext'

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
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white shadow-brand"
          style={{ backgroundImage: `linear-gradient(135deg, ${current.accent[0]}, ${current.accent[1]})` }}
        >
          {current.mode === 'dark' ? <Moon size={13} /> : <Sun size={13} />}
        </span>
        <Palette size={14} className="hidden text-primary transition-transform duration-300 group-hover:rotate-12 sm:block" />
        <span className="hidden max-w-[96px] truncate md:inline">{current.label}</span>
        <ChevronDown size={13} className={`text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose a theme"
          className="animate-modal-in absolute right-0 top-[calc(100%+0.6rem)] z-50 w-[min(332px,calc(100vw-1.5rem))] rounded-2xl border border-soft bg-surface-solid p-3 shadow-[0_24px_60px_-20px_rgba(10,5,22,0.55)]"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
            <div>
              <p className="text-[12.5px] font-bold text-ink">Choose a theme</p>
              <p className="text-[10.5px] text-muted">{THEMES.length} palettes · pick what feels right</p>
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
          <div className="grid grid-cols-3 gap-2">
            {THEMES.map((option) => {
              const active = option.id === theme
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTheme(option.id)}
                  aria-pressed={active}
                  title={option.hint}
                  className={`group cursor-pointer rounded-xl border-2 p-1.5 text-left transition ${
                    active ? 'border-primary bg-primary-soft/60' : 'border-soft hover:border-primary/50 hover:bg-lavender/60'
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
                    {active && (
                      <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-white shadow">
                        <Check size={10} />
                      </span>
                    )}
                  </span>
                  <span className="mt-1.5 block truncate text-[10.5px] font-bold leading-tight text-ink">{option.label}</span>
                  <span className="mt-0.5 flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-muted">
                    {option.mode === 'dark' ? <Moon size={9} /> : <Sun size={9} />} {option.mode}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="mt-2.5 px-0.5 text-[10px] leading-4 text-muted">
            Saved on this device and to your account when you are signed in.
          </p>
        </div>
      )}
    </div>
  )
}
