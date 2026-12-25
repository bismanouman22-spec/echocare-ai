import { foldText, matchWakeWord } from './voiceMultilingual'

export type VoiceArea = 'student' | 'teacher' | 'admin'

export interface VoiceCommandContext {
  area: VoiceArea
  pathname?: string
  studentAuthed: boolean
  teacherAuthed: boolean
  adminAuthed: boolean
}

export type NavigationAuth = 'public' | 'student' | 'teacher' | 'admin'

export type ResolvedTarget =
  | { kind: 'navigate'; path: string; label: string; auth: NavigationAuth }
  | { kind: 'click'; target: string; label: string }
  | { kind: 'features-menu'; label: string }

export type ClassAction = 'start' | 'end' | 'pause' | 'resume' | 'join'

export type VoiceCommand =
  | { kind: 'none' }
  | { kind: 'unknown' }
  | { kind: 'navigate'; path: string; label: string; auth: NavigationAuth }
  | { kind: 'open-section'; path: string; label: string; auth: NavigationAuth; section: string }
  | { kind: 'click'; target: string }
  | { kind: 'open-features' }
  | { kind: 'open-fallback'; target: string }
  | { kind: 'fill'; text: string; field?: string }
  | { kind: 'clear-input'; field?: string }
  | { kind: 'select-option'; option: string; field?: string }
  | { kind: 'toggle-check'; label: string; checked?: boolean }
  | { kind: 'scroll-to'; target: string }
  | { kind: 'class-action'; action: ClassAction; title?: string }
  | { kind: 'enter' }
  | { kind: 'back' }
  | { kind: 'forward' }
  | { kind: 'refresh' }
  | { kind: 'scroll'; direction: 'top' | 'bottom' | 'down' | 'up' }
  | { kind: 'escape' }
  | { kind: 'fullscreen' }
  | { kind: 'toggle-menu' }
  | { kind: 'time' }
  | { kind: 'date' }
  | { kind: 'read-page' }
  | { kind: 'logout' }
  | { kind: 'enable' }
  | { kind: 'disable' }
  | { kind: 'hush' }
  | { kind: 'repeat' }
  | { kind: 'help' }
  | { kind: 'theme-toggle' }
  | { kind: 'theme-mode'; mode: 'dark' | 'light' }
  | { kind: 'theme-name'; name: string }
  | { kind: 'search'; query: string }
  | { kind: 'ask'; query: string }

const WAKE_RE =
  /\b(?:(?:hey)[\s,]*|(?:hi|hello|ok|okay)[\s,]+)(?:echo\s*care|echocare|echo|eco|ecko|ekko)(?:\s*ai)?\b|\becho\s*care\b/i
const STANDALONE_ECHO_RE = /^\s*(?:echo|eco|ecko|ekko)(?:\s+care)?(?:\s+ai)?\b/i
const COMMAND_STARTER_RE =
  /^(?:please|kindly|can you|could you|would you|will you|i want|i need|i would like|help me|open|go|show|take|start|begin|launch|click|tap|press|scroll|switch|change|set|select|choose|fill|type|write|enter|input|search|ask|play|pause|resume|help|stop|end|finish|leave|join|turn|read|what|where|who|when|why|how|log|sign|navigate|visit|refresh|reload|close|clear|check|uncheck|tick|toggle|mute|repeat|next|previous|back|forward|enable|disable|delete|remove|create|add|upload|download|record|send|view|watch|answer|submit|mark|complete|full ?screen)\b/i

export function splitWakeWord(raw: string): { hasWake: boolean; remainder: string } {
  const multilingual = matchWakeWord(raw)
  if (multilingual.hasWake) return multilingual
  let match = WAKE_RE.exec(raw)
  if (!match) {
    const standalone = STANDALONE_ECHO_RE.exec(raw)
    if (standalone) {
      const rest = raw
        .slice(standalone.index + standalone[0].length)
        .replace(/^[\s,.:;!?–—-]+/, '')
        .trim()
      if (rest && COMMAND_STARTER_RE.test(rest)) match = standalone
    }
  }
  if (!match) return { hasWake: false, remainder: raw.trim() }
  const remainder = raw
    .slice(match.index + match[0].length)
    .replace(/^[\s,.:;!?–—-]+/, '')
    .trim()
  return { hasWake: true, remainder }
}

export function normalizePhrase(raw: string): string {
  return foldText(raw)
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanRaw(raw: string): string {
  return raw
    .replace(/[“”"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/g, '')
    .trim()
}

function stripPoliteness(raw: string): string {
  let current = raw.trim()
  for (let i = 0; i < 6; i += 1) {
    const next = current.replace(
      /^(?:please|kindly|can you|could you|would you|will you|can u|could u|for me|now|go ahead and|i want to|i wanna|i need to|i would like to|id like to|let me|lets|let us|help me|just|simply|quickly|um+|uh+|erm+)\b[\s,]*/i,
      '',
    )
    if (next === current) break
    current = next
  }
  for (let i = 0; i < 3; i += 1) {
    const next = current.replace(/[\s,]+(?:please|for me|now|right now|thanks|thank you|okay|ok)$/i, '').trim()
    if (next === current) break
    current = next
  }
  return current
}

function cleanTarget(raw: string): string {
  let target = normalizePhrase(raw)
  target = target.replace(/^on\s+/, '')
  target = target.replace(/^(?:the|my|a|an)\s+/, '')
  target = target.replace(/^(?:page|screen|section)\s+/, '')
  for (let i = 0; i < 3; i += 1) {
    const next = target
      .replace(/\s+(?:page|screen|section|tab|window|view|for me|please|now|right now)$/, '')
      .trim()
    if (next === target) break
    target = next
  }
  return target.trim()
}

function cleanFieldName(raw: string): string {
  let field = normalizePhrase(raw)
  field = field.replace(/^(?:the|my|a|an|this|that)\s+/, '')
  for (let i = 0; i < 3; i += 1) {
    const next = field
      .replace(/\s+(?:field|box|input|textarea|text area|textbox|dropdown|select|menu|list|bar)$/, '')
      .replace(/^(?:field|box|input|textarea)\s+/, '')
      .trim()
    if (next === field) break
    field = next
  }
  return field.trim()
}

function stripQuotes(raw: string): string {
  return raw.trim().replace(/^["']+|["']+$/g, '').trim()
}

const ADMIN_TABS: [string, string[]][] = [
  [
    'Overview',
    ['overview', 'dashboard', 'home', 'homepage', 'home page', 'main page', 'admin dashboard', 'admin overview', 'summary', 'stats', 'statistics'],
  ],
  [
    'Students',
    ['users', 'user', 'students', 'student', 'student accounts', 'all students', 'manage students', 'accounts', 'user accounts'],
  ],
  ['Teachers', ['teachers', 'teacher', 'teacher accounts', 'manage teachers', 'all teachers']],
  ['Lectures', ['lectures', 'lecture', 'library', 'lecture library', 'saved lectures', 'recordings', 'all lectures', 'lecture history']],
  ['Classrooms', ['classrooms', 'classroom', 'classes', 'class', 'class sessions', 'live classes', 'all classes', 'sessions']],
  ['Live Class', ['live class', 'live classroom', 'go live', 'start class', 'broadcast', 'broadcast slides', 'present slides', 'live broadcasting']],
  ['Messages', ['messages', 'message', 'inbox', 'contact messages', 'contact form', 'contact inbox', 'support messages']],
  ['Chats', ['chats', 'chat', 'conversations', 'ai chats', 'assistant chats', 'all chats', 'echo ai conversations']],
  ['Student Tracker', ['tracker', 'student tracker', 'moods', 'mood', 'journal', 'journals', 'mood tracker', 'wellbeing', 'well being']],
  ['Study Diary', ['diary', 'study diary', 'deadlines', 'assignments', 'reminders']],
  ['Languages', ['languages', 'language', 'language list', 'manage languages']],
  ['Admins', ['admins', 'admin accounts', 'administrators', 'manage admins', 'admin list']],
]

function matchAlias(target: string, aliases: string[]): boolean {
  if (aliases.some((alias) => target === alias || target === `${alias} tab`)) return true
  return aliases.some((alias) => target.startsWith(`${alias} `) || target.endsWith(` ${alias}`))
}

function matchExactAlias(target: string, aliases: string[]): boolean {
  return aliases.some((alias) => target === alias || target === `${alias} tab`)
}

function navigate(path: string, label: string, auth: NavigationAuth): ResolvedTarget {
  return { kind: 'navigate', path, label, auth }
}

function click(target: string, label = target): ResolvedTarget {
  return { kind: 'click', target, label }
}

const ABOUT_ALIASES = ['about', 'about us', 'about page', 'about echocare', 'about echocare ai']
const FEATURES_ALIASES = [
  'features',
  'feature',
  'features menu',
  'feature menu',
  'features tab',
  'feature tab',
  'site features',
  'home features',
  'all features',
  'explore features',
  'features list',
]
const CONTACT_ALIASES = ['contact', 'contact us', 'contact page', 'contact support', 'support page', 'support']
const PRIVACY_ALIASES = ['privacy', 'privacy policy', 'privacy page']
const TERMS_ALIASES = ['terms', 'terms and conditions', 'terms conditions', 'terms of service', 'terms page']
const LOGIN_ALIASES = ['login', 'log in', 'sign in', 'signin', 'login page', 'student login', 'student sign in', 'student signin']
const REGISTER_ALIASES = ['register', 'sign up', 'signup', 'create account', 'create an account', 'get started', 'new account', 'registration']
const TEACHER_PANEL_ALIASES = [
  'teacher',
  'teacher panel',
  'teacher dashboard',
  'teacher workspace',
  'teacher area',
  'teacher portal',
  'teaching panel',
  'teacher console',
  'teacher workspace home',
  'teacher home',
]
const TEACHER_LOGIN_ALIASES = ['teacher login', 'teacher sign in', 'teacher signin', 'teacher log in']
const ADMIN_PANEL_ALIASES = ['admin', 'admin panel', 'admin console', 'admin dashboard', 'administrator', 'admin area', 'admin section', 'admin home']
const ADMIN_LOGIN_ALIASES = ['admin login', 'admin sign in', 'admin signin', 'admin log in']
const ASSISTANT_ALIASES = [
  'assistant',
  'echo ai assistant',
  'ai assistant',
  'echo assistant',
  'echo ai',
  'ai chat',
  'chat',
  'chatbot',
  'study assistant',
  'ask echo ai',
  'ask echo',
  'new chat',
  'new conversation',
  'echo ai chat',
]

function resolveTeacherTarget(t: string): ResolvedTarget | null {
  if (
    ['home', 'homepage', 'home page', 'overview', 'dashboard', 'teacher overview', 'teacher dashboard', 'teacher home', 'start', 'teaching overview', 'summary'].includes(t)
  ) {
    return navigate('/teacher', 'Teacher Overview', 'teacher')
  }
  if (
    [
      'live',
      'live class',
      'live classes',
      'live classroom',
      'live lecture',
      'live session',
      'live teaching',
      'start live class',
      'start live lecture',
      'start a live class',
      'start class',
      'go live',
      'present slides',
      'broadcast',
      'presentation',
      'project slides',
      'teacher live',
      'teacher live class',
      'teacher live classroom',
      'teacher classroom',
      'teacher broadcast',
      'start teaching',
      'live broadcasting',
    ].includes(t)
  ) {
    return navigate('/teacher/live', 'Teacher Live Class', 'teacher')
  }
  if (
    [
      'tests',
      'test',
      'quizzes',
      'quiz',
      'class tests',
      'class test',
      'create test',
      'create a test',
      'manage tests',
      'teacher tests',
      'my tests',
      'create quiz',
      'question bank',
      'test builder',
    ].includes(t)
  ) {
    return navigate('/teacher/tests', 'Teacher Tests', 'teacher')
  }
  if (
    ['students', 'student', 'my students', 'student list', 'teacher students', 'manage students', 'all students', 'enroll students', 'invite students'].includes(t)
  ) {
    return navigate('/teacher/students', 'Teacher Students', 'teacher')
  }
  if (
    ['subjects', 'subject', 'my subjects', 'classes', 'my classes', 'teacher subjects', 'subject list', 'manage subjects', 'create subject', 'add subject'].includes(t)
  ) {
    return navigate('/teacher/subjects', 'Teacher Subjects', 'teacher')
  }
  if (
    ['security', 'teacher security', 'password', 'change password', 'account security', 'security settings', 'profile', 'teacher profile', 'account', 'settings', 'teacher settings'].includes(t)
  ) {
    return navigate('/teacher/security', 'Teacher Security', 'teacher')
  }
  return null
}

function resolveStudentTarget(t: string): ResolvedTarget | null {
  if (['home', 'homepage', 'home page', 'main page', 'landing', 'landing page', 'welcome', 'welcome page', 'start', 'landing home', 'echocare', 'echocare ai'].includes(t)) {
    return navigate('/', 'Home', 'public')
  }
  if (['dashboard', 'my dashboard', 'student dashboard', 'overview', 'main dashboard', 'home dashboard', 'student home'].includes(t)) {
    return navigate('/', 'Dashboard', 'student')
  }
  if (
    [
      'live',
      'live class',
      'live classes',
      'live classroom',
      'live lecture',
      'live lectures',
      'live session',
      'online class',
      'online classes',
      'online lecture',
      'join class',
      'join a class',
      'join live class',
      'join lecture',
      'join a lecture',
      'join a live class',
      'join live lecture',
      'join a live lecture',
      'start live lecture',
      'start live class',
      'start a live class',
      'start a live lecture',
      'start class',
      'start lecture',
      'go live',
      'classroom',
      'my classroom',
      'lecture',
      'lectures',
    ].includes(t)
  ) {
    return navigate('/live', 'Live Classroom', 'student')
  }
  if (
    [
      'library',
      'lecture library',
      'my library',
      'saved lectures',
      'saved recordings',
      'recordings',
      'recording',
      'lecture recording',
      'lecture recordings',
      'my recordings',
      'uploaded lectures',
      'audio library',
      'recorded lectures',
      'history',
      'lecture history',
      'lecture archive',
      'archive',
    ].includes(t)
  ) {
    return navigate('/library', 'Lecture Library', 'student')
  }
  if (
    ['upload', 'upload recording', 'upload a recording', 'upload lecture', 'upload a lecture', 'new lecture', 'new recording', 'add lecture', 'add recording', 'upload audio', 'upload file'].includes(t)
  ) {
    return navigate('/library?upload=1', 'Upload Recording', 'student')
  }
  if (['tests', 'test', 'class tests', 'class test', 'quizzes', 'quiz', 'my tests', 'my quizzes', 'practice tests', 'exam', 'exams', 'online test', 'online tests', 'test list', 'available tests'].includes(t)) {
    return navigate('/tests', 'Class Tests', 'student')
  }
  if (['translate', 'translator', 'translation', 'translation page', 'live translation', 'translate page', 'live translate', 'translate live'].includes(t)) {
    return navigate('/translate', 'Translate', 'student')
  }
  if (ASSISTANT_ALIASES.includes(t)) {
    return navigate('/assistant', 'Echo AI Assistant', 'student')
  }
  if (['notes', 'ai notes', 'my notes', 'lecture notes', 'study notes', 'smart notes', 'summary', 'summaries', 'lecture summary', 'lecture summaries', 'note taking', 'ai note'].includes(t)) {
    return navigate('/notes', 'AI Notes', 'student')
  }
  if (['tools', 'study tools', 'study toolkit', 'toolkit', 'study kit', 'study helper', 'tool box', 'toolbox', 'ai tools'].includes(t)) {
    return navigate('/tools', 'Study Tools', 'student')
  }
  if (['mcqs', 'mcq', 'multiple choice', 'multiple choice questions', 'mcq generator', 'quiz generator', 'generate quiz'].includes(t)) {
    return navigate('/tools?tab=mcqs', 'MCQs', 'student')
  }
  if (['flashcards', 'flash cards', 'flash card', 'flashcard', 'flashcard generator'].includes(t)) {
    return navigate('/tools?tab=flashcards', 'Flashcards', 'student')
  }
  if (['summarizer', 'summary tool', 'lecture summarizer', 'text summarizer', 'ai summarizer'].includes(t)) {
    return navigate('/tools?tab=summary', 'Summarizer', 'student')
  }
  if (['vocabulary', 'vocabulary builder', 'vocab', 'vocab builder', 'word list'].includes(t)) {
    return navigate('/tools?tab=vocabulary', 'Vocabulary Builder', 'student')
  }
  if (['revision', 'revision pack', 'revision assistant', 'revision notes', 'revision tools'].includes(t)) {
    return navigate('/tools?tab=revision', 'Revision Assistant', 'student')
  }
  if (['search', 'search page', 'search and bookmarks', 'search bookmarks', 'smart search', 'smart search and bookmarks', 'bookmarks', 'bookmark', 'find lectures'].includes(t)) {
    return navigate('/search', 'Search and Bookmarks', 'student')
  }
  if (['planner', 'study planner', 'plan', 'timetable', 'schedule', 'study schedule', 'my planner', 'my tasks', 'tasks', 'task list', 'to do', 'todo', 'to do list', 'todo list'].includes(t)) {
    return navigate('/planner', 'Study Planner', 'student')
  }
  if (['diary', 'study diary', 'my diary', 'my diary page', 'assignment', 'assignments', 'deadline', 'deadlines', 'reminder', 'reminders', 'study reminders', 'diary entries'].includes(t)) {
    return navigate('/diary', 'Study Diary', 'student')
  }
  if (['journal', 'journal page', 'journal tab', 'journal view', 'daily journal', 'my journal', 'private journal', 'reflections'].includes(t)) {
    return navigate('/tracker?tab=journal', 'Journal', 'student')
  }
  if (['tracker', 'student tracker', 'study tracker', 'progress tracker', 'mood', 'mood tracker', 'mood check in', 'mood checkins', 'mood check ins', 'mood journal', 'wellbeing', 'well being', 'wellness', 'wellness tracker', 'wellbeing tracker'].includes(t)) {
    return navigate('/tracker', 'Student Tracker', 'student')
  }
  if (['languages', 'language', 'language settings', 'language list', 'language page', 'speech languages', 'translation languages'].includes(t)) {
    return navigate('/languages', 'Languages', 'student')
  }
  if (
    [
      'settings',
      'setting',
      'preferences',
      'my profile',
      'profile',
      'profile page',
      'account settings',
      'account',
      'my account',
      'profile settings',
      'appearance',
      'notifications',
      'security',
      'account security',
      'password',
      'change password',
      'update password',
      'learning preferences',
      'study preferences',
      'theme settings',
    ].includes(t)
  ) {
    return navigate('/settings', 'Settings', 'student')
  }
  return null
}

export function resolveTarget(rawTarget: string, ctx: VoiceCommandContext): ResolvedTarget | null {
  const t = cleanTarget(rawTarget)
  if (!t) return null

  if (ADMIN_LOGIN_ALIASES.includes(t)) return navigate('/admin/login', 'Admin Login', 'public')
  if (ADMIN_PANEL_ALIASES.includes(t)) return navigate('/admin', 'Admin Panel', 'admin')
  if (TEACHER_LOGIN_ALIASES.includes(t)) return navigate('/teacher/login', 'Teacher Login', 'public')
  if (TEACHER_PANEL_ALIASES.includes(t)) return navigate('/teacher', 'Teacher Panel', 'teacher')
  if (LOGIN_ALIASES.includes(t)) return navigate('/login', 'Login', 'public')
  if (REGISTER_ALIASES.includes(t)) return navigate('/login?mode=register', 'Create Account', 'public')
  if (FEATURES_ALIASES.includes(t)) return { kind: 'features-menu', label: 'Features' }
  if (ABOUT_ALIASES.includes(t)) return navigate('/about', 'About', 'public')
  if (CONTACT_ALIASES.includes(t)) return navigate('/contact', 'Contact Us', 'public')
  if (PRIVACY_ALIASES.includes(t)) return navigate('/privacy', 'Privacy Policy', 'public')
  if (TERMS_ALIASES.includes(t)) return navigate('/terms', 'Terms and Conditions', 'public')
  if (t === 'student app' || t === 'student panel' || t === 'student dashboard app' || t === 'main app' || t === 'student workspace') {
    return navigate('/', 'Student App', 'student')
  }

  if (ctx.area === 'admin') {
    for (const [tab, aliases] of ADMIN_TABS) {
      if (matchExactAlias(t, aliases)) {
        if (ctx.adminAuthed) return click(tab, tab)
        return navigate('/admin', 'Admin Panel', 'admin')
      }
    }
    for (const [tab, aliases] of ADMIN_TABS) {
      if (matchAlias(t, aliases)) {
        if (ctx.adminAuthed) return click(tab, tab)
        return navigate('/admin', 'Admin Panel', 'admin')
      }
    }
    if (t === 'teacher panel' || t === 'teacher') return navigate('/teacher', 'Teacher Panel', 'teacher')
    return null
  }

  if (ctx.area === 'teacher') {
    const teacher = resolveTeacherTarget(t)
    if (teacher) return teacher
    return null
  }

  return resolveStudentTarget(t)
}

function targetToCommand(target: ResolvedTarget): VoiceCommand {
  if (target.kind === 'navigate') {
    return { kind: 'navigate', path: target.path, label: target.label, auth: target.auth }
  }
  if (target.kind === 'features-menu') return { kind: 'open-features' }
  return { kind: 'click', target: target.target }
}

function resolveTargetWithSection(rawTarget: string, ctx: VoiceCommandContext): VoiceCommand | null {
  const words = cleanTarget(rawTarget).split(' ').filter(Boolean)
  for (let i = words.length - 1; i >= 1; i -= 1) {
    const prefix = words.slice(0, i).join(' ')
    const section = words.slice(i).join(' ')
    if (!prefix || !section) continue
    const resolved = resolveTarget(prefix, ctx)
    if (resolved?.kind === 'navigate') {
      return {
        kind: 'open-section',
        path: resolved.path,
        label: resolved.label,
        auth: resolved.auth,
        section,
      }
    }
  }
  return null
}

const TASK_VERB_RE =
  /^(?:play|pause|resume|download|upload|create|add|new|delete|remove|edit|save|cancel|start|stop|record|send|share|copy|export|import|print|bookmark|unbookmark|enable|disable|toggle|switch|mark|complete|finish|join|leave|view|watch|listen|answer|check|submit|search|show|hide|close|open|expand|collapse|filter|sort|clear|reset|apply|update|refresh|reply|approve|reject|publish|unpublish|duplicate|restore|retry|generate|continue|next|previous|back)\b/i

const CHECK_VERBS_RE = /^(?:check|tick|toggle|uncheck|untick|untoggle)\s+(?:the\s+|a\s+|an\s+)?(.+)$/i
const UNCHECK_RE = /^(?:uncheck|untick|untoggle)\s+(?:the\s+|a\s+|an\s+)?(.+)$/i

function parseClassAction(raw: string, text: string): VoiceCommand | null {
  const startWithTitle = raw.match(
    /^(?:start|begin|launch)\s+(?:a\s+|an\s+|the\s+|my\s+|our\s+|new\s+)*(?:live\s+)?(?:class|lecture|session|classroom|broadcast|stream)\s+(?:called|named|titled|about|on|for)\s+(.+)$/i,
  )
  if (startWithTitle) {
    return { kind: 'class-action', action: 'start', title: stripQuotes(startWithTitle[1]) }
  }
  if (
    /^(?:start|begin|launch)\s+(?:a\s+|an\s+|the\s+|my\s+|our\s+|new\s+)*(?:live\s+)?(?:class|lecture|session|classroom|broadcast|stream|live)(?:\s+(?:class|lecture|session|broadcast))?(?:\s+now)?$/.test(
      text,
    ) ||
    /^(?:start|begin|launch)\s+(?:a\s+|an\s+|the\s+|my\s+|our\s+|new\s+)*teaching$/.test(text) ||
    /^(?:go\s+live|go\s+online|start\s+broadcasting|start\s+broadcast|start\s+live|start\s+teaching|start\s+streaming)$/.test(text)
  ) {
    return { kind: 'class-action', action: 'start' }
  }
  if (
    /^(?:end|stop|finish|close|terminate|leave|exit|quit)\s+(?:a\s+|an\s+|the\s+|my\s+|our\s+|this\s+)*(?:live\s+)?(?:class|lecture|session|classroom|broadcast|stream|live|teaching)(?:\s+(?:class|lecture|session|broadcast))?(?:\s+now)?$/.test(
      text,
    ) ||
    /^(?:go\s+offline|end\s+live|stop\s+live|end\s+broadcast|stop\s+broadcasting|end\s+stream|stop\s+stream|end\s+session|stop\s+session)$/.test(text)
  ) {
    return { kind: 'class-action', action: 'end' }
  }
  if (/^(?:pause|hold)\s+(?:the\s+)?(?:live\s+)?(?:class|lecture|session|translation|transcript)$/.test(text)) {
    return { kind: 'class-action', action: 'pause' }
  }
  if (/^(?:resume|continue|unpause)\s+(?:the\s+)?(?:live\s+)?(?:class|lecture|session|translation|transcript)$/.test(text)) {
    return { kind: 'class-action', action: 'resume' }
  }
  if (/^(?:join|attend|connect\s+to|enter)\s+(?:a\s+|an\s+|the\s+|my\s+|this\s+)?(?:live\s+)?(?:class|lecture|session|classroom)(?:\s+now)?$/.test(text)) {
    return { kind: 'class-action', action: 'join' }
  }
  return null
}

export function parseVoiceCommand(raw: string, ctx: VoiceCommandContext): VoiceCommand {
  const input = stripPoliteness(cleanRaw(raw))
  if (!input) return { kind: 'none' }
  const text = normalizePhrase(input)

  if (
    /^(?:stop listening|stop voice(?: assistant)?|stop (?:the )?(?:voice )?assistant|stop yourself|(?:turn|switch|shut|power) yourself (?:off|down)|turn (?:yourself|your self|you|it|this) off|(?:turn|switch|shut|power) (?:the )?(?:voice(?: assistant)?|assistant) off|shut (?:yourself )?off|(?:turn|switch|shut|power) off(?: (?:the )?(?:voice(?: assistant)?|assistant))?|disable(?: (?:the )?(?:voice(?: assistant)?|assistant)| yourself)?|deactivate(?: yourself| (?:the )?(?:voice )?assistant)?|voice off|mute(?: (?:the )?(?:voice(?: assistant)?|assistant|yourself))?|go to sleep|sleep|shutdown|power down)$/.test(
      text,
    )
  ) {
    return { kind: 'disable' }
  }
  if (/^(?:start listening|wake up|voice on|turn on (?:the )?voice(?: assistant)?|listen|listen to me)$/.test(text)) {
    return { kind: 'enable' }
  }
  if (/^(?:be quiet|stop talking|shut up|quiet|silence|stop speaking)$/.test(text)) {
    return { kind: 'hush' }
  }
  if (/^(?:repeat|repeat that|say that again|say it again|repeat last)$/.test(text)) {
    return { kind: 'repeat' }
  }
  if (
    /^(?:help|what can you do|what can i say|show (?:me )?(?:the )?(?:voice )?commands|commands|voice commands|how (?:do|can) i use (?:you|this)(?: assistant)?|how does (?:this|the assistant) work)$/.test(text)
  ) {
    return { kind: 'help' }
  }
  if (/^(?:go back|back|previous page|go to (?:the )?previous page|last page)$/.test(text)) return { kind: 'back' }
  if (/^(?:go forward|forward|go to (?:the )?next page)$/.test(text)) return { kind: 'forward' }
  if (/^(?:refresh|refresh the page|reload|reload the page|refresh page|reload page)$/.test(text)) return { kind: 'refresh' }
  if (/^(?:scroll|go|jump)(?: to)?(?: the)? top(?: of (?:the )?page)?$/.test(text)) return { kind: 'scroll', direction: 'top' }
  if (/^(?:scroll|go|jump)(?: to)?(?: the)? bottom(?: of (?:the )?page)?$/.test(text)) return { kind: 'scroll', direction: 'bottom' }
  const scrollMatch = text.match(/^(?:scroll|page)\s+(down|up)(?:\s+(?:a\s+)?(?:bit|little|a\s+little))?$/)
  if (scrollMatch) return { kind: 'scroll', direction: scrollMatch[1] === 'down' ? 'down' : 'up' }
  const scrollToExplicit = input.match(/^(?:scroll|jump|move)\s+(?:down\s+|up\s+)?to\s+(?:the\s+)?(.+?)(?:\s+section)?$/i)
  if (scrollToExplicit) return { kind: 'scroll-to', target: scrollToExplicit[1].trim() }
  const showSection = input.match(/^(?:show|display|highlight)\s+(?:me\s+)?(?:the\s+)?(.+?)\s+section$/i)
  if (showSection) return { kind: 'scroll-to', target: showSection[1].trim() }
  if (/^(?:close|cancel|dismiss)(?: (?:this|the))?(?: (?:popup|pop up|modal|dialog|window|menu|drawer|panel))?$/.test(text)) {
    return { kind: 'escape' }
  }
  if (/^(?:full ?screen|go full ?screen|toggle full ?screen|exit full ?screen)$/.test(text)) return { kind: 'fullscreen' }
  if (/^(?:open|close|toggle|show|hide)\s+(?:the\s+)?(?:menu|navigation|sidebar|side bar|side panel)$/.test(text)) {
    return { kind: 'toggle-menu' }
  }
  if (/^(?:what time is it(?: now)?|whats the time|what is the time|whats time|tell me the time|current time|time now|time)$/.test(text)) return { kind: 'time' }
  if (
    /^(?:whats the date|what is the date|whats todays date|what is todays date|what is the date today|whats the date today|what todays date|what day is it(?: today)?|what day is today|todays date|date today|date)$/.test(
      text,
    )
  ) {
    return { kind: 'date' }
  }
  if (
    /^(?:read(?: (?:out|aloud))?(?: (?:this|the))? (?:page|screen)|whats on (?:this|the) page|what is on (?:this|the) page|where am i|what page is this|what page am i on|read it(?: to me)?)$/.test(text)
  ) {
    return { kind: 'read-page' }
  }
  if (/^(?:log ?out|sign ?out|log me out|sign me out|logout|signout)$/.test(text)) return { kind: 'logout' }

  // Theme commands
  if (/^(?:toggle|switch|change|flip)(?: the)? theme$/.test(text) || /^(?:switch|change|toggle)(?: to)?(?: the)? other theme$/.test(text)) {
    return { kind: 'theme-toggle' }
  }
  if (/^(?:turn off|disable|stop) (?:dark|night)(?: mode| theme)?$/.test(text)) return { kind: 'theme-mode', mode: 'light' }
  if (/^(?:turn off|disable|stop) (?:light|day)(?: mode| theme)?$/.test(text)) return { kind: 'theme-mode', mode: 'dark' }
  if (/^(?:turn on|enable|activate) (?:dark|night)(?: mode| theme)?$/.test(text)) return { kind: 'theme-mode', mode: 'dark' }
  if (/^(?:turn on|enable|activate) (?:light|day)(?: mode| theme)?$/.test(text)) return { kind: 'theme-mode', mode: 'light' }
  if (/^(?:switch|change|go) to (dark|night)$/.test(text)) return { kind: 'theme-mode', mode: 'dark' }
  if (/^(?:switch|change|go) to (light|day)$/.test(text)) return { kind: 'theme-mode', mode: 'light' }
  const standaloneMode = text.match(/^(dark|night|light|day)(?: mode| theme)?$/)
  if (standaloneMode) {
    return { kind: 'theme-mode', mode: standaloneMode[1] === 'dark' || standaloneMode[1] === 'night' ? 'dark' : 'light' }
  }
  const themeArg =
    input.match(/^(?:switch|change|set|use|apply|go)\s+(?:the\s+)?theme(?:\s+to)?\s+(.+)$/i)?.[1] ??
    input.match(/^(?:switch|change|set|use|apply|go)(?:\s+to)?\s+(?:the\s+)?(.+?)\s+(?:theme|mode)$/i)?.[1]
  if (themeArg) {
    const arg = normalizePhrase(themeArg)
    if (!arg) return { kind: 'theme-toggle' }
    if (arg === 'dark' || arg === 'night' || arg === 'dark mode' || arg === 'night mode') return { kind: 'theme-mode', mode: 'dark' }
    if (arg === 'light' || arg === 'day' || arg === 'light mode' || arg === 'day mode') return { kind: 'theme-mode', mode: 'light' }
    if (arg === 'other' || arg === 'next') return { kind: 'theme-toggle' }
    return { kind: 'theme-name', name: arg }
  }

  // Live class start / end / pause / resume / join
  const classAction = parseClassAction(input, text)
  if (classAction) return classAction

  // Pressing enter
  if (/^(?:press |hit |tap )?enter$|^(?:submit|send it|confirm)$/.test(text)) return { kind: 'enter' }

  // Checkboxes / radios
  if (UNCHECK_RE.test(input)) {
    const label = input.match(UNCHECK_RE)?.[1]?.trim() ?? ''
    if (label) return { kind: 'toggle-check', label, checked: false }
  }
  if (CHECK_VERBS_RE.test(input) && text !== 'check') {
    const label = input.match(CHECK_VERBS_RE)?.[1]?.trim() ?? ''
    if (label) return { kind: 'toggle-check', label }
  }

  // Clearing a specific input
  const clearMatch = input.match(/^(?:clear|empty|erase|reset)(?:\s+(?:the\s+|a\s+|an\s+|my\s+)?(.+))?$/i)
  if (clearMatch) {
    const rawField = clearMatch[1]?.trim() ?? ''
    const fieldNorm = normalizePhrase(rawField)
    if (
      !rawField ||
      /^(?:input|text|textbox|text box|textbox|search box|search bar|search|field|box|form|all|everything)$/.test(fieldNorm)
    ) {
      return { kind: 'clear-input' }
    }
    return { kind: 'clear-input', field: rawField }
  }

  // Fill a labeled field: "fill <field> with <text>", "set <field> to <text>"
  const fillFieldFirst = input.match(
    /^(?:fill(?:\s+(?:in|out))?|set|write|put|change|update)\s+(?:the\s+|a\s+|an\s+|my\s+)?([a-z0-9 _-]+?)\s+(?:to|with|as|:)\s+(.+)$/i,
  )
  if (fillFieldFirst) {
    const field = cleanFieldName(fillFieldFirst[1])
    const value = stripQuotes(fillFieldFirst[2])
    if (field && value) return { kind: 'fill', field, text: value }
  }

  const typeColon = input.match(/^(?:type|enter|write|input)\s+(?:in\s+)?([a-z0-9 _-]+?)\s*:\s*(.+)$/i)
  if (typeColon) {
    const field = cleanFieldName(typeColon[1])
    const value = stripQuotes(typeColon[2])
    if (field && value) return { kind: 'fill', field, text: value }
  }

  // Type text into a labeled field: "type <text> in <field>"
  const fillTextFirst = input.match(
    /^(?:type|write|enter|input|put|fill(?:\s+in)?)\s+(?:the\s+)?(.+)\s+(?:in|into|inside)\s+(?:the\s+)?([a-z0-9 _-]+?)(?:\s+(?:field|box|input|textarea))?$/i,
  )
  if (fillTextFirst) {
    const value = stripQuotes(fillTextFirst[1])
    const field = cleanFieldName(fillTextFirst[2])
    if (value && field) return { kind: 'fill', text: value, field }
  }

  const typePlain = input.match(/^(?:type|write|input)\s+(.+)$/i)
  if (typePlain) {
    const value = stripQuotes(typePlain[1])
    if (value) return { kind: 'fill', text: value }
  }

  // Dropdown / option selection
  const selectWithField = input.match(
    /^(?:select|choose|pick)\s+(?:the\s+)?(.+?)\s+(?:from|in|on|for)\s+(?:the\s+)?([a-z0-9 _-]+?)(?:\s+(?:dropdown|menu|select|field|list))?$/i,
  )
  if (selectWithField) {
    const option = stripQuotes(selectWithField[1])
    const field = cleanFieldName(selectWithField[2])
    if (option && field) return { kind: 'select-option', option, field }
  }
  const selectPlain = input.match(/^(?:select|choose|pick)\s+(?:the\s+)?(.+)$/i)
  if (selectPlain) {
    const option = stripQuotes(selectPlain[1])
    if (option) return { kind: 'select-option', option }
  }

  // Search and AI questions
  const searchMatch = input.match(/^(?:search(?:\s+(?:for|about))?|look\s+up|look\s+for|google)\s+(.+)$/i)
  if (searchMatch) return { kind: 'search', query: stripQuotes(searchMatch[1]) }
  const askMatch = input.match(/^(?:ask|tell)\s+(?:echo(?:\s+ai)?|the assistant|assistant|ai)\s+(.+)$/i)
  if (askMatch) return { kind: 'ask', query: askMatch[1].trim() }
  if (
    /^(?:what|whats|why|how|who|whom|whose|when|where|which|explain|define|summarize|summarise|describe|tell me(?: (?:a|an|something|more|about|the|what|why|how|who|when|where|which))?|help me understand|can you explain|teach me|give me (?:a|an|some|the|more|information|info|details|examples?)|do you know|(?:the )?(?:meaning|definition|difference between|facts about))\b|^(?:is|are|was|were|do|does|did|can|could|should|would|will|am)\b/.test(
      text,
    )
  ) {
    return { kind: 'ask', query: input }
  }

  // Clicking and pagination
  if (/^(?:next|next slide|next page|next question|next item|forward one)$/.test(text)) return { kind: 'click', target: 'next' }
  if (/^(?:previous|prev|previous slide|previous page|previous question|back one|last slide)$/.test(text)) {
    return { kind: 'click', target: 'previous' }
  }
  const clickMatch = input.match(/^(?:click|tap|press|select|choose|hit|touch|answer|expand|collapse|close|dismiss)\s+(?:on\s+)?(.+)$/i)
  if (clickMatch) return { kind: 'click', target: clickMatch[1].trim() }

  // Navigation / opening
  const navMatch = input.match(
    /^(?:open(?:\s+up)?|go\s+to|goto|go|show(?:\s+me)?|take\s+me\s+to|bring\s+me\s+to|navigate(?:\s+to)?|launch|visit|bring\s+up|switch(?:\s+to)?|jump(?:\s+to)?|start|join|enter)\s+(.+)$/i,
  )
  if (navMatch) {
    const navArg = navMatch[1].trim()
    const resolved = resolveTarget(navArg, ctx)
    if (resolved) {
      if (
        /^start\s+/i.test(input) &&
        resolved.kind === 'navigate' &&
        ctx.pathname === resolved.path.split('?')[0]
      ) {
        return { kind: 'click', target: input }
      }
      return targetToCommand(resolved)
    }
    const withSection = resolveTargetWithSection(navArg, ctx)
    if (withSection) return withSection
    if (/^enter\s+/i.test(input)) return { kind: 'fill', text: stripQuotes(navArg) }
    return { kind: 'open-fallback', target: navArg }
  }

  // Bare page names or sections such as "hey echo, library"
  const bare = resolveTarget(input, ctx)
  if (bare) return targetToCommand(bare)
  const bareSection = resolveTargetWithSection(input, ctx)
  if (bareSection) return bareSection

  if (TASK_VERB_RE.test(input)) return { kind: 'click', target: input }

  return { kind: 'unknown' }
}

export function splitCompoundCommand(raw: string): string[] {
  return raw
    .split(
      /\s+(?:and then|then|after that)\s+|\s+and\s+(?=(?:open|go|show|click|tap|press|scroll|switch|change|search|ask|play|turn|start|begin|end|stop|finish|join|leave|close|enable|disable|log|sign|type|write|enter|fill|set|select|choose|check|uncheck|read|refresh|reload|mute|answer|submit|save|mark|clear)\b)/i,
    )
    .map((part) => part.trim())
    .filter(Boolean)
}

export function isEditableElement(element: Element | null): element is HTMLElement {
  if (!element || !(element instanceof HTMLElement)) return false
  if (element instanceof HTMLInputElement) {
    const type = (element.type || 'text').toLowerCase()
    return !['password', 'hidden', 'checkbox', 'radio', 'file', 'submit', 'button', 'reset', 'image', 'range', 'color'].includes(type)
  }
  if (element instanceof HTMLTextAreaElement) return true
  return element.isContentEditable
}
