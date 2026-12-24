import {
  ArrowLeftRight,
  BookOpenCheck,
  Bot,
  Check,
  Copy,
  FileText,
  GraduationCap,
  Languages,
  Lightbulb,
  MessageSquarePlus,
  MessageSquareText,
  Mic,
  Pencil,
  Plus,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/PageHeader'
import { Alert, ConfirmDialog, Skeleton, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { formatShortDate, initials } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { useVoiceChat } from '../hooks/useVoiceChat'
import type { ChatMessage, ChatResponse, ConversationDetail, ConversationSummary, LectureSummary } from '../lib/types'

const GENERAL_SUGGESTIONS = [
  'Explain photosynthesis in simple English.',
  'Translate "The exam is tomorrow" into Urdu.',
  'What is the difference between mitosis and meiosis?',
  'Give me 5 tips to remember vocabulary faster.',
]

const LECTURE_SUGGESTIONS = [
  'Summarize this lecture in 5 bullet points.',
  'What are the most important definitions in this lecture?',
  'Explain the hardest concept from this lecture simply.',
  'What questions are likely to appear in an exam from this lecture?',
]

const GENERAL_TITLE = 'New conversation'
const AUTO_VOICE_KEY = 'echocare.assistant.voiceReplies'

function readAutoVoice(): boolean {
  try {
    return localStorage.getItem(AUTO_VOICE_KEY) === '1'
  } catch {
    return false
  }
}

export default function Assistant() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [convsLoading, setConvsLoading] = useState(true)
  const [convsError, setConvsError] = useState('')
  const [currentId, setCurrentId] = useState<number | null>(null)
  const [conversation, setConversation] = useState<ConversationDetail | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const [lectures, setLectures] = useState<LectureSummary[]>([])
  const [mode, setMode] = useState<'general' | 'lecture'>('general')
  const [lectureId, setLectureId] = useState<number | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ConversationSummary | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [renamingBusy, setRenamingBusy] = useState(false)
  const [autoVoice, setAutoVoiceState] = useState(readAutoVoice)
  const [voiceIds, setVoiceIds] = useState<Set<number>>(() => new Set())

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const copyTimer = useRef<number | null>(null)
  const sendVoiceRef = useRef<(text: string) => void>(() => {})

  const voice = useVoiceChat({ onTranscript: (text) => sendVoiceRef.current(text) })

  const setAutoVoice = (next: boolean) => {
    setAutoVoiceState(next)
    try {
      localStorage.setItem(AUTO_VOICE_KEY, next ? '1' : '0')
    } catch {
      /* storage unavailable */
    }
  }

  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) setConvsLoading(true)
    try {
      const data = await api<ConversationSummary[]>('/conversations')
      setConversations(data)
      setConvsError('')
    } catch (err: any) {
      if (!silent) setConvsError(err?.message ?? 'Could not load conversations.')
    } finally {
      if (!silent) setConvsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadConversations()
    api<LectureSummary[]>('/lectures')
      .then((data) => {
        const ready = data.filter((lecture) => lecture.segment_count > 0 && lecture.status === 'ready')
        setLectures(ready)
        const preselect = Number(searchParams.get('lecture'))
        if (Number.isFinite(preselect) && preselect > 0) {
          if (ready.some((lecture) => lecture.id === preselect)) {
            setMode('lecture')
            setLectureId(preselect)
          } else {
            const fallback = ready.find((lecture) => lecture.id === preselect)
            if (fallback) {
              setMode('lecture')
              setLectureId(fallback.id)
            }
          }
        }
      })
      .catch(() => {
        /* lecture list is optional */
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, sending])

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
    },
    [],
  )

  const activeLecture = useMemo(
    () => lectures.find((lecture) => lecture.id === lectureId) ?? null,
    [lectures, lectureId],
  )

  const selectConversation = async (id: number) => {
    if (sending) return
    voice.stopSpeaking()
    setVoiceIds(new Set())
    setHistoryOpen(false)
    setError('')
    setCurrentId(id)
    setRenaming(false)
    setDetailLoading(true)
    try {
      const data = await api<ConversationDetail>(`/conversations/${id}`)
      setConversation(data)
      setMessages(data.messages)
      if (data.lecture_id) {
        setMode('lecture')
        setLectureId(data.lecture_id)
      } else {
        setMode('general')
        setLectureId(null)
      }
    } catch (err: any) {
      setError(err?.message ?? 'Could not open this conversation.')
      setCurrentId(null)
      setConversation(null)
      setMessages([])
    } finally {
      setDetailLoading(false)
    }
  }

  const startNewChat = () => {
    if (sending) return
    voice.stopSpeaking()
    setVoiceIds(new Set())
    setHistoryOpen(false)
    setCurrentId(null)
    setConversation(null)
    setMessages([])
    setError('')
    setRenaming(false)
    setInput('')
    inputRef.current?.focus()
  }

  const switchMode = (next: 'general' | 'lecture') => {
    if (sending) return
    setError('')
    setMode(next)
    if (next === 'lecture') {
      if (!lectureId && lectures.length > 0) setLectureId(lectures[0].id)
    } else {
      setLectureId(null)
    }
  }

  const copyMessage = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopiedId(message.id)
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopiedId(null), 1800)
    } catch {
      setError('Could not copy to clipboard — your browser blocked clipboard access.')
    }
  }

  const sendMessage = async (rawText?: string, options?: { voice?: boolean }) => {
    const content = (rawText ?? input).trim()
    if (!content || sending) return
    if (content.length > 4000) {
      setError('Your message is too long. Please keep it under 4000 characters.')
      return
    }
    if (mode === 'lecture' && !lectureId) {
      setError(
        lectures.length === 0
          ? 'No lectures with transcripts are available yet. Start a live lecture or upload a recording first.'
          : 'Please choose a lecture to ask about.',
      )
      return
    }

    setError('')
    const tempId = -Date.now()
    const optimistic: ChatMessage = {
      id: tempId,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    }
    setMessages((previous) => [...previous, optimistic])
    if (options?.voice) setVoiceIds((previous) => new Set(previous).add(tempId))
    setInput('')
    setSending(true)

    let conversationId = currentId
    try {
      if (!conversationId) {
        const created = await api<ConversationDetail>('/conversations', {
          method: 'POST',
          body: JSON.stringify({
            title: content.slice(0, 60),
            lecture_id: mode === 'lecture' ? lectureId : null,
          }),
        })
        conversationId = created.id
        setCurrentId(created.id)
        setConversation(created)
      }

      const response = await api<ChatResponse>(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content,
          lecture_id: mode === 'lecture' ? lectureId : 0,
        }),
      })

      setMessages((previous) => {
        const withoutTemp = previous.filter((message) => message.id !== tempId)
        return [...withoutTemp, response.user_message, response.assistant_message]
      })
      if (options?.voice) {
        setVoiceIds((previous) => {
          const next = new Set(previous)
          next.delete(tempId)
          next.add(response.user_message.id)
          return next
        })
      }
      if (options?.voice || autoVoice) {
        const replyKey = `msg-${response.assistant_message.id}`
        window.setTimeout(() => voice.toggleSpeak(response.assistant_message.content, replyKey), 60)
      }
      setConversation((previous) =>
        previous ? { ...previous, ...response.conversation } : previous,
      )
      setConversations((previous) => {
        const exists = previous.some((item) => item.id === response.conversation.id)
        const next = exists
          ? previous.map((item) => (item.id === response.conversation.id ? response.conversation : item))
          : [response.conversation, ...previous]
        return next.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      })
      loadConversations(true)
    } catch (err: any) {
      setMessages((previous) => previous.filter((message) => message.id !== tempId))
      setVoiceIds((previous) => {
        if (!previous.has(tempId)) return previous
        const next = new Set(previous)
        next.delete(tempId)
        return next
      })
      setInput(content)
      setError(err?.message ?? 'Echo AI could not answer right now. Please try again.')
      if (conversationId && !currentId) loadConversations(true)
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  sendVoiceRef.current = (text: string) => {
    void sendMessage(text, { voice: true })
  }

  const autoQRef = useRef('')
  useEffect(() => {
    const q = searchParams.get('q')?.trim()
    if (!q || autoQRef.current === q) return
    const timer = window.setTimeout(() => {
      if (autoQRef.current === q) return
      autoQRef.current = q
      void sendMessage(q)
    }, 180)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const deleteConversation = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api(`/conversations/${deleteTarget.id}`, { method: 'DELETE' })
      setConversations((previous) => previous.filter((item) => item.id !== deleteTarget.id))
      if (currentId === deleteTarget.id) startNewChat()
      setDeleteTarget(null)
    } catch (err: any) {
      setError(err?.message ?? 'Could not delete this conversation.')
    } finally {
      setDeleting(false)
    }
  }

  const startRename = () => {
    if (!conversation) return
    setRenameValue(conversation.title)
    setRenaming(true)
  }

  const saveRename = async () => {
    if (!conversation) return
    const title = renameValue.trim()
    if (!title) return
    setRenamingBusy(true)
    try {
      const updated = await api<ConversationSummary>(`/conversations/${conversation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title }),
      })
      setConversation((previous) => (previous ? { ...previous, title: updated.title } : previous))
      setConversations((previous) =>
        previous.map((item) => (item.id === updated.id ? { ...item, title: updated.title } : item)),
      )
      setRenaming(false)
    } catch (err: any) {
      setError(err?.message ?? 'Could not rename this conversation.')
    } finally {
      setRenamingBusy(false)
    }
  }

  const suggestions = mode === 'lecture' ? LECTURE_SUGGESTIONS : GENERAL_SUGGESTIONS
  const currentTitle = conversation?.title || GENERAL_TITLE

  const sidebar = (
    <aside className="card flex max-h-[70vh] flex-col overflow-hidden lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)]">
      <div className="border-b border-soft p-4">
        <button type="button" className="btn-primary w-full" onClick={startNewChat} disabled={sending}>
          <MessageSquarePlus size={15} /> New conversation
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2.5">
        {convsLoading ? (
          <div className="space-y-2 p-1">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : convsError ? (
          <div className="p-2">
            <Alert tone="bad">{convsError}</Alert>
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <MessageSquareText size={18} />
            </div>
            <p className="mt-3 text-xs font-semibold text-ink">No conversations yet</p>
            <p className="mt-1 text-[11px] leading-5 text-muted">Ask your first question and it will be saved here automatically.</p>
          </div>
        ) : (
          <ul className="space-y-1">
            {conversations.map((item) => {
              const active = item.id === currentId
              return (
                <li key={item.id}>
                  <div
                    className={`group flex items-start gap-2 rounded-xl px-3 py-2.5 transition ${
                      active ? 'bg-primary-soft text-primary-dark' : 'hover:bg-lavender/70'
                    }`}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 cursor-pointer text-left"
                      onClick={() => selectConversation(item.id)}
                      disabled={sending}
                    >
                      <p className={`truncate text-[12.5px] font-semibold ${active ? 'text-primary-dark' : 'text-ink'}`}>
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-muted">
                        {item.lecture_title && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-surface2 px-1.5 py-0.5 text-[9.5px] font-semibold">
                            <FileText size={9} /> {item.lecture_title.slice(0, 22)}
                          </span>
                        )}
                        <span>{formatShortDate(item.updated_at)}</span>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="mt-0.5 cursor-pointer rounded-md p-1 text-muted/60 opacity-0 transition hover:bg-bad-soft hover:text-bad focus:opacity-100 group-hover:opacity-100"
                      aria-label={`Delete conversation ${item.title}`}
                      title="Delete conversation"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )

  return (
    <div>
      <PageHeader
        title="Echo AI Assistant"
        subtitle="Ask anything, or ask questions directly from your own saved lecture transcripts."
        actions={
          <>
            <button type="button" className="btn-ghost lg:hidden" onClick={() => setHistoryOpen((open) => !open)}>
              <MessageSquareText size={15} /> History
            </button>
            <button type="button" className="btn-primary" onClick={startNewChat} disabled={sending}>
              <Plus size={15} /> New chat
            </button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[290px_1fr]">
        <div className={historyOpen ? 'block' : 'hidden lg:block'}>{sidebar}</div>

        <section className="card flex min-h-[70vh] flex-col overflow-hidden">
          {/* Chat header */}
          <div className="border-b border-soft px-4 py-4 sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand text-white shadow-lg">
                  <Bot size={19} />
                </div>
                <div className="min-w-0">
                  {renaming ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        className="input max-w-[220px] px-2.5 py-1.5 text-sm"
                        value={renameValue}
                        onChange={(event) => setRenameValue(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') saveRename()
                          if (event.key === 'Escape') setRenaming(false)
                        }}
                        autoFocus
                        aria-label="Conversation title"
                      />
                      <button type="button" className="btn-icon h-8 w-8" onClick={saveRename} disabled={renamingBusy} aria-label="Save title">
                        {renamingBusy ? <Spinner size={13} /> : <Check size={14} />}
                      </button>
                      <button type="button" className="btn-icon h-8 w-8" onClick={() => setRenaming(false)} aria-label="Cancel rename">
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-sm font-bold text-ink sm:text-[15px]">{currentTitle}</h2>
                      {currentId && (
                        <button
                          type="button"
                          onClick={startRename}
                          className="cursor-pointer rounded-md p-1 text-muted/60 transition hover:bg-lavender hover:text-primary"
                          aria-label="Rename conversation"
                          title="Rename conversation"
                        >
                          <Pencil size={12} />
                        </button>
                      )}
                    </div>
                  )}
                  <p className="truncate text-[11px] text-muted">
                    {mode === 'lecture' && activeLecture
                      ? `Lecture mode · ${activeLecture.title}`
                      : 'General tutor · powered by Gemini'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div className="inline-flex shrink-0 rounded-xl bg-surface2 p-1">
                  <button
                    type="button"
                    onClick={() => switchMode('general')}
                    disabled={sending}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      mode === 'general' ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Sparkles size={12} /> General tutor
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('lecture')}
                    disabled={sending}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      mode === 'lecture' ? 'bg-surface-solid text-ink shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <FileText size={12} /> Ask My Lecture
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !autoVoice
                    setAutoVoice(next)
                    if (!next) voice.stopSpeaking()
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-semibold transition ${
                    autoVoice
                      ? 'border-primary/40 bg-primary-soft text-primary-dark'
                      : 'border-soft bg-surface2 text-muted hover:text-ink'
                  }`}
                  aria-pressed={autoVoice}
                  title="Read assistant replies out loud automatically"
                >
                  {autoVoice ? <Volume2 size={13} /> : <VolumeX size={13} />}
                  {autoVoice ? 'Auto voice on' : 'Auto voice off'}
                </button>
              </div>
            </div>

            {mode === 'lecture' && (
              <div className="mt-3 rounded-xl border border-soft bg-primary-soft/40 px-3.5 py-3">
                {lectures.length === 0 ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>No lectures with transcripts yet.</span>
                    <Link to="/live" className="font-semibold text-primary hover:text-primary-dark">
                      Start a live lecture
                    </Link>
                    <span>or</span>
                    <Link to="/library?upload=1" className="font-semibold text-primary hover:text-primary-dark">
                      upload a recording
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <label htmlFor="assistant-lecture" className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-primary-dark">
                        Lecture
                      </label>
                      <select
                        id="assistant-lecture"
                        className="input py-2 text-xs"
                        value={lectureId ?? ''}
                        onChange={(event) => setLectureId(Number(event.target.value) || null)}
                        disabled={sending}
                      >
                        {lectures.map((lecture) => (
                          <option key={lecture.id} value={lecture.id}>
                            {lecture.title} · {lecture.segment_count} sentences
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-5 text-muted">
                      <Lightbulb size={12} className="mt-0.5 shrink-0 text-primary" />
                      Echo answers from this lecture&apos;s transcript and marks any extra explanation separately under
                      &ldquo;Extra explanation (beyond the lecture)&rdquo;.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
            {detailLoading ? (
              <div className="space-y-4">
                <Skeleton className="ml-auto h-12 w-2/3 rounded-2xl" />
                <Skeleton className="h-28 w-4/5 rounded-2xl" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-brand text-white shadow-[0_16px_36px_-14px_rgba(124,58,237,0.9)]">
                  <Sparkles size={24} />
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-ink">
                  {mode === 'lecture' && activeLecture ? `Ask about "${activeLecture.title}"` : 'How can Echo AI help you study?'}
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-6 text-muted">
                  {mode === 'lecture'
                    ? 'I will answer using the real transcript of the selected lecture and never invent lecture content.'
                    : 'Explain concepts in simple English, translate between Urdu and English, explain vocabulary, summarize topics and more.'}
                </p>
                <div className="mt-5 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => sendMessage(suggestion)}
                      disabled={sending || (mode === 'lecture' && !lectureId)}
                      className="cursor-pointer rounded-xl border border-soft bg-surface2/60 px-3.5 py-2.5 text-left text-xs font-medium leading-5 text-ink transition hover:border-lilac hover:bg-lavender disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[10.5px] text-muted">
                  <span className="chip chip-neutral"><Languages size={10} /> Urdu <ArrowLeftRight size={10} aria-hidden="true" /> English</span>
                  <span className="chip chip-neutral"><Lightbulb size={10} /> Simple explanations</span>
                  <span className="chip chip-neutral"><GraduationCap size={10} /> Study help</span>
                  <span className="chip chip-neutral"><Search size={10} /> Transcript Q&amp;A</span>
                </div>
              </div>
            ) : (
              <>
                {messages.map((message) => {
                  const isUser = message.role === 'user'
                  return (
                    <div key={message.id} className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}>
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold ${
                          isUser
                            ? 'bg-brand text-white'
                            : 'bg-brand text-white shadow-md'
                        }`}
                      >
                        {isUser ? user ? initials(user.name) : <UserRound size={14} /> : <Bot size={15} />}
                      </div>
                      <div className={`group min-w-0 max-w-[88%] ${isUser ? 'text-right' : ''}`}>
                        <div
                          className={`inline-block rounded-2xl px-4 py-3 text-left ${
                            isUser
                              ? 'rounded-tr-md bg-brand text-sm leading-6 text-white shadow-[0_8px_20px_-10px_rgba(124,58,237,0.8)]'
                              : 'rounded-tl-md border border-soft bg-surface-solid/80 shadow-sm'
                          }`}
                        >
                          {isUser ? (
                            <p className="whitespace-pre-wrap break-words">{message.content}</p>
                          ) : (
                            <Markdown content={message.content} />
                          )}
                        </div>
                        <div className={`mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted ${isUser ? 'justify-end' : ''}`}>
                          <span>{formatShortDate(message.created_at)}</span>
                          {isUser && voiceIds.has(message.id) && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-1.5 py-0.5 text-[9.5px] font-bold text-primary-dark">
                              <Mic size={9} /> Voice message
                            </span>
                          )}
                          {!isUser && message.id > 0 && (
                            <button
                              type="button"
                              onClick={() => copyMessage(message)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold transition hover:bg-lavender hover:text-primary"
                            >
                              {copiedId === message.id ? (
                                <>
                                  <Check size={11} /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy size={11} /> Copy
                                </>
                              )}
                            </button>
                          )}
                          {!isUser && message.id > 0 && (
                            <button
                              type="button"
                              onClick={() => voice.toggleSpeak(message.content, `msg-${message.id}`)}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold transition hover:bg-lavender hover:text-primary ${
                                voice.speakingId === `msg-${message.id}` ? 'text-primary-dark' : ''
                              }`}
                              aria-label={voice.speakingId === `msg-${message.id}` ? 'Stop reading reply' : 'Listen to reply'}
                            >
                              {voice.speakingId === `msg-${message.id}` ? (
                                <>
                                  <Square size={10} /> Stop
                                </>
                              ) : (
                                <>
                                  <Volume2 size={11} /> Listen
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}

                {sending && (
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-md">
                      <Bot size={15} />
                    </div>
                    <div className="rounded-2xl rounded-tl-md border border-soft bg-surface-solid/80 px-4 py-3 shadow-sm">
                      <div className="flex items-center gap-2 text-primary">
                        <span className="typing-dot" />
                        <span className="typing-dot" style={{ animationDelay: '0.15s' }} />
                        <span className="typing-dot" style={{ animationDelay: '0.3s' }} />
                        <span className="ml-1.5 text-xs font-medium text-muted">
                          {mode === 'lecture' && activeLecture ? 'Reading the lecture transcript…' : 'Echo AI is thinking…'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Composer */}
          <div className="border-t border-soft bg-surface2/40 px-4 py-3.5 sm:px-5">
            {error && (
              <Alert tone="bad" className="mb-3" onDismiss={() => setError('')}>
                {error}
              </Alert>
            )}
            {voice.voiceError && (
              <Alert tone="bad" className="mb-3" onDismiss={voice.clearVoiceError}>
                {voice.voiceError}
              </Alert>
            )}
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                className="input max-h-40 min-h-[46px] flex-1 resize-none py-3"
                rows={1}
                placeholder={
                  voice.recording
                    ? 'Recording your voice message… tap the red button to send'
                    : voice.transcribing
                      ? 'Transcribing your voice message…'
                      : mode === 'lecture' && activeLecture
                        ? `Ask a question about "${activeLecture.title}"…`
                        : 'Ask Echo AI anything — concepts, translations, vocabulary, summaries…'
                }
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    sendMessage()
                  }
                }}
                disabled={sending || voice.recording}
                aria-label="Message Echo AI"
              />
              <button
                type="button"
                className={`h-[46px] w-[46px] shrink-0 rounded-xl px-0 ${
                  voice.recording
                    ? 'inline-flex cursor-pointer items-center justify-center bg-bad text-white shadow-md transition hover:opacity-90'
                    : 'btn-soft h-[46px] w-[46px] px-0'
                }`}
                onClick={voice.toggleRecording}
                disabled={sending || voice.transcribing || !voice.recordingSupported}
                aria-label={voice.recording ? 'Stop recording and send voice message' : 'Record a voice message'}
                title={
                  voice.recordingSupported
                    ? voice.recording
                      ? 'Stop and send voice message'
                      : 'Speak a voice message'
                    : 'Voice recording is not supported in this browser'
                }
              >
                {voice.transcribing ? (
                  <Spinner size={16} />
                ) : voice.recording ? (
                  <Square size={14} />
                ) : (
                  <Mic size={16} />
                )}
              </button>
              <button
                type="button"
                className="btn-primary h-[46px] w-[46px] shrink-0 px-0"
                onClick={() => sendMessage()}
                disabled={sending || voice.recording || !input.trim()}
                aria-label="Send message"
                title="Send message"
              >
                {sending ? <Spinner size={16} /> : <Send size={16} />}
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted">
              <span>
                {voice.recording
                  ? `Recording ${String(Math.floor(voice.seconds / 60)).padStart(2, '0')}:${String(voice.seconds % 60).padStart(2, '0')} — tap the red button to send`
                  : voice.transcribing
                    ? 'Transcribing your voice message…'
                    : 'Enter to send · Shift+Enter for a new line · Tap the mic to speak'}
              </span>
              {messages.length > 0 && (
                <Link to="/notes" className="inline-flex items-center gap-1 font-semibold text-primary hover:text-primary-dark">
                  <BookOpenCheck size={11} /> Turn lectures into notes
                </Link>
              )}
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this conversation?"
        message={
          deleteTarget
            ? `"${deleteTarget.title}" and its ${deleteTarget.message_count} message(s) will be permanently removed.`
            : ''
        }
        confirmLabel="Delete conversation"
        busy={deleting}
        onConfirm={deleteConversation}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
