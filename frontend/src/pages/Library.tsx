import {
  ArrowUpRight,
  BookOpenCheck,
  Bookmark as BookmarkIcon,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  FileAudio,
  FileText,
  Filter,
  GraduationCap,
  Languages as LanguagesIcon,
  Library as LibraryIcon,
  Loader2,
  MessageSquareText,
  Mic,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { LanguagePair } from '../components/LanguagePair'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/PageHeader'
import { Alert, ConfirmDialog, Modal, ProgressBar, Skeleton, Spinner, Toast } from '../components/ui'
import { usePageAssistantContext } from '../context/AssistantContext'
import { useLanguages } from '../context/LanguageContext'
import { api, fetchBlob, uploadWithProgress } from '../lib/api'
import { formatBytes, formatDate, formatDuration, formatShortDate } from '../lib/format'
import { isRtl, languageName } from '../lib/languages'
import type { Bookmark, LectureDetail, LectureSummary } from '../lib/types'

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
const ALLOWED_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.mp4', '.ogg', '.webm', '.flac', '.aac']
const ACCEPT = ALLOWED_EXTENSIONS.join(',')
const EXT_BY_MIME: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/flac': 'flac',
  'audio/aac': 'aac',
}

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.')
  return dot >= 0 ? filename.slice(dot).toLowerCase() : ''
}

function stemOf(filename: string): string {
  const dot = filename.lastIndexOf('.')
  return (dot > 0 ? filename.slice(0, dot) : filename).replace(/[_]+/g, ' ').trim()
}

function safeFilename(title: string, ext: string): string {
  const base = title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'lecture'
  return `${base}.${ext}`
}

function StatusChip({ lecture }: { lecture: LectureSummary }) {
  if (lecture.status === 'processing') {
    return (
      <span className="chip chip-warn">
        <Spinner size={11} /> Processing
      </span>
    )
  }
  if (lecture.status === 'error') {
    return (
      <span className="chip chip-bad">
        <TriangleAlert size={11} /> Failed
      </span>
    )
  }
  return (
    <span className="chip chip-ok">
      <CheckCircle2 size={11} /> Ready
    </span>
  )
}

function KindBadge({ kind }: { kind: string }) {
  return kind === 'recorded' ? (
    <span className="chip chip-primary">
      <FileAudio size={11} /> Recorded
    </span>
  ) : (
    <span className="chip chip-primary">
      <Mic size={11} /> Live
    </span>
  )
}

export default function Library() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [lectures, setLectures] = useState<LectureSummary[]>([])
  const [allLectures, setAllLectures] = useState<LectureSummary[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '')
  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [subject, setSubject] = useState(searchParams.get('subject') ?? '')
  const [kind, setKind] = useState(searchParams.get('kind') ?? '')
  const [dateFilter, setDateFilter] = useState(searchParams.get('date') ?? 'all')

  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const raw = searchParams.get('lecture')
    const parsed = raw ? Number(raw) : NaN
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  })
  const [detail, setDetail] = useState<LectureDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [detailTab, setDetailTab] = useState<'transcript' | 'notes' | 'bookmarks'>('transcript')
  const [editingTitle, setEditingTitle] = useState('')
  const [editingSubject, setEditingSubject] = useState('')
  const [editingDescription, setEditingDescription] = useState('')
  const [savingMeta, setSavingMeta] = useState(false)
  const [reprocessing, setReprocessing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; title: string; kind: string } | null>(null)
  const [bookmarkBusy, setBookmarkBusy] = useState<number | 'new' | null>(null)

  const [audioUrl, setAudioUrl] = useState('')
  const [audioLoading, setAudioLoading] = useState(false)
  const [audioError, setAudioError] = useState('')
  const [downloading, setDownloading] = useState(false)

  const [uploadOpen, setUploadOpen] = useState(() => searchParams.get('upload') === '1')
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)

  const prevDetailStatus = useRef<string | null>(null)
  const audioUrlRef = useRef('')

  const showToast = useCallback((message: string, tone: 'ok' | 'bad' | 'warn' = 'ok') => {
    setToast({ message, tone })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3800)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Keep URL in sync with selection / upload modal
  useEffect(() => {
    const params = new URLSearchParams(searchParams)
    let changed = false
    if (selectedId) {
      if (params.get('lecture') !== String(selectedId)) {
        params.set('lecture', String(selectedId))
        changed = true
      }
    } else if (params.has('lecture')) {
      params.delete('lecture')
      changed = true
    }
    if (uploadOpen) {
      if (params.get('upload') !== '1') {
        params.set('upload', '1')
        changed = true
      }
    } else if (params.has('upload')) {
      params.delete('upload')
      changed = true
    }
    if (changed) setSearchParams(params, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, uploadOpen])

  // React to external query changes (e.g. linked with ?lecture=)
  useEffect(() => {
    const paramId = Number(searchParams.get('lecture'))
    if (Number.isFinite(paramId) && paramId > 0 && paramId !== selectedId) {
      setSelectedId(paramId)
    }
    if (searchParams.get('upload') === '1') setUploadOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const loadList = useCallback(
    async (silent = false) => {
      if (!silent) setListLoading(true)
      try {
        const params = new URLSearchParams()
        if (search) params.set('search', search)
        if (subject) params.set('subject', subject)
        if (kind) params.set('kind', kind)
        if (dateFilter && dateFilter !== 'all') params.set('date_filter', dateFilter)
        const query = params.toString()
        const data = await api<LectureSummary[]>(`/lectures${query ? `?${query}` : ''}`)
        setLectures(data)
        setListError('')
      } catch (err: any) {
        if (!silent) setListError(err?.message ?? 'Could not load your lectures.')
      } finally {
        if (!silent) setListLoading(false)
      }
    },
    [search, subject, kind, dateFilter],
  )

  const loadAll = useCallback(async () => {
    try {
      setAllLectures(await api<LectureSummary[]>('/lectures'))
    } catch {
      /* subject list is optional */
    }
  }, [])

  useEffect(() => {
    loadList()
  }, [loadList])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const loadDetail = useCallback(
    async (id: number, silent = false) => {
      if (!silent) {
        setDetailLoading(true)
        setDetailError('')
      }
      try {
        const data = await api<LectureDetail>(`/lectures/${id}`)
        const previous = prevDetailStatus.current
        prevDetailStatus.current = data.status
        setDetail(data)
        setDetailError('')
        if (previous === 'processing' && data.status === 'ready') {
          showToast('Lecture processed — transcript, translation and notes are ready', 'ok')
          loadAll()
        } else if (previous === 'processing' && data.status === 'error') {
          showToast(data.processing_error || 'Processing failed for this lecture', 'bad')
          loadAll()
        }
      } catch (err: any) {
        if (!silent) setDetailError(err?.message ?? 'Could not load this lecture.')
      } finally {
        if (!silent) setDetailLoading(false)
      }
    },
    [loadAll, showToast],
  )

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      setDetailError('')
      prevDetailStatus.current = null
      return
    }
    prevDetailStatus.current = null
    setDetailTab('transcript')
    setDetail(null)
    loadDetail(selectedId)
  }, [selectedId, loadDetail])

  // Sync edit fields when detail loads/changes
  useEffect(() => {
    if (!detail) return
    setEditingTitle(detail.title)
    setEditingSubject(detail.subject ?? '')
    setEditingDescription(detail.description ?? '')
  }, [detail?.id, detail?.title, detail?.subject, detail?.description]) // eslint-disable-line react-hooks/exhaustive-deps

  const hasProcessing = useMemo(
    () => lectures.some((lecture) => lecture.status === 'processing') || detail?.status === 'processing',
    [lectures, detail?.status],
  )

  const assistantContext = useMemo(() => {
    if (!detail) return null
    const transcript = detail.segments
      .filter((segment) => segment.original.trim())
      .slice(-14)
      .map((segment) => {
        const original = segment.original.trim().slice(0, 240)
        const translation =
          segment.translation && segment.translation.trim() && segment.translation.trim() !== original
            ? ` → ${segment.translation.trim().slice(0, 240)}`
            : ''
        return `${original}${translation}`
      })
    const header = `${detail.kind === 'recorded' ? 'Recorded lecture' : 'Live lecture'} opened in the Lecture Library (${detailTab} tab).`
    const material = [detail.summary?.trim(), detail.notes?.trim()].filter(Boolean).join('\n\n')
    return {
      title: detail.title,
      summary: `${header}\n\n${material}`.trim().slice(0, 3800),
      transcript: transcript.length > 0 ? transcript : undefined,
    }
  }, [detail, detailTab])

  usePageAssistantContext(assistantContext)

  useEffect(() => {
    if (!hasProcessing) return
    const timer = window.setInterval(() => {
      if (document.hidden) return
      loadList(true)
      if (selectedId) loadDetail(selectedId, true)
    }, 2500)
    return () => window.clearInterval(timer)
  }, [hasProcessing, selectedId, loadList, loadDetail])

  // Audio loading for recorded lectures
  useEffect(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = ''
    }
    setAudioUrl('')
    setAudioError('')
    if (!detail || detail.kind !== 'recorded' || !detail.has_audio) return
    let cancelled = false
    setAudioLoading(true)
    fetchBlob(`/lectures/${detail.id}/audio`)
      .then((blob) => {
        if (cancelled) return
        const url = URL.createObjectURL(blob)
        audioUrlRef.current = url
        setAudioUrl(url)
      })
      .catch((err: any) => {
        if (!cancelled) setAudioError(err?.message ?? 'Could not load the audio for this lecture.')
      })
      .finally(() => {
        if (!cancelled) setAudioLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [detail?.id, detail?.kind, detail?.has_audio]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    },
    [],
  )

  const subjects = useMemo(
    () => Array.from(new Set(allLectures.map((lecture) => lecture.subject).filter(Boolean))).sort(),
    [allLectures],
  )

  const activeFilters = Boolean(search || subject || kind || dateFilter !== 'all')

  const clearFilters = () => {
    setSearchInput('')
    setSearch('')
    setSubject('')
    setKind('')
    setDateFilter('all')
  }

  const openLecture = (id: number) => {
    setSelectedId(id)
    setDetailTab('transcript')
  }

  const closeDetail = () => {
    setSelectedId(null)
    setDeleteTarget(null)
  }

  const saveMeta = async () => {
    if (!detail) return
    const title = editingTitle.trim()
    if (!title) {
      showToast('A lecture title is required.', 'warn')
      return
    }
    setSavingMeta(true)
    try {
      const updated = await api<LectureDetail>(`/lectures/${detail.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          subject: editingSubject.trim(),
          description: editingDescription.trim(),
        }),
      })
      setDetail(updated)
      showToast('Lecture details updated')
      loadList(true)
      loadAll()
    } catch (err: any) {
      showToast(err?.message ?? 'Could not save changes.', 'bad')
    } finally {
      setSavingMeta(false)
    }
  }

  const deleteLecture = async () => {
    if (!deleteTarget) return
    const targetId = deleteTarget.id
    setDeleting(true)
    try {
      await api(`/lectures/${targetId}`, { method: 'DELETE' })
      showToast('Lecture deleted')
      setDeleteTarget(null)
      if (detail?.id === targetId || selectedId === targetId) closeDetail()
      setLectures((previous) => previous.filter((item) => item.id !== targetId))
      setAllLectures((previous) => previous.filter((item) => item.id !== targetId))
      loadList(true)
      loadAll()
    } catch (err: any) {
      showToast(err?.message ?? 'Could not delete this lecture.', 'bad')
    } finally {
      setDeleting(false)
    }
  }

  const reprocess = async () => {
    if (!detail) return
    setReprocessing(true)
    try {
      const updated = await api<LectureDetail>(`/lectures/${detail.id}/reprocess`, { method: 'POST' })
      setDetail(updated)
      showToast('Processing restarted', 'ok')
      loadList(true)
      loadAll()
    } catch (err: any) {
      showToast(err?.message ?? 'Could not restart processing.', 'bad')
    } finally {
      setReprocessing(false)
    }
  }

  const downloadAudio = async () => {
    if (!detail) return
    setDownloading(true)
    try {
      const blob = await fetchBlob(`/lectures/${detail.id}/audio?download=1`)
      const mime = (blob.type || 'audio/mpeg').split(';')[0]
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = safeFilename(detail.title, EXT_BY_MIME[mime] ?? 'mp3')
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
    } catch (err: any) {
      showToast(err?.message ?? 'Could not download the audio.', 'bad')
    } finally {
      setDownloading(false)
    }
  }

  const bookmarkedBySegment = useMemo(() => {
    const map = new Map<number, Bookmark>()
    detail?.bookmarks.forEach((bookmark) => {
      if (bookmark.segment_id != null) map.set(bookmark.segment_id, bookmark)
    })
    return map
  }, [detail])

  const toggleSegmentBookmark = async (segmentId: number, label: string) => {
    if (!detail) return
    const existing = bookmarkedBySegment.get(segmentId)
    setBookmarkBusy(segmentId)
    try {
      if (existing) {
        await api(`/bookmarks/${existing.id}`, { method: 'DELETE' })
        setDetail({ ...detail, bookmarks: detail.bookmarks.filter((bookmark) => bookmark.id !== existing.id) })
        showToast('Bookmark removed')
      } else {
        const created = await api<Bookmark>(`/lectures/${detail.id}/bookmarks`, {
          method: 'POST',
          body: JSON.stringify({ segment_id: segmentId, label, excerpt: '' }),
        })
        setDetail({ ...detail, bookmarks: [created, ...detail.bookmarks] })
        showToast('Moment bookmarked')
      }
    } catch (err: any) {
      showToast(err?.message ?? 'Could not update bookmark.', 'bad')
    } finally {
      setBookmarkBusy(null)
    }
  }

  const deleteBookmark = async (bookmarkId: number) => {
    if (!detail) return
    setBookmarkBusy('new')
    try {
      await api(`/bookmarks/${bookmarkId}`, { method: 'DELETE' })
      setDetail({ ...detail, bookmarks: detail.bookmarks.filter((bookmark) => bookmark.id !== bookmarkId) })
      showToast('Bookmark removed')
    } catch (err: any) {
      showToast(err?.message ?? 'Could not remove bookmark.', 'bad')
    } finally {
      setBookmarkBusy(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Lecture Library"
        subtitle="Every live and recorded lecture — transcripts, translations, notes and audio in one place."
        actions={
          <button type="button" className="btn-primary" onClick={() => setUploadOpen(true)}>
            <Upload size={15} /> Upload recording
          </button>
        }
      />

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      {/* Filters */}
      <div className="card mb-6 p-4 sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr_auto]">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
            <input
              className="input pl-10"
              placeholder="Search titles, transcripts, translations and notes…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              aria-label="Search lectures"
            />
          </div>
          <select className="input" value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="Filter by subject">
            <option value="">All subjects</option>
            {subjects.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select className="input" value={kind} onChange={(event) => setKind(event.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            <option value="live">Live lectures</option>
            <option value="recorded">Recorded lectures</option>
          </select>
          <select className="input" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} aria-label="Filter by date">
            <option value="all">Any date</option>
            <option value="today">Today</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
          </select>
          {activeFilters ? (
            <button type="button" className="btn-ghost" onClick={clearFilters}>
              <X size={14} /> Clear
            </button>
          ) : (
            <span className="hidden items-center justify-center gap-1.5 text-xs font-semibold text-muted lg:flex">
              <Filter size={13} /> {lectures.length} shown
            </span>
          )}
        </div>
      </div>

      {listError && (
        <Alert tone="bad" className="mb-5">
          {listError}{' '}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={() => loadList()}>
            Try again
          </button>
        </Alert>
      )}

      {listLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="card p-5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-9 w-9 rounded-xl" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="mt-4 h-4 w-3/4" />
              <Skeleton className="mt-2 h-3 w-1/2" />
              <Skeleton className="mt-4 h-12 w-full" />
              <Skeleton className="mt-4 h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : lectures.length === 0 ? (
        activeFilters ? (
          <div className="card">
            <EmptyState
              icon={Search}
              title="No lectures match your filters"
              description="Try a different search term or clear the filters to see everything in your library."
              action={
                <button type="button" className="btn-ghost" onClick={clearFilters}>
                  Clear filters
                </button>
              }
            />
          </div>
        ) : (
          <div className="card">
            <EmptyState
              icon={LibraryIcon}
              title="Your library is empty"
              description="Upload a recorded lecture (MP3, WAV and more) or start a session in the Live Classroom. Everything you capture is stored here privately."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className="btn-primary" onClick={() => setUploadOpen(true)}>
                    <Upload size={15} /> Upload recording
                  </button>
                  <Link to="/live" className="btn-ghost">
                    <Mic size={15} /> Open Live Classroom
                  </Link>
                </div>
              }
            />
          </div>
        )
      ) : (
        <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lectures.map((lecture) => (
            <article key={lecture.id} className="card card-hover group relative flex flex-col overflow-hidden">
              <button type="button" className="flex flex-1 cursor-pointer flex-col p-5 text-left" onClick={() => openLecture(lecture.id)}>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${
                      lecture.kind === 'recorded'
                        ? 'bg-gradient-to-br from-[var(--grad-a)] to-[var(--grad-c)]'
                        : 'bg-brand'
                    }`}
                  >
                    {lecture.kind === 'recorded' ? <FileAudio size={17} /> : <Mic size={17} />}
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <KindBadge kind={lecture.kind} />
                    <StatusChip lecture={lecture} />
                  </div>
                </div>

                <h3 className="mt-3.5 line-clamp-2 text-[15px] font-bold leading-snug text-ink transition group-hover:text-primary">
                  {lecture.title}
                </h3>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays size={11} /> {formatShortDate(lecture.created_at)}
                  </span>
                  {lecture.subject && <span className="chip chip-primary">{lecture.subject}</span>}
                </p>

                {lecture.status === 'processing' ? (
                  <div className="mt-4 rounded-xl border border-warn-border bg-warn-soft px-3 py-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-warn">
                      <span>Transcribing &amp; translating…</span>
                      <span>{Math.round(lecture.progress || 0)}%</span>
                    </div>
                    <ProgressBar value={lecture.progress || 0} tone="warn" animated />
                  </div>
                ) : lecture.status === 'error' ? (
                  <p className="mt-4 line-clamp-2 rounded-xl border border-bad-border bg-bad-soft px-3 py-2.5 text-[11px] leading-5 text-bad">
                    {lecture.processing_error || 'Processing failed. Open the lecture to see details and retry.'}
                  </p>
                ) : lecture.preview_original || lecture.preview_translation ? (
                  <div className="mt-4 space-y-1.5 rounded-xl bg-surface2/70 px-3 py-2.5">
                    {lecture.preview_original && (
                      <p className={`line-clamp-2 text-[12px] leading-5 text-ink/85 ${isRtl(lecture.source_lang) ? 'urdu text-right' : ''}`}>
                        {lecture.preview_original}
                      </p>
                    )}
                    {lecture.preview_translation && (
                      <p className="line-clamp-2 text-[11.5px] leading-5 text-muted">{lecture.preview_translation}</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl bg-surface2/70 px-3 py-2.5 text-[11.5px] text-muted">
                    No transcript preview available for this lecture.
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-medium text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Clock3 size={11} /> {formatDuration(lecture.duration_seconds)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FileText size={11} /> {lecture.segment_count} sentences
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <LanguagesIcon size={11} /> <LanguagePair source={languageName(lecture.source_lang)} target={languageName(lecture.target_lang)} />
                  </span>
                  {lecture.has_audio && (
                    <span className="inline-flex items-center gap-1">
                      <Play size={11} /> {formatBytes(lecture.audio_size)}
                    </span>
                  )}
                  {lecture.has_notes && (
                    <span className="inline-flex items-center gap-1 text-ok">
                      <BookOpenCheck size={11} /> Notes
                    </span>
                  )}
                </div>
              </button>

              <div className="flex items-center gap-1.5 border-t border-soft px-4 py-2.5">
                <Link
                  to={`/notes?lecture=${lecture.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition hover:bg-lavender hover:text-primary"
                >
                  <BookOpenCheck size={12} /> Notes
                </Link>
                <Link
                  to={`/assistant?lecture=${lecture.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition hover:bg-lavender hover:text-primary"
                >
                  <MessageSquareText size={12} /> Ask AI
                </Link>
                <Link
                  to={`/tools?lecture=${lecture.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition hover:bg-lavender hover:text-primary"
                >
                  <GraduationCap size={12} /> Tools
                </Link>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Delete ${lecture.title}`}
                    title="Delete saved lecture"
                    onClick={() => setDeleteTarget({ id: lecture.id, title: lecture.title, kind: lecture.kind })}
                    className="inline-flex cursor-pointer items-center rounded-lg p-1.5 text-muted transition hover:bg-bad-soft hover:text-bad"
                  >
                    <Trash2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openLecture(lecture.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary-soft"
                  >
                    Open <ArrowUpRight size={12} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Lecture detail modal */}
      <Modal
        open={selectedId !== null}
        onClose={closeDetail}
        title={detail?.title ?? 'Lecture'}
        subtitle={
          detail
            ? `${detail.kind === 'recorded' ? 'Recorded lecture' : 'Live lecture'} · ${formatDate(detail.created_at)}`
            : 'Loading lecture…'
        }
        icon={detail?.kind === 'recorded' ? <FileAudio size={17} /> : <Mic size={17} />}
        size="2xl"
      >
        {detailLoading && !detail ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-9 w-64 rounded-xl" />
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : detailError && !detail ? (
          <Alert tone="bad">
            {detailError}{' '}
            <button type="button" className="cursor-pointer font-semibold underline" onClick={() => selectedId && loadDetail(selectedId)}>
              Try again
            </button>
          </Alert>
        ) : detail ? (
          <div className="space-y-5">
            {/* Meta editing */}
            <div className="rounded-2xl border border-soft bg-surface2/50 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="detail-title">
                    Title
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="detail-title"
                      className="input"
                      value={editingTitle}
                      onChange={(event) => setEditingTitle(event.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-primary shrink-0"
                      onClick={saveMeta}
                      disabled={savingMeta || !editingTitle.trim()}
                    >
                      {savingMeta ? <Spinner size={14} /> : <Pencil size={13} />}
                      <span className="hidden sm:inline">Save</span>
                    </button>
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="detail-subject">
                    Subject
                  </label>
                  <input
                    id="detail-subject"
                    className="input"
                    placeholder="e.g. Biology"
                    value={editingSubject}
                    onChange={(event) => setEditingSubject(event.target.value)}
                    list="library-subjects"
                  />
                  <datalist id="library-subjects">
                    {subjects.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="label" htmlFor="detail-description">
                    Description
                  </label>
                  <input
                    id="detail-description"
                    className="input"
                    placeholder="What is this lecture about?"
                    value={editingDescription}
                    onChange={(event) => setEditingDescription(event.target.value)}
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link to={`/notes?lecture=${detail.id}`} className="btn-soft px-3 py-2 text-xs">
                  <BookOpenCheck size={13} /> AI Notes
                </Link>
                <Link to={`/assistant?lecture=${detail.id}`} className="btn-soft px-3 py-2 text-xs">
                  <MessageSquareText size={13} /> Ask Echo AI
                </Link>
                <Link to={`/tools?lecture=${detail.id}`} className="btn-soft px-3 py-2 text-xs">
                  <GraduationCap size={13} /> Study Tools
                </Link>
                <button
                  type="button"
                  className="btn-danger ml-auto px-3 py-2 text-xs"
                  onClick={() => setDeleteTarget({ id: detail.id, title: detail.title, kind: detail.kind })}
                >
                  <Trash2 size={13} /> Delete lecture
                </button>
              </div>
            </div>

            {/* Audio player */}
            {detail.kind === 'recorded' && detail.has_audio && (
              <div className="hero-panel rounded-2xl border border-soft p-4 text-white">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#d8c9ff]">
                    <Play size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold">Lecture recording</p>
                    <p className="hero-accent text-[11px] opacity-70">
                      {formatBytes(detail.audio_size)} · {formatDuration(detail.duration_seconds)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn border border-white/15 bg-white/10 px-3 py-2 text-xs text-white hover:bg-white/15"
                    onClick={downloadAudio}
                    disabled={downloading}
                  >
                    {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} Download audio
                  </button>
                </div>
                <div className="mt-3">
                  {audioLoading ? (
                    <div className="flex items-center gap-2 hero-accent rounded-xl bg-white/5 px-3 py-3 text-xs opacity-80">
                      <Loader2 size={14} className="animate-spin" /> Loading audio…
                    </div>
                  ) : audioError ? (
                    <p className="rounded-xl bg-bad-soft px-3 py-2 text-xs font-medium text-bad">{audioError}</p>
                  ) : audioUrl ? (
                    <audio controls src={audioUrl} className="w-full" preload="metadata" />
                  ) : null}
                </div>
              </div>
            )}

            {/* Processing / error banner */}
            {detail.status === 'processing' && (
              <div className="rounded-2xl border border-warn-border bg-warn-soft p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-warn">
                  <span className="inline-flex items-center gap-2">
                    <Spinner size={13} /> EchoCare is transcribing, translating and writing notes…
                  </span>
                  <span>{Math.round(detail.progress || 0)}%</span>
                </div>
                <ProgressBar value={detail.progress || 0} tone="warn" animated />
                <p className="mt-2 text-[11px] leading-5 text-warn">
                  This can take a minute or two for longer recordings. You can close this window — processing continues in the
                  background and the library updates automatically.
                </p>
              </div>
            )}

            {detail.status === 'error' && (
              <Alert tone="bad">
                <p className="font-semibold">Processing failed</p>
                <p className="mt-0.5 text-xs leading-5 opacity-90">
                  {detail.processing_error || 'The recording could not be processed.'}
                </p>
                {detail.has_audio && (
                  <button type="button" className="btn-danger mt-3 px-3 py-2 text-xs" onClick={reprocess} disabled={reprocessing}>
                    {reprocessing ? <Spinner size={13} /> : <RefreshCw size={13} />} Retry processing
                  </button>
                )}
              </Alert>
            )}

            {detail.status === 'ready' && detail.processing_error && (
              <Alert tone="warn">
                <p className="text-xs leading-5">{detail.processing_error}</p>
                {detail.has_audio && (
                  <button type="button" className="btn-ghost mt-2 px-3 py-1.5 text-xs" onClick={reprocess} disabled={reprocessing}>
                    {reprocessing ? <Spinner size={13} /> : <RefreshCw size={13} />} Reprocess lecture
                  </button>
                )}
              </Alert>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-1 rounded-xl bg-surface2 p-1">
              {(
                [
                  { key: 'transcript', label: `Transcript (${detail.segments.length})`, icon: FileText },
                  { key: 'notes', label: 'Summary & Notes', icon: BookOpenCheck },
                  { key: 'bookmarks', label: `Bookmarks (${detail.bookmarks.length})`, icon: BookmarkIcon },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setDetailTab(tab.key)}
                  className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    detailTab === tab.key ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  <tab.icon size={13} /> <span className="truncate">{tab.label}</span>
                </button>
              ))}
            </div>

            {detailTab === 'transcript' && (
              <div>
                {detail.segments.length === 0 ? (
                  detail.status === 'processing' ? (
                    <div className="space-y-3">
                      {Array.from({ length: 3 }).map((_, index) => (
                        <Skeleton key={index} className="h-24 w-full rounded-xl" />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={FileText}
                      title="No transcript yet"
                      description={
                        detail.status === 'error'
                          ? 'Retry processing above to generate the transcript.'
                          : 'This lecture does not have any transcript sentences.'
                      }
                      compact
                    />
                  )
                ) : (
                  <ol className="space-y-3">
                    {detail.segments.map((segment) => {
                      const bookmarked = bookmarkedBySegment.get(segment.id)
                      return (
                        <li key={segment.id} className="rounded-2xl border border-soft bg-surface-solid/60 p-4">
                          <div className="mb-2.5 flex items-center justify-between gap-2">
                            <span className="chip chip-neutral">#{segment.seq}</span>
                            <button
                              type="button"
                              onClick={() =>
                                toggleSegmentBookmark(
                                  segment.id,
                                  (segment.translation || segment.original).slice(0, 70).trim() || `Sentence ${segment.seq}`,
                                )
                              }
                              disabled={bookmarkBusy === segment.id}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                                bookmarked
                                  ? 'bg-primary-soft text-primary-dark'
                                  : 'text-muted hover:bg-lavender hover:text-primary'
                              }`}
                              title={bookmarked ? 'Remove bookmark' : 'Bookmark this moment'}
                            >
                              {bookmarkBusy === segment.id ? (
                                <Spinner size={12} />
                              ) : (
                                <BookmarkIcon size={12} className={bookmarked ? 'fill-current' : ''} />
                              )}
                              {bookmarked ? 'Bookmarked' : 'Bookmark'}
                            </button>
                          </div>
                          <div className="grid gap-3 md:grid-cols-2">
                            <div className={`rounded-xl bg-surface2/70 px-3.5 py-3 ${isRtl(detail.source_lang) ? 'urdu text-right' : ''}`}>
                              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                                {languageName(detail.source_lang)}
                              </p>
                              <p className="text-sm leading-6 text-ink">{segment.original}</p>
                            </div>
                            <div className="rounded-xl bg-primary-soft/60 px-3.5 py-3">
                              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-primary-dark/80">
                                {languageName(detail.target_lang)}
                              </p>
                              <p className="text-sm leading-6 text-ink">{segment.translation}</p>
                            </div>
                          </div>
                          {segment.explanation && (
                            <div className="mt-3 flex gap-2.5 rounded-xl border border-soft bg-surface2/40 px-3.5 py-2.5">
                              <Sparkles size={14} className="mt-0.5 shrink-0 text-primary" />
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Simple explanation</p>
                                <p className="mt-0.5 text-xs leading-5 text-muted">{segment.explanation}</p>
                              </div>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                )}
              </div>
            )}

            {detailTab === 'notes' && (
              <div className="space-y-4">
                {detail.summary && (
                  <div className="rounded-2xl border border-soft bg-primary-soft/50 p-4">
                    <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary-dark">
                      <Sparkles size={13} /> Lecture summary
                    </p>
                    <Markdown content={detail.summary} />
                  </div>
                )}
                {detail.notes ? (
                  <div className="rounded-2xl border border-soft bg-surface-solid/70 p-4">
                    <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                      <BookOpenCheck size={13} className="text-primary" /> AI notes
                    </p>
                    <Markdown content={detail.notes} />
                  </div>
                ) : (
                  <EmptyState
                    icon={BookOpenCheck}
                    title="No AI notes yet"
                    description={
                      detail.status === 'processing'
                        ? 'Notes will appear here automatically when processing finishes.'
                        : 'Open this lecture in AI Notes to generate short notes, bullets, key concepts and more.'
                    }
                    action={
                      <Link to={`/notes?lecture=${detail.id}`} className="btn-primary">
                        <Sparkles size={14} /> Generate notes
                      </Link>
                    }
                    compact
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  <Link to={`/notes?lecture=${detail.id}`} className="btn-ghost px-3 py-2 text-xs">
                    <BookOpenCheck size={13} /> Open in AI Notes
                  </Link>
                  <Link to={`/assistant?lecture=${detail.id}`} className="btn-ghost px-3 py-2 text-xs">
                    <MessageSquareText size={13} /> Ask about this lecture
                  </Link>
                </div>
              </div>
            )}

            {detailTab === 'bookmarks' && (
              <div>
                {detail.bookmarks.length === 0 ? (
                  <EmptyState
                    icon={BookmarkIcon}
                    title="No bookmarks in this lecture"
                    description="Open the Transcript tab and bookmark any sentence you want to revisit later."
                    compact
                  />
                ) : (
                  <ul className="space-y-3">
                    {detail.bookmarks.map((bookmark) => (
                      <li key={bookmark.id} className="rounded-2xl border border-soft bg-surface-solid/60 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-bold text-ink">{bookmark.label || 'Bookmarked moment'}</p>
                            <p className="mt-0.5 text-[10.5px] font-medium text-muted">{formatShortDate(bookmark.created_at)}</p>
                            {bookmark.excerpt && (
                              <p
                                className={`mt-2 whitespace-pre-line rounded-xl bg-surface2/70 px-3 py-2 text-xs leading-6 text-ink/85 ${
                                  isRtl(detail.source_lang) ? 'urdu text-right' : ''
                                }`}
                              >
                                {bookmark.excerpt}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteBookmark(bookmark.id)}
                            disabled={bookmarkBusy === 'new'}
                            className="btn-icon h-8 w-8 shrink-0 text-bad hover:border-bad-border"
                            aria-label="Remove bookmark"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this saved lecture?"
        message={
          deleteTarget
            ? `"${deleteTarget.title}" — including its transcript, translation, notes${deleteTarget.kind === 'recorded' ? ' and uploaded audio' : ''} — will be permanently removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete lecture"
        busy={deleting}
        onConfirm={deleteLecture}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null)
        }}
      />

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        subjects={subjects}
        onUploaded={(created) => {
          setUploadOpen(false)
          showToast('Recording uploaded — processing started', 'ok')
          loadList(true)
          loadAll()
          setSelectedId(created.id)
          setDetail(created)
          prevDetailStatus.current = created.status
          setDetailTab('transcript')
        }}
      />
    </div>
  )
}

function UploadModal({
  open,
  onClose,
  subjects,
  onUploaded,
}: {
  open: boolean
  onClose: () => void
  subjects: string[]
  onUploaded: (lecture: LectureDetail) => void
}) {
  const { languages, speechLanguages, ready: languagesReady } = useLanguages()
  const defaultSource = speechLanguages[0]?.code ?? 'ur-PK'
  const defaultTarget = languages.find((language) => language.code === 'en-US')?.code ?? languages[0]?.code ?? 'en-US'

  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [sourceLang, setSourceLang] = useState(defaultSource)
  const [targetLang, setTargetLang] = useState(defaultTarget)
  const [duration, setDuration] = useState(0)
  const [dragOver, setDragOver] = useState(false)
  const [percent, setPercent] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)
  const titleTouched = useRef(false)

  const reset = useCallback(() => {
    setFile(null)
    setTitle('')
    setSubject('')
    setDescription('')
    setSourceLang(defaultSource)
    setTargetLang(defaultTarget)
    setDuration(0)
    setDragOver(false)
    setPercent(0)
    setBusy(false)
    setError('')
    titleTouched.current = false
  }, [defaultSource, defaultTarget])

  useEffect(() => {
    if (!languagesReady) return
    if (!speechLanguages.some((language) => language.code === sourceLang) && speechLanguages.length > 0) {
      setSourceLang(speechLanguages[0].code)
    }
    if (!languages.some((language) => language.code === targetLang) && languages.length > 0) {
      setTargetLang(defaultTarget)
    }
  }, [languagesReady, languages, speechLanguages, sourceLang, targetLang, defaultTarget])

  useEffect(() => {
    if (!open) {
      const timer = window.setTimeout(reset, 250)
      return () => window.clearTimeout(timer)
    }
  }, [open, reset])

  const handleFile = (selected: File | null | undefined) => {
    if (!selected) return
    const ext = extensionOf(selected.name)
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`Unsupported file type "${ext || 'unknown'}". Please choose ${ALLOWED_EXTENSIONS.join(', ')}.`)
      return
    }
    if (selected.size === 0) {
      setError('This file is empty. Please choose a valid audio recording.')
      return
    }
    if (selected.size > MAX_UPLOAD_BYTES) {
      setError(
        `"${selected.name}" is ${formatBytes(selected.size)}. The maximum upload size is 20 MB — please trim or compress the recording.`,
      )
      return
    }
    setError('')
    setFile(selected)
    if (!titleTouched.current || !title.trim()) {
      setTitle(stemOf(selected.name))
    }
    try {
      const url = URL.createObjectURL(selected)
      const probe = new Audio()
      probe.preload = 'metadata'
      probe.onloadedmetadata = () => {
        const value = Number.isFinite(probe.duration) ? probe.duration : 0
        setDuration(value > 0 ? Math.round(value) : 0)
        URL.revokeObjectURL(url)
      }
      probe.onerror = () => URL.revokeObjectURL(url)
      probe.src = url
    } catch {
      /* metadata is optional */
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!file) {
      setError('Please choose an audio file to upload.')
      return
    }
    if (sourceLang === targetLang) {
      setError('Source and target languages must be different.')
      return
    }
    setError('')
    setBusy(true)
    setPercent(0)
    const form = new FormData()
    form.append('file', file)
    form.append('title', title.trim() || stemOf(file.name) || 'Untitled recording')
    form.append('subject', subject.trim())
    form.append('description', description.trim())
    form.append('source_lang', sourceLang)
    form.append('target_lang', targetLang)
    form.append('duration', String(duration))
    try {
      const created = await uploadWithProgress<LectureDetail>('/lectures/upload', form, setPercent)
      onUploaded(created)
    } catch (err: any) {
      setError(err?.message ?? 'Upload failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose()
      }}
      title="Upload a recorded lecture"
      subtitle="MP3, WAV, M4A, OGG, WEBM, FLAC or AAC · up to 20 MB"
      icon={<Upload size={17} />}
      size="lg"
    >
      <form onSubmit={submit} className="space-y-4">
        {/* Drop zone */}
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragOver(false)
            if (busy) return
            handleFile(event.dataTransfer.files?.[0])
          }}
          className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition ${
            dragOver
              ? 'border-primary bg-primary-soft/70'
              : file
                ? 'border-ok-border bg-ok-soft/40'
                : 'border-soft bg-surface2/50 hover:border-lilac'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            id="lecture-file-input"
            onChange={(event) => {
              handleFile(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          {file ? (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white shadow-lg">
                <FileAudio size={22} />
              </div>
              <p className="mt-3 max-w-full truncate text-sm font-bold text-ink">{file.name}</p>
              <p className="mt-1 text-xs text-muted">
                {formatBytes(file.size)}
                {duration > 0 ? ` · ${formatDuration(duration)}` : ''}
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => inputRef.current?.click()} disabled={busy}>
                  <RefreshCw size={12} /> Choose another
                </button>
                <button
                  type="button"
                  className="btn-ghost px-3 py-1.5 text-xs text-bad"
                  onClick={() => {
                    setFile(null)
                    setDuration(0)
                  }}
                  disabled={busy}
                >
                  <X size={12} /> Remove
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <Upload size={22} />
              </div>
              <p className="mt-3 text-sm font-bold text-ink">Drag &amp; drop your recording here</p>
              <p className="mt-1 text-xs text-muted">or</p>
              <button type="button" className="btn-soft mt-2 px-4 py-2 text-xs" onClick={() => inputRef.current?.click()}>
                Browse files
              </button>
              <p className="mt-3 text-[11px] text-muted">Supported: MP3, WAV, M4A, MP4, OGG, WEBM, FLAC, AAC · Max 20 MB</p>
            </>
          )}
        </div>

        {busy && (
          <div className="rounded-xl border border-soft bg-surface2/60 px-3.5 py-3">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 size={13} className="animate-spin text-primary" />
                {percent >= 100 ? 'Finishing upload…' : 'Uploading recording…'}
              </span>
              <span>{percent}%</span>
            </div>
            <ProgressBar value={percent} animated={percent < 100} />
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="upload-title">
              Title
            </label>
            <input
              id="upload-title"
              className="input"
              placeholder="e.g. Biology — Chapter 4: The Water Cycle"
              value={title}
              onChange={(event) => {
                titleTouched.current = true
                setTitle(event.target.value)
              }}
              disabled={busy}
            />
          </div>
          <div>
            <label className="label" htmlFor="upload-subject">
              Subject
            </label>
            <input
              id="upload-subject"
              className="input"
              placeholder="e.g. Biology"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              list="upload-subjects"
              disabled={busy}
            />
            <datalist id="upload-subjects">
              {subjects.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label" htmlFor="upload-desc">
              Description <span className="normal-case text-muted/60">(optional)</span>
            </label>
            <input
              id="upload-desc"
              className="input"
              placeholder="Short description of the lecture"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={busy}
            />
          </div>
          <div>
            <label className="label" htmlFor="upload-source">
              Spoken language
            </label>
            <select
              id="upload-source"
              className="input"
              value={sourceLang}
              onChange={(event) => setSourceLang(event.target.value)}
              disabled={busy}
            >
              {speechLanguages.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name} ({language.native})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="upload-target">
              Translate into
            </label>
            <select
              id="upload-target"
              className="input"
              value={targetLang}
              onChange={(event) => setTargetLang(event.target.value)}
              disabled={busy}
            >
              {languages.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name} ({language.native})
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <Alert tone="bad">{error}</Alert>}

        <div className="flex flex-col-reverse gap-2 border-t border-soft pt-4 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy || !file}>
            {busy ? <Spinner size={14} /> : <Upload size={14} />}
            {busy ? 'Uploading…' : 'Upload & process lecture'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
