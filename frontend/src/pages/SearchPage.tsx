import {
  ArrowUpRight,
  Bookmark as BookmarkIcon,
  BookOpenCheck,
  CalendarDays,
  Clock3,
  FileAudio,
  FileText,
  Mic,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { LanguagePair } from '../components/LanguagePair'
import { PageHeader } from '../components/PageHeader'
import { Alert, Skeleton, Spinner, Toast } from '../components/ui'
import { api } from '../lib/api'
import { formatDuration, formatShortDate } from '../lib/format'
import { isRtl, languageName } from '../lib/languages'
import type { Bookmark, LectureSummary } from '../lib/types'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim()
  if (!needle || !text) return <>{text}</>
  const parts = text.split(new RegExp(`(${escapeRegExp(needle)})`, 'ig'))
  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === needle.toLowerCase() ? (
          <mark key={index} className="rounded bg-primary-soft px-0.5 font-semibold text-primary-dark">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  )
}

export default function SearchPage() {
  const [searchParams] = useSearchParams()
  const qParam = searchParams.get('q') ?? ''
  const [query, setQuery] = useState(qParam)
  const [debounced, setDebounced] = useState(qParam.trim())
  const [subject, setSubject] = useState('')
  const [subjects, setSubjects] = useState<string[]>([])
  const [results, setResults] = useState<LectureSummary[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')

  const [bookmarks, setBookmarks] = useState<Bookmark[]>([])
  const [bookmarksLoading, setBookmarksLoading] = useState(true)
  const [bookmarksError, setBookmarksError] = useState('')
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)

  const requestSeq = useRef(0)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    setQuery(qParam)
  }, [qParam])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    api<LectureSummary[]>('/lectures')
      .then((data) => {
        setSubjects(Array.from(new Set(data.map((lecture) => lecture.subject).filter(Boolean))).sort())
      })
      .catch(() => {
        /* subject filter options are optional */
      })
  }, [])

  const loadBookmarks = useCallback(async () => {
    setBookmarksLoading(true)
    setBookmarksError('')
    try {
      setBookmarks(await api<Bookmark[]>('/bookmarks'))
    } catch (err: any) {
      setBookmarksError(err?.message ?? 'Could not load your bookmarks.')
    } finally {
      setBookmarksLoading(false)
    }
  }, [])

  useEffect(() => {
    loadBookmarks()
  }, [loadBookmarks])

  useEffect(() => {
    if (!debounced && !subject) {
      setResults(null)
      setSearchError('')
      setSearching(false)
      return
    }
    const seq = ++requestSeq.current
    setSearching(true)
    setSearchError('')
    const params = new URLSearchParams()
    if (debounced) params.set('search', debounced)
    if (subject) params.set('subject', subject)
    api<LectureSummary[]>(`/lectures?${params.toString()}`)
      .then((data) => {
        if (seq !== requestSeq.current) return
        setResults(data)
      })
      .catch((err: any) => {
        if (seq !== requestSeq.current) return
        setSearchError(err?.message ?? 'Search failed. Please try again.')
        setResults([])
      })
      .finally(() => {
        if (seq === requestSeq.current) setSearching(false)
      })
  }, [debounced, subject])

  const deleteBookmark = async (bookmark: Bookmark) => {
    setDeletingId(bookmark.id)
    try {
      await api(`/bookmarks/${bookmark.id}`, { method: 'DELETE' })
      setBookmarks((previous) => previous.filter((item) => item.id !== bookmark.id))
      setToast({ message: 'Bookmark removed', tone: 'ok' })
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not remove this bookmark.', tone: 'bad' })
    } finally {
      setDeletingId(null)
    }
  }

  const totalMatches = useMemo(() => results?.length ?? 0, [results])
  const hasQuery = Boolean(debounced || subject)

  return (
    <div>
      <PageHeader
        title="Smart Search & Bookmarks"
        subtitle="Search across lecture titles, transcripts, translations and AI notes — and revisit your bookmarked moments."
      />

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      {/* Search hero */}
      <section className="card relative mb-6 overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/15 blur-3xl" />
        <div className="relative">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-primary" />
              <input
                className="input py-3.5 pl-11 pr-10 text-[15px]"
                placeholder="Search lectures, Urdu transcript lines, English translations, notes…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search lectures and transcripts"
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-muted transition hover:bg-lavender hover:text-ink"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <select
              className="input lg:w-56"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              aria-label="Filter by subject"
            >
              <option value="">All subjects</option>
              {subjects.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <span className="chip chip-neutral">
              <Sparkles size={10} /> Titles
            </span>
            <span className="chip chip-neutral">
              <FileText size={10} /> Transcript lines
            </span>
            <span className="chip chip-neutral">
              <BookOpenCheck size={10} /> Translations &amp; notes
            </span>
            {hasQuery && !searching && results && (
              <span className="ml-auto font-semibold text-primary">
                {totalMatches} lecture{totalMatches === 1 ? '' : 's'} found
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Search results */}
      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Search size={15} className="text-primary" /> Lecture search
          </h2>
          {hasQuery && (
            <button
              type="button"
              className="cursor-pointer text-xs font-semibold text-primary hover:text-primary-dark"
              onClick={() => {
                setQuery('')
                setSubject('')
              }}
            >
              Clear search
            </button>
          )}
        </div>

        {searchError && <Alert tone="bad">{searchError}</Alert>}

        {!hasQuery ? (
          <div className="card">
            <EmptyState
              icon={Search}
              title="Search everything you have learned"
              description="Type a word or phrase — like “water cycle” or an Urdu term from your lecture — to search titles, transcripts, translations and AI notes. You can also filter by subject."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {['photosynthesis', 'water cycle', 'definition', 'summary'].slice(0, 3).map((sample) => (
                    <button key={sample} type="button" className="btn-soft px-3 py-2 text-xs" onClick={() => setQuery(sample)}>
                      Try &ldquo;{sample}&rdquo;
                    </button>
                  ))}
                </div>
              }
              compact
            />
          </div>
        ) : searching ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="card p-5">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-xl" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="mt-2 h-3 w-1/2" />
                  </div>
                </div>
                <Skeleton className="mt-4 h-10 w-full" />
              </div>
            ))}
          </div>
        ) : results && results.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Search}
              title="No lectures matched"
              description={`Nothing matched ${debounced ? `"${debounced}"` : 'your filters'}${subject ? ` in ${subject}` : ''}. Try a shorter or different keyword, or clear the subject filter.`}
              action={
                <button type="button" className="btn-ghost" onClick={() => setSubject('')}>
                  Search all subjects
                </button>
              }
              compact
            />
          </div>
        ) : results ? (
          <ul className="stagger space-y-3">
            {results.map((lecture) => (
              <li key={lecture.id}>
                <article className="card card-hover group p-4 sm:p-5">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${
                        lecture.kind === 'recorded'
                          ? 'bg-gradient-to-br from-[var(--grad-a)] to-[var(--grad-c)]'
                          : 'bg-brand'
                      }`}
                    >
                      {lecture.kind === 'recorded' ? <FileAudio size={18} /> : <Mic size={18} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/library?lecture=${lecture.id}`}
                          className="text-[15px] font-bold leading-snug text-ink transition group-hover:text-primary"
                        >
                          <Highlight text={lecture.title} query={debounced} />
                        </Link>
                        {lecture.subject && (
                          <span className="chip chip-primary">
                            <Highlight text={lecture.subject} query={debounced} />
                          </span>
                        )}
                        {lecture.kind === 'recorded' && <span className="chip chip-neutral">Recorded</span>}
                        {lecture.has_notes && (
                          <span className="chip chip-ok">
                            <BookOpenCheck size={10} /> Notes
                          </span>
                        )}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays size={11} /> {formatShortDate(lecture.created_at)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock3 size={11} /> {formatDuration(lecture.duration_seconds)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <FileText size={11} /> {lecture.segment_count} sentences
                        </span>
                        <LanguagePair source={languageName(lecture.source_lang)} target={languageName(lecture.target_lang)} />
                      </p>
                      {(lecture.preview_original || lecture.preview_translation) && (
                        <div className="mt-3 grid gap-2 rounded-xl bg-surface2/70 px-3.5 py-2.5 sm:grid-cols-2">
                          {lecture.preview_original && (
                            <p
                              className={`line-clamp-3 text-xs leading-6 text-ink/85 ${
                                isRtl(lecture.source_lang) ? 'urdu text-right' : ''
                              }`}
                            >
                              <Highlight text={lecture.preview_original} query={debounced} />
                            </p>
                          )}
                          {lecture.preview_translation && (
                            <p className="line-clamp-3 text-xs leading-6 text-muted">
                              <Highlight text={lecture.preview_translation} query={debounced} />
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    <Link
                      to={`/library?lecture=${lecture.id}`}
                      className="btn-soft hidden shrink-0 px-3 py-2 text-xs sm:inline-flex"
                    >
                      Open <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {/* Bookmarks */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <BookmarkIcon size={15} className="text-primary" /> Saved bookmarks
            {!bookmarksLoading && <span className="text-xs font-semibold text-muted">({bookmarks.length})</span>}
          </h2>
          <Link to="/library" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
            Browse library <ArrowUpRight size={13} />
          </Link>
        </div>

        {bookmarksError && (
          <Alert tone="bad" className="mb-3">
            {bookmarksError}{' '}
            <button type="button" className="cursor-pointer font-semibold underline" onClick={loadBookmarks}>
              Try again
            </button>
          </Alert>
        )}

        {bookmarksLoading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-32 rounded-2xl" />
            ))}
          </div>
        ) : bookmarks.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={BookmarkIcon}
              title="No bookmarks yet"
              description="Open any lecture in your library, go to its Transcript tab and bookmark important sentences. They will all appear here."
              action={
                <Link to="/library" className="btn-primary">
                  Open Lecture Library
                </Link>
              }
              compact
            />
          </div>
        ) : (
          <ul className="stagger grid gap-3 md:grid-cols-2">
            {bookmarks.map((bookmark) => (
              <li key={bookmark.id} className="card card-hover flex flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                      <BookmarkIcon size={13} className="shrink-0 fill-current text-primary" />
                      <span className="truncate">{bookmark.label || 'Bookmarked moment'}</span>
                    </p>
                    <p className="mt-0.5 text-[10.5px] font-medium text-muted">{formatShortDate(bookmark.created_at)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteBookmark(bookmark)}
                    disabled={deletingId === bookmark.id}
                    className="btn-icon h-8 w-8 shrink-0 text-bad hover:border-bad-border"
                    aria-label="Remove bookmark"
                    title="Remove bookmark"
                  >
                    {deletingId === bookmark.id ? <Spinner size={13} /> : <Trash2 size={13} />}
                  </button>
                </div>
                {bookmark.excerpt && (
                  <p className="mt-2.5 line-clamp-4 whitespace-pre-line rounded-xl bg-surface2/70 px-3.5 py-2.5 text-xs leading-6 text-ink/85">
                    {bookmark.excerpt}
                  </p>
                )}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-muted">
                    <FileText size={11} className="shrink-0" />
                    <span className="truncate">{bookmark.lecture_title ?? `Lecture #${bookmark.lecture_id}`}</span>
                  </span>
                  <Link
                    to={`/library?lecture=${bookmark.lecture_id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary-soft"
                  >
                    Open lecture <ArrowUpRight size={12} />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
