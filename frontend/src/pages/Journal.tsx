import {
  BookHeart,
  CalendarDays,
  Pencil,
  Plus,
  Save,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { MoodIcon } from '../components/MoodIcon'
import { Alert, ConfirmDialog, Skeleton, Spinner, Toast } from '../components/ui'
import { api } from '../lib/api'
import { formatShortDate } from '../lib/format'
import { MOODS, moodOf } from '../lib/moods'
import type { JournalEntry } from '../lib/types'

function splitTags(tags: string): string[] {
  return tags
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
}

export function JournalView() {
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'bad' | 'warn' } | null>(null)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<Set<number>>(new Set())

  const [editingId, setEditingId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [mood, setMood] = useState('')
  const [tags, setTags] = useState('')
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<JournalEntry | null>(null)
  const [deleting, setDeleting] = useState(false)

  const formRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const result = await api<JournalEntry[]>('/journals')
      setEntries(result)
      setError('')
    } catch (err: any) {
      setError(err?.message ?? 'Could not load your journal.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const resetForm = () => {
    setEditingId(null)
    setTitle('')
    setMood('')
    setTags('')
    setContent('')
  }

  const startEdit = (entry: JournalEntry) => {
    setEditingId(entry.id)
    setTitle(entry.title)
    setMood(entry.mood)
    setTags(splitTags(entry.tags).join(', '))
    setContent(entry.content)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const saveEntry = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!content.trim()) {
      setToast({ message: 'Write something before saving your entry', tone: 'warn' })
      return
    }
    setSaving(true)
    try {
      const payload = JSON.stringify({ title: title.trim(), mood, tags, content: content.trim() })
      if (editingId !== null) {
        await api<JournalEntry>(`/journals/${editingId}`, { method: 'PATCH', body: payload })
        setToast({ message: 'Journal entry updated', tone: 'ok' })
      } else {
        await api<JournalEntry>('/journals', { method: 'POST', body: payload })
        setToast({ message: 'Journal entry saved', tone: 'ok' })
      }
      resetForm()
      await load(true)
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not save your entry.', tone: 'bad' })
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await api(`/journals/${toDelete.id}`, { method: 'DELETE' })
      if (editingId === toDelete.id) resetForm()
      setToast({ message: 'Journal entry deleted', tone: 'ok' })
      setToDelete(null)
      await load(true)
    } catch (err: any) {
      setToast({ message: err?.message ?? 'Could not delete this entry.', tone: 'bad' })
    } finally {
      setDeleting(false)
    }
  }

  const toggleExpanded = (id: number) => {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return entries
    return entries.filter((entry) =>
      [entry.title, entry.content, entry.tags, entry.mood]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }, [entries, query])

  const words = content.trim() ? content.trim().split(/\s+/).length : 0
  const lastEntry = entries[0]

  return (
    <div>
      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}

      {error && (
        <Alert tone="bad" className="mb-5">
          {error}{' '}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={() => load()}>
            Try again
          </button>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Editor */}
        <div ref={formRef} className="lg:sticky lg:top-24 lg:self-start">
          <form onSubmit={saveEntry} className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-white shadow-md">
                  {editingId !== null ? <Pencil size={14} /> : <Plus size={15} />}
                </span>
                {editingId !== null ? 'Edit entry' : 'New journal entry'}
              </h3>
              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition hover:bg-surface2 hover:text-ink"
                >
                  <X size={12} /> Cancel edit
                </button>
              )}
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="label" htmlFor="journal-title">
                  Title
                </label>
                <input
                  id="journal-title"
                  className="input"
                  placeholder="e.g. Thoughts after today's Biology lecture"
                  maxLength={120}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  disabled={saving}
                />
              </div>

              <div>
                <label className="label" htmlFor="journal-tags">
                  Tags
                </label>
                <input
                  id="journal-tags"
                  className="input"
                  placeholder="exams, biology"
                  value={tags}
                  onChange={(event) => setTags(event.target.value)}
                  disabled={saving}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="label mb-0">Mood</span>
                  {mood && (
                    <button
                      type="button"
                      onClick={() => setMood('')}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-muted transition hover:text-bad"
                      disabled={saving}
                    >
                      <X size={11} /> Clear mood
                    </button>
                  )}
                </div>
                <div role="group" aria-label="Mood" className="grid grid-cols-4 gap-2">
                  {MOODS.map((option) => {
                    const active = mood === option.key
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => setMood(active ? '' : option.key)}
                        aria-pressed={active}
                        title={option.label}
                        disabled={saving}
                        className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border px-2 py-2 text-[10.5px] font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? `border-transparent bg-primary-soft text-primary-dark shadow-sm ring-2 ${option.ring}`
                            : 'border-soft bg-surface2/50 text-muted hover:-translate-y-0.5 hover:border-lilac hover:bg-surface2 hover:text-ink'
                        }`}
                      >
                        <MoodIcon mood={option} size={18} className={active ? 'text-primary' : ''} />
                        {option.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="label" htmlFor="journal-content">
                  Entry
                </label>
                <textarea
                  id="journal-content"
                  className="input min-h-[210px] resize-y leading-6"
                  placeholder="Write freely — what you learned, what confused you, what you are proud of…"
                  maxLength={20000}
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  disabled={saving}
                />
                <p className="mt-1 flex items-center justify-between text-[10.5px] text-muted/70">
                  <span>{words} words</span>
                  <span>{content.length.toLocaleString()}/20,000</span>
                </p>
              </div>

              <button type="submit" className="btn-primary w-full py-3" disabled={saving || !content.trim()}>
                {saving ? <Spinner size={15} /> : <Save size={15} />}
                {editingId !== null ? 'Update entry' : 'Save entry'}
              </button>
            </div>
          </form>

          {lastEntry && (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-soft bg-surface2/50 px-4 py-3 text-xs text-muted">
              <CalendarDays size={14} className="shrink-0 text-primary" />
              Last written {formatShortDate(lastEntry.updated_at)}
            </div>
          )}
        </div>

        {/* Entries list */}
        <div className="min-w-0 space-y-4">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
            <input
              className="input pl-10"
              placeholder="Search your journal by title, text, tag or mood…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search journal entries"
            />
          </div>

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-36 rounded-2xl" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={BookHeart}
                title={entries.length === 0 ? 'Your journal is empty' : 'No entries match your search'}
                description={
                  entries.length === 0
                    ? 'Write your first entry on the left — reflections, revision notes, or how your study day went.'
                    : 'Try a different word, or clear the search to see all your entries again.'
                }
              />
            </div>
          ) : (
            <div className="stagger space-y-4">
              {filtered.map((entry) => {
                const entryMood = entry.mood ? moodOf(entry.mood) : null
                const entryTags = splitTags(entry.tags)
                const isOpen = expanded.has(entry.id)
                const isLong = entry.content.length > 280
                return (
                  <article key={entry.id} className="card card-hover overflow-hidden">
                    <div className="flex items-start gap-3 px-5 pt-5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-bold leading-snug text-ink">{entry.title}</h3>
                          {entryMood && (
                            <span className={`chip border px-2 py-0.5 text-[10.5px] ${entryMood.chip}`}>
                              <MoodIcon mood={entryMood} size={12} /> {entryMood.label}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] font-medium text-muted">
                          {formatShortDate(entry.updated_at)}
                          {entry.updated_at !== entry.created_at && ' · edited'}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="btn-icon h-8 w-8"
                          aria-label={`Edit entry ${entry.title}`}
                          title="Edit entry"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setToDelete(entry)}
                          className="btn-icon h-8 w-8 hover:border-bad-border hover:text-bad"
                          aria-label={`Delete entry ${entry.title}`}
                          title="Delete entry"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="px-5 pb-4 pt-3">
                      <p
                        className={`whitespace-pre-wrap text-[13px] leading-6 text-muted ${
                          isOpen || !isLong ? '' : 'line-clamp-5'
                        }`}
                      >
                        {entry.content}
                      </p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => toggleExpanded(entry.id)}
                          className="mt-2 cursor-pointer text-xs font-semibold text-primary transition hover:text-primary-dark"
                        >
                          {isOpen ? 'Show less' : 'Read more'}
                        </button>
                      )}

                      {(entryTags.length > 0 || entryMood) && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-soft/70 pt-3">
                          {entryTags.map((tag) => (
                            <span key={tag} className="chip chip-neutral">
                              <Tag size={10} /> {tag}
                            </span>
                          ))}
                          {entryMood && (
                            <span className="ml-auto inline-flex items-center gap-1 text-[10.5px] text-muted/70">
                              Mood: <MoodIcon mood={entryMood} size={12} /> {entryMood.label}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this journal entry?"
        message={toDelete ? `"${toDelete.title}" will be permanently removed from your journal. This cannot be undone.` : ''}
        confirmLabel="Delete entry"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
