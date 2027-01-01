import { useEffect } from 'react'

const HOST_SELECTOR =
  '.btn, .btn-primary, .btn-soft, .btn-ghost, .btn-danger, .btn-success, .site-header-ask, .home-hero-cta, [data-ripple]'

export function TapRipple() {
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')

    const spawn = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      if (reduce?.matches) return
      const target = event.target instanceof Element ? event.target : null
      const host = target?.closest<HTMLElement>(HOST_SELECTOR)
      if (!host || (host as HTMLButtonElement).disabled || host.getAttribute('aria-disabled') === 'true') return
      host.classList.add('tap-ripple-host')
      if (getComputedStyle(host).position === 'static') host.classList.add('tap-ripple-rel')
      const rect = host.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y))
      const ink = document.createElement('span')
      ink.className = 'tap-ripple'
      ink.style.cssText = `left:${(x - radius).toFixed(1)}px;top:${(y - radius).toFixed(1)}px;width:${(radius * 2).toFixed(1)}px;height:${(radius * 2).toFixed(1)}px`
      ink.addEventListener('animationend', () => ink.remove(), { once: true })
      window.setTimeout(() => ink.remove(), 900)
      host.appendChild(ink)
    }

    document.addEventListener('pointerdown', spawn, { passive: true })
    return () => document.removeEventListener('pointerdown', spawn)
  }, [])
  return null
}
