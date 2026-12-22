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

export interface ClassroomSession {
  id: number
  title: string
  teacher_name: string
  deck_name: string
  deck_kind: 'pdf' | 'pptx'
  deck_size: number
  total_slides: number
  slide_index: number
  started_at: string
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
