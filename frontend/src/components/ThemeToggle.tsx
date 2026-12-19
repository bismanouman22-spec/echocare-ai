import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`group relative inline-flex h-10 w-[76px] cursor-pointer items-center rounded-full border border-soft bg-surface2 px-1 transition-colors hover:border-lilac ${className}`}
    >
      <span
        className={`absolute top-1 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#7c3aed] to-[#a855f7] text-white shadow-[0_4px_14px_-4px_rgba(124,58,237,0.8)] transition-transform duration-300 ease-out ${
          dark ? 'translate-x-0' : 'translate-x-[34px]'
        }`}
      >
        <span className="relative block h-4 w-4">
          <Sun
            size={16}
            className={`absolute inset-0 transition-all duration-300 ${dark ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100'}`}
          />
          <Moon
            size={16}
            className={`absolute inset-0 transition-all duration-300 ${dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0'}`}
          />
        </span>
      </span>
      <span className="pointer-events-none flex w-full items-center justify-between px-2 text-muted">
        <Sun size={14} className={`ml-0.5 transition-opacity ${dark ? 'opacity-50' : 'opacity-0'}`} />
        <Moon size={14} className={`mr-0.5 transition-opacity ${dark ? 'opacity-0' : 'opacity-50'}`} />
      </span>
    </button>
  )
}
