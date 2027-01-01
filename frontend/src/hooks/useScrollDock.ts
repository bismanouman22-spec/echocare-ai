import { useEffect, useState } from 'react'

/**
 * True while the page has been scrolled down past the top, false once the user
 * scrolls back up. Lets floating widgets tuck away while reading.
 */
export function useScrollDock(enabled: boolean): boolean {
  const [docked, setDocked] = useState(false)

  useEffect(() => {
    if (!enabled) {
      setDocked(false)
      return
    }
    let lastY = window.scrollY
    let travel = 0
    let dockedNow = false
    let frame = 0
    const measure = () => {
      frame = 0
      const y = window.scrollY
      const dy = y - lastY
      lastY = y
      if (y <= 96) {
        travel = 0
        if (dockedNow) {
          dockedNow = false
          setDocked(false)
        }
        return
      }
      if (dy === 0) return
      if (dy > 0 !== travel > 0) travel = 0
      travel += dy
      if (!dockedNow && travel > 32) {
        dockedNow = true
        setDocked(true)
      } else if (dockedNow && travel < -20) {
        dockedNow = false
        setDocked(false)
      }
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
    }
  }, [enabled])

  return docked
}
