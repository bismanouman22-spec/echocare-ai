import {
  CheckCheck,
  Inbox,
  Mail,
  MailOpen,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminApi } from '../lib/adminApi'
import { formatDate } from '../lib/format'
import type { ContactMessage } from '../lib/types'
import { EmptyState } from './EmptyState'
import { Alert, ConfirmDialog, Skeleton } from './ui'

const CATEGORY_LABELS: Record<string, string> = {
  general: 'General',
  technical: 'Technical',
  account: 'Account',
  feedback: 'Feedback',
  other: 'Other',
}

const CATEGORY_CHIPS: Record<string, string> = {
  general: 'chip-neutral',
  technical: 'chip-primary',
  account: 'chip-warn',
  feedback: 'chip-ok',
  other: 'chip-neutral',
}

const STATUS_LABELS: Record<string, string> = {
  new: 'New',
  read: 'Read',
  resolved: 'Resolved',
}

const STATUS_CHIPS: Record<string, string> = {
  new: 'chip-bad',
  read: 'chip-warn',
  resolved: 'chip-ok',
}

interface MessagesResponse {
  messages: ContactMessage[]
  total: number
  unread: number
}

type StatusFilter = 'all' | 'new' | 'read' | 'resolved'

export function AdminMessages({
  notify,
  refreshKey = 0,
}: {
  notify: (message: string, tone?: 'ok' | 'bad' | 'warn') => void
  refreshKey?: number
}) {
  const [messages, setMessages] = useState<ContactMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const [toDelete, setToDelete] = useState<ContactMessage | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const data = await adminApi<MessagesResponse>('/messages')
      setMessages(data.messages ?? [])
    } catch (err: any) {
      setError(err?.message ?? 'Could not load contact messages.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const counts = useMemo(() => {
    const base: Record<StatusFilter, number> = { all: messages.length, new: 0, read: 0, resolved: 0 }
    for (const item of messages) {
      if (item.status === 'new') base.new += 1
      else if (item.status === 'read') base.read += 1
      else if (item.status === 'resolved') base.resolved += 1
    }
    return base
  }, [messages])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return messages.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      if (!needle) return true
      return [item.name, item.email, item.subject, item.message, item.category].join(' ').toLowerCase().includes(needle)
    })
  }, [messages, statusFilter, query])

  const setStatus = async (message: ContactMessage, status: 'new' | 'read' | 'resolved') => {
    setUpdatingId(message.id)
    try {
      const updated = await adminApi<ContactMessage>(`/messages/${message.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setMessages((previous) => previous.map((item) => (item.id === message.id ? { ...item, ...updated } : item)))
      notify(`Message from ${message.name} marked as ${status}.`, 'ok')
    } catch (err: any) {
      notify(err?.message ?? 'Could not update this message.', 'bad')
    } finally {
      setUpdatingId(null)
    }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await adminApi(`/messages/${toDelete.id}`, { method: 'DELETE' })
      setMessages((previous) => previous.filter((item) => item.id !== toDelete.id))
      notify(`Message from ${toDelete.name} deleted.`, 'ok')
      setToDelete(null)
    } catch (err: any) {
      notify(err?.message ?? 'Could not delete this message.', 'bad')
    } finally {
      setDeleting(false)
    }
  }

  const toggleOpen = (message: ContactMessage) => {
    const opening = expandedId !== message.id
    setExpandedId(opening ? message.id : null)
    if (opening && message.status === 'new') void setStatus(message, 'read')
  }

  const filters: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'new', label: 'New', count: counts.new },
    { key: 'read', label: 'Read', count: counts.read },
    { key: 'resolved', label: 'Resolved', count: counts.resolved },
  ]

  return (
    <div className="space-y-5">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-md">
            <Inbox size={17} />
          </span>
          <div>
            <h3 className="text-sm font-bold text-ink">Contact form inbox</h3>
            <p className="mt-0.5 max-w-xl text-xs leading-5 text-muted">
              Messages submitted from the public Contact Us page land here. New messages are unread until you open them.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="chip chip-bad">
            <Mail size={11} /> {counts.new} unread
          </span>
          <button type="button" className="btn-soft px-3 py-2 text-xs" onClick={() => void load(true)} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <Alert tone="bad">
          {error}{' '}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void load()}>
            Try again
          </button>
        </Alert>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatusFilter(item.key)}
              className={`chip cursor-pointer transition ${
                statusFilter === item.key ? 'chip-primary' : 'chip-neutral hover:border-lilac'
              }`}
              aria-pressed={statusFilter === item.key}
            >
              {item.label} <span className="ml-0.5 opacity-70">{item.count}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted/70" />
          <input
            className="input pl-9"
            placeholder="Search name, email or subject…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search contact messages"
          />
        </div>
      </div>

      {loading && messages.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : !error && filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Mail}
            title={messages.length === 0 ? 'No messages yet' : 'No messages match your filters'}
            description={
              messages.length === 0
                ? 'When a student or visitor sends the Contact Us form, their message will appear here.'
                : 'Try clearing the search or choosing a different status.'
            }
          />
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((message) => {
            const open = expandedId === message.id
            const busyThis = updatingId === message.id
            return (
              <li key={message.id} className={`card overflow-hidden p-0 transition ${message.status === 'new' ? 'border-primary/40' : ''}`}>
                <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <button
                    type="button"
                    onClick={() => toggleOpen(message)}
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                    aria-expanded={open}
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                        message.status === 'new' ? 'bg-brand' : 'bg-surface2 text-muted'
                      }`}
                    >
                      {message.name
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part) => part[0]?.toUpperCase())
                        .join('') || '?'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[13px] font-bold text-ink">{message.name}</span>
                        <span className={`chip ${STATUS_CHIPS[message.status] ?? 'chip-neutral'} px-2 py-0.5 text-[10px]`}>
                          {STATUS_LABELS[message.status] ?? message.status}
                        </span>
                        <span className={`chip ${CATEGORY_CHIPS[message.category] ?? 'chip-neutral'} px-2 py-0.5 text-[10px]`}>
                          {CATEGORY_LABELS[message.category] ?? message.category}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted">{message.email}</span>
                      <span className={`mt-1.5 block text-[13px] font-semibold ${message.status === 'new' ? 'text-ink' : 'text-muted'}`}>
                        {message.subject || '(No subject)'}
                      </span>
                      {!open && (
                        <span className="mt-0.5 line-clamp-1 block text-xs leading-5 text-muted">{message.message}</span>
                      )}
                    </span>
                  </button>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
                    <span className="text-[10.5px] font-medium text-muted/80">{formatDate(message.created_at)}</span>
                    <div className="flex items-center gap-1">
                      {message.status === 'new' && (
                        <button
                          type="button"
                          className="btn-ghost px-2.5 py-1.5 text-[11px]"
                          disabled={busyThis}
                          onClick={() => void setStatus(message, 'read')}
                          title="Mark as read"
                        >
                          <MailOpen size={13} /> Mark read
                        </button>
                      )}
                      {message.status !== 'resolved' ? (
                        <button
                          type="button"
                          className="btn-ghost px-2.5 py-1.5 text-[11px] text-ok"
                          disabled={busyThis}
                          onClick={() => void setStatus(message, 'resolved')}
                          title="Mark as resolved"
                        >
                          <CheckCheck size={13} /> Resolve
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-ghost px-2.5 py-1.5 text-[11px]"
                          disabled={busyThis}
                          onClick={() => void setStatus(message, 'read')}
                          title="Reopen message"
                        >
                          <RotateCcw size={13} /> Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-icon h-8 w-8 text-muted hover:bg-bad-soft hover:text-bad"
                        onClick={() => setToDelete(message)}
                        aria-label={`Delete message from ${message.name}`}
                        title="Delete message"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
                {open && (
                  <div className="border-t border-soft bg-surface2/40 px-4 py-4 sm:px-5">
                    <div className="whitespace-pre-wrap text-[13.5px] leading-7 text-ink">{message.message}</div>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-[10.5px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Mail size={11} /> Reply directly to{' '}
                        <a href={`mailto:${message.email}`} className="font-semibold text-primary hover:underline">
                          {message.email}
                        </a>
                      </span>
                      {message.updated_at !== message.created_at && <span>Updated {formatDate(message.updated_at)}</span>}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this message?"
        message={
          toDelete
            ? `The message from ${toDelete.name} (${toDelete.email}) about “${toDelete.subject}” will be permanently removed from the inbox.`
            : ''
        }
        confirmLabel="Delete message"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
