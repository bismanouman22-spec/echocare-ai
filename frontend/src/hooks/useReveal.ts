import { useEffect } from 'react'

const AUTO_SELECTOR = '.card, .card-hover, .calm-panel, .page-hero, main section:not(.home-hero)'
const AUTO_INNER = '[data-reveal], .auto-reveal, .card, .card-hover, .calm-panel, .page-hero'
const SKIP_ANCESTOR = '.stagger, [data-no-reveal], [role="dialog"], .no-reveal, .fixed, .site-nav-menu, .site-header, .menu-drawer'

function hasPinnedPosition(el: HTMLElement): boolean {
  return Array.from(el.classList).some((name) => /(^|:)(sticky|fixed)$/.test(name))
}

function skipAuto(el: HTMLElement): boolean {
  if (el.hasAttribute('data-reveal')) return true
  if (el.closest(SKIP_ANCESTOR)) return true
  if (hasPinnedPosition(el)) return true
  if (el.parentElement?.closest('.auto-reveal, [data-reveal]')) return true
  if (el.matches('section') && el.querySelector(AUTO_INNER)) return true
  return false
}

/**
 * Reveals [data-reveal] elements, cards and page sections on scroll inside the
 * given container. Each element animates in once and stays visible so scrolling
 * back never replays animations or triggers extra restyles.
 * Re-scans when content is added dynamically or when `key` changes (route / tab).
 */
export function useRevealOnScroll(rootSelector: string, key?: unknown) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(rootSelector)
    if (!root) return

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const observed = new WeakSet<HTMLElement>()
    const io =
      !reduce && 'IntersectionObserver' in window
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue
                const el = entry.target as HTMLElement
                el.classList.add('is-visible')
                io?.unobserve(el)
              }
            },
            { threshold: 0, rootMargin: '0px 0px -5% 0px' },
          )
        : null

    const observe = (el: HTMLElement) => {
      if (observed.has(el)) return
      observed.add(el)
      if (!io) {
        el.classList.add('is-visible')
        return
      }
      io.observe(el)
    }

    const handleAuto = (el: HTMLElement) => {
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
    }

    const process = (scope: Element) => {
      if (scope.matches('[data-reveal]')) observe(scope as HTMLElement)
      scope.querySelectorAll<HTMLElement>('[data-reveal]').forEach(observe)
      if (scope.matches(AUTO_SELECTOR)) handleAuto(scope as HTMLElement)
      scope.querySelectorAll<HTMLElement>(AUTO_SELECTOR).forEach(handleAuto)
    }

    process(root)

    let scanFrame = 0
    const added = new Set<Element>()
    const mutationObserver = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType === 1) added.add(node as Element)
        }
      }
      if (!added.size || scanFrame) return
      scanFrame = requestAnimationFrame(() => {
        scanFrame = 0
        const batch = Array.from(added)
        added.clear()
        for (const node of batch) {
          if (node.isConnected) process(node)
        }
      })
    })
    mutationObserver.observe(root, { childList: true, subtree: true })

    return () => {
      if (scanFrame) cancelAnimationFrame(scanFrame)
      mutationObserver.disconnect()
      io?.disconnect()
    }
  }, [rootSelector, key])
}
