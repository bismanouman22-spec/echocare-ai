import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  ChevronRight,
  Clock3,
  History as HistoryIcon,
  Languages as LanguagesIcon,
  Loader2,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { api } from '../lib/api'
import { formatDuration, formatShortDate, isUrduText } from '../lib/format'
import { languageName } from '../lib/languages'
import type { LectureDetail, LectureSummary } from '../lib/types'

export default function History() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedId = Number(searchParams.get('lecture')) || null

  const [lectures, setLectures] = useState<LectureSummary[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<LectureDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [showExplanations, setShowExplanations] = useState(true)
  const [deleting, setDeleting] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const requestSeq = useRef(0)

  useEffect(() => {
    let cancelled = false
    const term = search.trim()
    const timer = window.setTimeout(() => {
      setLoading(true)
      api<LectureSummary[]>(`/lectures${term ? `?search=${encodeURIComponent(term)}` : ''}`)
        .then((data) => {
          if (!cancelled) {
            setLectures(data)
            setError('')
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err?.message ?? 'Could not load lectures.')
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, term ? 250 : 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [search])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      return
    }
    const seq = ++requestSeq.current
    setDetailLoading(true)
    api<LectureDetail>(`/lectures/${selectedId}`)
      .then((data) => {
        if (seq === requestSeq.current) {
          setDetail(data)
          setTitleDraft(data.title)
          setEditingTitle(false)
          setError('')
        }
      })
      .catch((err) => {
        if (seq === requestSeq.current) {
          setDetail(null)
          setError(err?.message ?? 'Could not load this lecture.')
        }
      })
      .finally(() => {
        if (seq === requestSeq.current) setDetailLoading(false)
      })
  }, [selectedId])

  const selectLecture = (id: number) => {
    setSearchParams({ lecture: String(id) })
  }

  const saveTitle = async () => {
    if (!detail || !titleDraft.trim()) return
    try {
      const updated = await api<LectureDetail>(`/lectures/${detail.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: titleDraft.trim() }),
      })
      setDetail(updated)
      setLectures((previous) =>
        previous.map((lecture) =>
          lecture.id === updated.id ? { ...lecture, title: updated.title } : lecture,
        ),
      )
      setEditingTitle(false)
    } catch (err: any) {
      setError(err?.message ?? 'Could not rename this lecture.')
    }
  }

  const deleteLecture = async () => {
    if (!detail) return
    if (!window.confirm(`Delete "${detail.title}"? Its transcript and notes will be permanently removed.`)) {
      return
    }
    setDeleting(true)
    try {
      await api(`/lectures/${detail.id}`, { method: 'DELETE' })
      setLectures((previous) => previous.filter((lecture) => lecture.id !== detail.id))
      setDetail(null)
      setSearchParams({})
    } catch (err: any) {
      setError(err?.message ?? 'Could not delete this lecture.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Lecture History"
        subtitle="Every lecture you have recorded, with transcripts, translations and AI explanations."
      />

      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError('')} className="text-xs font-semibold">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="card flex h-fit max-h-[75vh] flex-col overflow-hidden">
          <div className="border-b border-soft p-3.5">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted/60" />
              <input
                className="input pl-9"
                placeholder="Search transcripts, titles, notes…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="space-y-2 p-3">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="shimmer h-16 rounded-xl" />
                ))}
              </div>
            ) : lectures.length === 0 ? (
              <EmptyState
                icon={HistoryIcon}
                title={search ? 'No matches found' : 'No lectures yet'}
                description={
                  search
                    ? 'Try a different word from the transcript, title or notes.'
                    : 'Recorded lectures appear here automatically when you use the Live Classroom.'
                }
              />
            ) : (
              <ul className="divide-y divide-soft/70">
                {lectures.map((lecture) => (
                  <li key={lecture.id}>
                    <button
                      onClick={() => selectLecture(lecture.id)}
                      className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-lavender/60 ${
                        selectedId === lecture.id ? 'bg-lavender' : ''
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          selectedId === lecture.id
                            ? 'bg-primary text-white'
                            : 'bg-primary-soft text-primary'
                        }`}
                      >
                        <HistoryIcon size={14} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-ink">{lecture.title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-muted">
                          {formatShortDate(lecture.created_at)} · {lecture.segment_count} segments ·{' '}
                          {languageName(lecture.source_lang)} → {languageName(lecture.target_lang)}
                        </p>
                        {lecture.preview_original && (
                          <p className="mt-1 truncate text-[11px] text-muted/80">{lecture.preview_original}</p>
                        )}
                      </div>
                      {lecture.has_notes && (
                        <span className="chip shrink-0 bg-emerald-50 text-emerald-600">
                          <BookOpenCheck size={11} />
                        </span>
                      )}
                      <ChevronRight size={14} className="mt-1.5 shrink-0 text-muted/40" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-soft px-4 py-2.5 text-[11px] text-muted">
            {lectures.length} lecture{lectures.length === 1 ? '' : 's'}
            {search ? ' matching your search' : ''}
          </div>
        </div>

        <div className="card min-h-[480px] overflow-hidden">
          {!selectedId ? (
            <EmptyState
              icon={HistoryIcon}
              title="Select a lecture"
              description="Choose a lecture on the left to read its full transcript, translations and AI explanations."
            />
          ) : detailLoading || !detail ? (
            <div className="flex h-full min-h-[480px] items-center justify-center">
              <Loader2 size={22} className="animate-spin text-primary" />
            </div>
          ) : (
            <div className="flex h-full min-h-[480px] flex-col">
              <div className="border-b border-soft px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {editingTitle ? (
                      <div className="flex items-center gap-2">
                        <input
                          className="input max-w-md"
                          value={titleDraft}
                          autoFocus
                          onChange={(event) => setTitleDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') saveTitle()
                            if (event.key === 'Escape') setEditingTitle(false)
                          }}
                        />
                        <button className="btn-primary px-3 py-2" onClick={saveTitle}>
                          Save
                        </button>
                        <button className="btn-ghost px-2.5 py-2" onClick={() => setEditingTitle(false)}>
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-base font-bold text-ink">{detail.title}</h2>
                        <button
                          className="rounded-lg p-1.5 text-muted transition hover:bg-lavender hover:text-primary"
                          onClick={() => {
                            setTitleDraft(detail.title)
                            setEditingTitle(true)
                          }}
                          title="Rename lecture"
                        >
                          <Pencil size={13} />
                        </button>
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays size={11} /> {formatShortDate(detail.created_at)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 size={11} /> {formatDuration(detail.duration_seconds)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <LanguagesIcon size={11} /> {languageName(detail.source_lang)} →{' '}
                        {languageName(detail.target_lang)}
                      </span>
                      <span>{detail.segments.length} segments</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link to={`/notes?lecture=${detail.id}`} className="btn-soft px-3 py-2 text-xs">
                      <Sparkles size={13} /> AI notes
                    </Link>
                    <button className="btn-danger px-3 py-2 text-xs" onClick={deleteLecture} disabled={deleting}>
                      {deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                      Delete
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-b border-soft bg-lavender/40 px-5 py-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Transcript
                </span>
                <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-muted">
                  <input
                    type="checkbox"
                    className="accent-[#7c3aed]"
                    checked={showExplanations}
                    onChange={(event) => setShowExplanations(event.target.checked)}
                  />
                  Show AI explanations
                </label>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4" style={{ maxHeight: '58vh' }}>
                {detail.segments.length === 0 ? (
                  <EmptyState
                    icon={HistoryIcon}
                    title="No transcript captured"
                    description="This lecture ended before any speech was recognized."
                  />
                ) : (
                  detail.segments.map((segment) => (
                    <div key={segment.id} className="rounded-xl border border-soft/80 p-4">
                      <span className="chip bg-primary-soft text-primary-dark">#{segment.seq}</span>
                      <p
                        className={`${isUrduText(detail.source_lang) ? 'urdu' : ''} mt-2 text-lg font-medium text-ink`}
                      >
                        {segment.original}
                      </p>
                      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
                        <ArrowRight size={11} className="text-lilac" /> Translation
                      </p>
                      <p
                        className={`${isUrduText(detail.target_lang) ? 'urdu' : ''} mt-0.5 text-[14px] font-medium text-primary-dark`}
                      >
                        {segment.translation || '—'}
                      </p>
                      {showExplanations && segment.explanation && (
                        <div className="mt-3 rounded-lg bg-lavender px-3 py-2 text-[12px] leading-5 text-ink/70">
                          <span className="font-semibold text-primary">AI: </span>
                          {segment.explanation}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}