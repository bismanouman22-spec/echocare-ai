import { Bell, BellRing, CalendarClock, CheckCheck, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { adminApi } from '../lib/adminApi'
import { api } from '../lib/api'
import { addDaysIso, kindMeta, todayIso } from '../lib/diary'
import type { DiaryReminder, RemindersResponse } from '../lib/types'

type Mode = 'student' | 'admin'

const POLL_MS = 60_000
const POPUP_KEY = 'echocare.reminder_popup'
const URGENCY_STYLE: Record<string, string> = {
  overdue: 'border-rose-400/40 bg-rose-400/10 text-rose-500',
  today: 'border-rose-400/40 bg-rose-400/10 text-rose-500',
  tomorrow: 'border-amber-400/40 bg-amber-400/10 text-amber-600',
  soon: 'border-sky-400/40 bg-sky-400/10 text-sky-500',
}

interface SeenState {
  date?: string
  ids: number[]
}

function loadSeen(): SeenState {
  try {
    const raw = localStorage.getItem(POPUP_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (parsed && typeof parsed === 'object' && typeof parsed.date === 'string' && Array.isArray(parsed.ids)) {
      return { date: parsed.date as string, ids: parsed.ids.filter((id: unknown) => typeof id === 'number') }
    }
  } catch {
    /* storage unavailable */
  }
  return { ids: [] }
}

function saveSeen(date: string, ids: number[]) {
  try {
    localStorage.setItem(POPUP_KEY, JSON.stringify({ date, ids }))
  } catch {
    /* storage unavailable */
  }
}

export function ReminderBell({ mode = 'student', onOpenDiary }: { mode?: Mode; onOpenDiary?: () => void }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [reminders, setReminders] = useState<DiaryReminder[]>([])
  const [open, setOpen] = useState(false)
  const [popupIds, setPopupIds] = useState<number[]>([])
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const notifiedRef = useRef<Set<string>>(new Set())

  const popupEnabled = mode === 'admin' || user?.preferences?.notifications?.studyReminders !== false

  const load = useCallback(async () => {
    try {
      const result =
        mode === 'admin'
          ? await adminApi<RemindersResponse>('/reminders')
          : await api<RemindersResponse>('/notifications')
      const list = Array.isArray(result?.reminders) ? result.reminders : []
      setReminders(list)
      if (!popupEnabled || !list.length) return
      const today = todayIso()
      const seen = loadSeen()
      const seenIds = seen.date === today ? seen.ids : []
      const fresh = list.filter((item) => !seenIds.includes(item.id))
      if (fresh.length) setPopupIds(fresh.map((item) => item.id))
      // If the browser already granted notification permission, mirror the reminder there once a day.
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        list.forEach((item) => {
          const key = `${today}:${item.id}:${item.due_date}`
          if (notifiedRef.current.has(key) || item.completed) return
          notifiedRef.current.add(key)
          try {
            new Notification('EchoCare AI reminder', {
              body: mode === 'admin' ? item.admin_message || item.message : item.message,
              tag: key,
            })
          } catch {
            /* notification blocked */
          }
        })
      }
    } catch {
      /* keep previous reminders on transient failures */
    }
  }, [mode, popupEnabled])

  useEffect(() => {
    load()
    const timer = window.setInterval(() => {
      if (!document.hidden) load()
    }, POLL_MS)
    const onFocus = () => load()
    const onChanged = () => load()
    window.addEventListener('focus', onFocus)
    window.addEventListener('echocare:reminders-changed', onChanged)
    window.addEventListener('echocare:admin-unauthorized', onChanged)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('echocare:reminders-changed', onChanged)
      window.removeEventListener('echocare:admin-unauthorized', onChanged)
    }
  }, [load])

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const dismissPopup = () => {
    const today = todayIso()
    const seen = loadSeen()
    const ids = Array.from(new Set([...(seen.date === today ? seen.ids : []), ...popupIds]))
    saveSeen(today, ids)
    setPopupIds([])
  }

  const popupReminders = useMemo(
    () => reminders.filter((item) => popupIds.includes(item.id)),
    [reminders, popupIds],
  )

  const goToDiary = () => {
    setOpen(false)
    if (mode === 'admin') onOpenDiary?.()
    else navigate('/diary')
    if (popupIds.length) dismissPopup()
  }

  const count = reminders.length

  return (
    <>
      <div ref={wrapRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className={`btn-icon relative ${count ? 'text-primary' : ''}`}
          aria-label={count ? `${count} upcoming reminder${count === 1 ? '' : 's'}` : 'Reminders'}
          title="Study reminders"
        >
          {count ? <BellRing size={18} className="animate-wiggle" /> : <Bell size={18} />}
          {count > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-1 text-[9.5px] font-bold text-white shadow">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </button>

        {open && (
          <div className="absolute right-0 top-full z-50 mt-2 w-[min(360px,calc(100vw-2rem))] animate-fade-up overflow-hidden rounded-2xl border border-soft bg-surface-solid shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-soft px-4 py-3">
              <div>
                <p className="text-sm font-bold text-ink">Study reminders</p>
                <p className="text-[11px] text-muted">
                  {mode === 'admin' ? 'Students with quizzes, tasks or deadlines due soon' : 'Due today, tomorrow or in 2 days'}
                </p>
              </div>
              <span className={`chip ${count ? 'chip-warn' : 'chip-neutral'}`}>{count} due</span>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {count === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <CheckCheck size={22} className="text-ok" />
                  <p className="text-xs text-muted">Nothing due in the next two days. You’re all caught up.</p>
                </div>
              ) : (
                reminders.map((item) => {
                  const meta = kindMeta(item.kind)
                  const Icon = meta.icon
                  return (
                    <div key={item.id} className="flex items-start gap-3 border-b border-soft/70 px-4 py-3 last:border-b-0 hover:bg-surface2/60">
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.ring}`}>
                        <Icon size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        {mode === 'admin' && (
                          <p className="truncate text-[11px] font-semibold text-primary">
                            {item.student_name} · {item.student_email}
                          </p>
                        )}
                        <p className="text-xs font-semibold leading-5 text-ink">{item.message}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${URGENCY_STYLE[item.urgency] ?? URGENCY_STYLE.soon}`}>
                            <CalendarClock size={10} /> {item.urgency === 'overdue' ? 'Overdue' : item.expects}
                          </span>
                          <span className="text-[10.5px] text-muted">{item.when}</span>
                          {item.subject && <span className="text-[10.5px] text-muted">· {item.subject}</span>}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
            <button
              type="button"
              onClick={goToDiary}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-soft bg-surface2/60 px-4 py-2.5 text-xs font-semibold text-primary transition hover:bg-primary-soft"
            >
              Open {mode === 'admin' ? 'Student Diary' : 'Study Diary'}
            </button>
          </div>
        )}
      </div>

      {popupReminders.length > 0 && (
        <div
          className={`fixed z-40 w-[min(340px,calc(100vw-2rem))] animate-fade-up overflow-hidden rounded-2xl border border-soft bg-surface-solid shadow-2xl ${
            mode === 'admin' ? 'bottom-5 right-5' : 'bottom-24 right-4 sm:right-6'
          }`}
          role="alertdialog"
          aria-label="Study reminder"
        >
          <div className="hero-panel relative flex items-center gap-2.5 px-4 py-3 text-white">
            <div className="orb -right-8 -top-10 h-28 w-28 opacity-50" style={{ background: 'radial-gradient(circle, var(--grad-b) 0%, transparent 70%)' }} />
            <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-white/10">
              <BellRing size={16} className="animate-wiggle" />
            </span>
            <div className="relative min-w-0 flex-1">
              <p className="text-xs font-bold">Memory check — something is coming up</p>
              <p className="hero-accent text-[10.5px] opacity-75">
                {mode === 'admin' ? 'Student reminders needing attention' : 'EchoCare is keeping track for you'}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissPopup}
              className="hero-accent relative cursor-pointer rounded-lg p-1 opacity-70 transition hover:bg-white/10 hover:opacity-100"
              aria-label="Dismiss reminder"
            >
              <X size={15} />
            </button>
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto p-3">
            {popupReminders.slice(0, 4).map((item) => {
              const meta = kindMeta(item.kind)
              const Icon = meta.icon
              return (
                <div key={item.id} className="flex items-start gap-2.5 rounded-xl border border-soft bg-surface2/50 p-2.5">
                  <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.ring}`}>
                    <Icon size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-5 text-ink">
                      {mode === 'admin' ? item.admin_message || item.message : item.message}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-muted">{item.when}{item.subject ? ` · ${item.subject}` : ''}</p>
                  </div>
                </div>
              )
            })}
            {popupReminders.length > 4 && (
              <p className="text-center text-[11px] text-muted">+{popupReminders.length - 4} more in your reminders</p>
            )}
          </div>
          <div className="flex gap-2 border-t border-soft p-3">
            <button type="button" onClick={goToDiary} className="btn-primary flex-1 py-2 text-xs">
              <CalendarClock size={14} /> View {mode === 'admin' ? 'diary' : 'Study Diary'}
            </button>
            <button type="button" onClick={dismissPopup} className="btn-soft px-3 py-2 text-xs">
              Later
            </button>
          </div>
        </div>
      )}
    </>
  )
}
