import { useEffect } from 'react'

const HOT_SELECTOR = 'a, button, [role="button"], input, select, textarea, label, summary'

export function CursorFx() {
  useEffect(() => {
    const fine = window.matchMedia?.('(pointer: fine)')
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!fine?.matches || reduce?.matches) return

    const glow = document.createElement('div')
    glow.className = 'cursor-fx cursor-glow'
    glow.setAttribute('aria-hidden', 'true')
    const ring = document.createElement('div')
    ring.className = 'cursor-fx cursor-ring'
    ring.setAttribute('aria-hidden', 'true')
    document.body.append(glow, ring)

    let tx = -400
    let ty = -400
    let gx = tx
    let gy = ty
    let rx = tx
    let ry = ty
    let scale = 1
    let targetScale = 1
    let active = false
    let raf = 0
    let lastTarget: EventTarget | null = null

    const render = () => {
      glow.style.transform = `translate3d(${gx.toFixed(1)}px, ${gy.toFixed(1)}px, 0)`
      ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`
    }

    const tick = () => {
      raf = 0
      gx += (tx - gx) * 0.1
      gy += (ty - gy) * 0.1
      rx += (tx - rx) * 0.24
      ry += (ty - ry) * 0.24
      scale += (targetScale - scale) * 0.18
      render()
      const moving =
        Math.abs(tx - gx) > 0.2 ||
        Math.abs(ty - gy) > 0.2 ||
        Math.abs(tx - rx) > 0.15 ||
        Math.abs(ty - ry) > 0.15 ||
        Math.abs(targetScale - scale) > 0.004
      if (moving) raf = requestAnimationFrame(tick)
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }

    const show = () => {
      if (active) return
      active = true
      glow.classList.add('is-visible')
      ring.classList.add('is-visible')
    }

    const hide = () => {
      lastTarget = null
      if (!active) return
      active = false
      glow.classList.remove('is-visible')
      ring.classList.remove('is-visible')
      ring.classList.remove('is-hot')
      targetScale = 1
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        hide()
        return
      }
      tx = event.clientX
      ty = event.clientY
      if (!active) {
        gx = tx
        gy = ty
        rx = tx
        ry = ty
        render()
      }
      if (event.target !== lastTarget) {
        lastTarget = event.target
        const target = event.target instanceof Element ? event.target : null
        const hot = Boolean(target?.closest(HOT_SELECTOR))
        if (hot !== ring.classList.contains('is-hot')) ring.classList.toggle('is-hot', hot)
        targetScale = hot ? 1.55 : 1
      }
      show()
      kick()
    }

    const onLeave = () => hide()

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    window.addEventListener('blur', onLeave)

    return () => {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('blur', onLeave)
      glow.remove()
      ring.remove()
    }
  }, [])

  return null
}
