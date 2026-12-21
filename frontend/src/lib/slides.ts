import JSZip from 'jszip'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PDFDocumentProxy } from 'pdfjs-dist'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export type SlideDeckKind = 'pdf' | 'pptx'

export const SLIDE_MAX_BYTES = 50 * 1024 * 1024
export const SLIDE_ACCEPT = '.pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation'

export interface PptxParagraph {
  text: string
  fontSizeCqw: number
  bold: boolean
  align: 'left' | 'center' | 'right'
  color: string
}

export interface PptxTextShape {
  x: number
  y: number
  w: number
  h: number
  paragraphs: PptxParagraph[]
}

export interface PptxImageShape {
  x: number
  y: number
  w: number
  h: number
  src: string
}

export interface PptxSlide {
  boxes: PptxTextShape[]
  images: PptxImageShape[]
  background: string
  text: string
}

export interface PptxDeck {
  widthEmu: number
  heightEmu: number
  slides: PptxSlide[]
}

export interface SlideDeckSource {
  id: string
  name: string
  size: number
  createdAt: number
  file: Blob
}

export interface LoadedSlideDeck extends SlideDeckSource {
  kind: SlideDeckKind
  slideCount: number
  pptx?: PptxDeck
  pdf?: PDFDocumentProxy
  slideTexts: string[]
  textExtracting: boolean
  textComplete: boolean
}

export function slideKindForName(name: string): SlideDeckKind | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.pdf')) return 'pdf'
  if (lower.endsWith('.pptx')) return 'pptx'
  return null
}

export function formatSlideBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

export async function validateSlideFile(file: File): Promise<{ ok: true; kind: SlideDeckKind } | { ok: false; message: string }> {
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.ppt')) {
    return {
      ok: false,
      message: 'Legacy PowerPoint (.ppt) files are not supported. Open the file in PowerPoint and use “Save As” to save it as .pptx or PDF, then upload it again.',
    }
  }
  const kind = slideKindForName(file.name)
  if (!kind) {
    return { ok: false, message: 'Unsupported file type. Please choose a PDF or PowerPoint (.pptx) presentation.' }
  }
  if (file.size === 0) {
    return { ok: false, message: 'This file is empty. Please choose another file.' }
  }
  if (file.size > SLIDE_MAX_BYTES) {
    return {
      ok: false,
      message: `This file is too large (${formatSlideBytes(file.size)}). The maximum size for lecture slides is ${formatSlideBytes(SLIDE_MAX_BYTES)}.`,
    }
  }
  try {
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
    if (kind === 'pdf') {
      const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46
      if (!isPdf) return { ok: false, message: 'This file does not look like a valid PDF. Please export it again as PDF.' }
    } else {
      const isZip = head[0] === 0x50 && head[1] === 0x4b
      if (!isZip) {
        return { ok: false, message: 'This file does not look like a valid PowerPoint (.pptx) presentation. Try saving it again as .pptx or PDF.' }
      }
    }
  } catch {
    return { ok: false, message: 'Could not read this file. Please try choosing it again.' }
  }
  return { ok: true, kind }
}

export function createDeckSource(file: File, kind: SlideDeckKind): SlideDeckSource {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return {
    id: random,
    name: file.name.slice(0, 160) || `Lecture slides.${kind}`,
    size: file.size,
    createdAt: Date.now(),
    file,
  }
}

export async function loadSlideDeck(source: SlideDeckSource, kind: SlideDeckKind): Promise<LoadedSlideDeck> {
  const deck: LoadedSlideDeck = {
    ...source,
    kind,
    slideCount: 0,
    slideTexts: [],
    textExtracting: false,
    textComplete: false,
  }
  if (kind === 'pdf') {
    const data = await source.file.arrayBuffer()
    const pdf = await pdfjsLib.getDocument({ data }).promise
    if (!pdf.numPages) {
      await pdf.loadingTask.destroy()
      throw new Error('This PDF has no pages.')
    }
    deck.pdf = pdf
    deck.slideCount = pdf.numPages
    deck.slideTexts = Array.from({ length: pdf.numPages }, () => '')
    return deck
  }
  const pptx = await parsePptx(source.file)
  if (pptx.slides.length === 0) {
    throw new Error('No slides were found in this PowerPoint file.')
  }
  deck.pptx = pptx
  deck.slideCount = pptx.slides.length
  deck.slideTexts = pptx.slides.map((slide) => slide.text)
  deck.textComplete = true
  return deck
}

export function disposeSlideDeck(deck: LoadedSlideDeck | null): void {
  if (!deck) return
  if (deck.pptx) {
    for (const slide of deck.pptx.slides) {
      for (const image of slide.images) {
        try {
          URL.revokeObjectURL(image.src)
        } catch {
          /* already revoked */
        }
      }
    }
  }
  if (deck.pdf) {
    deck.pdf.loadingTask.destroy().catch(() => undefined)
  }
}

export async function extractPdfSlideTexts(
  deck: LoadedSlideDeck,
  onUpdate: (texts: string[]) => void,
  isCancelled: () => boolean,
  limitPages = 120,
): Promise<void> {
  const pdf = deck.pdf
  if (!pdf) return
  deck.textExtracting = true
  const total = Math.min(pdf.numPages, limitPages)
  const texts = deck.slideTexts.slice()
  try {
    for (let number = 1; number <= total; number += 1) {
      if (isCancelled()) return
      try {
        const page = await pdf.getPage(number)
        const content = await page.getTextContent()
        const text = (content.items as { str?: string }[])
          .map((item) => (typeof item.str === 'string' ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim()
        texts[number - 1] = text.slice(0, 6000)
      } catch {
        texts[number - 1] = ''
      }
      if (isCancelled()) return
      if (number === 1 || number % 3 === 0 || number === total) {
        deck.slideTexts = texts.slice()
        onUpdate(deck.slideTexts)
      }
      if (number % 4 === 0) await new Promise((resolve) => window.setTimeout(resolve, 0))
    }
    deck.textComplete = true
    deck.slideTexts = texts.slice()
    onUpdate(deck.slideTexts)
  } finally {
    deck.textExtracting = false
  }
}

/* ------------------------------------------------------------------ PPTX */

const EMU_PER_PT = 12700
const DEFAULT_SLIDE_W = 12192000
const DEFAULT_SLIDE_H = 6858000

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

interface PptxRels {
  byId: Map<string, { target: string; type: string }>
}

const IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  webp: 'image/webp',
}

function parseXml(text: string): Document {
  return new DOMParser().parseFromString(text, 'application/xml')
}

function childEl(el: Element | null | undefined, local: string): Element | null {
  if (!el) return null
  for (const node of Array.from(el.children)) {
    if (node.localName === local) return node
  }
  return null
}

function childEls(el: Element | null | undefined, local: string): Element[] {
  if (!el) return []
  return Array.from(el.children).filter((node) => node.localName === local)
}

function attrNum(el: Element | null | undefined, attr: string, fallback = 0): number {
  const raw = el?.getAttribute(attr)
  if (raw == null || raw === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

function resolveZipPath(partPath: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const parts = partPath.split('/')
  parts.pop()
  for (const piece of target.split('/')) {
    if (!piece || piece === '.') continue
    if (piece === '..') parts.pop()
    else parts.push(piece)
  }
  return parts.join('/')
}

async function readRels(zip: JSZip, partPath: string): Promise<PptxRels> {
  const parts = partPath.split('/')
  const file = parts.pop()!
  const relsPath = `${parts.join('/')}/_rels/${file}.rels`
  const entry = zip.file(relsPath)
  const byId = new Map<string, { target: string; type: string }>()
  if (!entry) return { byId }
  try {
    const doc = parseXml(await entry.async('string'))
    for (const rel of Array.from(doc.getElementsByTagNameNS('*', 'Relationship'))) {
      const id = rel.getAttribute('Id')
      const target = rel.getAttribute('Target')
      const type = rel.getAttribute('Type') ?? ''
      const mode = rel.getAttribute('TargetMode')
      if (!id || !target || mode === 'External') continue
      byId.set(id, { target: resolveZipPath(partPath, target), type })
    }
  } catch {
    /* unreadable rels: continue without them */
  }
  return { byId }
}

function readXfrm(xfrm: Element | null): Rect | null {
  if (!xfrm) return null
  const off = childEl(xfrm, 'off')
  const ext = childEl(xfrm, 'ext')
  if (!off || !ext) return null
  const w = attrNum(ext, 'cx')
  const h = attrNum(ext, 'cy')
  if (w <= 0 || h <= 0) return null
  return { x: attrNum(off, 'x'), y: attrNum(off, 'y'), w, h }
}

function placeholderKey(ph: Element | null): string {
  if (!ph) return ''
  const idx = ph.getAttribute('idx')
  if (idx != null && idx !== '') return `idx:${idx}`
  const type = ph.getAttribute('type') || 'body'
  return `type:${type}`
}

function placeholderType(ph: Element | null): string {
  if (!ph) return ''
  const type = ph.getAttribute('type') || 'body'
  if (type === 'ctrTitle') return 'title'
  if (type === 'subTitle') return 'body'
  return type
}

function shapePlaceholder(shape: Element): Element | null {
  const nv = shape.localName === 'pic' ? childEl(shape, 'nvPicPr') : childEl(shape, 'nvSpPr')
  return childEl(childEl(nv, 'nvPr'), 'ph')
}

function shapeXfrm(shape: Element): Element | null {
  const name = shape.localName
  if (name === 'graphicFrame') return childEl(shape, 'xfrm')
  if (name === 'grpSp') return childEl(childEl(shape, 'grpSpPr'), 'xfrm')
  return childEl(childEl(shape, 'spPr'), 'xfrm')
}

function parsePlaceholderRects(doc: Document, fallback?: Map<string, Rect>): Map<string, Rect> {
  const map = new Map<string, Rect>()
  for (const shape of Array.from(doc.getElementsByTagNameNS('*', 'sp'))) {
    const ph = shapePlaceholder(shape)
    if (!ph) continue
    let rect = readXfrm(shapeXfrm(shape))
    if (!rect && fallback) {
      rect = fallback.get(placeholderKey(ph)) ?? fallback.get(`type:${placeholderType(ph)}`) ?? null
    }
    if (!rect) continue
    const idx = ph.getAttribute('idx')
    if (idx != null && idx !== '') map.set(`idx:${idx}`, rect)
    const type = placeholderType(ph)
    if (!map.has(`type:${type}`)) map.set(`type:${type}`, rect)
    if (type === 'title' && !map.has('type:ctrTitle')) map.set('type:ctrTitle', rect)
    if (type === 'body' && !map.has('type:subTitle')) map.set('type:subTitle', rect)
  }
  return map
}

function schemeColor(name: string): string | null {
  switch (name) {
    case 'tx1':
    case 'dk1':
      return '#111827'
    case 'bg1':
    case 'lt1':
      return '#ffffff'
    case 'tx2':
    case 'dk2':
      return '#374151'
    default:
      return null
  }
}

function runColor(rPr: Element | null): string | null {
  const fill = childEl(rPr, 'solidFill')
  if (!fill) return null
  const srgb = childEl(fill, 'srgbClr')
  if (srgb?.getAttribute('val')) return `#${srgb.getAttribute('val')}`
  const scheme = childEl(fill, 'schemeClr')
  if (scheme?.getAttribute('val')) return schemeColor(scheme.getAttribute('val')!)
  return null
}

interface TextExtractionDefaults {
  isTitle: boolean
  isSubtitle: boolean
  compact: boolean
}

function paragraphRunProps(paragraph: Element): { size?: number; bold?: boolean; color?: string } {
  for (const node of Array.from(paragraph.children)) {
    if (node.localName !== 'r' && node.localName !== 'fld') continue
    const rPr = childEl(node, 'rPr')
    const size = attrNum(rPr, 'sz', 0)
    const bold = rPr?.getAttribute('b') === '1' || rPr?.getAttribute('b') === 'true'
    const color = runColor(rPr)
    if (size || bold || color) return { size: size || undefined, bold: bold || undefined, color: color ?? undefined }
  }
  const pPr = childEl(paragraph, 'pPr')
  const endSize = attrNum(childEl(paragraph, 'endParaRPr'), 'sz', 0) || attrNum(childEl(pPr, 'defRPr'), 'sz', 0)
  return { size: endSize || undefined }
}

function extractParagraphs(textBody: Element, defaults: TextExtractionDefaults, slideWidthEmu: number, maxWidthEmu: number): PptxParagraph[] {
  const paragraphs: PptxParagraph[] = []
  for (const paragraph of childEls(textBody, 'p')) {
    let text = ''
    for (const node of Array.from(paragraph.children)) {
      if (node.localName === 'r' || node.localName === 'fld') {
        const t = childEl(node, 't')
        if (t?.textContent) text += t.textContent
      } else if (node.localName === 'br') {
        text += '\n'
      }
    }
    const cleaned = text.replace(/[ \t]+\n/g, '\n').trim()
    if (!cleaned) continue
    const pPr = childEl(paragraph, 'pPr')
    const algn = pPr?.getAttribute('algn') ?? 'l'
    const align: PptxParagraph['align'] = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left'
    const props = paragraphRunProps(paragraph)
    let sizePt = props.size ? props.size / 100 : defaults.compact ? 12 : defaults.isTitle ? 32 : defaults.isSubtitle ? 20 : 18
    if (sizePt < 6) sizePt = 6
    if (sizePt > 96) sizePt = 96
    // If the author did not set a font size, keep long text readable inside narrow boxes.
    if (!props.size && !defaults.isTitle && !defaults.compact) {
      const longest = Math.max(...cleaned.split('\n').map((line) => line.length), 1)
      const boxWidthPt = (maxWidthEmu / EMU_PER_PT) || 1
      const fitPt = Math.floor((boxWidthPt * 0.92) / (longest * 0.52))
      if (fitPt < sizePt) sizePt = Math.max(10, fitPt)
    }
    const fontSizeCqw = (sizePt * EMU_PER_PT * 100) / slideWidthEmu
    paragraphs.push({
      text: cleaned,
      fontSizeCqw: Math.round(fontSizeCqw * 1000) / 1000,
      bold: Boolean(props.bold),
      align,
      color: props.color ?? (defaults.isTitle ? '#111827' : '#1f2937'),
    })
  }
  return paragraphs
}

async function parsePptx(file: Blob): Promise<PptxDeck> {
  const zip = await JSZip.loadAsync(file)
  const presentationEntry = zip.file('ppt/presentation.xml')
  if (!presentationEntry) {
    throw new Error('This file is not a valid PowerPoint presentation (presentation.xml is missing).')
  }
  const presentationDoc = parseXml(await presentationEntry.async('string'))
  const sldSz = presentationDoc.getElementsByTagNameNS('*', 'sldSz')[0]
  const widthEmu = attrNum(sldSz, 'cx', DEFAULT_SLIDE_W) || DEFAULT_SLIDE_W
  const heightEmu = attrNum(sldSz, 'cy', DEFAULT_SLIDE_H) || DEFAULT_SLIDE_H

  const slidePaths = Object.keys(zip.files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml$/)?.[1] ?? 0)
      const nb = Number(b.match(/slide(\d+)\.xml$/)?.[1] ?? 0)
      return na - nb
    })

  const layoutCache = new Map<string, Map<string, Rect>>()
  const masterCache = new Map<string, Map<string, Rect>>()
  const mediaUrls = new Map<string, string>()

  const loadLayoutPlaceholders = async (layoutPath: string): Promise<Map<string, Rect>> => {
    const cached = layoutCache.get(layoutPath)
    if (cached) return cached
    const entry = zip.file(layoutPath)
    if (!entry) return new Map()
    const doc = parseXml(await entry.async('string'))
    const rels = await readRels(zip, layoutPath)
    let masterMap: Map<string, Rect> | undefined
    for (const rel of rels.byId.values()) {
      if (rel.type.endsWith('/slideMaster')) {
        const masterEntry = zip.file(rel.target)
        if (masterEntry) {
          const cachedMaster = masterCache.get(rel.target)
          if (cachedMaster) masterMap = cachedMaster
          else {
            const masterDoc = parseXml(await masterEntry.async('string'))
            const map = parsePlaceholderRects(masterDoc)
            masterCache.set(rel.target, map)
            masterMap = map
          }
        }
        break
      }
    }
    const map = parsePlaceholderRects(doc, masterMap)
    layoutCache.set(layoutPath, map)
    return map
  }

  // Preload media used by slides so the synchronous walker can create blob URLs.
  const slides: PptxSlide[] = []
  for (const slidePath of slidePaths) {
    const entry = zip.file(slidePath)
    if (!entry) continue
    const doc = parseXml(await entry.async('string'))
    const rels = await readRels(zip, slidePath)
    let layoutPlaceholders = new Map<string, Rect>()
    for (const rel of rels.byId.values()) {
      if (rel.type.endsWith('/slideLayout')) {
        layoutPlaceholders = await loadLayoutPlaceholders(rel.target)
        break
      }
    }
    const pendingImages: { rect: Rect; path: string }[] = []
    const mediaForSlide: string[] = []
    for (const rel of rels.byId.values()) {
      if (/\.(png|jpe?g|gif|bmp|svg|webp)$/i.test(rel.target) && zip.file(rel.target)) {
        mediaForSlide.push(rel.target)
      }
    }
    for (const mediaPath of mediaForSlide) {
      if (mediaUrls.has(mediaPath)) continue
      const mediaEntry = zip.file(mediaPath)
      if (!mediaEntry) continue
      const ext = mediaPath.split('.').pop()?.toLowerCase() ?? 'png'
      const mime = IMAGE_MIME[ext] ?? 'image/png'
      const buffer = await mediaEntry.async('arraybuffer')
      mediaUrls.set(mediaPath, URL.createObjectURL(new Blob([buffer], { type: mime })))
    }
    const slide = parsePptxSlideWithMedia(doc, rels, layoutPlaceholders, widthEmu, heightEmu, mediaUrls)
    slides.push(slide)
  }

  return { widthEmu, heightEmu, slides }
}

function parsePptxSlideWithMedia(
  doc: Document,
  rels: PptxRels,
  layoutPlaceholders: Map<string, Rect>,
  slideWidthEmu: number,
  slideHeightEmu: number,
  mediaUrls: Map<string, string>,
): PptxSlide {
  const root = doc.documentElement
  const cSld = childEl(root, 'cSld')
  const spTree = childEl(cSld, 'spTree')
  const boxes: PptxTextShape[] = []
  const flowBoxes: PptxTextShape[] = []
  const images: PptxImageShape[] = []
  let background = '#ffffff'

  const bgPr = childEl(childEl(cSld, 'bg'), 'bgPr')
  const bgFill = childEl(bgPr, 'solidFill')
  const bgColor = childEl(bgFill, 'srgbClr')?.getAttribute('val')
  if (bgColor) background = `#${bgColor}`
  else if (childEl(bgPr, 'gradFill')) {
    const gradColors = Array.from(childEl(bgPr, 'gradFill')!.getElementsByTagNameNS('*', 'srgbClr'))
    const first = gradColors[0]?.getAttribute('val')
    if (first) background = `#${first}`
  }

  const toPct = (rect: Rect): Rect => ({
    x: (rect.x / slideWidthEmu) * 100,
    y: (rect.y / slideHeightEmu) * 100,
    w: (rect.w / slideWidthEmu) * 100,
    h: (rect.h / slideHeightEmu) * 100,
  })

  const resolveShapeRect = (shape: Element): Rect | null => {
    const own = readXfrm(shapeXfrm(shape))
    if (own) return own
    const ph = shapePlaceholder(shape)
    if (!ph) return null
    return (
      layoutPlaceholders.get(placeholderKey(ph)) ??
      layoutPlaceholders.get(`type:${placeholderType(ph)}`) ??
      layoutPlaceholders.get('type:body') ??
      null
    )
  }

  const walk = (container: Element, mapRect: (rect: Rect) => Rect): void => {
    for (const node of Array.from(container.children)) {
      const name = node.localName
      if (name === 'sp') {
        const rect = resolveShapeRect(node)
        const ph = shapePlaceholder(node)
        const phType = ph ? placeholderType(ph) : ''
        const txBody = childEl(node, 'txBody')
        if (!txBody) continue
        const mapped = rect ? mapRect(rect) : null
        const paragraphs = extractParagraphs(
          txBody,
          { isTitle: phType === 'title' || phType === 'ctrTitle', isSubtitle: phType === 'subTitle', compact: false },
          slideWidthEmu,
          mapped?.w ?? slideWidthEmu * 0.7,
        )
        if (paragraphs.length === 0) continue
        if (mapped) boxes.push({ ...toPct(mapped), paragraphs })
        else flowBoxes.push({ x: 6, y: 0, w: 88, h: 0, paragraphs })
      } else if (name === 'graphicFrame') {
        const rect = readXfrm(childEl(node, 'xfrm'))
        const mapped = rect ? mapRect(rect) : null
        const paragraphs: PptxParagraph[] = []
        for (const p of Array.from(node.getElementsByTagNameNS('*', 'p'))) {
          const text = Array.from(p.getElementsByTagNameNS('*', 't'))
            .map((t) => t.textContent ?? '')
            .join('')
            .trim()
          if (!text) continue
          const rPr = p.getElementsByTagNameNS('*', 'rPr')[0] ?? null
          const sizeAttr = attrNum(rPr, 'sz', 0)
          const sizePt = sizeAttr ? sizeAttr / 100 : 12
          paragraphs.push({
            text,
            fontSizeCqw: Math.round(((sizePt * EMU_PER_PT * 100) / slideWidthEmu) * 1000) / 1000,
            bold: false,
            align: 'left',
            color: '#1f2937',
          })
        }
        if (paragraphs.length === 0) continue
        if (mapped) boxes.push({ ...toPct(mapped), paragraphs })
        else flowBoxes.push({ x: 6, y: 0, w: 88, h: 0, paragraphs })
      } else if (name === 'pic') {
        const rect = resolveShapeRect(node)
        if (!rect) continue
        const mapped = mapRect(rect)
        const blip = node.getElementsByTagNameNS('*', 'blip')[0]
        if (!blip) continue
        let embed = ''
        for (const attribute of Array.from(blip.attributes)) {
          if (attribute.localName === 'embed') {
            embed = attribute.value
            break
          }
        }
        const target = embed ? rels.byId.get(embed)?.target : ''
        const url = target ? mediaUrls.get(target) : ''
        if (!url) continue
        images.push({ ...toPct(mapped), src: url })
      } else if (name === 'grpSp') {
        const gx = childEl(childEl(node, 'grpSpPr'), 'xfrm')
        const gOff = childEl(gx, 'off')
        const gExt = childEl(gx, 'ext')
        const chOff = childEl(gx, 'chOff')
        const chExt = childEl(gx, 'chExt')
        const gx0 = attrNum(gOff, 'x')
        const gy0 = attrNum(gOff, 'y')
        const gw = attrNum(gExt, 'cx')
        const gh = attrNum(gExt, 'cy')
        const cx0 = attrNum(chOff, 'x')
        const cy0 = attrNum(chOff, 'y')
        const cw = attrNum(chExt, 'cx')
        const ch = attrNum(chExt, 'cy')
        if (gw > 0 && gh > 0 && cw > 0 && ch > 0) {
          const sx = gw / cw
          const sy = gh / ch
          walk(node, (r) => mapRect({ x: gx0 + (r.x - cx0) * sx, y: gy0 + (r.y - cy0) * sy, w: r.w * sx, h: r.h * sy }))
        } else {
          walk(node, mapRect)
        }
      } else if (name === 'AlternateContent') {
        const branch = childEl(node, 'Choice') ?? childEl(node, 'Fallback')
        if (branch) walk(branch, mapRect)
      }
    }
  }

  if (spTree) walk(spTree, (rect) => rect)

  if (flowBoxes.length > 0) {
    const startY = 8
    const available = 84
    const slot = available / flowBoxes.length
    flowBoxes.forEach((box, index) => {
      const tallest = box.paragraphs.reduce((sum, paragraph) => sum + paragraph.fontSizeCqw * 2.2, 0)
      const height = Math.min(slot - 2, Math.max(6, tallest))
      boxes.push({ ...box, y: startY + index * slot, h: Math.max(6, height) })
    })
  }

  const ordered = [...boxes].sort((a, b) => (Math.abs(a.y - b.y) > 3 ? a.y - b.y : a.x - b.x))
  const text = ordered
    .map((box) => box.paragraphs.map((paragraph) => paragraph.text).join('\n'))
    .filter(Boolean)
    .join('\n')
    .slice(0, 8000)

  return { boxes, images, background, text }
}
