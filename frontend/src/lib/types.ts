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
  theme: 'dark' | 'light'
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
