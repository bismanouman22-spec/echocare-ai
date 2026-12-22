import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Presentation,
  Radio,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { RenderTask } from 'pdfjs-dist'
import type { DocBlock, DocPage, LoadedSlideDeck, PptxSlide, SlideDeckKind } from '../lib/slides'
import {
  IMAGE_KINDS,
  SLIDE_ACCEPT,
  SLIDE_MAX_BYTES,
  createDeckSource,
  extractPdfSlideTexts,
  formatSlideBytes,
  slideKindLabel,
  validateSlideFile,
} from '../lib/slides'
import type { StoredDeckMeta, StoredDeckRecord } from '../lib/slideStore'
import { deleteStoredDeck, getStoredDeck, listStoredDecks, saveStoredDeck } from '../lib/slideStore'
import { Alert, Spinner } from './ui'

const GLASS_BUTTON =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs font-semibold text-white/90 backdrop-blur transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-30'

function KindIcon({ kind, size = 15 }: { kind: SlideDeckKind; size?: number }) {
  if (kind === 'pptx') return <Presentation size={size} />
  if (kind === 'xlsx' || kind === 'csv') return <FileSpreadsheet size={size} />
  if (IMAGE_KINDS.includes(kind)) return <ImageIcon size={size} />
  return <FileText size={size} />
}

/* ------------------------------------------------------------- slide canvas */

function PptxSlideView({
  slide,
  width,
  height,
  label,
}: {
  slide: PptxSlide
  width: number
  height: number
  label: string
}) {
  const empty = slide.boxes.length === 0 && slide.images.length === 0
  return (
    <div
      role="group"
      aria-label={label}
      className="relative overflow-hidden rounded-lg shadow-[0_18px_50px_-18px_rgba(0,0,0,0.65)]"
      style={{ width, height, backgroundColor: slide.background, containerType: 'inline-size' }}
    >
      {slide.images.map((image, index) => (
        <img
          key={`${image.src}-${index}`}
          src={image.src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute select-none object-contain"
          style={{ left: `${image.x}%`, top: `${image.y}%`, width: `${image.w}%`, height: `${image.h}%` }}
        />
      ))}
      {slide.boxes.map((box, boxIndex) => (
        <div
          key={boxIndex}
          className="absolute overflow-hidden"
          style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }}
        >
          {box.paragraphs.map((paragraph, paragraphIndex) => (
            <p
              key={paragraphIndex}
              style={{
                margin: paragraphIndex === 0 ? 0 : '0.3em 0 0',
                fontSize: `${paragraph.fontSizeCqw}cqw`,
                fontWeight: paragraph.bold ? 700 : 400,
                textAlign: paragraph.align,
                color: paragraph.color,
                lineHeight: 1.22,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                fontFamily: 'Inter, "Segoe UI", Arial, sans-serif',
              }}
            >
              {paragraph.text}
            </p>
          ))}
        </div>
      ))}
      {empty && (
        <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm leading-6 text-slate-500">
          This slide has no extractable text or images.
          <br />
          It may contain drawings or SmartArt graphics.
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------- document page view */

function DocBlockView({ block }: { block: DocBlock }) {
  if (block.type === 'heading') {
    if (block.level === 1) {
      return <h1 className="text-[1.5em] font-extrabold leading-[1.25] tracking-tight text-slate-900">{block.text}</h1>
    }
    if (block.level === 2) {
      return <h2 className="text-[1.28em] font-bold leading-[1.3] tracking-tight text-slate-900">{block.text}</h2>
    }
    return <h3 className="text-[1.1em] font-bold leading-[1.35] text-slate-800">{block.text}</h3>
  }
  if (block.type === 'paragraph') {
    return <p className="whitespace-pre-wrap break-words leading-[1.65] text-slate-700">{block.text}</p>
  }
  if (block.type === 'list') {
    const items = block.items.map((item, index) => (
      <li key={index} className="whitespace-pre-wrap break-words pl-[.25em] leading-[1.55] text-slate-700">
        {item}
      </li>
    ))
    return block.ordered ? (
      <ol className="list-decimal space-y-[.3em] pl-[1.4em]">{items}</ol>
    ) : (
      <ul className="list-disc space-y-[.3em] pl-[1.4em]">{items}</ul>
    )
  }
  if (block.type === 'table') {
    const [first, ...rest] = block.rows
    const cellClass = 'whitespace-pre-wrap break-words border-t border-slate-100 px-2.5 py-1.5 align-top'
    return (
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full border-collapse text-left text-[.85em] leading-[1.45]">
          {block.header && first && (
            <thead>
              <tr>
                {first.map((cell, index) => (
                  <th key={index} className="whitespace-pre-wrap break-words border-b border-slate-200 bg-slate-50 px-2.5 py-1.5 align-top font-bold text-slate-700">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {(block.header ? rest : block.rows).map((row, rowIndex) => (
              <tr key={rowIndex} className={rowIndex % 2 === 1 ? 'bg-slate-50/60' : undefined}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className={cellClass}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 px-4 py-3.5 font-mono text-[.82em] leading-[1.65] text-slate-800">
      {block.text}
    </pre>
  )
}

function DocPageView({ page, width, height, label }: { page: DocPage; width: number; height: number; label: string }) {
  const fontSize = Math.max(13, Math.min(22, Math.round(width * 0.0155)))
  return (
    <div
      role="group"
      aria-label={label}
      className="overflow-y-auto overflow-x-hidden rounded-xl bg-white px-6 py-6 text-slate-800 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.65)] sm:px-10 sm:py-8"
      style={{ width, height, fontSize }}
    >
      {page.title && (
        <p className="mb-3 border-b border-slate-200 pb-2 text-[.78em] font-bold uppercase tracking-[0.16em] text-slate-400">
          {page.title}
        </p>
      )}
      <div className="space-y-[.85em]">
        {page.blocks.map((block, index) => (
          <DocBlockView key={index} block={block} />
        ))}
      </div>
      {page.blocks.length === 0 && <p className="text-[.95em] text-slate-400">This page is empty.</p>}
    </div>
  )
}

/* -------------------------------------------------------------- slide viewer */

export function SlideViewer({
  deck,
  slideIndex,
  onSlideChange,
  onChangeDeck,
  onClose,
  onTextsUpdate,
  readOnly = false,
}: {
  deck: LoadedSlideDeck
  slideIndex: number
  onSlideChange: (index: number) => void
  onChangeDeck?: () => void
  onClose?: () => void
  onTextsUpdate: (texts: string[]) => void
  readOnly?: boolean
}) {
  const rootRef = useRef<HTMLElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 })
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState('')
  const [nativeFs, setNativeFs] = useState(false)
  const [pseudoFs, setPseudoFs] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const lastMoveRef = useRef(0)
  const fullscreen = nativeFs || pseudoFs

  const safeIndex = Math.min(Math.max(slideIndex, 0), Math.max(deck.slideCount - 1, 0))
  const pageWord = deck.kind === 'pptx' || deck.kind === 'pdf' ? 'Slide' : 'Page'

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const update = () => {
      const w = stage.clientWidth
      const h = stage.clientHeight
      setStageSize((previous) => (Math.abs(previous.w - w) < 2 && Math.abs(previous.h - h) < 2 ? previous : { w, h }))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  // Extract slide text in the background so Echo AI can answer questions about the slides.
  useEffect(() => {
    if (!deck.pdf || deck.textComplete) return
    let cancelled = false
    void extractPdfSlideTexts(
      deck,
      (texts) => {
        if (!cancelled) onTextsUpdate(texts)
      },
      () => cancelled,
    )
    return () => {
      cancelled = true
    }
  }, [deck, onTextsUpdate])

  useEffect(() => {
    if (deck.pdf || !deck.textComplete || deck.slideTexts.length === 0) return
    onTextsUpdate(deck.slideTexts)
  }, [deck, onTextsUpdate])

  useEffect(() => {
    const handleChange = () => setNativeFs(document.fullscreenElement === rootRef.current)
    document.addEventListener('fullscreenchange', handleChange)
    return () => document.removeEventListener('fullscreenchange', handleChange)
  }, [])

  useEffect(() => {
    if (!pseudoFs) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setPseudoFs(false)
    }
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', handleEscape)
    }
  }, [pseudoFs])

  useEffect(() => {
    if (!fullscreen) {
      setControlsVisible(true)
      return
    }
    lastMoveRef.current = Date.now()
    setControlsVisible(true)
    const timer = window.setInterval(() => {
      if (Date.now() - lastMoveRef.current > 3200) setControlsVisible(false)
    }, 400)
    return () => window.clearInterval(timer)
  }, [fullscreen])

  const bumpControls = useCallback(() => {
    lastMoveRef.current = Date.now()
    setControlsVisible(true)
  }, [])

  const toggleFullscreen = useCallback(() => {
    const root = rootRef.current
    if (!root) return
    if (document.fullscreenElement === root) {
      void document.exitFullscreen?.().catch(() => undefined)
      return
    }
    if (pseudoFs) {
      setPseudoFs(false)
      return
    }
    if (typeof root.requestFullscreen === 'function') {
      root
        .requestFullscreen()
        .then(() => setNativeFs(true))
        .catch(() => setPseudoFs(true))
    } else {
      setPseudoFs(true)
    }
  }, [pseudoFs])

  useEffect(() => {
    const pdf = deck.pdf
    const host = hostRef.current
    const stage = stageRef.current
    if (!pdf || !host || !stage) return
    let cancelled = false
    let task: RenderTask | null = null
    setRendering(true)
    setRenderError('')
    const pageNumber = safeIndex + 1

    const run = async () => {
      try {
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return
        const base = page.getViewport({ scale: 1 })
        const availW = Math.max(160, stage.clientWidth - 16)
        const availH = Math.max(120, stage.clientHeight - 16)
        const scale = Math.min(availW / base.width, availH / base.height)
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const viewport = page.getViewport({ scale: scale * dpr })
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(viewport.width))
        canvas.height = Math.max(1, Math.round(viewport.height))
        canvas.style.width = `${Math.max(1, Math.round(base.width * scale))}px`
        canvas.style.height = `${Math.max(1, Math.round(base.height * scale))}px`
        canvas.className = 'block rounded-lg bg-white shadow-[0_18px_50px_-18px_rgba(0,0,0,0.65)]'
        canvas.setAttribute('role', 'img')
        canvas.setAttribute('aria-label', `${deck.name} — slide ${pageNumber} of ${deck.slideCount}`)
        host.replaceChildren(canvas)
        task = page.render({ canvas, viewport, background: '#ffffff' })
        await task.promise
        if (!cancelled) setRendering(false)
      } catch (error: any) {
        if (cancelled || error?.name === 'RenderingCancelledException') return
        setRenderError('This slide could not be displayed. Try the next slide or reopen the file.')
        setRendering(false)
      }
    }
    void run()
    return () => {
      cancelled = true
      try {
        task?.cancel()
      } catch {
        /* already finished */
      }
    }
  }, [deck, deck.pdf, deck.name, deck.slideCount, safeIndex, stageSize.w, stageSize.h])

  const goTo = (index: number) => {
    if (readOnly) return
    const next = Math.min(Math.max(index, 0), deck.slideCount - 1)
    if (next !== safeIndex) onSlideChange(next)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
    if (target?.isContentEditable) return
    if (fullscreen) bumpControls()
    if ((event.key === 'f' || event.key === 'F') && !event.repeat) {
      event.preventDefault()
      toggleFullscreen()
      return
    }
    if (event.key === 'Escape' && pseudoFs) {
      event.preventDefault()
      setPseudoFs(false)
      return
    }
    if (readOnly) return
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault()
      goTo(safeIndex - 1)
    } else if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault()
      goTo(safeIndex + 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      goTo(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      goTo(deck.slideCount - 1)
    }
  }

  const closeViewer = () => {
    if (document.fullscreenElement === rootRef.current) {
      void document.exitFullscreen?.().catch(() => undefined)
    }
    if (pseudoFs) setPseudoFs(false)
    onClose?.()
  }

  const pptx = deck.pptx
  const aspect = pptx ? pptx.widthEmu / pptx.heightEmu : 16 / 9
  const stagePad = fullscreen ? 24 : 16
  let pptxWidth = 0
  let pptxHeight = 0
  if (pptx && stageSize.w > 0 && stageSize.h > 0) {
    const availW = Math.max(120, stageSize.w - stagePad)
    const availH = Math.max(90, stageSize.h - stagePad)
    pptxWidth = availW
    pptxHeight = pptxWidth / aspect
    if (pptxHeight > availH) {
      pptxHeight = availH
      pptxWidth = pptxHeight * aspect
    }
  }
  const currentPptxSlide = pptx?.slides[safeIndex]
  const docPage = deck.doc?.[safeIndex]
  const docWidth = Math.max(200, Math.min(Math.max(160, stageSize.w - stagePad), 1240))
  const docHeight = Math.max(160, stageSize.h - stagePad)

  const headerChrome = fullscreen
    ? `absolute inset-x-0 top-0 z-20 flex items-center gap-2 bg-gradient-to-b from-black/85 via-black/55 to-transparent px-3 py-2.5 transition-opacity duration-300 sm:px-5 ${
        controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`
    : 'flex items-center gap-2 border-b border-soft px-3 py-2.5 sm:px-4'

  const footerChrome = fullscreen
    ? `absolute inset-x-0 bottom-0 z-20 flex items-center gap-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-10 transition-opacity duration-300 sm:px-5 sm:pb-4 ${
        controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
      } ${readOnly ? 'justify-center' : 'justify-between'}`
    : `flex items-center gap-2 border-t border-soft px-2.5 py-2.5 sm:px-4 ${readOnly ? 'justify-center' : 'justify-between'}`

  return (
    <section
      ref={rootRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={fullscreen ? bumpControls : undefined}
      onTouchStart={fullscreen ? bumpControls : undefined}
      aria-label={`${slideKindLabel(deck.kind)} viewer`}
      className={
        fullscreen
          ? `fixed inset-0 z-[120] flex h-screen w-screen flex-col overflow-hidden bg-black text-white outline-none ${
              controlsVisible ? '' : 'cursor-none'
            }`
          : 'card flex min-h-[420px] flex-1 flex-col overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-primary/50 md:min-h-[560px]'
      }
    >
      <div className={headerChrome}>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            fullscreen ? 'bg-white/10 text-white' : 'bg-primary-soft text-primary'
          }`}
        >
          <KindIcon kind={deck.kind} size={15} />
        </div>
        <div className="min-w-0 flex-1">
          <p className={`truncate text-xs font-bold sm:text-[13px] ${fullscreen ? 'text-white' : 'text-ink'}`} title={deck.name}>
            {deck.name}
          </p>
          <p
            className={`truncate text-[10px] font-semibold uppercase tracking-wider ${fullscreen ? 'text-white/60' : 'text-muted'}`}
          >
            {slideKindLabel(deck.kind)} · {deck.slideCount} {pageWord.toLowerCase()}
            {deck.slideCount === 1 ? '' : 's'} · {formatSlideBytes(deck.size)}
          </p>
        </div>
        {readOnly ? (
          <span className="chip chip-ok shrink-0 py-1.5 text-[10.5px]">
            <Radio size={11} className="animate-pulse" /> <span className="hidden sm:inline">Following teacher</span>
            <span className="sm:hidden">Live</span>
          </span>
        ) : (
          <>
            {onChangeDeck && !fullscreen && (
              <button
                type="button"
                className="btn-ghost px-2.5 py-1.5 text-[11px]"
                onClick={onChangeDeck}
                title="Open or upload a different document"
              >
                <FolderOpen size={13} /> <span className="hidden sm:inline">Change</span>
              </button>
            )}
            {onClose && !fullscreen && (
              <button
                type="button"
                className="btn-icon h-8 w-8 shrink-0"
                onClick={closeViewer}
                aria-label="Close document viewer"
                title="Close document viewer"
              >
                <X size={14} />
              </button>
            )}
          </>
        )}
        <button
          type="button"
          onClick={toggleFullscreen}
          className={fullscreen ? `${GLASS_BUTTON} shrink-0` : 'btn-ghost shrink-0 px-2.5 py-1.5 text-[11px]'}
          title={fullscreen ? 'Exit projector mode (Esc)' : 'Projector mode — fullscreen (F)'}
          aria-label={fullscreen ? 'Exit projector mode' : 'Enter projector mode'}
        >
          {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          <span className="hidden sm:inline">{fullscreen ? 'Exit' : 'Projector'}</span>
        </button>
      </div>

      <div
        ref={stageRef}
        onDoubleClick={(event) => {
          event.preventDefault()
          toggleFullscreen()
        }}
        className={
          fullscreen
            ? 'relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black p-1 sm:p-3'
            : 'slide-stage relative flex min-h-[240px] flex-1 items-center justify-center overflow-hidden p-2 sm:p-3'
        }
      >
        {deck.pdf && (
          <>
            <div ref={hostRef} className="flex items-center justify-center" />
            {rendering && !renderError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="rounded-full bg-surface-solid/90 p-2 shadow-lg">
                  <Spinner size={20} className="text-primary" />
                </div>
              </div>
            )}
            {renderError && (
              <div className="absolute inset-x-3 bottom-3">
                <Alert tone="bad">{renderError}</Alert>
              </div>
            )}
          </>
        )}
        {deck.imageUrl && (
          <img
            src={deck.imageUrl}
            alt={deck.name}
            draggable={false}
            className="max-h-full max-w-full select-none rounded-lg object-contain shadow-[0_18px_50px_-18px_rgba(0,0,0,0.65)]"
          />
        )}
        {deck.doc && stageSize.w > 0 && stageSize.h > 0 && (
          <DocPageView
            page={docPage ?? { blocks: [] }}
            width={docWidth}
            height={docHeight}
            label={`${deck.name} — ${pageWord.toLowerCase()} ${safeIndex + 1} of ${deck.slideCount}`}
          />
        )}
        {deck.doc && (stageSize.w === 0 || stageSize.h === 0) && <Spinner size={20} className="text-primary" />}
        {currentPptxSlide && pptxWidth > 0 && (
          <PptxSlideView
            slide={currentPptxSlide}
            width={pptxWidth}
            height={pptxHeight}
            label={`${deck.name} — slide ${safeIndex + 1} of ${deck.slideCount}`}
          />
        )}
        {pptx && pptxWidth === 0 && <Spinner size={20} className="text-primary" />}

        {fullscreen && !readOnly && (
          <>
            <button
              type="button"
              onClick={() => goTo(safeIndex - 1)}
              disabled={safeIndex <= 0}
              aria-label="Previous slide"
              className={`${GLASS_BUTTON} absolute left-3 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 rounded-full p-0 transition-opacity duration-300 sm:inline-flex ${
                controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <ChevronLeft size={24} />
            </button>
            <button
              type="button"
              onClick={() => goTo(safeIndex + 1)}
              disabled={safeIndex >= deck.slideCount - 1}
              aria-label="Next slide"
              className={`${GLASS_BUTTON} absolute right-3 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 rounded-full p-0 transition-opacity duration-300 sm:inline-flex ${
                controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <ChevronRight size={24} />
            </button>
          </>
        )}
      </div>

      <div className={footerChrome}>
        {!readOnly && (
          <button
            type="button"
            className={fullscreen ? GLASS_BUTTON : 'btn-ghost px-2.5 py-2 text-xs sm:px-3.5'}
            onClick={() => goTo(safeIndex - 1)}
            disabled={safeIndex <= 0}
            aria-label="Previous slide"
          >
            <ChevronLeft size={16} />
            <span className="hidden sm:inline">Previous</span>
          </button>
        )}

        <div className="flex min-w-0 flex-col items-center gap-1.5">
          <span className={`text-xs font-bold ${fullscreen ? 'text-white' : 'text-ink'}`} aria-live="polite">
            {pageWord} {safeIndex + 1}{' '}
            <span className={fullscreen ? 'font-medium text-white/60' : 'font-medium text-muted'}>/ {deck.slideCount}</span>
          </span>
          <div className={`h-1.5 w-24 overflow-hidden rounded-full sm:w-36 ${fullscreen ? 'bg-white/20' : 'bg-surface2'}`} aria-hidden="true">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                fullscreen ? 'bg-gradient-to-r from-teal-300 to-cyan-300' : 'bg-gradient-to-r from-[#7c3aed] to-[#c084fc]'
              }`}
              style={{ width: `${((safeIndex + 1) / Math.max(deck.slideCount, 1)) * 100}%` }}
            />
          </div>
          {readOnly && (
            <span className={`text-[10px] font-medium ${fullscreen ? 'text-white/60' : 'text-muted'}`}>
              Slides advance automatically with your teacher
            </span>
          )}
          {fullscreen && !readOnly && (
            <span className="hidden text-[10px] font-medium text-white/50 sm:block">
              Arrow keys navigate · F or double-click exits projector mode
            </span>
          )}
        </div>

        {!readOnly && (
          <button
            type="button"
            className={fullscreen ? GLASS_BUTTON : 'btn-ghost px-2.5 py-2 text-xs sm:px-3.5'}
            onClick={() => goTo(safeIndex + 1)}
            disabled={safeIndex >= deck.slideCount - 1}
            aria-label="Next slide"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    </section>
  )
}

/* ------------------------------------------------------- upload / chooser */

function formatSavedDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function SlideSourcePicker({
  onPick,
  activeDeckId,
  busy = false,
}: {
  onPick: (record: StoredDeckRecord) => void
  activeDeckId?: string | null
  busy?: boolean
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [saved, setSaved] = useState<StoredDeckMeta[]>([])
  const [loadingSaved, setLoadingSaved] = useState(true)
  const [uploadError, setUploadError] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  const refresh = useCallback(() => {
    let cancelled = false
    listStoredDecks().then((list) => {
      if (cancelled) return
      setSaved(list)
      setLoadingSaved(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => refresh(), [refresh])

  const openSaved = useCallback(
    async (meta: StoredDeckMeta) => {
      if (preparing || busy) return
      setUploadError('')
      setPreparing(true)
      try {
        const record = await getStoredDeck(meta.id)
        if (!record) {
          setUploadError('This saved document is no longer available in this browser. Please upload the file again.')
          return
        }
        onPick(record)
      } finally {
        setPreparing(false)
      }
    },
    [busy, onPick, preparing],
  )

  const handleFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file || preparing || busy) return
      setUploadError('')
      setPreparing(true)
      try {
        const check = await validateSlideFile(file)
        if (!check.ok) {
          setUploadError(check.message)
          return
        }
        const source = createDeckSource(file, check.kind)
        const record: StoredDeckRecord = { ...source, kind: check.kind }
        await saveStoredDeck(record)
        onPick(record)
      } catch (err: any) {
        setUploadError(err?.message ?? 'Could not read this file. Please try again.')
      } finally {
        setPreparing(false)
      }
    },
    [busy, onPick, preparing],
  )

  const removeSaved = async (meta: StoredDeckMeta) => {
    setSaved((previous) => previous.filter((item) => item.id !== meta.id))
    await deleteStoredDeck(meta.id)
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={SLIDE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          void handleFile(file)
        }}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragOver(false)
          void handleFile(event.dataTransfer.files?.[0])
        }}
        disabled={preparing || busy}
        className={`flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-5 py-7 text-center transition disabled:cursor-wait disabled:opacity-70 ${
          dragOver
            ? 'border-primary bg-primary-soft/60'
            : 'border-soft bg-surface2/50 hover:border-lilac hover:bg-lavender'
        }`}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white shadow-[0_12px_28px_-12px_rgba(124,58,237,0.9)]">
          {preparing || busy ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />}
        </span>
        <span className="text-sm font-bold text-ink">
          {preparing || busy ? 'Preparing your document…' : 'Upload a presentation or document'}
        </span>
        <span className="max-w-sm text-xs leading-5 text-muted">
          Drag &amp; drop a PDF, PowerPoint, Word, Excel, CSV, text, RTF or image file here, or click to browse.
        </span>
        <span className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
          <span className="chip chip-neutral">
            <FileText size={10} /> PDF
          </span>
          <span className="chip chip-neutral">
            <Presentation size={10} /> PPTX
          </span>
          <span className="chip chip-neutral">
            <FileSpreadsheet size={10} /> Word / Excel / CSV
          </span>
          <span className="chip chip-neutral">
            <ImageIcon size={10} /> Images
          </span>
          <span className="chip chip-neutral">Max {formatSlideBytes(SLIDE_MAX_BYTES)}</span>
        </span>
      </button>

      {uploadError && (
        <div className="mt-3">
          <Alert tone="bad" onDismiss={() => setUploadError('')}>
            {uploadError}
          </Alert>
        </div>
      )}

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">Saved documents</h3>
          {loadingSaved && <Spinner size={13} className="text-primary" />}
        </div>
        {loadingSaved ? (
          <div className="space-y-2">
            <div className="shimmer h-14 rounded-xl" />
            <div className="shimmer h-14 rounded-xl" />
          </div>
        ) : saved.length === 0 ? (
          <p className="rounded-xl border border-soft bg-surface2/40 px-3.5 py-3 text-xs leading-5 text-muted">
            No saved documents yet. Upload a file above and it will be kept here for quick access next time.
          </p>
        ) : (
          <ul className="space-y-2">
            {saved.map((meta) => {
              const active = meta.id === activeDeckId
              return (
                <li
                  key={meta.id}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition ${
                    active ? 'border-lilac bg-primary-soft/50' : 'border-soft bg-surface2/40 hover:border-lilac hover:bg-lavender'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void openSaved(meta)}
                    disabled={preparing || busy}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left disabled:cursor-wait"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                      <KindIcon kind={meta.kind} size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-ink">{meta.name}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-muted">
                        <span className="font-semibold uppercase">{meta.kind}</span>
                        <span>·</span>
                        <span>{formatSlideBytes(meta.size)}</span>
                        <span>·</span>
                        <span>{formatSavedDate(meta.createdAt)}</span>
                        {active && <span className="chip chip-primary py-0.5 text-[9.5px]">Open</span>}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeSaved(meta)}
                    disabled={preparing || busy}
                    className="cursor-pointer rounded-lg p-2 text-muted/70 transition hover:bg-bad-soft hover:text-bad disabled:opacity-50"
                    aria-label={`Remove ${meta.name} from saved documents`}
                    title="Remove from saved documents"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <p className="mt-4 flex items-start gap-2 rounded-xl bg-lavender px-3.5 py-2.5 text-[11px] leading-5 text-muted">
        <ShieldCheck size={14} className="mt-0.5 shrink-0 text-primary" />
        <span>
          Files you open here stay in this browser for your own study. In a teacher live class, only the document the
          teacher is presenting is shared with enrolled students. Echo AI only receives a short excerpt of the text needed
          to answer your questions.
        </span>
      </p>
    </div>
  )
}
