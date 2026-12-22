import { useEffect } from 'react'

const AUTO_SELECTOR = '.card, .card-hover'
const SKIP_ANCESTOR = '.stagger, [data-no-reveal], [role="dialog"], .no-reveal, .fixed'

function hasPinnedPosition(el: HTMLElement): boolean {
  return Array.from(el.classList).some((name) => /(^|:)(sticky|fixed)$/.test(name))
}

function skipAuto(el: HTMLElement): boolean {
  if (el.hasAttribute('data-reveal')) return true
  if (el.closest(SKIP_ANCESTOR)) return true
  if (hasPinnedPosition(el)) return true
  if (el.parentElement?.closest('.auto-reveal, [data-reveal]')) return true
  return false
}

/**
 * Reveals [data-reveal] elements and cards on scroll inside the given container.
 * Uses IntersectionObserver with a scroll fallback, and re-scans when content is
 * added dynamically or when `key` changes (route / tab).
 */
export function useRevealOnScroll(rootSelector: string, key?: unknown) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(rootSelector)
    if (!root) return

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const observed = new WeakSet<HTMLElement>()
    const pending = new Set<HTMLElement>()
    const io =
      !reduce && 'IntersectionObserver' in window
        ? new IntersectionObserver(
            (entries) => {
              entries.forEach((entry) => {
                if (entry.isIntersecting) reveal(entry.target as HTMLElement)
              })
            },
            { threshold: 0.06, rootMargin: '0px 0px -5% 0px' },
          )
        : null

    function reveal(el: HTMLElement) {
      pending.delete(el)
      io?.unobserve(el)
      if (el.classList.contains('is-visible')) return
      el.classList.add('is-visible')
    }

    function revealIfInView(el: HTMLElement) {
      if (!el.isConnected) {
        pending.delete(el)
        return
      }
      const rect = el.getBoundingClientRect()
      if (rect.top <= window.innerHeight + 40 && rect.bottom >= -40) reveal(el)
    }

    const observe = (el: HTMLElement) => {
      if (observed.has(el)) return
      observed.add(el)
      if (!io) {
        reveal(el)
        return
      }
      pending.add(el)
      io.observe(el)
      revealIfInView(el)
    }

    const scan = () => {
      root.querySelectorAll<HTMLElement>('[data-reveal]').forEach(observe)
      root.querySelectorAll<HTMLElement>(AUTO_SELECTOR).forEach((el) => {
        if (observed.has(el) || skipAuto(el)) return
        if (!el.classList.contains('auto-reveal')) {
          el.classList.add('auto-reveal')
          const parent = el.parentElement
          if (parent) {
            const siblings = Array.from(parent.children).filter((child) => child.classList.contains('auto-reveal'))
            const index = Math.max(0, siblings.indexOf(el))
            el.style.setProperty('--reveal-delay', `${Math.min(index, 5) * 70}ms`)
          }
        }
        observe(el)
      })
    }

    let checkFrame = 0
    const scheduleCheck = () => {
      if (checkFrame) return
      checkFrame = requestAnimationFrame(() => {
        checkFrame = 0
        pending.forEach(revealIfInView)
      })
    }

    scan()

    let scanFrame = 0
    const scheduleScan = () => {
      if (scanFrame) return
      scanFrame = requestAnimationFrame(() => {
        scanFrame = 0
        scan()
      })
    }
    const mutationObserver = new MutationObserver(scheduleScan)
    mutationObserver.observe(root, { childList: true, subtree: true })
    window.addEventListener('scroll', scheduleCheck, { passive: true })
    window.addEventListener('resize', scheduleCheck)

    return () => {
      if (checkFrame) cancelAnimationFrame(checkFrame)
      if (scanFrame) cancelAnimationFrame(scanFrame)
      mutationObserver.disconnect()
      window.removeEventListener('scroll', scheduleCheck)
      window.removeEventListener('resize', scheduleCheck)
      io?.disconnect()
    }
  }, [rootSelector, key])
}
