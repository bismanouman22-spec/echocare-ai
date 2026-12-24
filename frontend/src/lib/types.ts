export interface NotificationPreferences {
  processing: boolean
  studyReminders: boolean
  productUpdates: boolean
}

export interface UserPreferences {
  sourceLang: string
  targetLang: string
  showExplanations: boolean
  fontSize: 'sm' | 'md' | 'lg'
  theme: string
  notifications: NotificationPreferences
}

export interface User {
  id: number
  name: string
  email: string
  preferences: Partial<UserPreferences>
  created_at: string
}

export interface AuthResponse {
  token: string
  user: User
}

export interface Health {
  status: string
  gemini_configured: boolean
  gemini_model: string
}

export interface LectureSummary {
  id: number
  title: string
  kind: 'live' | 'recorded' | string
  subject: string
  description: string
  source_lang: string
  target_lang: string
  status: string
  has_notes: boolean
  has_summary: boolean
  has_audio: boolean
  audio_size: number
  progress: number
  processing_error: string
  summary: string
  segment_count: number
  duration_seconds: number
  created_at: string
  ended_at: string | null
  preview_original: string
  preview_translation: string
}

export interface Segment {
  id: number
  seq: number
  original: string
  translation: string
  explanation: string
  created_at: string
}

export interface Bookmark {
  id: number
  lecture_id: number
  segment_id: number | null
  label: string
  excerpt: string
  created_at: string
  lecture_title?: string
}

export interface LectureDetail extends LectureSummary {
  notes: string
  bookmarks: Bookmark[]
  segments: Segment[]
}

export interface WeeklyActivityDay {
  date: string
  label: string
  lectures: number
  minutes: number
}

export interface RecentNote {
  id: number
  title: string
  subject: string
  notes_preview: string
  created_at: string
}

export interface Stats {
  lecture_count: number
  live_count: number
  recorded_count: number
  segment_count: number
  word_count: number
  study_seconds: number
  language_pairs: number
  notes_ready: number
  recent: LectureSummary[]
  recent_notes: RecentNote[]
  weekly_activity: WeeklyActivityDay[]
  subjects: { name: string; count: number }[]
  planner: { pending: number; completed: number; due_today: number }
  bookmark_count: number
  vocabulary_count: number
  flashcard_total: number
  flashcards_learned: number
}

export interface LiveSegment {
  key: string
  seq: number | null
  original: string
  translation: string
  explanation: string
  pending: boolean
  failed?: string
}

export interface LiveSummary {
  lecture_id: number
  summary: string
  notes: string
  segment_count: number
  warning?: string
  diary?: DiaryEntry[]
  diary_warning?: string
}

export type DiaryKind =
  | 'quiz'
  | 'test'
  | 'exam'
  | 'assignment'
  | 'homework'
  | 'project'
  | 'presentation'
  | 'submission'
  | 'task'

export interface DiaryEntry {
  id: number
  user_id: number
  lecture_id: number | null
  lecture_title: string
  kind: DiaryKind | string
  title: string
  subject: string
  details: string
  due_date: string
  due_text: string
  steps: string[]
  done_steps?: number[]
  source: 'lecture' | 'manual' | string
  mention: string
  completed: boolean
  created_at: string
  updated_at: string
  completed_at: string | null
  user_name?: string
  user_email?: string
}

export interface DiarySummary {
  total: number
  open: number
  completed: number
  upcoming: number
  by_kind: Record<string, number>
}

export interface DiaryLectureOption {
  id: number
  title: string
  kind: string
  created_at: string
  segment_count: number
  diary_count: number
}

export interface DiaryData {
  entries: DiaryEntry[]
  summary: DiarySummary
  lectures: DiaryLectureOption[]
}

export interface DiaryReminder {
  id: number
  user_id: number
  lecture_id: number | null
  lecture_title: string
  kind: DiaryKind | string
  title: string
  subject: string
  due_date: string
  steps: string[]
  completed: boolean
  days_left: number
  urgency: 'overdue' | 'today' | 'tomorrow' | 'soon' | string
  when: string
  expects: string
  message: string
  admin_message?: string
  student_name?: string
  student_email?: string
}

export interface RemindersResponse {
  reminders: DiaryReminder[]
  count: number
}

export interface AdminDiaryData {
  entries: DiaryEntry[]
  summary: { total: number; open: number; completed: number; by_kind: Record<string, number> }
}

export interface ConversationSummary {
  id: number
  title: string
  lecture_id: number | null
  lecture_title: string
  created_at: string
  updated_at: string
  message_count: number
}

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

export interface ConversationDetail extends ConversationSummary {
  messages: ChatMessage[]
}

export interface ChatResponse {
  user_message: ChatMessage
  assistant_message: ChatMessage
  conversation: ConversationSummary
}

export interface McqQuestion {
  question: string
  options: string[]
  answer: number
  explanation: string
}

export interface Flashcard {
  id: number
  lecture_id: number
  question: string
  answer: string
  learned: number
  created_at: string
}

export interface VocabularyItem {
  id: number
  word: string
  meaning: string
  translation: string
  example: string
  created_at: string
}

export interface RevisionPack {
  topics: string[]
  questions: string[]
  quick_summary: string
}

export interface PlannerSubject {
  id: number
  name: string
  color: string
  created_at: string
}

export interface PlannerTask {
  id: number
  subject_id: number | null
  title: string
  due_date: string
  completed: boolean
  created_at: string
  completed_at: string | null
  subject_name: string | null
  subject_color: string | null
}

export interface PlannerData {
  subjects: PlannerSubject[]
  tasks: PlannerTask[]
}

export interface MoodEntry {
  id: number
  mood: string
  score: number
  note: string
  logged_at: string
  created_at: string
}

export interface MoodSummary {
  total: number
  average: number
  by_mood: Record<string, number>
  streak: number
  today: string | null
}

export interface MoodData {
  entries: MoodEntry[]
  summary: MoodSummary
}

export interface JournalEntry {
  id: number
  title: string
  content: string
  mood: string
  tags: string
  created_at: string
  updated_at: string
}

export interface AdminSession {
  id?: number | null
  email: string
  name: string
  role: string
  is_primary?: boolean
}

export interface AdminLoginResponse {
  token: string
  admin: AdminSession
}

export interface AdminAccount {
  id: number | null
  name: string
  email: string
  role: string
  is_primary: boolean
  created_by: string
  created_at: string | null
}

export interface AdminLanguage {
  code: string
  name: string
  native: string
  speech: boolean
  rtl: boolean
}

export interface AdminStats {
  totals: {
    users: number
    lectures: number
    live_lectures: number
    recorded_lectures: number
    conversations: number
    messages: number
    mood_entries: number
    journals: number
    flashcards: number
    vocabulary: number
    planner_tasks: number
    bookmarks: number
    diary_entries: number
    diary_open: number
  }
  engagement: {
    users_with_lectures: number
    users_with_chats: number
    users_with_moods: number
    users_with_journals: number
    users_with_diary?: number
    new_users_7d: number
    mood_entries_7d: number
    journals_7d: number
    diary_entries_7d?: number
    avg_mood_score: number
  }
  mood_distribution: { mood: string; count: number }[]
  mood_trend: { date: string; label: string; count: number; avg_score: number }[]
  recent_users: { id: number; name: string; email: string; created_at: string }[]
  recent_moods: {
    id: number
    mood: string
    score: number
    note: string
    logged_at: string
    created_at: string
    user_name: string
    user_email: string
  }[]
  recent_journals: {
    id: number
    title: string
    mood: string
    created_at: string
    updated_at: string
    user_name: string
    user_email: string
  }[]
  recent_diary?: {
    id: number
    kind: string
    title: string
    due_date: string
    completed: number
    created_at: string
    user_name: string
    user_email: string
  }[]
}

export interface AdminUser {
  id: number
  name: string
  email: string
  created_at: string
  source_lang: string
  target_lang: string
  theme: string
  lecture_count: number
  conversation_count: number
  message_count: number
  mood_count: number
  journal_count: number
  diary_count?: number
  flashcard_count: number
  task_count: number
  last_active_at: string
}

export interface AdminChat {
  id: number
  title: string
  user_id: number
  lecture_id: number | null
  created_at: string
  updated_at: string
  user_name: string
  user_email: string
  lecture_title: string
  message_count: number
  last_message: string
  last_role: string
}

export interface AdminChatDetail {
  conversation: Omit<AdminChat, 'last_message' | 'last_role'>
  messages: ChatMessage[]
}

export interface AdminMoodEntry {
  id: number
  user_id: number
  mood: string
  score: number
  note: string
  logged_at: string
  created_at: string
  user_name: string
  user_email: string
}

export interface AdminMoodData {
  entries: AdminMoodEntry[]
  summary: { total: number; average: number; by_mood: Record<string, number> }
}

export interface AdminJournalEntry {
  id: number
  user_id: number
  title: string
  content: string
  mood: string
  tags: string
  created_at: string
  updated_at: string
  user_name: string
  user_email: string
}

export type ClassDocKind =
  | 'pdf'
  | 'pptx'
  | 'docx'
  | 'xlsx'
  | 'txt'
  | 'md'
  | 'csv'
  | 'rtf'
  | 'png'
  | 'jpg'
  | 'jpeg'
  | 'webp'
  | 'gif'

export interface ClassroomSession {
  id: number
  title: string
  teacher_name: string
  teacher_id?: number
  subject_id?: number | null
  class_name?: string
  deck_name: string
  deck_kind: ClassDocKind
  deck_size: number
  total_slides: number
  slide_index: number
  started_at: string
}

export interface ClassTranslationSegment {
  session_id: number
  seq: number
  original: string
  translation: string
  explanation: string
  source_lang: string
  target_lang: string
  created_at: string
}

export interface ContactMessage {
  id: number
  name: string
  email: string
  subject: string
  category: string
  message: string
  status: 'new' | 'read' | 'resolved'
  created_at: string
  updated_at: string
}

/* ------------------------------------------------------------- teacher panel */

export interface TeacherProfile {
  id: number
  name: string
  email: string
  school: string
  phone: string
  is_active: boolean
  must_change_password: boolean
  last_login_at: string | null
  created_at: string
  student_count?: number
  subject_count?: number
  test_count?: number
  created_by?: string
}

export interface TeacherAuthResponse {
  token: string
  teacher: TeacherProfile
}

export interface TeacherAuthStatus {
  setup_required: boolean
  registration_enabled?: boolean
  smtp_configured: boolean
}

export interface TeacherOverview {
  totals: {
    students: number
    active_students: number
    pending_invites: number
    subjects: number
    tests: number
    published_tests: number
    submissions: number
    avg_score_percent: number
  }
  live: {
    active: boolean
    title: string | null
    deck_name: string | null
    deck_kind: string | null
  }
  recent_students: {
    id: number
    name: string
    email: string
    roll_no: string
    class_name: string
    status: string
    user_id: number | null
    created_at: string
  }[]
  recent_tests: {
    id: number
    title: string
    status: string
    created_at: string
    duration_minutes: number
    subject_name: string | null
    question_count: number
    submission_count: number
  }[]
  recent_attempts: {
    id: number
    score: number
    max_score: number
    submitted_at: string | null
    tab_switches: number
    student_name: string
    test_title: string
  }[]
}

export interface TeacherSubject {
  id: number
  name: string
  code: string
  color: string
  description: string
  created_at: string
  student_count?: number
  test_count?: number
}

export interface TeacherStudentSubject {
  id: number
  name: string
  code: string
  color: string
}

export interface TeacherStudent {
  id: number
  name: string
  email: string
  roll_no: string
  class_name: string
  user_id: number | null
  status: 'active' | 'invited' | string
  invite_code: string | null
  created_at: string
  updated_at: string
  subjects: TeacherStudentSubject[]
}

export interface BulkEnrollmentResult {
  created: TeacherStudent[]
  skipped: { email: string; reason: string }[]
  created_count: number
  skipped_count: number
}

export interface InviteEmailResult {
  sent: boolean
  to: string
  invite_link: string
  compose_url: string
  reason?: string
}

export interface EnrollmentInvitePreview {
  valid: boolean
  name?: string
  email?: string
  class_name?: string
  teacher_name?: string
  school?: string
  linked?: boolean
}

export interface TeacherTestQuestion {
  id?: number
  position?: number
  kind: 'mcq' | 'true_false'
  prompt: string
  options: string[]
  correct_answer: string
  points: number
  explanation: string
}

export interface TeacherTest {
  id: number
  title: string
  description: string
  instructions: string
  subject_id: number | null
  subject_name: string | null
  subject_color: string | null
  class_name: string
  duration_minutes: number
  opens_at: string
  due_at: string
  max_attempts: number
  access_code: string
  shuffle_questions: boolean
  questions_per_attempt?: number
  show_results: boolean
  status: 'draft' | 'published' | 'closed' | string
  created_at: string
  updated_at: string
  published_at: string | null
  question_count?: number
  total_points?: number
  stats?: {
    attempts: number
    submissions: number
    in_progress: number
    avg_percent: number
  }
  questions?: TeacherTestQuestion[]
}

export interface TeacherTestAttemptRow {
  id: number
  student_id: number
  student_name: string
  student_email: string
  roll_no: string
  class_name: string
  status: string
  score: number
  max_score: number
  percent: number
  tab_switches: number
  auto_submitted: boolean
  started_at: string
  submitted_at: string | null
}

export interface TeacherTestAttemptsResponse {
  test: { id: number; title: string }
  attempts: TeacherTestAttemptRow[]
  stats: { attempts: number; submissions: number; in_progress: number; avg_percent: number }
}

export interface TeacherLoginEvent {
  ip: string
  user_agent: string
  success: boolean
  reason: string
  created_at: string
}

export interface TeacherSecurityData {
  teacher: TeacherProfile
  session: { issued_at: string | null; expires_at: string | null; lifetime_hours: number }
  security: {
    max_failed_attempts: number
    lockout_minutes: number
    password_min_length: number
    smtp_configured: boolean
    token_version: number
  }
  events: TeacherLoginEvent[]
}

export interface StudentAttemptSummary {
  id: number
  status: string
  score: number
  max_score: number
  percent: number
  started_at: string
  submitted_at: string | null
}

export interface StudentTest {
  id: number
  title: string
  description: string
  instructions: string
  subject_id: number | null
  subject_name: string | null
  subject_color: string | null
  teacher_name: string
  class_name: string
  duration_minutes: number
  opens_at: string
  due_at: string
  max_attempts: number
  access_code_required: boolean
  shuffle_questions?: boolean
  questions_per_attempt?: number
  show_results: boolean
  status: string
  availability: 'open' | 'upcoming' | 'expired' | 'closed' | 'hidden' | string
  availability_reason: string | null
  can_attempt: boolean
  question_count: number
  total_points: number
  attempts_used: number
  submissions: number
  in_progress_attempt_id: number | null
  best_percent: number | null
  attempts: StudentAttemptSummary[]
}

export interface StudentTestSession {
  attempt: {
    id: number
    started_at: string
    expires_at: string | null
    saved_answers: Record<string, string>
  }
  test: {
    id: number
    title: string
    description: string
    instructions: string
    teacher_name: string
    duration_minutes: number
    show_results: boolean
    questions: {
      id: number
      kind: 'mcq' | 'true_false'
      prompt: string
      options: string[]
      points: number
    }[]
  }
  server_now: string
}

export interface StudentTestReviewItem {
  question_id: number
  prompt: string
  kind: string
  options: string[]
  given: string
  correct_answer: string
  is_correct: boolean
  points: number
  earned: number
  explanation: string
}

export interface StudentTestResult {
  attempt_id: number
  test_id: number
  title: string
  status: string
  score: number
  max_score: number
  percent: number
  tab_switches: number
  auto_submitted: boolean
  submitted_at: string
  show_results: boolean
  review?: StudentTestReviewItem[]
}

export interface AdminTeacher {
  id: number
  name: string
  email: string
  school: string
  phone: string
  is_active: boolean
  must_change_password: boolean
  last_login_at: string | null
  created_at: string
  student_count: number
  subject_count: number
  test_count: number
  created_by: string
}

export interface AdminLecture {
  id: number
  user_id: number
  title: string
  subject: string
  source_lang: string
  target_lang: string
  kind: string
  status: string
  duration_seconds: number
  created_at: string
  segment_count: number
  user_name: string
  user_email: string
  has_audio: boolean
}

export interface AdminClassSession {
  id: number
  title: string
  teacher_id: number
  teacher_name: string
  teacher_email: string
  class_name: string
  status: string
  total_slides: number
  slide_index: number
  deck_name: string
  created_at: string
  ended_at: string | null
  viewers: number
}

export interface AdminClassroomsResponse {
  sessions: AdminClassSession[]
  active: number
  total: number
}
