import {
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Loader2,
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
import type { LoadedSlideDeck, PptxSlide } from '../lib/slides'
import {
  SLIDE_ACCEPT,
  SLIDE_MAX_BYTES,
  createDeckSource,
  extractPdfSlideTexts,
  formatSlideBytes,
  validateSlideFile,
} from '../lib/slides'
import type { StoredDeckMeta, StoredDeckRecord } from '../lib/slideStore'
import { deleteStoredDeck, getStoredDeck, listStoredDecks, saveStoredDeck } from '../lib/slideStore'
import { Alert, Spinner } from './ui'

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
  const stageRef = useRef<HTMLDivElement | null>(null)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 })
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState('')

  const safeIndex = Math.min(Math.max(slideIndex, 0), Math.max(deck.slideCount - 1, 0))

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
    if (readOnly) return
    const target = event.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
    if (target?.isContentEditable) return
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

  const pptx = deck.pptx
  const aspect = pptx ? pptx.widthEmu / pptx.heightEmu : 16 / 9
  let pptxWidth = 0
  let pptxHeight = 0
  if (pptx && stageSize.w > 0 && stageSize.h > 0) {
    const availW = Math.max(120, stageSize.w - 16)
    const availH = Math.max(90, stageSize.h - 16)
    pptxWidth = availW
    pptxHeight = pptxWidth / aspect
    if (pptxHeight > availH) {
      pptxHeight = availH
      pptxWidth = pptxHeight * aspect
    }
  }
  const currentPptxSlide = pptx?.slides[safeIndex]

  return (
    <section
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label="Lecture slides viewer"
      className="card flex min-h-[420px] flex-1 flex-col overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-primary/50 md:min-h-[560px]"
    >
      <div className="flex items-center gap-2 border-b border-soft px-3 py-2.5 sm:px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Presentation size={15} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-ink sm:text-[13px]" title={deck.name}>
            {deck.name}
          </p>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
            {deck.kind === 'pdf' ? 'PDF slides' : 'PowerPoint slides'} · {deck.slideCount} slide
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
            {onChangeDeck && (
              <button type="button" className="btn-ghost px-2.5 py-1.5 text-[11px]" onClick={onChangeDeck} title="Open or upload different slides">
                <FolderOpen size={13} /> <span className="hidden sm:inline">Change</span>
              </button>
            )}
            {onClose && (
              <button
                type="button"
                className="btn-icon h-8 w-8 shrink-0"
                onClick={onClose}
                aria-label="Close lecture slides"
                title="Close lecture slides"
              >
                <X size={14} />
              </button>
            )}
          </>
        )}
      </div>

      <div ref={stageRef} className="slide-stage relative flex min-h-[240px] flex-1 items-center justify-center overflow-hidden p-2 sm:p-3">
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
        {currentPptxSlide && pptxWidth > 0 && (
          <PptxSlideView
            slide={currentPptxSlide}
            width={pptxWidth}
            height={pptxHeight}
            label={`${deck.name} — slide ${safeIndex + 1} of ${deck.slideCount}`}
          />
        )}
        {pptx && pptxWidth === 0 && <Spinner size={20} className="text-primary" />}
      </div>

      <div className={`flex items-center gap-2 border-t border-soft px-2.5 py-2.5 sm:px-4 ${readOnly ? 'justify-center' : 'justify-between'}`}>
        {!readOnly && (
          <button
            type="button"
            className="btn-ghost px-2.5 py-2 text-xs sm:px-3.5"
            onClick={() => goTo(safeIndex - 1)}
            disabled={safeIndex <= 0}
            aria-label="Previous slide"
          >
            <ChevronLeft size={16} />
            <span className="hidden sm:inline">Previous</span>
          </button>
        )}

        <div className="flex min-w-0 flex-col items-center gap-1.5">
          <span className="text-xs font-bold text-ink" aria-live="polite">
            Slide {safeIndex + 1} <span className="font-medium text-muted">/ {deck.slideCount}</span>
          </span>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface2 sm:w-36" aria-hidden="true">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#7c3aed] to-[#c084fc] transition-[width] duration-300 ease-out"
              style={{ width: `${((safeIndex + 1) / Math.max(deck.slideCount, 1)) * 100}%` }}
            />
          </div>
          {readOnly && <span className="text-[10px] font-medium text-muted">Slides advance automatically with your teacher</span>}
        </div>

        {!readOnly && (
          <button
            type="button"
            className="btn-ghost px-2.5 py-2 text-xs sm:px-3.5"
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
          setUploadError('This saved deck is no longer available in this browser. Please upload the file again.')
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
          {preparing || busy ? 'Preparing your slides…' : 'Upload lecture slides'}
        </span>
        <span className="max-w-sm text-xs leading-5 text-muted">
          Drag &amp; drop a PDF or PowerPoint (.pptx) file here, or click to browse.
        </span>
        <span className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
          <span className="chip chip-neutral">
            <FileText size={10} /> PDF
          </span>
          <span className="chip chip-neutral">
            <Presentation size={10} /> PowerPoint .pptx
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
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">Saved slides</h3>
          {loadingSaved && <Spinner size={13} className="text-primary" />}
        </div>
        {loadingSaved ? (
          <div className="space-y-2">
            <div className="shimmer h-14 rounded-xl" />
            <div className="shimmer h-14 rounded-xl" />
          </div>
        ) : saved.length === 0 ? (
          <p className="rounded-xl border border-soft bg-surface2/40 px-3.5 py-3 text-xs leading-5 text-muted">
            No saved slide decks yet. Upload a presentation above and it will be kept here for quick access next time.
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
                      {meta.kind === 'pdf' ? <FileText size={15} /> : <Presentation size={15} />}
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
                    aria-label={`Remove ${meta.name} from saved slides`}
                    title="Remove from saved slides"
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
          Your slides are opened and displayed only in this browser — the file is never uploaded to the server. Echo AI
          only receives a short excerpt of the slide text needed to answer your questions.
        </span>
      </p>
    </div>
  )
}
