import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileUp,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Shuffle,
  Trash2,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import type { TeacherOutletContext } from '../../components/teacher/TeacherShell'
import { Alert, ConfirmDialog, Modal, Skeleton, Spinner, Toggle } from '../../components/ui'
import {
  formatDateTime,
  formatDayTime,
  fromDateTimeLocal,
  subjectColor,
  testStatusMeta,
  toDateTimeLocal,
} from '../../lib/teacher'
import { teacherApi } from '../../lib/teacherApi'
import type {
  TeacherSubject,
  TeacherTest,
  TeacherTestAttemptsResponse,
} from '../../lib/types'

interface DraftQuestion {
  key: string
  kind: 'mcq' | 'true_false'
  prompt: string
  options: string[]
  correct: string
  points: string
  explanation: string
}

let questionSeq = 0
function draftKey(): string {
  questionSeq += 1
  return `q-${Date.now()}-${questionSeq}`
}

function blankQuestion(kind: 'mcq' | 'true_false' = 'mcq'): DraftQuestion {
  return {
    key: draftKey(),
    kind,
    prompt: '',
    options: kind === 'mcq' ? ['', '', '', ''] : ['True', 'False'],
    correct: kind === 'mcq' ? '0' : 'True',
    points: '1',
    explanation: '',
  }
}

function exportResultsCsv(title: string, data: TeacherTestAttemptsResponse) {
  const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
  const header = [
    'Student',
    'Gmail',
    'Roll',
    'Class',
    'Status',
    'Score',
    'Max score',
    'Percent',
    'Tab switches',
    'Auto submitted',
    'Started',
    'Submitted',
  ]
  const rows = data.attempts.map((attempt) =>
    [
      attempt.student_name,
      attempt.student_email,
      attempt.roll_no,
      attempt.class_name,
      attempt.status,
      attempt.score,
      attempt.max_score,
      attempt.percent,
      attempt.tab_switches,
      attempt.auto_submitted ? 'yes' : 'no',
      attempt.started_at,
      attempt.submitted_at ?? '',
    ]
      .map(escape)
      .join(','),
  )
  const blob = new Blob([[header.map(escape).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${title.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'test'}-results.csv`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export default function TeacherTests() {
  const { notify } = useOutletContext<TeacherOutletContext>()
  const [tests, setTests] = useState<TeacherTest[]>([])
  const [subjects, setSubjects] = useState<TeacherSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [actionId, setActionId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<TeacherTest | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  // Editor
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingLocked, setEditingLocked] = useState(false)
  const [loadingTest, setLoadingTest] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [instructions, setInstructions] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [className, setClassName] = useState('')
  const [duration, setDuration] = useState('0')
  const [opensAt, setOpensAt] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [maxAttempts, setMaxAttempts] = useState('1')
  const [accessCode, setAccessCode] = useState('')
  const [shuffle, setShuffle] = useState(false)
  const [questionsPerAttempt, setQuestionsPerAttempt] = useState('0')
  const [showResults, setShowResults] = useState(true)
  const [questions, setQuestions] = useState<DraftQuestion[]>([])
  const [importBusy, setImportBusy] = useState(false)
  const [importError, setImportError] = useState('')
  const [importNotice, setImportNotice] = useState('')
  const [importWarnings, setImportWarnings] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Results
  const [resultsTest, setResultsTest] = useState<TeacherTest | null>(null)
  const [resultsData, setResultsData] = useState<TeacherTestAttemptsResponse | null>(null)
  const [resultsLoading, setResultsLoading] = useState(false)
  const [resultsError, setResultsError] = useState('')

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    try {
      const [testData, subjectData] = await Promise.all([
        teacherApi<{ tests: TeacherTest[]; total: number }>('/tests'),
        teacherApi<TeacherSubject[]>('/subjects'),
      ])
      setTests(testData.tests ?? [])
      setSubjects(Array.isArray(subjectData) ? subjectData : [])
      setError('')
    } catch (err: any) {
      if (!silent) setError(err?.message ?? 'Could not load your tests.')
      else notify(err?.message ?? 'Could not refresh tests.', 'bad')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [notify])

  useEffect(() => {
    void load()
  }, [load])

  const classes = useMemo(() => {
    const set = new Set<string>()
    tests.forEach((test) => {
      if (test.class_name) set.add(test.class_name)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [tests])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return tests.filter((test) => {
      if (statusFilter !== 'all' && test.status !== statusFilter) return false
      if (!query) return true
      const haystack = `${test.title} ${test.description} ${test.subject_name ?? ''} ${test.class_name}`.toLowerCase()
      return haystack.includes(query)
    })
  }, [tests, search, statusFilter])

  const counts = useMemo(
    () => ({
      total: tests.length,
      published: tests.filter((test) => test.status === 'published').length,
      draft: tests.filter((test) => test.status === 'draft').length,
      closed: tests.filter((test) => test.status === 'closed').length,
      submissions: tests.reduce((sum, test) => sum + (test.stats?.submissions ?? 0), 0),
    }),
    [tests],
  )

  const resetForm = () => {
    setEditingId(null)
    setEditingLocked(false)
    setFormError('')
    setTitle('')
    setDescription('')
    setInstructions('')
    setSubjectId('')
    setClassName('')
    setDuration('0')
    setOpensAt('')
    setDueAt('')
    setMaxAttempts('1')
    setAccessCode('')
    setShuffle(false)
    setQuestionsPerAttempt('0')
    setShowResults(true)
    setQuestions([blankQuestion('mcq')])
    setImportBusy(false)
    setImportError('')
    setImportNotice('')
    setImportWarnings([])
  }

  const openCreate = () => {
    resetForm()
    setLoadingTest(false)
    setEditorOpen(true)
  }

  const openEdit = async (test: TeacherTest) => {
    resetForm()
    setEditingId(test.id)
    setEditingLocked((test.stats?.attempts ?? 0) > 0)
    setEditorOpen(true)
    setLoadingTest(true)
    try {
      const detail = await teacherApi<TeacherTest>(`/tests/${test.id}`)
      setTitle(detail.title)
      setDescription(detail.description || '')
      setInstructions(detail.instructions || '')
      setSubjectId(detail.subject_id ? String(detail.subject_id) : '')
      setClassName(detail.class_name || '')
      setDuration(String(detail.duration_minutes ?? 0))
      setOpensAt(toDateTimeLocal(detail.opens_at))
      setDueAt(toDateTimeLocal(detail.due_at))
      setMaxAttempts(String(detail.max_attempts ?? 1))
      setAccessCode(detail.access_code || '')
      setShuffle(Boolean(detail.shuffle_questions))
      setQuestionsPerAttempt(String(detail.questions_per_attempt ?? 0))
      setShowResults(Boolean(detail.show_results))
      setEditingLocked((detail.stats?.attempts ?? 0) > 0)
      setQuestions(
        (detail.questions ?? []).map((question) => {
          const isTf = question.kind === 'true_false'
          return {
            key: draftKey(),
            kind: isTf ? 'true_false' : 'mcq',
            prompt: question.prompt,
            options: isTf ? ['True', 'False'] : [...question.options],
            correct: isTf ? (question.correct_answer === 'False' ? 'False' : 'True') : String(question.correct_answer ?? '0'),
            points: String(question.points ?? 1),
            explanation: question.explanation || '',
          }
        }),
      )
    } catch (err: any) {
      setFormError(err?.message ?? 'Could not open this test for editing.')
    } finally {
      setLoadingTest(false)
    }
  }

  const updateQuestion = (key: string, patch: Partial<DraftQuestion>) => {
    setQuestions((previous) => previous.map((question) => (question.key === key ? { ...question, ...patch } : question)))
  }

  const changeQuestionKind = (key: string, kind: 'mcq' | 'true_false') => {
    setQuestions((previous) =>
      previous.map((question) => {
        if (question.key !== key) return question
        if (kind === 'true_false') {
          return { ...question, kind, options: ['True', 'False'], correct: question.correct === 'False' ? 'False' : 'True' }
        }
        const options = question.kind === 'mcq' && question.options.length >= 2 ? question.options : ['', '', '', '']
        return { ...question, kind, options, correct: '0' }
      }),
    )
  }

  const setOption = (key: string, index: number, value: string) => {
    setQuestions((previous) =>
      previous.map((question) => {
        if (question.key !== key) return question
        const options = question.options.map((option, optionIndex) => (optionIndex === index ? value : option))
        return { ...question, options }
      }),
    )
  }

  const addOption = (key: string) => {
    setQuestions((previous) =>
      previous.map((question) =>
        question.key === key && question.options.length < 6
          ? { ...question, options: [...question.options, ''] }
          : question,
      ),
    )
  }

  const removeOption = (key: string, index: number) => {
    setQuestions((previous) =>
      previous.map((question) => {
        if (question.key !== key || question.options.length <= 2) return question
        const options = question.options.filter((_, optionIndex) => optionIndex !== index)
        const current = Number(question.correct)
        let correct = question.correct
        if (Number.isInteger(current)) {
          if (current === index) correct = '0'
          else if (current > index) correct = String(current - 1)
        }
        return { ...question, options, correct }
      }),
    )
  }

  const moveQuestion = (index: number, direction: -1 | 1) => {
    setQuestions((previous) => {
      const target = index + direction
      if (target < 0 || target >= previous.length) return previous
      const next = [...previous]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  const importQuestionsFromFile = async (file: File) => {
    setImportError('')
    setImportNotice('')
    setImportWarnings([])
    if (file.size > 8 * 1024 * 1024) {
      setImportError('File is too large. The maximum size is 8 MB.')
      return
    }
    setImportBusy(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const data = await teacherApi<{
        filename: string
        title: string
        count: number
        source: string
        warnings: string[]
        questions: {
          kind: 'mcq' | 'true_false'
          prompt: string
          options: string[]
          correct_answer: string
          points: number
          explanation: string
        }[]
      }>('/tests/import', { method: 'POST', body })
      const imported: DraftQuestion[] = (data.questions ?? []).map((question) => {
        const isTf = question.kind === 'true_false'
        return {
          key: draftKey(),
          kind: isTf ? 'true_false' : 'mcq',
          prompt: question.prompt,
          options: isTf ? ['True', 'False'] : [...question.options],
          correct: isTf ? (question.correct_answer === 'False' ? 'False' : 'True') : String(question.correct_answer ?? '0'),
          points: String(question.points ?? 1),
          explanation: question.explanation || '',
        }
      })
      if (!imported.length) {
        setImportError('No questions could be read from this file.')
        return
      }
      setQuestions((previous) => {
        const hasContent = previous.some(
          (question) => question.prompt.trim().length > 0 || question.options.some((option) => option.trim().length > 0),
        )
        return [...(hasContent ? previous : []), ...imported].slice(0, 100)
      })
      if (!title.trim() && data.title) setTitle(data.title)
      setImportNotice(
        `Imported ${imported.length} question${imported.length === 1 ? '' : 's'} from ${data.filename}${
          data.source === 'ai' ? ' using Echo AI' : ''
        }. Review them below before saving.`,
      )
      setImportWarnings(data.warnings ?? [])
    } catch (err: any) {
      setImportError(err?.message ?? 'Could not import this file.')
    } finally {
      setImportBusy(false)
    }
  }

  const submitTest = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editorOpen || editingLocked) return
    setFormError('')
    if (title.trim().length < 3) {
      setFormError('Test title must be at least 3 characters.')
      return
    }
    const durationValue = Number(duration)
    if (!Number.isFinite(durationValue) || durationValue < 0 || durationValue > 600) {
      setFormError('Duration must be between 0 and 600 minutes (0 means no timer).')
      return
    }
    const attemptsValue = Number(maxAttempts)
    if (!Number.isInteger(attemptsValue) || attemptsValue < 1 || attemptsValue > 10) {
      setFormError('Maximum attempts must be a whole number between 1 and 10.')
      return
    }
    if (opensAt && dueAt && new Date(dueAt).getTime() <= new Date(opensAt).getTime()) {
      setFormError('The due date must be after the opening date.')
      return
    }
    if (questions.length === 0) {
      setFormError('Add at least one question.')
      return
    }
    const perAttemptValue = Number(questionsPerAttempt || 0)
    if (!Number.isInteger(perAttemptValue) || perAttemptValue < 0) {
      setFormError('Questions per student must be a whole number (0 means all questions).')
      return
    }
    if (perAttemptValue > questions.length) {
      setFormError(`Questions per student cannot exceed the total number of questions (${questions.length}).`)
      return
    }

    const payloadQuestions: {
      kind: 'mcq' | 'true_false'
      prompt: string
      options: string[]
      correct_answer: string
      points: number
      explanation: string
    }[] = []

    for (let index = 0; index < questions.length; index += 1) {
      const question = questions[index]
      const label = `Question ${index + 1}`
      const prompt = question.prompt.trim()
      if (prompt.length < 2) {
        setFormError(`${label}: enter the question text.`)
        return
      }
      const points = Number(question.points)
      if (!Number.isFinite(points) || points <= 0 || points > 100) {
        setFormError(`${label}: points must be between 0.5 and 100.`)
        return
      }
      if (question.kind === 'true_false') {
        const answer = question.correct === 'False' ? 'False' : 'True'
        payloadQuestions.push({
          kind: 'true_false',
          prompt,
          options: ['True', 'False'],
          correct_answer: answer,
          points,
          explanation: question.explanation.trim(),
        })
      } else {
        const options = question.options.map((option) => option.trim())
        if (options.some((option) => !option)) {
          setFormError(`${label}: fill in every answer option, or remove blank options.`)
          return
        }
        if (options.length < 2 || options.length > 6) {
          setFormError(`${label}: add between 2 and 6 answer options.`)
          return
        }
        if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) {
          setFormError(`${label}: answer options must be unique.`)
          return
        }
        const correctIndex = Number(question.correct)
        if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
          setFormError(`${label}: select the correct answer.`)
          return
        }
        payloadQuestions.push({
          kind: 'mcq',
          prompt,
          options,
          correct_answer: String(correctIndex),
          points,
          explanation: question.explanation.trim(),
        })
      }
    }

    setSaving(true)
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
        subject_id: subjectId ? Number(subjectId) : null,
        class_name: className.trim(),
        duration_minutes: durationValue,
        opens_at: fromDateTimeLocal(opensAt),
        due_at: fromDateTimeLocal(dueAt),
        max_attempts: attemptsValue,
        access_code: accessCode.trim(),
        shuffle_questions: shuffle,
        questions_per_attempt: perAttemptValue,
        show_results: showResults,
        questions: payloadQuestions,
      }
      await teacherApi<TeacherTest>(editingId ? `/tests/${editingId}` : '/tests', {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      })
      setEditorOpen(false)
      notify(editingId ? 'Test saved.' : 'Test created as a draft. Publish it when you are ready.', 'ok')
      await load(true)
    } catch (err: any) {
      setFormError(err?.message ?? 'Could not save this test.')
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async (test: TeacherTest, action: 'publish' | 'close') => {
    setActionId(test.id)
    try {
      const updated = await teacherApi<TeacherTest>(`/tests/${test.id}/${action}`, { method: 'POST' })
      setTests((previous) => previous.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)))
      notify(
        action === 'publish'
          ? `“${updated.title}” is now published and visible to your students.`
          : `“${updated.title}” was closed.`,
        'ok',
      )
    } catch (err: any) {
      notify(err?.message ?? `Could not ${action} this test.`, 'bad')
    } finally {
      setActionId(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await teacherApi(`/tests/${deleting.id}`, { method: 'DELETE' })
      setTests((previous) => previous.filter((item) => item.id !== deleting.id))
      notify(`“${deleting.title}” was deleted.`, 'ok')
      setDeleting(null)
    } catch (err: any) {
      notify(err?.message ?? 'Could not delete this test.', 'bad')
    } finally {
      setDeleteBusy(false)
    }
  }

  const openResults = async (test: TeacherTest) => {
    setResultsTest(test)
    setResultsData(null)
    setResultsError('')
    setResultsLoading(true)
    try {
      const data = await teacherApi<TeacherTestAttemptsResponse>(`/tests/${test.id}/attempts`)
      setResultsData(data)
    } catch (err: any) {
      setResultsError(err?.message ?? 'Could not load submissions for this test.')
    } finally {
      setResultsLoading(false)
    }
  }

  const canEdit = !editingLocked

  return (
    <div>
      <PageHeader
        title="Tests"
        subtitle="Build MCQ and true/false tests, publish them to your enrolled students and review auto-graded submissions."
        actions={
          <>
            <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => void load(true)} disabled={refreshing}>
              {refreshing ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh
            </button>
            <button
              type="button"
              className="btn px-4 py-2 text-xs text-white bg-brand-r shadow-brand"
              onClick={openCreate}
            >
              <Plus size={14} /> New test
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="bad" onDismiss={() => setError('')}>
            {error}
          </Alert>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'All tests', value: counts.total },
          { label: 'Published', value: counts.published },
          { label: 'Drafts', value: counts.draft },
          { label: 'Submissions', value: counts.submissions },
        ].map((item) => (
          <div key={item.label} className="card p-4">
            <p className="text-2xl font-extrabold tracking-tight text-ink">{loading ? '—' : item.value}</p>
            <p className="mt-0.5 text-xs font-semibold text-ink/80">{item.label}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted/70" />
          <input
            className="input pl-9"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search tests by title, subject or class…"
            aria-label="Search tests"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'draft', label: 'Draft' },
              { key: 'published', label: 'Published' },
              { key: 'closed', label: 'Closed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`chip cursor-pointer py-1.5 text-[11px] transition ${
                statusFilter === tab.key ? 'chip-primary' : 'chip-neutral hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : tests.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="Create your first test"
            description="Add multiple-choice or true/false questions, set points and an optional timer, then publish it to the students enrolled in a class or subject."
            action={
              <button
                type="button"
                className="btn px-4 py-2 text-xs text-white bg-brand-r shadow-brand"
                onClick={openCreate}
              >
                <Plus size={14} /> New test
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            compact
            icon={Search}
            title="No tests match this filter"
            description="Try another search term or switch the status filter."
            action={
              <button
                type="button"
                className="btn-soft px-4 py-2 text-xs"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('all')
                }}
              >
                Clear filters
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((test) => {
            const status = testStatusMeta(test.status)
            const subjectMeta = subjectColor(test.subject_color)
            const submissions = test.stats?.submissions ?? 0
            const avg = test.stats?.avg_percent ?? 0
            const inProgress = test.stats?.in_progress ?? 0
            const busy = actionId === test.id
            return (
              <div key={test.id} className="card p-4 sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`chip py-0.5 text-[10px] ${status.chip}`}>{status.label}</span>
                      {test.subject_name && (
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${subjectMeta.badge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${subjectMeta.dot}`} />
                          {test.subject_name}
                        </span>
                      )}
                      {test.class_name && <span className="chip chip-neutral py-0.5 text-[10px]">{test.class_name}</span>}
                      {test.access_code && (
                        <span className="chip chip-warn py-0.5 text-[10px]">
                          <Lock size={10} /> Access code
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-base font-extrabold tracking-tight text-ink">{test.title}</h2>
                    {test.description && <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">{test.description}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <ClipboardList size={12} /> {test.question_count ?? 0} question{(test.question_count ?? 0) === 1 ? '' : 's'} ·{' '}
                        {test.total_points ?? 0} pts
                      </span>
                      {(test.questions_per_attempt ?? 0) > 0 && (
                        <span className="chip chip-primary py-0.5 text-[10px]">
                          <Shuffle size={10} /> {test.questions_per_attempt} random of {test.question_count ?? 0}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} />{' '}
                        {test.duration_minutes > 0 ? `${test.duration_minutes} min timer` : 'No timer'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <RefreshCw size={12} /> {test.max_attempts} attempt{test.max_attempts === 1 ? '' : 's'}
                      </span>
                      {test.opens_at && (
                        <span className="inline-flex items-center gap-1">Opens {formatDateTime(test.opens_at)}</span>
                      )}
                      {test.due_at && <span className="inline-flex items-center gap-1">Due {formatDateTime(test.due_at)}</span>}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="chip chip-neutral py-1 text-[10.5px]">
                        <Users size={11} /> {submissions} submitted
                      </span>
                      {inProgress > 0 && (
                        <span className="chip chip-warn py-1 text-[10.5px]">{inProgress} in progress</span>
                      )}
                      <span className={`chip py-1 text-[10.5px] ${submissions > 0 ? 'chip-ok' : 'chip-neutral'}`}>
                        <Award size={11} /> Avg {avg}%
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:max-w-[280px] lg:justify-end">
                    {test.status === 'published' ? (
                      <button
                        type="button"
                        className="btn-ghost px-3 py-2 text-[11px]"
                        onClick={() => void changeStatus(test, 'close')}
                        disabled={busy}
                      >
                        {busy ? <Spinner size={13} /> : <Lock size={13} />} Close test
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn px-3 py-2 text-[11px] text-white bg-brand-r shadow-brand"
                        onClick={() => void changeStatus(test, 'publish')}
                        disabled={busy || (test.question_count ?? 0) === 0}
                      >
                        {busy ? <Spinner size={13} /> : <Send size={13} />} {test.status === 'closed' ? 'Reopen' : 'Publish'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-soft px-3 py-2 text-[11px]"
                      onClick={() => void openResults(test)}
                    >
                      <Eye size={13} /> Results{submissions > 0 ? ` (${submissions})` : ''}
                    </button>
                    <button
                      type="button"
                      className="btn-icon h-8 w-8"
                      onClick={() => void openEdit(test)}
                      title={(test.stats?.attempts ?? 0) > 0 ? 'View test (locked — attempts exist)' : 'Edit test'}
                      aria-label={`Edit ${test.title}`}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon h-8 w-8 text-bad hover:bg-bad-soft"
                      onClick={() => setDeleting(test)}
                      title="Delete test"
                      aria-label={`Delete ${test.title}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Test editor */}
      <Modal
        open={editorOpen}
        onClose={() => {
          if (!saving) setEditorOpen(false)
        }}
        title={editingId ? (canEdit ? 'Edit test' : 'View test') : 'New test'}
        subtitle={
          editingId
            ? canEdit
              ? 'Update the details and questions, then save your changes.'
              : 'This test already has student attempts, so it can no longer be changed.'
            : 'New tests start as drafts. Publish when you are ready for students to take them.'
        }
        icon={<ClipboardList size={17} />}
        size="2xl"
      >
        {loadingTest ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm font-medium text-muted">
            <Spinner size={18} className="text-primary" /> Loading test…
          </div>
        ) : (
          <form onSubmit={submitTest} className="space-y-5">
            {editingLocked && (
              <Alert tone="warn">
                Student attempts already exist for this test, so details and questions are locked. Close it and create a new
                test if you need to change something.
              </Alert>
            )}

            {canEdit && !editingLocked && (
              <div className="rounded-2xl border border-dashed border-primary/40 bg-primary-soft/30 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-r text-white shadow-brand">
                      <FileUp size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">Import questions from a PDF or document</p>
                      <p className="mt-0.5 text-[11.5px] leading-5 text-muted">
                        Upload a PDF, DOCX, TXT, MD or CSV file. Numbered questions, options (A–D), answers and answer keys
                        are detected automatically — then edit anything below. You can also type questions manually.
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt,.md,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ''
                        if (file) void importQuestionsFromFile(file)
                      }}
                      disabled={importBusy || saving}
                    />
                    <button
                      type="button"
                      className="btn-primary px-3.5 py-2 text-xs"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={importBusy || saving}
                    >
                      {importBusy ? <Spinner size={14} /> : <FileUp size={14} />}
                      {importBusy ? 'Reading file…' : 'Upload file'}
                    </button>
                  </div>
                </div>
                {importError && (
                  <Alert tone="bad" className="mt-3" onDismiss={() => setImportError('')}>
                    {importError}
                  </Alert>
                )}
                {importNotice && (
                  <Alert tone="ok" className="mt-3" onDismiss={() => setImportNotice('')}>
                    {importNotice}
                  </Alert>
                )}
                {importWarnings.length > 0 && (
                  <ul className="mt-2 space-y-1 rounded-xl border border-warn-border bg-warn-soft/60 px-3 py-2 text-[11px] leading-5 text-ink">
                    {importWarnings.map((warning) => (
                      <li key={warning}>• {warning}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="test-title">
                  Test title
                </label>
                <input
                  id="test-title"
                  className="input"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Biology — Photosynthesis Quiz"
                  maxLength={140}
                  disabled={!canEdit || saving}
                />
              </div>
              <div>
                <label className="label" htmlFor="test-subject">
                  Subject <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <select
                  id="test-subject"
                  className="input"
                  value={subjectId}
                  onChange={(event) => setSubjectId(event.target.value)}
                  disabled={!canEdit || saving}
                >
                  <option value="">No specific subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                      {subject.code ? ` (${subject.code})` : ''}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] leading-5 text-muted">
                  Only students linked to this subject see the test.
                </p>
              </div>
              <div>
                <label className="label" htmlFor="test-class">
                  Class / section <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <input
                  id="test-class"
                  className="input"
                  value={className}
                  onChange={(event) => setClassName(event.target.value)}
                  placeholder="e.g. Grade 10-A"
                  list="teacher-test-classes"
                  maxLength={60}
                  disabled={!canEdit || saving}
                />
                <datalist id="teacher-test-classes">
                  {classes.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                <p className="mt-1 text-[11px] leading-5 text-muted">Leave blank to assign to all your enrolled students.</p>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="test-description">
                  Description <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <textarea
                  id="test-description"
                  className="input min-h-[64px] resize-y"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Short summary shown on the student test card"
                  maxLength={800}
                  disabled={!canEdit || saving}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="test-instructions">
                  Instructions for students <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <textarea
                  id="test-instructions"
                  className="input min-h-[64px] resize-y"
                  value={instructions}
                  onChange={(event) => setInstructions(event.target.value)}
                  placeholder="e.g. Answer all questions. Do not switch tabs — switches are recorded."
                  maxLength={1200}
                  disabled={!canEdit || saving}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="label" htmlFor="test-duration">
                  Duration (minutes)
                </label>
                <input
                  id="test-duration"
                  type="number"
                  min={0}
                  max={600}
                  className="input"
                  value={duration}
                  onChange={(event) => setDuration(event.target.value)}
                  disabled={!canEdit || saving}
                />
                <p className="mt-1 text-[11px] text-muted">0 = no timer</p>
              </div>
              <div>
                <label className="label" htmlFor="test-attempts">
                  Max attempts
                </label>
                <input
                  id="test-attempts"
                  type="number"
                  min={1}
                  max={10}
                  className="input"
                  value={maxAttempts}
                  onChange={(event) => setMaxAttempts(event.target.value)}
                  disabled={!canEdit || saving}
                />
                <p className="mt-1 text-[11px] text-muted">1–10 attempts per student</p>
              </div>
              <div>
                <label className="label" htmlFor="test-opens">
                  Opens at <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <input
                  id="test-opens"
                  type="datetime-local"
                  className="input"
                  value={opensAt}
                  onChange={(event) => setOpensAt(event.target.value)}
                  disabled={!canEdit || saving}
                />
              </div>
              <div>
                <label className="label" htmlFor="test-due">
                  Due at <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <input
                  id="test-due"
                  type="datetime-local"
                  className="input"
                  value={dueAt}
                  onChange={(event) => setDueAt(event.target.value)}
                  disabled={!canEdit || saving}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="label" htmlFor="test-access">
                  Access code <span className="font-normal normal-case text-muted/70">(optional)</span>
                </label>
                <input
                  id="test-access"
                  className="input"
                  value={accessCode}
                  onChange={(event) => setAccessCode(event.target.value)}
                  placeholder="e.g. BIO2026"
                  maxLength={24}
                  disabled={!canEdit || saving}
                />
                <p className="mt-1 text-[11px] text-muted">Students must enter this before starting.</p>
              </div>
              <div className="rounded-xl border border-soft bg-surface2/50 p-3 sm:col-span-2 lg:col-span-2">
                <div className="flex items-center justify-between gap-3 py-1">
                  <div>
                    <p className="text-xs font-semibold text-ink">Shuffle questions</p>
                    <p className="text-[11px] text-muted">Show questions in a different order for each student.</p>
                  </div>
                  <Toggle checked={shuffle} onChange={setShuffle} label="Shuffle questions" disabled={!canEdit || saving} />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-soft/70 pt-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink">Random questions per student</p>
                    <p className="text-[11px] text-muted">
                      0 = every question. Set a number to give each student a random selection from the pool on every attempt.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <input
                      id="test-per-attempt"
                      type="number"
                      min={0}
                      max={Math.max(0, questions.length)}
                      className="input w-20 py-1.5 text-center text-xs font-bold"
                      value={questionsPerAttempt}
                      onChange={(event) => setQuestionsPerAttempt(event.target.value)}
                      disabled={!canEdit || saving}
                      aria-label="Questions per student"
                    />
                    <span className="whitespace-nowrap text-[11px] font-semibold text-muted">of {questions.length}</span>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 border-t border-soft/70 pt-2">
                  <div>
                    <p className="text-xs font-semibold text-ink">Show results to students</p>
                    <p className="text-[11px] text-muted">Let students see their score and correct answers after submitting.</p>
                  </div>
                  <Toggle checked={showResults} onChange={setShowResults} label="Show results" disabled={!canEdit || saving} />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-soft pt-4">
              <div>
                <h3 className="text-sm font-bold text-ink">
                  Questions <span className="font-medium text-muted">({questions.length})</span>
                </h3>
                <p className="text-[11px] text-muted">
                  Total points: {questions.reduce((sum, question) => sum + (Number(question.points) || 0), 0)}
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    className="btn-soft px-2.5 py-1.5 text-[11px]"
                    onClick={() => setQuestions((previous) => [...previous, blankQuestion('mcq')])}
                    disabled={saving || questions.length >= 100}
                  >
                    <Plus size={12} /> MCQ
                  </button>
                  <button
                    type="button"
                    className="btn-soft px-2.5 py-1.5 text-[11px]"
                    onClick={() => setQuestions((previous) => [...previous, blankQuestion('true_false')])}
                    disabled={saving || questions.length >= 100}
                  >
                    <Plus size={12} /> True / False
                  </button>
                </div>
              )}
            </div>

            {questions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-soft px-4 py-6 text-center text-xs text-muted">
                No questions yet. Use the MCQ or True / False buttons to add your first question.
              </p>
            ) : (
              <div className="space-y-3">
                {questions.map((question, index) => (
                  <div key={question.key} className="rounded-2xl border border-soft bg-surface2/40 p-4">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-xs font-bold text-primary-dark">
                        {index + 1}
                      </span>
                      <select
                        className="input w-auto py-1.5 text-xs"
                        value={question.kind}
                        onChange={(event) => changeQuestionKind(question.key, event.target.value as 'mcq' | 'true_false')}
                        disabled={!canEdit || saving}
                        aria-label={`Question ${index + 1} type`}
                      >
                        <option value="mcq">Multiple choice</option>
                        <option value="true_false">True / False</option>
                      </select>
                      <label className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                        Points
                        <input
                          type="number"
                          min={0.5}
                          max={100}
                          step={0.5}
                          className="input w-20 py-1.5 text-xs"
                          value={question.points}
                          onChange={(event) => updateQuestion(question.key, { points: event.target.value })}
                          disabled={!canEdit || saving}
                        />
                      </label>
                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            className="btn-icon h-7 w-7"
                            onClick={() => moveQuestion(index, -1)}
                            disabled={index === 0 || saving}
                            aria-label={`Move question ${index + 1} up`}
                            title="Move up"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon h-7 w-7"
                            onClick={() => moveQuestion(index, 1)}
                            disabled={index === questions.length - 1 || saving}
                            aria-label={`Move question ${index + 1} down`}
                            title="Move down"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon h-7 w-7 text-bad hover:bg-bad-soft"
                            onClick={() => setQuestions((previous) => previous.filter((item) => item.key !== question.key))}
                            disabled={saving}
                            aria-label={`Remove question ${index + 1}`}
                            title="Remove question"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>

                    <textarea
                      className="input min-h-[58px] resize-y"
                      value={question.prompt}
                      onChange={(event) => updateQuestion(question.key, { prompt: event.target.value })}
                      placeholder="Type the question…"
                      maxLength={1200}
                      disabled={!canEdit || saving}
                      aria-label={`Question ${index + 1} text`}
                    />

                    {question.kind === 'true_false' ? (
                      <div className="mt-3">
                        <span className="label">Correct answer</span>
                        <div className="flex gap-2">
                          {['True', 'False'].map((value) => {
                            const active = question.correct === value
                            return (
                              <button
                                key={value}
                                type="button"
                                onClick={() => updateQuestion(question.key, { correct: value })}
                                disabled={!canEdit || saving}
                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition disabled:cursor-not-allowed ${
                                  active
                                    ? 'border-primary/40 bg-primary-soft text-primary-dark'
                                    : 'border-soft bg-surface-solid text-muted hover:text-ink'
                                }`}
                                aria-pressed={active}
                              >
                                {active && <Check size={13} />} {value}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 space-y-2">
                        <span className="label">Answer options — select the correct one</span>
                        {question.options.map((option, optionIndex) => {
                          const active = question.correct === String(optionIndex)
                          return (
                            <div key={optionIndex} className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateQuestion(question.key, { correct: String(optionIndex) })}
                                disabled={!canEdit || saving}
                                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition disabled:cursor-not-allowed ${
                                  active ? 'border-primary bg-primary text-white' : 'border-soft bg-surface-solid text-transparent hover:border-primary'
                                }`}
                                title="Mark as correct answer"
                                aria-label={`Mark option ${optionIndex + 1} as correct`}
                                aria-pressed={active}
                              >
                                <Check size={14} />
                              </button>
                              <input
                                className="input py-1.5 text-xs"
                                value={option}
                                onChange={(event) => setOption(question.key, optionIndex, event.target.value)}
                                placeholder={`Option ${optionIndex + 1}${active ? ' (correct)' : ''}`}
                                maxLength={300}
                                disabled={!canEdit || saving}
                                aria-label={`Question ${index + 1} option ${optionIndex + 1}`}
                              />
                              {canEdit && (
                                <button
                                  type="button"
                                  className="btn-icon h-8 w-8 shrink-0 text-muted hover:text-bad"
                                  onClick={() => removeOption(question.key, optionIndex)}
                                  disabled={question.options.length <= 2 || saving}
                                  aria-label={`Remove option ${optionIndex + 1}`}
                                  title={question.options.length <= 2 ? 'At least two options are required' : 'Remove option'}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          )
                        })}
                        {canEdit && question.options.length < 6 && (
                          <button
                            type="button"
                            className="btn-ghost px-2.5 py-1.5 text-[11px]"
                            onClick={() => addOption(question.key)}
                            disabled={saving}
                          >
                            <Plus size={12} /> Add option
                          </button>
                        )}
                      </div>
                    )}

                    <div className="mt-3">
                      <label className="label" htmlFor={`explain-${question.key}`}>
                        Explanation <span className="font-normal normal-case text-muted/70">(optional — shown after grading)</span>
                      </label>
                      <input
                        id={`explain-${question.key}`}
                        className="input py-2 text-xs"
                        value={question.explanation}
                        onChange={(event) => updateQuestion(question.key, { explanation: event.target.value })}
                        placeholder="Why is this the correct answer?"
                        maxLength={500}
                        disabled={!canEdit || saving}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {formError && (
              <p className="rounded-xl border border-bad-border bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad">{formError}</p>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-soft pt-4 sm:flex-row sm:justify-end">
              <button type="button" className="btn-ghost px-4 py-2.5 text-xs" onClick={() => setEditorOpen(false)} disabled={saving}>
                Cancel
              </button>
              {canEdit && (
                <button
                  type="submit"
                  className="btn px-4 py-2.5 text-xs text-white bg-brand-r shadow-brand"
                  disabled={saving}
                >
                  {saving ? <Spinner size={14} /> : <Check size={14} />}
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create test'}
                </button>
              )}
            </div>
          </form>
        )}
      </Modal>

      {/* Results modal */}
      <Modal
        open={Boolean(resultsTest)}
        onClose={() => setResultsTest(null)}
        title={resultsTest ? `Results — ${resultsTest.title}` : 'Results'}
        subtitle="Auto-graded submissions and integrity signals for this test."
        icon={<Eye size={17} />}
        size="2xl"
      >
        {resultsLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm font-medium text-muted">
            <Spinner size={18} className="text-primary" /> Loading submissions…
          </div>
        ) : resultsError ? (
          <Alert tone="bad">{resultsError}</Alert>
        ) : resultsData ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip chip-neutral py-1 text-[10.5px]">{resultsData.stats.attempts} started</span>
              <span className="chip chip-ok py-1 text-[10.5px]">{resultsData.stats.submissions} submitted</span>
              {resultsData.stats.in_progress > 0 && (
                <span className="chip chip-warn py-1 text-[10.5px]">{resultsData.stats.in_progress} in progress</span>
              )}
              <span className="chip chip-primary py-1 text-[10.5px]">Average {resultsData.stats.avg_percent}%</span>
              {resultsData.attempts.length > 0 && (
                <button
                  type="button"
                  className="btn-soft ml-auto px-2.5 py-1.5 text-[11px]"
                  onClick={() => exportResultsCsv(resultsData.test.title, resultsData)}
                >
                  <Download size={12} /> Export CSV
                </button>
              )}
            </div>

            {resultsData.attempts.length === 0 ? (
              <EmptyState
                compact
                icon={ClipboardList}
                title="No submissions yet"
                description="Once your students start this test, their progress and scores will appear here."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-soft">
                <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-soft bg-surface2/60 text-[10.5px] font-bold uppercase tracking-wider text-muted">
                      <th className="px-3 py-2.5">Student</th>
                      <th className="px-3 py-2.5">Class / Roll</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Score</th>
                      <th className="px-3 py-2.5">Percent</th>
                      <th className="px-3 py-2.5">Integrity</th>
                      <th className="px-3 py-2.5">Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultsData.attempts.map((attempt) => (
                      <tr key={attempt.id} className="border-b border-soft/60 last:border-0">
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-ink">{attempt.student_name}</p>
                          <p className="text-[11px] text-muted">{attempt.student_email}</p>
                        </td>
                        <td className="px-3 py-2.5 text-muted">
                          {attempt.class_name || '—'}
                          {attempt.roll_no ? ` · Roll ${attempt.roll_no}` : ''}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`chip py-0.5 text-[10px] ${attempt.status === 'submitted' ? 'chip-ok' : 'chip-warn'}`}>
                            {attempt.status === 'submitted' ? 'Submitted' : 'In progress'}
                          </span>
                          {attempt.auto_submitted && (
                            <span className="mt-1 block text-[10px] font-semibold text-warn">Auto-submitted</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-ink">
                          {attempt.status === 'submitted' ? `${attempt.score} / ${attempt.max_score}` : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          {attempt.status === 'submitted' ? (
                            <span
                              className={`font-extrabold ${
                                attempt.percent >= 80 ? 'text-ok' : attempt.percent >= 50 ? 'text-warn' : 'text-bad'
                              }`}
                            >
                              {attempt.percent}%
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {attempt.tab_switches > 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-warn">
                              <ShieldAlert size={12} /> {attempt.tab_switches} tab switch
                              {attempt.tab_switches === 1 ? '' : 'es'}
                            </span>
                          ) : (
                            <span className="text-muted">No tab switches</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-muted">
                          {attempt.submitted_at ? formatDayTime(attempt.submitted_at) : `Started ${formatDayTime(attempt.started_at)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this test?"
        message={
          deleting
            ? `“${deleting.title}” and all of its questions and student submissions will be permanently deleted.`
            : ''
        }
        confirmLabel="Delete test"
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
