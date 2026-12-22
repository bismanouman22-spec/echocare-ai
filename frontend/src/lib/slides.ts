import JSZip from 'jszip'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PDFDocumentProxy } from 'pdfjs-dist'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export type SlideDeckKind =
  | 'pdf'
  | 'pptx'
  | 'docx'
  | 'xlsx'
  | 'txt'
  | 'md'
  | 'csv'
  | 'rtf'
  | 'png'
  | 'jpg'
  | 'jpeg'
  | 'webp'
  | 'gif'

export const SLIDE_MAX_BYTES = 50 * 1024 * 1024
export const SLIDE_ACCEPT =
  '.pdf,.pptx,.docx,.xlsx,.txt,.md,.markdown,.csv,.rtf,.png,.jpg,.jpeg,.webp,.gif,' +
  'application/pdf,' +
  'application/vnd.openxmlformats-officedocument.presentationml.presentation,' +
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document,' +
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,' +
  'text/plain,text/markdown,text/csv,application/rtf,image/png,image/jpeg,image/webp,image/gif'

const KIND_LABELS: Record<SlideDeckKind, string> = {
  pdf: 'PDF document',
  pptx: 'PowerPoint presentation',
  docx: 'Word document',
  xlsx: 'Excel workbook',
  txt: 'Text document',
  md: 'Markdown document',
  csv: 'CSV spreadsheet',
  rtf: 'Rich text document',
  png: 'PNG image',
  jpg: 'JPEG image',
  jpeg: 'JPEG image',
  webp: 'WEBP image',
  gif: 'GIF image',
}

export function slideKindLabel(kind: SlideDeckKind): string {
  return KIND_LABELS[kind] ?? kind.toUpperCase()
}

export function slideMime(kind: SlideDeckKind): string {
  if (kind === 'pdf') return 'application/pdf'
  if (kind === 'pptx') return 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  if (kind === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  if (kind === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  if (kind === 'md') return 'text/markdown'
  if (kind === 'csv') return 'text/csv'
  if (kind === 'rtf') return 'application/rtf'
  if (kind === 'txt') return 'text/plain'
  return `image/${kind === 'jpg' ? 'jpeg' : kind}`
}

export const IMAGE_KINDS: SlideDeckKind[] = ['png', 'jpg', 'jpeg', 'webp', 'gif']

export function isImageKind(kind: SlideDeckKind): boolean {
  return IMAGE_KINDS.includes(kind)
}

export type DocBlock =
  | { type: 'heading'; text: string; level: 1 | 2 | 3 }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[]; ordered: boolean }
  | { type: 'table'; rows: string[][]; header: boolean }
  | { type: 'text'; text: string }

export interface DocPage {
  title?: string
  blocks: DocBlock[]
}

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
  doc?: DocPage[]
  imageUrl?: string
  slideTexts: string[]
  textExtracting: boolean
  textComplete: boolean
}

export function slideKindForName(name: string): SlideDeckKind | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.pdf')) return 'pdf'
  if (lower.endsWith('.pptx')) return 'pptx'
  if (lower.endsWith('.docx')) return 'docx'
  if (lower.endsWith('.xlsx')) return 'xlsx'
  if (lower.endsWith('.txt')) return 'txt'
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md'
  if (lower.endsWith('.csv')) return 'csv'
  if (lower.endsWith('.rtf')) return 'rtf'
  if (lower.endsWith('.png')) return 'png'
  if (lower.endsWith('.jpg')) return 'jpg'
  if (lower.endsWith('.jpeg')) return 'jpeg'
  if (lower.endsWith('.webp')) return 'webp'
  if (lower.endsWith('.gif')) return 'gif'
  return null
}

export function formatSlideBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

export async function validateSlideFile(file: File): Promise<{ ok: true; kind: SlideDeckKind } | { ok: false; message: string }> {
  const lower = file.name.toLowerCase()
  const legacy: Record<string, string> = {
    '.ppt': 'Legacy PowerPoint (.ppt) files are not supported. Open the file in PowerPoint and use “Save As” to save it as .pptx or PDF, then upload it again.',
    '.doc': 'Legacy Word (.doc) files are not supported. Open the file in Word and save it as .docx or PDF, then upload it again.',
    '.xls': 'Legacy Excel (.xls) files are not supported. Open the file in Excel and save it as .xlsx or PDF, then upload it again.',
  }
  for (const [ext, message] of Object.entries(legacy)) {
    if (lower.endsWith(ext)) return { ok: false, message }
  }
  const kind = slideKindForName(file.name)
  if (!kind) {
    return {
      ok: false,
      message:
        'Unsupported file type. Please choose a PDF, PowerPoint (.pptx), Word (.docx), Excel (.xlsx), text, Markdown, CSV, RTF or an image (PNG, JPG, WEBP, GIF).',
    }
  }
  if (file.size === 0) {
    return { ok: false, message: 'This file is empty. Please choose another file.' }
  }
  if (file.size > SLIDE_MAX_BYTES) {
    return {
      ok: false,
      message: `This file is too large (${formatSlideBytes(file.size)}). The maximum size for classroom documents is ${formatSlideBytes(SLIDE_MAX_BYTES)}.`,
    }
  }
  try {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
    if (kind === 'pdf') {
      const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46
      if (!isPdf) return { ok: false, message: 'This file does not look like a valid PDF. Please export it again as PDF.' }
    } else if (kind === 'pptx' || kind === 'docx' || kind === 'xlsx') {
      if (head[0] !== 0x50 || head[1] !== 0x4b) {
        return { ok: false, message: `This file does not look like a valid ${slideKindLabel(kind)}. Try saving it again from its original app.` }
      }
    } else if (kind === 'png') {
      if (!(head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47)) {
        return { ok: false, message: 'This file does not look like a valid PNG image.' }
      }
    } else if (kind === 'jpg' || kind === 'jpeg') {
      if (!(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        return { ok: false, message: 'This file does not look like a valid JPEG image.' }
      }
    } else if (kind === 'gif') {
      const sig = String.fromCharCode(head[0], head[1], head[2], head[3])
      if (sig !== 'GIF8' && sig !== 'GIF9') return { ok: false, message: 'This file does not look like a valid GIF image.' }
    } else if (kind === 'webp') {
      const riff = String.fromCharCode(head[0], head[1], head[2], head[3])
      const webp = String.fromCharCode(head[8], head[9], head[10], head[11])
      if (riff !== 'RIFF' || webp !== 'WEBP') return { ok: false, message: 'This file does not look like a valid WEBP image.' }
    } else if (kind === 'rtf') {
      const start = new TextDecoder().decode(head).trimStart()
      if (!start.startsWith('{\\rtf')) return { ok: false, message: 'This file does not look like a valid RTF document.' }
    } else if (head.includes(0)) {
      return { ok: false, message: 'This file does not look like readable text. Save it as UTF-8 text or PDF and upload again.' }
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
    name: file.name.slice(0, 160) || `Class document.${kind}`,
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
  if (kind === 'pptx') {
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
  if (isImageKind(kind)) {
    deck.imageUrl = URL.createObjectURL(source.file)
    deck.slideCount = 1
    deck.slideTexts = ['']
    deck.textComplete = true
    return deck
  }
  let pages: DocPage[]
  if (kind === 'docx') pages = await parseDocx(source.file)
  else if (kind === 'xlsx') pages = await parseXlsx(source.file)
  else if (kind === 'md') pages = parseMarkdownPages(await source.file.text())
  else if (kind === 'csv') pages = parseCsvPages(await source.file.text())
  else if (kind === 'rtf') pages = textToPages(rtfToText(await source.file.text()))
  else pages = textToPages(await source.file.text())
  if (pages.length === 0) pages = [{ blocks: [{ type: 'paragraph', text: 'This document is empty.' }] }]
  deck.doc = pages
  deck.slideCount = pages.length
  deck.slideTexts = pages.map(docPageText)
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
  if (deck.imageUrl) {
    try {
      URL.revokeObjectURL(deck.imageUrl)
    } catch {
      /* already revoked */
    }
  }
  if (deck.pdf) {
    deck.pdf.loadingTask.destroy().catch(() => undefined)
  }
}

function docPageText(page: DocPage): string {
  const parts: string[] = []
  for (const block of page.blocks) {
    if (block.type === 'heading' || block.type === 'paragraph' || block.type === 'text') parts.push(block.text)
    else if (block.type === 'list') parts.push(block.items.join('\n'))
    else parts.push(block.rows.map((row) => row.join(' | ')).join('\n'))
  }
  return parts.join('\n').replace(/\s+/g, ' ').trim().slice(0, 6000)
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

/* ------------------------------------------------------- document parsing */

function blockLines(block: DocBlock): number {
  if (block.type === 'heading') return 3
  if (block.type === 'paragraph') return Math.max(1, Math.ceil(block.text.length / 88)) + 1
  if (block.type === 'text') return block.text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 96)), 0) + 1
  if (block.type === 'list') return block.items.reduce((sum, item) => sum + Math.max(1, Math.ceil(item.length / 84)), 0) + 1
  return block.rows.length + 2
}

function explodeLargeTables(blocks: DocBlock[], maxRows = 22): DocBlock[] {
  const result: DocBlock[] = []
  for (const block of blocks) {
    if (block.type !== 'table' || block.rows.length <= maxRows + 1) {
      result.push(block)
      continue
    }
    const header = block.header ? block.rows[0] : null
    const body = block.header ? block.rows.slice(1) : block.rows
    for (let index = 0; index < body.length; index += maxRows) {
      const chunk = body.slice(index, index + maxRows)
      result.push({ type: 'table', rows: header ? [header, ...chunk] : chunk, header: Boolean(header) })
    }
  }
  return result
}

function paginateBlocks(blocks: DocBlock[], maxLines = 34): DocPage[] {
  const pages: DocPage[] = []
  let current: DocBlock[] = []
  let lines = 0
  const flush = () => {
    if (current.length > 0) {
      pages.push({ blocks: current })
      current = []
      lines = 0
    }
  }
  for (const block of explodeLargeTables(blocks)) {
    const needed = blockLines(block)
    if (current.length > 0 && lines + needed > maxLines) flush()
    current.push(block)
    lines += needed
  }
  flush()
  return pages
}

function streamIntoPages(blocks: DocBlock[], maxLines = 34): DocPage[] {
  // Explicit page breaks are represented with a sentinel paragraph.
  const segments: DocBlock[][] = [[]]
  for (const block of blocks) {
    if (block.type === 'paragraph' && block.text === '\f') segments.push([])
    else segments[segments.length - 1].push(block)
  }
  const pages: DocPage[] = []
  for (const segment of segments) {
    if (segment.length === 0) {
      if (segments.length === 1) pages.push({ blocks: [] })
      continue
    }
    pages.push(...paginateBlocks(segment, maxLines))
  }
  return pages
}

async function parseDocx(file: Blob): Promise<DocPage[]> {
  const zip = await JSZip.loadAsync(file)
  const entry = zip.file('word/document.xml')
  if (!entry) throw new Error('This file is not a valid Word document (word/document.xml is missing).')
  const doc = parseXml(await entry.async('string'))
  const body = doc.getElementsByTagNameNS('*', 'body')[0]
  if (!body) throw new Error('This Word document has no readable content.')

  const blocks: DocBlock[] = []
  let listBuffer: { ordered: boolean; items: string[] } | null = null
  const flushList = () => {
    if (listBuffer && listBuffer.items.length > 0) {
      blocks.push({ type: 'list', items: listBuffer.items, ordered: listBuffer.ordered })
    }
    listBuffer = null
  }

  const readParagraph = (p: Element): { text: string; pageBreak: boolean } => {
    let text = ''
    let pageBreak = false
    for (const run of Array.from(p.getElementsByTagNameNS('*', 'r'))) {
      for (const node of Array.from(run.children)) {
        const name = node.localName
        if (name === 't') text += node.textContent ?? ''
        else if (name === 'tab') text += '\t'
        else if (name === 'br') {
          if (node.getAttribute('type') === 'page') pageBreak = true
          else text += '\n'
        } else if (name === 'cr') text += '\n'
      }
    }
    return { text: text.replace(/[ \t]+\n/g, '\n').trim(), pageBreak }
  }

  for (const child of Array.from(body.children)) {
    const name = child.localName
    if (name === 'p') {
      const { text, pageBreak } = readParagraph(child)
      const pPr = childEl(child, 'pPr')
      const style = childEl(pPr, 'pStyle')?.getAttribute('val') ?? ''
      const isList = Boolean(childEl(pPr, 'numPr')) || /^List/i.test(style)
      if (text) {
        if (isList) {
          const ordered = /Number/i.test(style)
          if (!listBuffer || listBuffer.ordered !== ordered) {
            flushList()
            listBuffer = { ordered, items: [] }
          }
          listBuffer.items.push(text)
        } else {
          flushList()
          const heading = /^Heading\s*([1-6])$/i.exec(style) ?? /^Heading([1-6])$/i.exec(style)
          if (heading) {
            blocks.push({ type: 'heading', text, level: Math.min(3, Number(heading[1])) as 1 | 2 | 3 })
          } else if (/^Title$/i.test(style)) {
            blocks.push({ type: 'heading', text, level: 1 })
          } else if (/^Subtitle$/i.test(style)) {
            blocks.push({ type: 'heading', text, level: 2 })
          } else {
            blocks.push({ type: 'paragraph', text })
          }
        }
      }
      if (pageBreak) {
        flushList()
        blocks.push({ type: 'paragraph', text: '\f' })
      }
    } else if (name === 'tbl') {
      flushList()
      const rows: string[][] = []
      for (const tr of Array.from(child.children)) {
        if (tr.localName !== 'tr') continue
        const cells: string[] = []
        for (const tc of Array.from(tr.children)) {
          if (tc.localName !== 'tc') continue
          const cellParts = Array.from(tc.children)
            .filter((node) => node.localName === 'p')
            .map((p) => readParagraph(p).text)
            .filter(Boolean)
          cells.push(cellParts.join('\n'))
        }
        if (cells.some((cell) => cell.trim())) rows.push(cells)
      }
      if (rows.length > 0) {
        const width = Math.max(...rows.map((row) => row.length))
        blocks.push({ type: 'table', rows: rows.map((row) => [...row, ...Array(width - row.length).fill('')]), header: true })
      }
    }
  }
  flushList()
  return streamIntoPages(blocks, 34)
}

function columnIndex(ref: string): number {
  const letters = (ref.match(/^[A-Z]+/i)?.[0] ?? 'A').toUpperCase()
  let index = 0
  for (const char of letters) index = index * 26 + (char.charCodeAt(0) - 64)
  return Math.max(0, index - 1)
}

async function parseXlsx(file: Blob): Promise<DocPage[]> {
  const zip = await JSZip.loadAsync(file)
  const ssEntry = zip.file('xl/sharedStrings.xml')
  const shared: string[] = []
  if (ssEntry) {
    const ssDoc = parseXml(await ssEntry.async('string'))
    for (const si of Array.from(ssDoc.getElementsByTagNameNS('*', 'si'))) {
      shared.push(Array.from(si.getElementsByTagNameNS('*', 't')).map((t) => t.textContent ?? '').join(''))
    }
  }
  const wbEntry = zip.file('xl/workbook.xml')
  if (!wbEntry) throw new Error('This file is not a valid Excel workbook (xl/workbook.xml is missing).')
  const wbDoc = parseXml(await wbEntry.async('string'))
  const rels = await readRels(zip, 'xl/workbook.xml')
  const sheets = Array.from(wbDoc.getElementsByTagNameNS('*', 'sheet'))
  const pages: DocPage[] = []
  const maxColumns = 30
  const maxRowsPerPage = 20

  for (let sheetIndex = 0; sheetIndex < sheets.length; sheetIndex += 1) {
    const sheet = sheets[sheetIndex]
    const sheetName = sheet.getAttribute('name') || `Sheet ${sheetIndex + 1}`
    let rid = sheet.getAttribute('r:id') ?? ''
    if (!rid) {
      const relAttr = Array.from(sheet.attributes).find((attr) => attr.localName === 'id')
      rid = relAttr?.value ?? ''
    }
    let path = rid ? rels.byId.get(rid)?.target ?? '' : ''
    if (!path) path = `xl/worksheets/sheet${sheetIndex + 1}.xml`
    if (!path.startsWith('xl/')) path = `xl/${path.replace(/^\/+/, '')}`
    const sheetEntry = zip.file(path)
    if (!sheetEntry) continue
    const sheetDoc = parseXml(await sheetEntry.async('string'))
    const rows: string[][] = []
    for (const row of Array.from(sheetDoc.getElementsByTagNameNS('*', 'row'))) {
      const cells: string[] = []
      let nextColumn = 0
      for (const cell of Array.from(row.children)) {
        if (cell.localName !== 'c') continue
        const ref = cell.getAttribute('r')
        const column = ref ? columnIndex(ref) : nextColumn
        nextColumn = column + 1
        if (column >= maxColumns) continue
        const type = cell.getAttribute('t') || ''
        let value = ''
        if (type === 'inlineStr') {
          value = Array.from(cell.getElementsByTagNameNS('*', 't')).map((t) => t.textContent ?? '').join('')
        } else {
          const raw = childEl(cell, 'v')?.textContent ?? ''
          if (type === 's') value = shared[Number(raw)] ?? ''
          else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE'
          else value = raw
        }
        cells[column] = value.replace(/\s+/g, ' ').trim()
      }
      const compact: string[] = []
      for (let index = 0; index < maxColumns; index += 1) compact.push(cells[index] ?? '')
      let last = compact.length - 1
      while (last >= 0 && compact[last] === '') last -= 1
      if (last >= 0) rows.push(compact.slice(0, last + 1))
    }
    if (rows.length === 0) {
      pages.push({ title: sheetName, blocks: [{ type: 'paragraph', text: 'This sheet is empty.' }] })
      continue
    }
    const header = rows[0]
    const body = rows.slice(1)
    if (body.length === 0) {
      pages.push({ title: sheetName, blocks: [{ type: 'table', rows: [header], header: true }] })
      continue
    }
    const chunks = Math.ceil(body.length / maxRowsPerPage)
    for (let chunk = 0; chunk < chunks; chunk += 1) {
      const slice = body.slice(chunk * maxRowsPerPage, (chunk + 1) * maxRowsPerPage)
      pages.push({
        title: chunks > 1 ? `${sheetName} (${chunk + 1}/${chunks})` : sheetName,
        blocks: [{ type: 'table', rows: [header, ...slice], header: true }],
      })
    }
  }
  return pages
}

function textToPages(raw: string): DocPage[] {
  const text = raw.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').slice(0, 800000)
  const lines = text.split('\n')
  const pages: DocPage[] = []
  const linesPerPage = 42
  for (let index = 0; index < lines.length; index += linesPerPage) {
    const slice = lines.slice(index, index + linesPerPage)
    while (slice.length > 1 && slice[slice.length - 1].trim() === '' && index + linesPerPage >= lines.length) slice.pop()
    pages.push({ blocks: [{ type: 'text', text: slice.join('\n') }] })
    if (lines.length === 0) break
  }
  return pages
}

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .trim()
}

function parseMarkdownPages(raw: string): DocPage[] {
  const text = raw.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').slice(0, 600000)
  const blocks: DocBlock[] = []
  const paragraph: string[] = []
  let inCode = false
  let codeLines: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', text: cleanInlineMarkdown(paragraph.join(' ')) })
      paragraph.length = 0
    }
  }
  const flushList = () => {
    if (list && list.items.length > 0) blocks.push({ type: 'list', items: list.items, ordered: list.ordered })
    list = null
  }

  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (/^```/.test(trimmed)) {
      if (inCode) {
        blocks.push({ type: 'text', text: codeLines.join('\n') })
        codeLines = []
        inCode = false
      } else {
        flushParagraph()
        flushList()
        inCode = true
      }
      continue
    }
    if (inCode) {
      codeLines.push(line)
      continue
    }
    if (!trimmed) {
      flushParagraph()
      flushList()
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed)
    if (heading) {
      flushParagraph()
      flushList()
      blocks.push({ type: 'heading', text: cleanInlineMarkdown(heading[2]), level: Math.min(3, heading[1].length) as 1 | 2 | 3 })
      continue
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph()
      flushList()
      continue
    }
    const listMatch = /^([-*+]|\d+[.)])\s+(.*)$/.exec(trimmed)
    if (listMatch) {
      flushParagraph()
      const ordered = /\d/.test(listMatch[1])
      if (!list || list.ordered !== ordered) {
        flushList()
        list = { ordered, items: [] }
      }
      list.items.push(cleanInlineMarkdown(listMatch[2]))
      continue
    }
    if (/^>\s?/.test(trimmed)) {
      flushParagraph()
      flushList()
      blocks.push({ type: 'paragraph', text: cleanInlineMarkdown(trimmed.replace(/^>\s?/, '')) })
      continue
    }
    flushList()
    paragraph.push(trimmed)
  }
  if (inCode && codeLines.length > 0) blocks.push({ type: 'text', text: codeLines.join('\n') })
  flushParagraph()
  flushList()
  return paginateBlocks(blocks, 36)
}

function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').slice(0, 600000)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        field += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(field.trim())
      field = ''
    } else if (char === '\n') {
      row.push(field.trim())
      field = ''
      if (row.some((cell) => cell !== '')) rows.push(row)
      row = []
    } else {
      field += char
    }
  }
  row.push(field.trim())
  if (row.some((cell) => cell !== '')) rows.push(row)
  return rows
}

function parseCsvPages(raw: string): DocPage[] {
  const rows = parseCsvRows(raw)
  if (rows.length === 0) return [{ blocks: [{ type: 'paragraph', text: 'This CSV file is empty.' }] }]
  const maxColumns = 24
  const width = Math.min(maxColumns, Math.max(...rows.map((row) => row.length)))
  const clipped = rows.map((row) => {
    const line = row.slice(0, width)
    while (line.length < width) line.push('')
    return line
  })
  const header = clipped[0]
  const body = clipped.slice(1)
  if (body.length === 0) return [{ blocks: [{ type: 'table', rows: [header], header: true }] }]
  const pages: DocPage[] = []
  const rowsPerPage = 20
  const chunks = Math.ceil(body.length / rowsPerPage)
  for (let chunk = 0; chunk < chunks; chunk += 1) {
    const slice = body.slice(chunk * rowsPerPage, (chunk + 1) * rowsPerPage)
    pages.push({
      title: chunks > 1 ? `Rows ${chunk * rowsPerPage + 1}–${chunk * rowsPerPage + slice.length}` : undefined,
      blocks: [{ type: 'table', rows: [header, ...slice], header: true }],
    })
  }
  return pages
}

function rtfToText(raw: string): string {
  let text = raw.replace(/\r\n?/g, '\n')
  // Drop non-content destination groups (fonts, colours, styles, embedded objects).
  for (let pass = 0; pass < 4; pass += 1) {
    text = text.replace(
      /\{\\(fonttbl|colortbl|stylesheet|info|pict|object|header|footer|listtable|listoverridetable|themedata|colorschememapping|latentstyles|datastore)\b[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi,
      '',
    )
    text = text.replace(/\{\\\*[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '')
  }
  let out = ''
  let index = 0
  while (index < text.length) {
    const char = text[index]
    if (char === '{' || char === '}') {
      index += 1
      continue
    }
    if (char === '\\') {
      const next = text[index + 1]
      if (next === '\\' || next === '{' || next === '}') {
        out += next
        index += 2
        continue
      }
      if (next === '~') {
        out += '\u00a0'
        index += 2
        continue
      }
      if (next === "'") {
        const code = parseInt(text.slice(index + 2, index + 4), 16)
        if (!Number.isNaN(code)) out += String.fromCharCode(code)
        index += 4
        continue
      }
      const match = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(text.slice(index, index + 40))
      if (match) {
        const word = match[1].toLowerCase()
        const param = match[2] ? Number(match[2]) : null
        index += match[0].length
        if (word === 'par' || word === 'line') out += '\n'
        else if (word === 'tab') out += '\t'
        else if (word === 'u' && param != null) {
          const code = param < 0 ? param + 65536 : param
          out += String.fromCharCode(code)
          if (text[index] === '?') index += 1
          else if (text[index] === '\\' && text[index + 1] === "'") index += 4
        }
        continue
      }
      index += 2
      continue
    }
    out += char
    index += 1
  }
  return out
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
