import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ReactNode } from 'react'
import { api } from '../lib/api'
import type { User } from '../lib/types'
import { useAuth } from './AuthContext'

export type ThemeMode = 'dark' | 'light'

export interface ThemeOption {
  id: string
  label: string
  mode: ThemeMode
  hint: string
  /** [app background, surface, primary] used for compact previews */
  swatch: [string, string, string]
  /** Brand gradient pair used for previews */
  accent: [string, string]
  themeColor: string
}

export const THEMES: ThemeOption[] = [
  {
    id: 'dark',
    label: 'Midnight Violet',
    mode: 'dark',
    hint: 'The signature EchoCare look — deep purple with soft lilac highlights.',
    swatch: ['#0a0516', '#170d2c', '#a78bfa'],
    accent: ['#7c3aed', '#c026d3'],
    themeColor: '#0a0516',
  },
  {
    id: 'light',
    label: 'Soft Lavender',
    mode: 'light',
    hint: 'Airy lavender daylight — crisp and bright for daytime study.',
    swatch: ['#f5f2fc', '#ffffff', '#7c3aed'],
    accent: ['#7c3aed', '#a855f7'],
    themeColor: '#f5f2fc',
  },
  {
    id: 'midnight',
    label: 'Midnight Ocean',
    mode: 'dark',
    hint: 'Deep navy blues with cool sky-cyan accents.',
    swatch: ['#050b18', '#0b1930', '#38bdf8'],
    accent: ['#0284c7', '#22d3ee'],
    themeColor: '#050b18',
  },
  {
    id: 'emerald',
    label: 'Forest Emerald',
    mode: 'dark',
    hint: 'Calm forest greens with fresh mint highlights.',
    swatch: ['#03120d', '#0a2019', '#34d399'],
    accent: ['#059669', '#34d399'],
    themeColor: '#03120d',
  },
  {
    id: 'calm',
    label: 'Calm Lagoon',
    mode: 'dark',
    hint: 'Slow teal water and soft sea-glass tones for relaxed, focused study.',
    swatch: ['#06141b', '#0b222c', '#5eead4'],
    accent: ['#0d9488', '#22d3ee'],
    themeColor: '#06141b',
  },
  {
    id: 'sunset',
    label: 'Sunset Ember',
    mode: 'dark',
    hint: 'Warm dusk tones of amber, coral and rose.',
    swatch: ['#150a07', '#24130c', '#fb923c'],
    accent: ['#ea580c', '#f43f5e'],
    themeColor: '#150a07',
  },
  {
    id: 'cyber',
    label: 'Neon Cyber',
    mode: 'dark',
    hint: 'Electric magenta and cyan on a night-sky canvas.',
    swatch: ['#04060f', '#0b0e22', '#e879f9'],
    accent: ['#d946ef', '#22d3ee'],
    themeColor: '#04060f',
  },
  {
    id: 'rose',
    label: 'Rose Quartz',
    mode: 'light',
    hint: 'Soft blush pinks for a gentle, warm workspace.',
    swatch: ['#fdf2f7', '#ffffff', '#db2777'],
    accent: ['#db2777', '#f472b6'],
    themeColor: '#fdf2f7',
  },
  {
    id: 'ocean',
    label: 'Ocean Breeze',
    mode: 'light',
    hint: 'Fresh sky blues and sea-glass tones.',
    swatch: ['#eef6ff', '#ffffff', '#0284c7'],
    accent: ['#0284c7', '#0ea5e9'],
    themeColor: '#eef6ff',
  },
  {
    id: 'amber',
    label: 'Warm Paper',
    mode: 'light',
    hint: 'Creamy sepia pages like a favourite notebook.',
    swatch: ['#fbf4e8', '#fffdf8', '#b45309'],
    accent: ['#d97706', '#f59e0b'],
    themeColor: '#fbf4e8',
  },
  {
    id: 'aurora',
    label: 'Aurora Borealis',
    mode: 'dark',
    hint: 'Northern-lights greens and glacier cyan over a deep polar night.',
    swatch: ['#04121a', '#0b2230', '#34d399'],
    accent: ['#10b981', '#38bdf8'],
    themeColor: '#04121a',
  },
  {
    id: 'crimson',
    label: 'Crimson Velvet',
    mode: 'dark',
    hint: 'Rich wine reds with warm rose-gold highlights.',
    swatch: ['#180609', '#2b0c14', '#fb7185'],
    accent: ['#be123c', '#fb7185'],
    themeColor: '#180609',
  },
  {
    id: 'graphite',
    label: 'Graphite Ink',
    mode: 'dark',
    hint: 'Sleek monochrome slate with an electric blue accent.',
    swatch: ['#0b0d12', '#141824', '#60a5fa'],
    accent: ['#2563eb', '#38bdf8'],
    themeColor: '#0b0d12',
  },
  {
    id: 'matcha',
    label: 'Matcha Garden',
    mode: 'light',
    hint: 'Fresh sage and matcha greens for a calm, natural daylight study space.',
    swatch: ['#f1f7ee', '#ffffff', '#4d7c0f'],
    accent: ['#65a30d', '#22c55e'],
    themeColor: '#f1f7ee',
  },
  {
    id: 'sky',
    label: 'Morning Sky',
    mode: 'light',
    hint: 'Crisp indigo and sky blue — bright and clear like an early morning.',
    swatch: ['#eef4ff', '#ffffff', '#4f46e5'],
    accent: ['#4f46e5', '#38bdf8'],
    themeColor: '#eef4ff',
  },
  {
    id: 'coral',
    label: 'Coral Reef',
    mode: 'light',
    hint: 'Sunny peach and coral warmth with soft rose accents.',
    swatch: ['#fff3ee', '#ffffff', '#ea580c'],
    accent: ['#f97316', '#fb7185'],
    themeColor: '#fff3ee',
  },
  {
    id: 'mocha',
    label: 'Mocha Espresso',
    mode: 'dark',
    hint: 'Warm coffee-house browns with soft caramel glow — cozy late-night study.',
    swatch: ['#120c09', '#1d140e', '#e0a870'],
    accent: ['#b45309', '#eab676'],
    themeColor: '#120c09',
  },
  {
    id: 'blossom',
    label: 'Cherry Blossom',
    mode: 'light',
    hint: 'Soft orchid pinks with fresh magenta accents for a bright, playful workspace.',
    swatch: ['#fdf3f9', '#ffffff', '#a21caf'],
    accent: ['#a21caf', '#ec4899'],
    themeColor: '#fdf3f9',
  },
  {
    id: 'nordic',
    label: 'Arctic Frost',
    mode: 'light',
    hint: 'Cool glacier blues on crisp snow-white surfaces — calm, clean daylight.',
    swatch: ['#eef4f9', '#ffffff', '#1565a0'],
    accent: ['#1565a0', '#38bdf8'],
    themeColor: '#eef4f9',
  },
  {
    id: 'lime',
    label: 'Electric Lime',
    mode: 'dark',
    hint: 'Acid lime and deep forest black for a bold, high-energy night mode.',
    swatch: ['#070b04', '#111a0b', '#a3e635'],
    accent: ['#65a30d', '#a3e635'],
    themeColor: '#070b04',
  },
  {
    id: 'indigo',
    label: 'Royal Indigo',
    mode: 'dark',
    hint: 'Deep royal indigo nights with soft periwinkle light and a warm gold shimmer.',
    swatch: ['#070a1e', '#11183a', '#a5b4fc'],
    accent: ['#4338ca', '#f59e0b'],
    themeColor: '#070a1e',
  },
  {
    id: 'velvet',
    label: 'Velvet Plum',
    mode: 'dark',
    hint: 'Rich plum and orchid glow with a soft rose shimmer for late-night study.',
    swatch: ['#120817', '#241128', '#f0abfc'],
    accent: ['#a21caf', '#f472b6'],
    themeColor: '#120817',
  },
  {
    id: 'mint',
    label: 'Fresh Mint',
    mode: 'light',
    hint: 'Airy mint-white daylight with cool teal and emerald highlights.',
    swatch: ['#eefaf5', '#ffffff', '#0d9488'],
    accent: ['#0d9488', '#34d399'],
    themeColor: '#eefaf5',
  },
  {
    id: 'sand',
    label: 'Sunlit Sand',
    mode: 'light',
    hint: 'Warm sandstone and terracotta tones, like studying in golden afternoon light.',
    swatch: ['#faf4e8', '#fffdf8', '#b45309'],
    accent: ['#b45309', '#f59e0b'],
    themeColor: '#faf4e8',
  },
  {
    id: 'smoky-lavender',
    label: 'Smoky Lavender',
    mode: 'dark',
    hint: 'Dusky charcoal with soft smoky lavender and dusty lilac accents.',
    swatch: ['#17151c', '#292531', '#b6a8cc'],
    accent: ['#716879', '#aaa2b3'],
    themeColor: '#17151c',
  },
  {
    id: 'warm-mocha',
    label: 'Warm Mocha',
    mode: 'dark',
    hint: 'Roasted cocoa browns with creamy caramel latte highlights.',
    swatch: ['#211b1a', '#382a28', '#cfa595'],
    accent: ['#916b60', '#c1a094'],
    themeColor: '#211b1a',
  },
  {
    id: 'forest-olive',
    label: 'Forest & Olive',
    mode: 'dark',
    hint: 'Deep forest greens paired with muted olive and warm parchment gold.',
    swatch: ['#17251f', '#344b3a', '#cfc08e'],
    accent: ['#65745a', '#a6a078'],
    themeColor: '#17251f',
  },
  {
    id: 'midnight-slate',
    label: 'Midnight Slate',
    mode: 'dark',
    hint: 'Inky slate navy with cool steel-blue and soft frost accents.',
    swatch: ['#111522', '#1e263b', '#8fa6cc'],
    accent: ['#303d59', '#536684'],
    themeColor: '#111522',
  },
  {
    id: 'burgundy-rose',
    label: 'Burgundy Rose',
    mode: 'dark',
    hint: 'Rich burgundy wine with velvety rose and blush pink highlights.',
    swatch: ['#1d1015', '#421b29', '#d2879a'],
    accent: ['#702b40', '#a64c61'],
    themeColor: '#1d1015',
  },
]

export type Theme = (typeof THEMES)[number]['id']

const THEME_KEY = 'echocare.theme'
const DEFAULT_THEME: Theme = 'dark'

export function getThemeOption(id: string | null | undefined): ThemeOption | undefined {
  return THEMES.find((option) => option.id === id)
}

function isTheme(value: string | null | undefined): value is Theme {
  return Boolean(value && THEMES.some((option) => option.id === value))
}

function readStoredTheme(): Theme | null {
  try {
    const query = new URLSearchParams(window.location.search).get('theme')
    if (isTheme(query)) return query
    const value = localStorage.getItem(THEME_KEY)
    return isTheme(value) ? value : null
  } catch {
    return null
  }
}

export type ThemeOrigin = { x: number; y: number }

const CRACK_DRAW_SPEED = 3300
const CRACK_OPEN_DELAY = 0.12
const CRACK_OPEN_SPEED = 3300
const CRACK_FADE_MS = 230

let clearCrackRun: (() => void) | null = null

function applyThemeAttributes(theme: Theme) {
  const root = document.documentElement
  const option = getThemeOption(theme) ?? THEMES[0]
  root.setAttribute('data-theme', option.id)
  root.setAttribute('data-mode', option.mode)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', option.themeColor)
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type CrackPoint = { x: number; y: number }
type CrackStrand = { d: string; dStart: number; len: number }
type CrackShard = { pts: CrackPoint[]; cx: number; cy: number; centerDist: number; tilt: number }

function cumulative(pts: CrackPoint[]) {
  const cum = [0]
  for (let i = 1; i < pts.length; i += 1) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  }
  return cum
}

function pointAtDistance(pts: CrackPoint[], cum: number[], d: number): CrackPoint {
  if (d <= 0) return pts[0]
  for (let i = 1; i < pts.length; i += 1) {
    if (cum[i] >= d) {
      const span = cum[i] - cum[i - 1] || 1
      const t = (d - cum[i - 1]) / span
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }
    }
  }
  return pts[pts.length - 1]
}

function sliceRadial(pts: CrackPoint[], cum: number[], d0: number, d1: number) {
  const out: CrackPoint[] = [pointAtDistance(pts, cum, d0)]
  for (let i = 1; i < pts.length; i += 1) {
    if (cum[i] > d0 && cum[i] < d1) out.push(pts[i])
  }
  out.push(pointAtDistance(pts, cum, d1))
  return out
}

function generateGlass(rand: () => number, origin: CrackPoint, radius: number) {
  const radialCount = 10 + Math.floor(rand() * 3)
  const ringFractions = [0.17, 0.36, 0.58, 0.84, 1.42]
  const maxDist = radius * ringFractions[ringFractions.length - 1] * 1.16

  const radials: CrackPoint[][] = []
  const cums: number[][] = []
  const ringDists: number[][] = []
  for (let i = 0; i < radialCount; i += 1) {
    const baseAngle = (i / radialCount) * Math.PI * 2 + (rand() - 0.5) * ((Math.PI * 2) / radialCount) * 0.6
    const startR = 4 + rand() * 8
    const pts: CrackPoint[] = [{ x: origin.x + Math.cos(baseAngle) * startR, y: origin.y + Math.sin(baseAngle) * startR }]
    let x = pts[0].x
    let y = pts[0].y
    let dir = baseAngle
    let dist = startR
    while (dist < maxDist) {
      const step = 34 + rand() * 50
      dir += (rand() - 0.5) * (rand() < 0.18 ? 0.82 : 0.3)
      x += Math.cos(dir) * step
      y += Math.sin(dir) * step
      dist = Math.hypot(x - origin.x, y - origin.y)
      pts.push({ x, y })
    }
    radials.push(pts)
    cums.push(cumulative(pts))
    ringDists.push(ringFractions.map((f) => f * radius * (0.88 + rand() * 0.24)))
  }

  // Jagged ring cracks connecting neighbouring radial cracks at each ring distance.
  const ringCurves: CrackPoint[][][] = []
  for (let r = 0; r < ringFractions.length; r += 1) {
    const curves: CrackPoint[][] = []
    for (let i = 0; i < radialCount; i += 1) {
      const j = (i + 1) % radialCount
      const a = pointAtDistance(radials[i], cums[i], ringDists[i][r])
      const b = pointAtDistance(radials[j], cums[j], ringDists[j][r])
      const span = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const nx = (b.y - a.y) / span
      const ny = -(b.x - a.x) / span
      const midX = (a.x + b.x) / 2 - origin.x
      const midY = (a.y + b.y) / 2 - origin.y
      const outward = nx * midX + ny * midY >= 0 ? 1 : -1
      const bow = outward * span * (0.05 + rand() * 0.07)
      const curve: CrackPoint[] = [a]
      const steps = 3 + Math.floor(rand() * 2)
      for (let k = 1; k <= steps; k += 1) {
        const t = k / (steps + 1)
        const wobble = (rand() - 0.5) * span * 0.14
        curve.push({
          x: a.x + (b.x - a.x) * t + nx * (Math.sin(Math.PI * t) * bow + wobble),
          y: a.y + (b.y - a.y) * t + ny * (Math.sin(Math.PI * t) * bow + wobble),
        })
      }
      curve.push(b)
      curves.push(curve)
    }
    ringCurves.push(curves)
  }

  const shards: CrackShard[] = []
  const addShard = (pts: CrackPoint[]) => {
    const cleaned = pts.filter((p, idx) => idx === 0 || Math.hypot(p.x - pts[idx - 1].x, p.y - pts[idx - 1].y) > 0.5)
    if (cleaned.length < 3) return
    let sx = 0
    let sy = 0
    for (const p of cleaned) {
      sx += p.x
      sy += p.y
    }
    const cx = sx / cleaned.length
    const cy = sy / cleaned.length
    shards.push({
      pts: cleaned,
      cx,
      cy,
      centerDist: Math.hypot(cx - origin.x, cy - origin.y),
      tilt: (rand() < 0.5 ? -1 : 1) * (4 + rand() * 6),
    })
  }
  const reversed = (points: CrackPoint[]) => points.slice().reverse()
  for (let i = 0; i < radialCount; i += 1) {
    const j = (i + 1) % radialCount
    const out = sliceRadial(radials[i], cums[i], 0, ringDists[i][0])
    const back = reversed(sliceRadial(radials[j], cums[j], 0, ringDists[j][0]))
    addShard([origin, ...out, ...ringCurves[0][i], ...back])
  }
  for (let r = 0; r < ringFractions.length - 1; r += 1) {
    for (let i = 0; i < radialCount; i += 1) {
      const j = (i + 1) % radialCount
      const sideOut = sliceRadial(radials[i], cums[i], ringDists[i][r], ringDists[i][r + 1])
      const sideBack = reversed(sliceRadial(radials[j], cums[j], ringDists[j][r], ringDists[j][r + 1]))
      addShard([...sideOut, ...ringCurves[r + 1][i], ...sideBack, ...reversed(ringCurves[r][i])])
    }
  }

  const cracks: CrackStrand[] = []
  const addCrack = (pts: CrackPoint[]) => {
    let len = 0
    let dStart = Infinity
    for (let i = 0; i < pts.length; i += 1) {
      if (i > 0) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
      dStart = Math.min(dStart, Math.hypot(pts[i].x - origin.x, pts[i].y - origin.y))
    }
    cracks.push({ d: `M${pts.map((p) => `${Math.round(p.x)} ${Math.round(p.y)}`).join(' L')}`, dStart, len })
  }
  radials.forEach((pts) => addCrack(pts))
  ringCurves.forEach((curves) => curves.forEach((curve) => addCrack(curve)))

  return { cracks, shards }
}

function playThemeCracks(option: ThemeOption, origin: ThemeOrigin | undefined, oldMode: string | null, onCovered: () => void) {
  clearCrackRun?.()
  const width = window.innerWidth
  const height = window.innerHeight
  const x = origin ? Math.min(Math.max(origin.x, 0), width) : width / 2
  const y = origin ? Math.min(Math.max(origin.y, 0), height) : height / 2
  const radius = Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)))
  const seed = ((Math.round(x) * 73856093) ^ (Math.round(y) * 19349663) ^ Math.round(radius * 83492791)) >>> 0
  const rand = mulberry32(seed)
  const { cracks, shards } = generateGlass(rand, { x, y }, radius)

  const overlay = document.createElement('div')
  overlay.className = 'theme-cracks'
  overlay.setAttribute('aria-hidden', 'true')
  overlay.style.setProperty('--crack-x', `${Math.round(x)}px`)
  overlay.style.setProperty('--crack-y', `${Math.round(y)}px`)
  overlay.style.setProperty('--crack-ink', oldMode === 'light' ? 'rgba(22, 14, 38, 0.82)' : 'rgba(255, 255, 255, 0.92)')
  overlay.style.setProperty('--crack-spark', `${option.accent[1]}cc`)

  const finale = document.createElement('div')
  finale.className = 'crack-finale'
  finale.style.background = `radial-gradient(90% 70% at 32% 18%, ${option.swatch[1]} 0%, ${option.themeColor} 68%)`
  overlay.appendChild(finale)

  const SVG_NS = 'http://www.w3.org/2000/svg'
  function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs?: Record<string, string>) {
    const node = document.createElementNS(SVG_NS, tag)
    if (attrs) for (const key of Object.keys(attrs)) node.setAttribute(key, attrs[key])
    return node
  }

  const svg = el('svg', { class: 'crack-svg', viewBox: `0 0 ${width} ${height}`, width: '100%', height: '100%', focusable: 'false' })
  const defs = el('defs')
  const mask = el('mask', { id: 'theme-crack-mask', maskUnits: 'userSpaceOnUse', x: '0', y: '0', width: String(width), height: String(height) })
  mask.appendChild(el('rect', { x: '0', y: '0', width: String(width), height: String(height), fill: 'black' }))
  const shardGroup = el('g')
  mask.appendChild(shardGroup)
  defs.appendChild(mask)
  const gradient = el('radialGradient', { id: 'theme-crack-fill', cx: '32%', cy: '18%', r: '110%' })
  gradient.appendChild(el('stop', { offset: '0%', 'stop-color': option.swatch[1] }))
  gradient.appendChild(el('stop', { offset: '68%', 'stop-color': option.themeColor }))
  defs.appendChild(gradient)
  svg.appendChild(defs)
  svg.appendChild(el('rect', { x: '0', y: '0', width: '100%', height: '100%', fill: 'url(#theme-crack-fill)', mask: 'url(#theme-crack-mask)' }))
  const lineGroup = el('g')
  svg.appendChild(lineGroup)

  let coverSeconds = 0.55
  for (const shard of shards) {
    const openDelay = CRACK_OPEN_DELAY + shard.centerDist / CRACK_OPEN_SPEED
    const openDuration = 0.24 + rand() * 0.08
    coverSeconds = Math.max(coverSeconds, openDelay + openDuration * 1.08)
    const poly = el('polygon', {
      class: 'crack-shard',
      points: shard.pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    })
    poly.style.setProperty('--sd', `${openDelay.toFixed(3)}s`)
    poly.style.setProperty('--sdur', `${openDuration.toFixed(3)}s`)
    poly.style.setProperty('--sr', `${shard.tilt.toFixed(1)}deg`)
    poly.style.setProperty('--ox', `${shard.cx.toFixed(1)}px`)
    poly.style.setProperty('--oy', `${shard.cy.toFixed(1)}px`)
    shardGroup.appendChild(poly)
  }

  for (const crack of cracks) {
    const drawDelay = crack.dStart / CRACK_DRAW_SPEED
    const drawDuration = Math.max(0.04, crack.len / CRACK_DRAW_SPEED)
    const fadeDelay = CRACK_OPEN_DELAY + (crack.dStart + crack.len * 0.62) / CRACK_OPEN_SPEED
    const line = el('path', { class: 'crack-line', d: crack.d, pathLength: '1' })
    line.style.setProperty('--dd', `${drawDelay.toFixed(3)}s`)
    line.style.setProperty('--ddur', `${drawDuration.toFixed(3)}s`)
    line.style.setProperty('--fd', `${fadeDelay.toFixed(3)}s`)
    lineGroup.appendChild(line)
  }

  const coverMs = Math.round(Math.min(0.95, Math.max(0.55, coverSeconds + 0.03)) * 1000)
  const finaleDelay = Math.max(0.2, coverMs / 1000 - 0.21)
  overlay.style.setProperty('--finale-delay', `${finaleDelay.toFixed(3)}s`)
  overlay.appendChild(svg)

  const impact = document.createElement('span')
  impact.className = 'crack-impact'
  overlay.appendChild(impact)

  document.body.appendChild(overlay)

  // CSS animations start on the first painted frame of the overlay, so the theme swap
  // timers wait for that frame too; otherwise the swap can beat the shards and flash.
  let coverTimer = 0
  let endTimer = 0
  let raf1 = 0
  let raf2 = 0
  const finish = () => {
    coverTimer = window.setTimeout(() => {
      onCovered()
      overlay.classList.add('is-done')
    }, coverMs)
    endTimer = window.setTimeout(() => clearCrackRun?.(), coverMs + CRACK_FADE_MS)
  }
  raf1 = window.requestAnimationFrame(() => { raf2 = window.requestAnimationFrame(finish) })
  clearCrackRun = () => {
    window.cancelAnimationFrame(raf1)
    window.cancelAnimationFrame(raf2)
    window.clearTimeout(coverTimer)
    window.clearTimeout(endTimer)
    overlay.remove()
    clearCrackRun = null
  }
}

function switchTheme(theme: Theme, animate: boolean, origin: ThemeOrigin | undefined, commit: () => void) {
  if (animate) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!reduce) {
      const option = getThemeOption(theme) ?? THEMES[0]
      const oldMode = document.documentElement.getAttribute('data-mode')
      playThemeCracks(option, origin, oldMode, () => {
        commit()
        applyThemeAttributes(theme)
      })
      return
    }
    const root = document.documentElement
    root.classList.add('theme-transition')
    window.setTimeout(() => root.classList.remove('theme-transition'), 450)
  }
  commit()
  applyThemeAttributes(theme)
}

interface ThemeContextValue {
  theme: Theme
  mode: ThemeMode
  setTheme: (theme: Theme, options?: { persist?: boolean; origin?: ThemeOrigin }) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, updateUser } = useAuth()
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme() ?? DEFAULT_THEME)
  const themeRef = useRef(theme)
  const userRef = useRef(user)
  userRef.current = user

  useEffect(() => {
    applyThemeAttributes(theme)
    themeRef.current = theme
  }, [theme])

  const setTheme = useCallback(
    (next: Theme, options?: { persist?: boolean; origin?: ThemeOrigin }) => {
      if (!isTheme(next)) return
      const persist = options?.persist !== false
      try {
        localStorage.setItem(THEME_KEY, next)
      } catch {
        /* storage unavailable */
      }
      if (themeRef.current === next) return
      themeRef.current = next
      switchTheme(next, true, options?.origin, () => {
        flushSync(() => setThemeState(next))
      })
      const current = userRef.current
      if (persist && current) {
        api<User>('/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferences: { theme: next } }),
        })
          .then((updated) => {
            if (userRef.current?.id === updated.id) updateUser(updated)
          })
          .catch(() => {
            /* local preference still applies */
          })
      }
    },
    [updateUser],
  )

  // Apply the account's saved theme when the visitor has no local choice yet.
  useEffect(() => {
    if (!user) return
    if (readStoredTheme()) return
    const preferred = user.preferences.theme
    setTheme(isTheme(preferred) ? preferred : DEFAULT_THEME, { persist: false })
  }, [user?.id, setTheme])

  const toggleTheme = useCallback(() => {
    const next: Theme = getThemeOption(themeRef.current)?.mode === 'dark' ? 'light' : 'dark'
    setTheme(next)
  }, [setTheme])

  const mode: ThemeMode = getThemeOption(theme)?.mode ?? 'dark'
  const value = useMemo(() => ({ theme, mode, setTheme, toggleTheme }), [theme, mode, setTheme, toggleTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside ThemeProvider')
  return context
}
