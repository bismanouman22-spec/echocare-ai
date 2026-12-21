import {
  ArrowUpRight,
  BookMarked,
  BookOpenCheck,
  ClipboardCopy,
  Download,
  FileDown,
  FileText,
  HelpCircle,
  Lightbulb,
  List,
  MessageSquareText,
  Pencil,
  RefreshCw,
  Save,
  ScrollText,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { LanguagePair } from '../components/LanguagePair'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/PageHeader'
import { Alert, Skeleton, Spinner, Toast } from '../components/ui'
import { usePageAssistantContext } from '../context/AssistantContext'
import { api } from '../lib/api'
import { exportNotesPdf, notesFilename } from '../lib/export'
import { formatDate, isUrduText } from '../lib/format'
import { languageName } from '../lib/languages'
import type { LectureDetail, LectureSummary } from '../lib/types'

type StyleKey = 'short' | 'detailed' | 'bullets' | 'definitions' | 'concepts' | 'questions'

const STYLE_OPTIONS: { key: StyleKey; label: string; hint: string; icon: LucideIcon }[] = [
  { key: 'short', label: 'Short', hint: 'Quick revision', icon: ScrollText },
  { key: 'detailed', label: 'Detailed', hint: 'Full study notes', icon: FileText },
  { key: 'bullets', label: 'Bullets', hint: 'Bullet points only', icon: List },
  { key: 'definitions', label: 'Definitions', hint: 'Terms & meanings', icon: BookMarked },
  { key: 'concepts', label: 'Key concepts', hint: 'Ideas explained', icon: Lightbulb },
  { key: 'questions', label: 'Questions', hint: 'Exam-style Q&A', icon: HelpCircle },
]

function styleLabel(key: StyleKey): string {
  return STYLE_OPTIONS.find((option) => option.key === key)?.label ?? key
}

interface SubjectGroup {
  subject: string
  lectures: LectureSummary[]
}

function groupBySubject(lectures: LectureSummary[]): SubjectGroup[] {
  const map = new Map<string, LectureSummary[]>()
  for (const lecture of lectures) {
    const key = (lecture.subject || '').trim() || 'General'
    const list = map.get(key)
    if (list) list.push(lecture)
    else map.set(key, [lecture])
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => {
      if (a === 'General') return 1
      if (b === 'General') return -1
      return a.localeCompare(b)
    })
    .map(([subject, items]) => ({ subject, lectures: items }))
}

export default function Notes() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedId = Number(searchParams.get('lecture')) || null

  const [lectures, setLectures] = useState<LectureSummary[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [detail, setDetail] = useState<LectureDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [busy, setBusy] = useState<'regenerate' | 'save' | null>(null)
  const [busyStyle, setBusyStyle] = useState<StyleKey | null>(null)
  const [activeStyle, setActiveStyle] = useState<StyleKey | null>(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)
  const [editing, setEditing] = useState(false)
  const [notesDraft, setNotesDraft] = useState('')
  const toastTimer = useRef<number | null>(null)

  const flash = (message: string, tone: 'ok' | 'bad' | 'warn' = 'ok') => {
    setToast({ message, tone })
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3000)
  }

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [])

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
      .catch((err: any) => {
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
    setActiveStyle(null)
    setError('')
    api<LectureDetail>(`/lectures/${selectedId}`)
      .then((data) => {
        if (!cancelled) {
          setDetail(data)
          setNotesDraft(data.notes)
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message ?? 'Could not load this lecture.')
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedId])

  const groups = useMemo(() => groupBySubject(lectures), [lectures])

  const assistantContext = useMemo(() => {
    if (!detail) return null
    const notes = (editing ? notesDraft : detail.notes || '').trim()
    const parts = ['Study notes workspace (AI Notes).']
    if (detail.subject) parts.push(`Subject: ${detail.subject}`)
    if (detail.summary?.trim()) parts.push(`Lecture summary:\n${detail.summary.trim()}`)
    if (notes) parts.push(`Study notes:\n${notes}`)
    return { title: detail.title, summary: parts.join('\n\n').slice(0, 3800) }
  }, [detail, editing, notesDraft])

  usePageAssistantContext(assistantContext)

  const regenerate = async () => {
    if (!detail) return
    setBusy('regenerate')
    setError('')
    try {
      const updated = await api<LectureDetail>(`/lectures/${detail.id}/notes`, { method: 'POST' })
      setDetail(updated)
      setNotesDraft(updated.notes)
      setActiveStyle(null)
      setEditing(false)
      setLectures((previous) =>
        previous.map((lecture) =>
          lecture.id === updated.id
            ? { ...lecture, has_notes: Boolean(updated.notes), summary: updated.summary }
            : lecture,
        ),
      )
      flash('Summary and AI notes regenerated')
    } catch (err: any) {
      setError(err?.message ?? 'Could not generate notes.')
    } finally {
      setBusy(null)
    }
  }

  const generateStyle = async (style: StyleKey) => {
    if (!detail) return
    setBusyStyle(style)
    setError('')
    try {
      const response = await api<{ style: string; notes: string }>(`/lectures/${detail.id}/notes/generate`, {
        method: 'POST',
        body: JSON.stringify({ style }),
      })
      setDetail((previous) => (previous ? { ...previous, notes: response.notes } : previous))
      setNotesDraft(response.notes)
      setActiveStyle(style)
      setEditing(false)
      setLectures((previous) =>
        previous.map((lecture) => (lecture.id === detail.id ? { ...lecture, has_notes: Boolean(response.notes) } : lecture)),
      )
      flash(`${styleLabel(style)} notes generated`)
    } catch (err: any) {
      setError(err?.message ?? 'Could not generate notes.')
    } finally {
      setBusyStyle(null)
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
      setLectures((previous) =>
        previous.map((lecture) =>
          lecture.id === updated.id ? { ...lecture, has_notes: Boolean(updated.notes) } : lecture,
        ),
      )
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
      flash('Clipboard is not available in this browser.', 'bad')
    }
  }

  const downloadNotes = () => {
    if (!detail) return
    const text = `# ${detail.title}\n\n> ${formatDate(detail.created_at)} · ${languageName(detail.source_lang)} → ${languageName(detail.target_lang)}\n\n## Summary\n\n${detail.summary || '—'}\n\n${detail.notes || ''}\n`
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = notesFilename(detail.title, 'md')
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const exportPdf = () => {
    if (!detail) return
    const opened = exportNotesPdf({
      title: detail.title,
      subject: detail.subject,
      date: formatDate(detail.created_at),
      meta: `${languageName(detail.source_lang)} → ${languageName(detail.target_lang)} · ${detail.segments.length} sentences${detail.subject ? ` · ${detail.subject}` : ''}`,
      summary: detail.summary,
      notes: detail.notes,
    })
    if (!opened) {
      flash('Your browser blocked the export window. Allow pop-ups for EchoCare and try again.', 'warn')
    } else {
      flash('Export opened — use “Save as PDF” in the print dialog')
    }
  }

  const canExport = Boolean(detail && (detail.notes || detail.summary))

  return (
    <div>
      <PageHeader
        title="AI Notes Helper"
        subtitle="Generate, edit and export structured study notes from every lecture transcript."
        actions={
          detail && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={copyNotes} disabled={!canExport}>
                <ClipboardCopy size={14} /> Copy
              </button>
              <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={downloadNotes} disabled={!canExport}>
                <Download size={14} /> Markdown
              </button>
              <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={exportPdf} disabled={!canExport}>
                <FileDown size={14} /> Export PDF
              </button>
            </div>
          )
        }
      />

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      {error && (
        <Alert tone="bad" className="mb-4" onDismiss={() => setError('')}>
          {error}
        </Alert>
      )}

      <div className="grid gap-5 xl:grid-cols-[310px_minmax(0,1fr)]">
        {/* Lecture picker grouped by subject */}
        <aside className="card h-fit overflow-hidden xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]">
          <div className="border-b border-soft px-4 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <BookOpenCheck size={15} className="text-primary" /> Lectures by subject
            </h2>
            <p className="mt-0.5 text-[11px] text-muted">Pick a lecture to read or generate notes.</p>
          </div>
          {listLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-14 rounded-xl" />
              ))}
            </div>
          ) : lectures.length === 0 ? (
            <EmptyState
              icon={BookOpenCheck}
              title="No lectures yet"
              description="Record a lecture in the Live Classroom or upload a recording and EchoCare will prepare notes for you."
              action={
                <Link to="/live" className="btn-primary">
                  <Sparkles size={14} /> Start a lecture
                </Link>
              }
              compact
            />
          ) : (
            <div className="max-h-[60vh] overflow-y-auto px-2 py-2">
              {groups.map((group) => (
                <div key={group.subject} className="mb-1.5">
                  <p className="flex items-center justify-between px-2 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-muted">
                    <span className="truncate">{group.subject}</span>
                    <span className="font-semibold normal-case tracking-normal text-muted/80">{group.lectures.length}</span>
                  </p>
                  <ul className="space-y-0.5">
                    {group.lectures.map((lecture) => {
                      const active = selectedId === lecture.id
                      return (
                        <li key={lecture.id}>
                          <button
                            type="button"
                            onClick={() => setSearchParams({ lecture: String(lecture.id) })}
                            className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition ${
                              active ? 'bg-primary-soft' : 'hover:bg-lavender/70'
                            }`}
                          >
                            <div
                              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                                lecture.has_notes ? 'bg-ok-soft text-ok' : 'bg-lavender text-primary'
                              }`}
                            >
                              {lecture.has_notes ? <BookOpenCheck size={13} /> : <FileText size={13} />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`truncate text-[12.5px] font-semibold ${
                                  active ? 'text-primary-dark' : 'text-ink'
                                }`}
                              >
                                {lecture.title}
                              </p>
                              <p className="mt-0.5 truncate text-[10.5px] text-muted">
                                {formatDate(lecture.created_at).split(',')[0]} · {lecture.segment_count} sentences
                              </p>
                            </div>
                            {lecture.has_notes && (
                              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-ok" title="Notes ready" />
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Document workspace */}
        <div className="card min-h-[560px] overflow-hidden">
          {!selectedId ? (
            <EmptyState
              icon={BookOpenCheck}
              title="Select a lecture"
              description="Your AI summary and study notes will appear here in a document-style workspace."
              compact
            />
          ) : detailLoading || !detail ? (
            <div className="space-y-4 p-6">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="mt-6 h-24 w-full rounded-2xl" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          ) : (
            <div>
              {/* Document header */}
              <div className="border-b border-soft px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-lg font-extrabold tracking-tight text-ink">{detail.title}</h2>
                      {detail.subject && <span className="chip chip-primary">{detail.subject}</span>}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-muted">
                      {formatDate(detail.created_at)} · <LanguagePair source={languageName(detail.source_lang)} target={languageName(detail.target_lang)} /> · {detail.segments.length} sentences
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link to={`/library?lecture=${detail.id}`} className="btn-ghost px-2.5 py-1.5 text-[11px]">
                      <BookOpenCheck size={12} /> Library
                    </Link>
                    <Link to={`/assistant?lecture=${detail.id}`} className="btn-ghost px-2.5 py-1.5 text-[11px]">
                      <MessageSquareText size={12} /> Ask Echo AI
                    </Link>
                    <Link to={`/tools?lecture=${detail.id}`} className="btn-ghost px-2.5 py-1.5 text-[11px]">
                      <Wrench size={12} /> Study Tools
                    </Link>
                  </div>
                </div>
              </div>

              {/* Style generator */}
              <div className="border-b border-soft bg-surface2/50 px-5 py-4 sm:px-6">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                    <Sparkles size={12} /> Generate notes from transcript
                  </p>
                  <button
                    type="button"
                    className="btn-ghost px-2.5 py-1.5 text-[11px]"
                    onClick={regenerate}
                    disabled={busy !== null || busyStyle !== null}
                    title="Regenerate both the summary and full notes"
                  >
                    {busy === 'regenerate' ? <Spinner size={12} /> : <RefreshCw size={12} />}
                    Regenerate summary + notes
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {STYLE_OPTIONS.map((option) => {
                    const Icon = option.icon
                    const loading = busyStyle === option.key
                    const active = activeStyle === option.key
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => generateStyle(option.key)}
                        disabled={busy !== null || busyStyle !== null}
                        className={`group flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                          active
                            ? 'border-primary bg-primary-soft/70'
                            : 'border-soft bg-surface-solid hover:border-primary/50 hover:bg-lavender/60'
                        }`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white shadow-sm">
                          {loading ? <Spinner size={13} className="text-white" /> : <Icon size={14} />}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12.5px] font-bold text-ink">{option.label}</span>
                          <span className="block truncate text-[10.5px] text-muted">
                            {loading ? 'Generating…' : option.hint}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Document body */}
              <div className="space-y-5 px-5 py-5 sm:px-6">
                {/* Summary */}
                <div className="relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary-soft/80 via-surface-solid to-surface-solid p-4 sm:p-5">
                  <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-primary/15 blur-2xl" />
                  <p className="relative flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-primary">
                    <Sparkles size={12} /> Lecture summary
                  </p>
                  {detail.summary ? (
                    <div
                      className={`relative mt-2 text-[13.5px] leading-6 text-ink/85 ${
                        isUrduText(detail.target_lang) ? 'urdu text-right' : ''
                      }`}
                    >
                      <Markdown text={detail.summary} />
                    </div>
                  ) : (
                    <p className="relative mt-1.5 text-[13px] leading-6 text-muted">
                      A summary is created together with your AI notes — press “Regenerate summary + notes” to build one.
                    </p>
                  )}
                </div>

                {/* Notes document */}
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                      <FileText size={15} className="text-primary" /> Study notes
                      {activeStyle && <span className="chip chip-primary">{styleLabel(activeStyle)}</span>}
                    </h3>
                    {detail.notes &&
                      (editing ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            className="btn-primary px-3 py-1.5 text-xs"
                            onClick={saveNotes}
                            disabled={busy === 'save'}
                          >
                            {busy === 'save' ? <Spinner size={12} /> : <Save size={12} />}
                            Save notes
                          </button>
                          <button
                            type="button"
                            className="btn-ghost px-2.5 py-1.5 text-xs"
                            onClick={() => {
                              setEditing(false)
                              setNotesDraft(detail.notes)
                            }}
                            disabled={busy === 'save'}
                          >
                            <X size={13} /> Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn-ghost px-3 py-1.5 text-xs"
                          onClick={() => setEditing(true)}
                        >
                          <Pencil size={12} /> Edit notes
                        </button>
                      ))}
                  </div>

                  {editing ? (
                    <div className="space-y-2">
                      <textarea
                        className="input min-h-[320px] font-mono text-[12px] leading-6"
                        value={notesDraft}
                        onChange={(event) => setNotesDraft(event.target.value)}
                        placeholder="Write your notes in Markdown…"
                        aria-label="Edit study notes"
                      />
                      <p className="text-[10.5px] text-muted">
                        Markdown is supported: # headings, **bold**, - lists and &gt; quotes. {notesDraft.length} characters.
                      </p>
                    </div>
                  ) : detail.notes ? (
                    <article
                      className={`paper-doc rounded-2xl border border-soft bg-surface-solid px-5 py-6 shadow-[0_18px_40px_-30px_rgba(60,30,120,0.45)] sm:px-8 ${
                        isUrduText(detail.target_lang) ? 'urdu text-right' : ''
                      }`}
                    >
                      <Markdown text={detail.notes} />
                    </article>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-lilac/70 bg-lavender/40 px-5 py-10 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white shadow-md">
                        <Sparkles size={20} />
                      </div>
                      <p className="mt-3 text-sm font-bold text-ink">No AI notes for this lecture yet</p>
                      <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted">
                        Choose a note style above — short, detailed, bullet points, definitions, key concepts or exam
                        questions — and EchoCare will build structured notes from the lecture transcript.
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          className="btn-primary px-4 py-2 text-xs"
                          onClick={() => generateStyle('detailed')}
                          disabled={busyStyle !== null || busy !== null}
                        >
                          {busyStyle === 'detailed' ? <Spinner size={13} /> : <Sparkles size={13} />}
                          Generate detailed notes
                        </button>
                        <button
                          type="button"
                          className="btn-soft px-4 py-2 text-xs"
                          onClick={() => generateStyle('short')}
                          disabled={busyStyle !== null || busy !== null}
                        >
                          {busyStyle === 'short' ? <Spinner size={13} /> : <ScrollText size={13} />}
                          Short notes
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer links */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-soft pt-4">
                  <p className="text-[11px] text-muted">
                    {detail.notes ? `${detail.notes.length.toLocaleString()} characters · saved to your library` : 'Notes are saved per lecture'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/tools?lecture=${detail.id}&tab=flashcards`} className="btn-soft px-3 py-1.5 text-[11px]">
                      Make flashcards <ArrowUpRight size={12} />
                    </Link>
                    <Link to={`/library?lecture=${detail.id}`} className="btn-soft px-3 py-1.5 text-[11px]">
                      Open transcript <ArrowUpRight size={12} />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
