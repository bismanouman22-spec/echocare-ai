import { useEffect } from 'react'

const BUTTON_SELECTOR =
  'button, [role="button"], .btn, .btn-primary, .btn-soft, .btn-ghost, .btn-danger, .btn-success, .btn-icon, .home-hero-cta'

function isDisabled(el: HTMLElement): boolean {
  return (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true'
}

export function useMicroInteractions() {
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      const target = event.target as Element | null
      const el = target?.closest<HTMLElement>(BUTTON_SELECTOR)
      if (!el || isDisabled(el)) return
      const rect = el.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      el.style.setProperty('--press-x', `${((event.clientX - rect.left) / rect.width) * 100}%`)
      el.style.setProperty('--press-y', `${((event.clientY - rect.top) / rect.height) * 100}%`)
      if (reduce) return
      el.classList.remove('is-pressed')
      void el.offsetWidth
      el.classList.add('is-pressed')
      window.setTimeout(() => el.classList.remove('is-pressed'), 420)
    }

    const onSuccess = (event: Event) => {
      const detail = (event as CustomEvent<{ el?: Element | null }>).detail
      const target = detail?.el ?? (event.target as Element | null)
      const el = target?.closest<HTMLElement>(BUTTON_SELECTOR)
      if (!el) return
      el.classList.remove('is-success')
      void el.offsetWidth
      el.classList.add('is-success')
      window.setTimeout(() => el.classList.remove('is-success'), 950)
    }

    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null
      const el = target?.closest<HTMLElement>(BUTTON_SELECTOR)
      if (!el || isDisabled(el)) return
      if (el.classList.contains('btn-success') || el.dataset.success === 'true' || el.dataset.success === '') {
        onSuccess(new CustomEvent('echocare:button-success', { detail: { el } }))
      }
    }

    document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true })
    document.addEventListener('click', onClick, { capture: true })
    window.addEventListener('echocare:button-success', onSuccess)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, { capture: true })
      document.removeEventListener('click', onClick, { capture: true })
      window.removeEventListener('echocare:button-success', onSuccess)
    }
  }, [])
}
