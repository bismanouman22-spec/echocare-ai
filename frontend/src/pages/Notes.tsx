import {
  BookOpenCheck,
  ClipboardCopy,
  Download,
  FileText,
  History as HistoryIcon,
  Loader2,
  Pencil,
  Save,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/PageHeader'
import { api } from '../lib/api'
import { formatDate, isUrduText } from '../lib/format'
import { languageName } from '../lib/languages'
import type { LectureDetail, LectureSummary } from '../lib/types'

function safeFilename(title: string): string {
  return `${title.replace(/[^\w\d\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'lecture'}-notes.md`
}

export default function Notes() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedId = Number(searchParams.get('lecture')) || null

  const [lectures, setLectures] = useState<LectureSummary[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [detail, setDetail] = useState<LectureDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [busy, setBusy] = useState<'generate' | 'save' | null>(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [editing, setEditing] = useState(false)
  const [notesDraft, setNotesDraft] = useState('')
  const toastTimer = useRef<number | null>(null)

  const flash = (message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2600)
  }

  useEffect(() => {
    let cancelled = false
    api<LectureSummary[]>('/lectures')
      .then((data) => {
        if (cancelled) return
        setLectures(data)
        if (!selectedId && data.length > 0) {
          const preferred = data.find((lecture) => lecture.has_notes) ?? data[0]
          setSearchParams({ lecture: String(preferred.id) }, { replace: true })
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message ?? 'Could not load lectures.')
      })
      .finally(() => {
        if (!cancelled) setListLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      return
    }
    let cancelled = false
    setDetailLoading(true)
    setEditing(false)
    api<LectureDetail>(`/lectures/${selectedId}`)
      .then((data) => {
        if (!cancelled) {
          setDetail(data)
          setNotesDraft(data.notes)
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message ?? 'Could not load this lecture.')
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedId])

  const regenerate = async () => {
    if (!detail) return
    setBusy('generate')
    setError('')
    try {
      const updated = await api<LectureDetail>(`/lectures/${detail.id}/notes`, { method: 'POST' })
      setDetail(updated)
      setNotesDraft(updated.notes)
      setLectures((previous) =>
        previous.map((lecture) =>
          lecture.id === updated.id ? { ...lecture, has_notes: Boolean(updated.notes), summary: updated.summary } : lecture,
        ),
      )
      flash('AI notes generated')
    } catch (err: any) {
      setError(err?.message ?? 'Could not generate notes.')
    } finally {
      setBusy(null)
    }
  }

  const saveNotes = async () => {
    if (!detail) return
    setBusy('save')
    try {
      const updated = await api<LectureDetail>(`/lectures/${detail.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes: notesDraft }),
      })
      setDetail(updated)
      setEditing(false)
      flash('Notes saved')
    } catch (err: any) {
      setError(err?.message ?? 'Could not save notes.')
    } finally {
      setBusy(null)
    }
  }

  const copyNotes = async () => {
    if (!detail) return
    const text = `${detail.title}\n${formatDate(detail.created_at)}\n\nSUMMARY\n${detail.summary || '—'}\n\nNOTES\n${detail.notes || '—'}`
    try {
      await navigator.clipboard.writeText(text)
      flash('Notes copied to clipboard')
    } catch {
      setError('Clipboard is not available in this browser.')
    }
  }

  const downloadNotes = () => {
    if (!detail) return
    const text = `# ${detail.title}\n\n> ${formatDate(detail.created_at)} · ${languageName(detail.source_lang)} → ${languageName(detail.target_lang)}\n\n## Summary\n\n${detail.summary || '—'}\n\n${detail.notes || ''}\n`
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = safeFilename(detail.title)
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader
        title="My Lecture Notes"
        subtitle="AI-generated summaries and study notes for every lecture you recorded."
        actions={
          detail && (
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={copyNotes}>
                <ClipboardCopy size={14} /> Copy
              </button>
              <button className="btn-ghost" onClick={downloadNotes}>
                <Download size={14} /> Download
              </button>
            </div>
          )
        }
      />

      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700">
          {toast}
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-600">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError('')} className="text-xs font-semibold">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="card h-fit max-h-[75vh] overflow-hidden">
          <div className="border-b border-soft px-4 py-3">
            <h2 className="text-sm font-bold text-ink">Your lectures</h2>
            <p className="text-[11px] text-muted">Pick a lecture to read or generate notes.</p>
          </div>
          {listLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="shimmer h-14 rounded-xl" />
              ))}
            </div>
          ) : lectures.length === 0 ? (
            <EmptyState
              icon={BookOpenCheck}
              title="No lectures yet"
              description="Record a lecture in the Live Classroom and EchoCare will prepare notes for you."
              action={
                <Link to="/live" className="btn-primary">
                  <Sparkles size={14} /> Start a lecture
                </Link>
              }
            />
          ) : (
            <ul className="max-h-[62vh] divide-y divide-soft/70 overflow-y-auto">
              {lectures.map((lecture) => (
                <li key={lecture.id}>
                  <button
                    onClick={() => setSearchParams({ lecture: String(lecture.id) })}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-lavender/60 ${
                      selectedId === lecture.id ? 'bg-lavender' : ''
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        lecture.has_notes ? 'bg-emerald-50 text-emerald-600' : 'bg-primary-soft text-primary'
                      }`}
                    >
                      {lecture.has_notes ? <BookOpenCheck size={14} /> : <FileText size={14} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{lecture.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-muted">
                        {formatDate(lecture.created_at).split(',')[0]} · {lecture.segment_count} segments
                      </p>
                      <span
                        className={`chip mt-1.5 ${
                          lecture.has_notes ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                        }`}
                      >
                        {lecture.has_notes ? 'Notes ready' : 'No notes yet'}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card min-h-[520px] overflow-hidden">
          {!selectedId ? (
            <EmptyState
              icon={BookOpenCheck}
              title="Select a lecture"
              description="Your AI summary and study notes will appear here."
            />
          ) : detailLoading || !detail ? (
            <div className="flex h-full min-h-[520px] items-center justify-center">
              <Loader2 size={22} className="animate-spin text-primary" />
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-soft px-5 py-4">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold text-ink">{detail.title}</h2>
                  <p className="mt-1 text-[11px] text-muted">
                    {formatDate(detail.created_at)} · {languageName(detail.source_lang)} →{' '}
                    {languageName(detail.target_lang)} · {detail.segments.length} segments
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/history?lecture=${detail.id}`} className="btn-ghost px-3 py-2 text-xs">
                    <HistoryIcon size={13} /> Transcript
                  </Link>
                  {detail.notes ? (
                    <button
                      className="btn-soft px-3 py-2 text-xs"
                      onClick={regenerate}
                      disabled={busy === 'generate'}
                    >
                      {busy === 'generate' ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Sparkles size={13} />
                      )}
                      Regenerate
                    </button>
                  ) : (
                    <button className="btn-primary px-3 py-2 text-xs" onClick={regenerate} disabled={busy === 'generate'}>
                      {busy === 'generate' ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Sparkles size={13} />
                      )}
                      Generate AI notes
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-5 px-5 py-5" style={{ maxHeight: '64vh', overflowY: 'auto' }}>
                <div className="rounded-xl border border-soft bg-gradient-to-br from-primary-soft/70 to-white p-4">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                    <Sparkles size={11} /> Lecture summary
                  </p>
                  <p
                    className={`${isUrduText(detail.target_lang) ? 'urdu' : ''} mt-1.5 text-[13.5px] leading-6 text-ink/80`}
                  >
                    {detail.summary || 'A summary is generated together with your AI notes.'}
                  </p>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-ink">Study notes</h3>
                    {detail.notes &&
                      (editing ? (
                        <div className="flex gap-1.5">
                          <button className="btn-primary px-3 py-1.5 text-xs" onClick={saveNotes} disabled={busy === 'save'}>
                            {busy === 'save' ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                            Save
                          </button>
                          <button
                            className="btn-ghost px-2 py-1.5"
                            onClick={() => {
                              setEditing(false)
                              setNotesDraft(detail.notes)
                            }}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-primary"
                          onClick={() => setEditing(true)}
                        >
                          <Pencil size={11} /> Edit
                        </button>
                      ))}
                  </div>

                  {editing ? (
                    <textarea
                      className="input min-h-[260px] font-mono text-[12px] leading-6"
                      value={notesDraft}
                      onChange={(event) => setNotesDraft(event.target.value)}
                    />
                  ) : detail.notes ? (
                    <div className={`rounded-xl border border-soft p-4 ${isUrduText(detail.target_lang) ? 'urdu' : ''}`}>
                      <Markdown text={detail.notes} />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-lilac/70 bg-lavender/50 px-5 py-8 text-center">
                      <BookOpenCheck size={20} className="mx-auto text-primary" />
                      <p className="mt-2 text-sm font-semibold text-ink">No AI notes for this lecture yet</p>
                      <p className="mt-1 text-xs text-muted">
                        Generate structured notes from the transcript in one click.
                      </p>
                      <button
                        className="btn-primary mt-4"
                        onClick={regenerate}
                        disabled={busy === 'generate'}
                      >
                        {busy === 'generate' ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Sparkles size={14} />
                        )}
                        Generate notes now
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}