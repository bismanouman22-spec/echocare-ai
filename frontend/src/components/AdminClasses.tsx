import { CircleStop, Presentation, Radio, RefreshCw, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { adminApi } from '../lib/adminApi'
import { formatShortDate } from '../lib/format'
import type { AdminClassroomsResponse } from '../lib/types'
import { EmptyState } from './EmptyState'
import { Alert, ConfirmDialog, Skeleton, Spinner } from './ui'

export function AdminClasses({
  notify,
  refreshKey = 0,
}: {
  notify: (message: string, tone?: 'ok' | 'bad' | 'warn') => void
  refreshKey?: number
}) {
  const [data, setData] = useState<AdminClassroomsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [endTarget, setEndTarget] = useState<number | null>(null)
  const [ending, setEnding] = useState(false)
  const [endingId, setEndingId] = useState<number | null>(null)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const response = await adminApi<AdminClassroomsResponse>('/classrooms')
      setData(response)
      setError('')
    } catch (err: any) {
      if (!silent) setError(err?.message ?? 'Could not load classroom sessions.')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(true)
    }, 12000)
    return () => window.clearInterval(timer)
  }, [load])

  const endSession = async (id: number) => {
    setEnding(true)
    setEndingId(id)
    try {
      await adminApi(`/classrooms/${id}/end`, { method: 'POST' })
      notify('Live class ended for all students')
      await load(true)
      setEndTarget(null)
    } catch (err: any) {
      notify(err?.message ?? 'Could not end this class.', 'bad')
    } finally {
      setEnding(false)
      setEndingId(null)
    }
  }

  const sessions = data?.sessions ?? []
  const activeSessions = sessions.filter((session) => session.status === 'active')
  const endedSessions = sessions.filter((session) => session.status !== 'active')

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <p className="flex items-center gap-2 text-xl font-extrabold text-ink">
            <Radio size={17} className={activeSessions.length ? 'text-ok' : 'text-muted'} /> {activeSessions.length}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-muted">Live classes right now</p>
        </div>
        <div className="card p-4">
          <p className="text-xl font-extrabold text-ink">{sessions.length}</p>
          <p className="mt-0.5 text-[11px] font-medium text-muted">Recent class sessions</p>
        </div>
        <div className="card p-4">
          <p className="text-xl font-extrabold text-ink">
            {activeSessions.reduce((sum, session) => sum + session.viewers, 0)}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-muted">Students watching live classes</p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-soft px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Presentation size={15} className="text-primary" /> Classrooms
            </h3>
            <p className="text-xs text-muted">Every live class started from the admin console or a teacher panel, with the option to end a class.</p>
          </div>
          <button type="button" className="btn-soft h-9 px-3 text-xs" onClick={() => void load()} disabled={loading}>
            {loading ? <Spinner size={13} /> : <RefreshCw size={13} />} Refresh
          </button>
        </div>

        {error && (
          <div className="p-5">
            <Alert tone="bad">
              {error}{' '}
              <button type="button" className="cursor-pointer font-semibold underline" onClick={() => void load()}>
                Try again
              </button>
            </Alert>
          </div>
        )}

        {loading && !data ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : !error && sessions.length === 0 ? (
          <EmptyState
            icon={Presentation}
            title="No classrooms have been started yet"
            description="Start a live class from the Live Class tab or the Teacher Panel and it will show up here."
          />
        ) : !error ? (
          <div className="divide-y divide-soft/70">
            {activeSessions.length > 0 && (
              <div>
                <p className="px-5 pt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-ok">Live now</p>
                <ul className="mt-1">
                  {activeSessions.map((session) => (
                    <li key={session.id} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-lavender/30 sm:flex-row sm:items-center">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ok-soft text-ok">
                        <Radio size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-ink">{session.title}</p>
                          <span className="chip chip-ok px-2 py-0.5 text-[10px]">Live</span>
                          {session.class_name && <span className="chip chip-primary px-2 py-0.5 text-[10px]">{session.class_name}</span>}
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-muted">
                          {session.teacher_name}
                          {session.teacher_email && <> · {session.teacher_email}</>} · Started {formatShortDate(session.created_at)}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                          <span>Slide {Math.min(session.slide_index + 1, Math.max(session.total_slides, 1))} / {session.total_slides || '—'}</span>
                          <span className="inline-flex items-center gap-1">
                            <Users size={11} /> {session.viewers} {session.viewers === 1 ? 'viewer' : 'viewers'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-soft shrink-0 self-start px-3 py-2 text-xs text-bad hover:border-bad-border hover:bg-bad-soft sm:self-center"
                        onClick={() => setEndTarget(session.id)}
                        disabled={endingId === session.id}
                      >
                        {endingId === session.id ? <Spinner size={13} /> : <CircleStop size={13} />} End class
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {endedSessions.length > 0 && (
              <div>
                <p className="px-5 pt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Recent ended classes</p>
                <ul className="mt-1">
                  {endedSessions.slice(0, 40).map((session) => (
                    <li key={session.id} className="flex items-start gap-3 px-5 py-3.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface2 text-muted">
                        <Presentation size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-[13px] font-bold text-ink">{session.title}</p>
                          {session.class_name && <span className="chip chip-neutral px-2 py-0.5 text-[10px]">{session.class_name}</span>}
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-muted">
                          {session.teacher_name} · {formatShortDate(session.created_at)} · {session.total_slides || 0} slides
                          {session.ended_at ? ` · ended ${formatShortDate(session.ended_at)}` : ''}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={endTarget !== null}
        title="End this live class?"
        message="Every student watching this classroom will be disconnected from the live session immediately. This cannot be undone."
        confirmLabel="End class"
        busy={ending}
        onConfirm={() => {
          if (endTarget !== null) void endSession(endTarget)
        }}
        onCancel={() => setEndTarget(null)}
      />
    </div>
  )
}
