import { FileAudio, FileText, Mic, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminApi } from '../lib/adminApi'
import { formatDuration, formatShortDate } from '../lib/format'
import type { AdminLecture } from '../lib/types'
import { EmptyState } from './EmptyState'
import { Alert, ConfirmDialog, Skeleton, Spinner } from './ui'

export function AdminLectures({
  notify,
  refreshKey = 0,
}: {
  notify: (message: string, tone?: 'ok' | 'bad' | 'warn') => void
  refreshKey?: number
}) {
  const [lectures, setLectures] = useState<AdminLecture[]>([])
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<'all' | 'live' | 'recorded'>('all')
  const [deleteTarget, setDeleteTarget] = useState<AdminLecture | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadLectures = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const data = await adminApi<AdminLecture[]>('/lectures')
      setLectures(data)
      setError('')
      setLoaded(true)
    } catch (err: any) {
      setError(err?.message ?? 'Could not load lectures.')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadLectures(loaded)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return lectures.filter((lecture) => {
      if (kindFilter !== 'all' && lecture.kind !== kindFilter) return false
      if (!needle) return true
      return [lecture.title, lecture.subject, lecture.user_name, lecture.user_email]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [lectures, query, kindFilter])

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await adminApi(`/lectures/${deleteTarget.id}`, { method: 'DELETE' })
      setLectures((previous) => previous.filter((item) => item.id !== deleteTarget.id))
      notify(`Deleted "${deleteTarget.title}"`)
      setDeleteTarget(null)
    } catch (err: any) {
      notify(err?.message ?? 'Could not delete this lecture.', 'bad')
    } finally {
      setDeleting(false)
    }
  }

  const liveCount = lectures.filter((lecture) => lecture.kind === 'live').length
  const recordedCount = lectures.filter((lecture) => lecture.kind === 'recorded').length
  const totalSentences = lectures.reduce((sum, lecture) => sum + lecture.segment_count, 0)

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-4">
          <p className="text-xl font-extrabold text-ink">{lectures.length}</p>
          <p className="text-[11px] font-medium text-muted">Saved lectures across all students</p>
        </div>
        <div className="card p-4">
          <p className="text-xl font-extrabold text-ink">{liveCount}</p>
          <p className="text-[11px] font-medium text-muted">Live classroom lectures</p>
        </div>
        <div className="card p-4">
          <p className="text-xl font-extrabold text-ink">{recordedCount}</p>
          <p className="text-[11px] font-medium text-muted">Uploaded recordings</p>
        </div>
        <div className="card p-4">
          <p className="text-xl font-extrabold text-ink">{totalSentences.toLocaleString()}</p>
          <p className="text-[11px] font-medium text-muted">Translated sentences</p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-soft px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <FileText size={15} className="text-primary" /> All saved lectures
            </h3>
            <p className="text-xs text-muted">Review every student&apos;s live and recorded lectures and remove anything that should not be stored.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-surface2 p-1">
              {(['all', 'live', 'recorded'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setKindFilter(value)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold capitalize transition ${
                    kindFilter === value ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input h-9 w-full pl-8 text-xs sm:w-52"
                placeholder="Search lectures or students…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search lectures"
              />
            </div>
            <button type="button" className="btn-soft h-9 px-3 text-xs" onClick={() => void loadLectures()} disabled={loading}>
              {loading ? <Spinner size={13} /> : <RefreshCw size={13} />} Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="p-5">
            <Alert tone="bad">
              {error}{' '}
              <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void loadLectures()}>
                Try again
              </button>
            </Alert>
          </div>
        )}

        {loading && !loaded ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : !error && filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={query.trim() || kindFilter !== 'all' ? 'No lectures match these filters' : 'No saved lectures yet'}
            description={
              query.trim() || kindFilter !== 'all'
                ? 'Try clearing the search or switching the filter.'
                : 'When students record live classes or upload recordings, they will appear here.'
            }
          />
        ) : !error ? (
          <ul className="divide-y divide-soft/70">
            {filtered.map((lecture) => (
              <li key={lecture.id} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-lavender/30 sm:flex-row sm:items-center">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
                    lecture.kind === 'recorded' ? 'bg-gradient-to-br from-[var(--grad-a)] to-[var(--grad-c)]' : 'bg-brand'
                  }`}
                >
                  {lecture.kind === 'recorded' ? <FileAudio size={17} /> : <Mic size={17} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-ink">{lecture.title}</p>
                    <span className="chip chip-neutral px-2 py-0.5 text-[10px] capitalize">{lecture.kind}</span>
                    {lecture.status === 'ready' ? (
                      <span className="chip chip-ok px-2 py-0.5 text-[10px]">Ready</span>
                    ) : lecture.status === 'processing' ? (
                      <span className="chip chip-warn px-2 py-0.5 text-[10px]">Processing</span>
                    ) : (
                      <span className="chip chip-bad px-2 py-0.5 text-[10px] capitalize">{lecture.status}</span>
                    )}
                    {lecture.subject && <span className="chip chip-primary px-2 py-0.5 text-[10px]">{lecture.subject}</span>}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    <span className="font-semibold text-ink/80">{lecture.user_name}</span>
                    {lecture.user_email && <> · {lecture.user_email}</>} · {formatShortDate(lecture.created_at)}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                    <span>{lecture.segment_count} sentences</span>
                    {lecture.duration_seconds > 0 && <span>{formatDuration(lecture.duration_seconds)}</span>}
                    <span>
                      {lecture.source_lang} → {lecture.target_lang}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-soft shrink-0 self-start px-3 py-2 text-xs text-bad hover:border-bad-border hover:bg-bad-soft sm:self-center"
                  onClick={() => setDeleteTarget(lecture)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this student lecture?"
        message={
          deleteTarget
            ? `"${deleteTarget.title}" by ${deleteTarget.user_name} — including its transcript, translation, notes, flashcards and uploaded audio — will be permanently removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete lecture"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
