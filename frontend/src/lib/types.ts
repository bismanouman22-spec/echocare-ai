export interface UserPreferences {
  sourceLang: string
  targetLang: string
  showExplanations: boolean
  fontSize: 'sm' | 'md' | 'lg'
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

export interface LectureSummary {
  id: number
  title: string
  source_lang: string
  target_lang: string
  status: string
  has_notes: boolean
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

export interface LectureDetail extends LectureSummary {
  notes: string
  segments: Segment[]
}

export interface Stats {
  lecture_count: number
  segment_count: number
  word_count: number
  study_seconds: number
  language_pairs: number
  notes_ready: number
  recent: LectureSummary[]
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