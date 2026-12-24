export type VoiceArea = 'student' | 'teacher' | 'admin'

export interface VoiceCommandContext {
  area: VoiceArea
  studentAuthed: boolean
  teacherAuthed: boolean
  adminAuthed: boolean
}

export type NavigationAuth = 'public' | 'student' | 'teacher' | 'admin'

export type ResolvedTarget =
  | { kind: 'navigate'; path: string; label: string; auth: NavigationAuth }
  | { kind: 'click'; target: string; label: string }

export type VoiceCommand =
  | { kind: 'none' }
  | { kind: 'unknown' }
  | { kind: 'navigate'; path: string; label: string; auth: NavigationAuth }
  | { kind: 'click'; target: string }
  | { kind: 'open-fallback'; target: string }
  | { kind: 'type'; text: string }
  | { kind: 'clear-input' }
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
const STANDALONE_ECHO_RE = /^\s*(?:echo|eco|ecko|ekko)(?:\s+care)?(?:\s*ai)?\b/i
const COMMAND_STARTER_RE =
  /^(?:please|kindly|can you|could you|would you|will you|help me|open|go|show|take|start|click|tap|press|scroll|switch|change|search|ask|play|pause|help|stop|turn|read|what|where|who|when|why|how|log|sign|launch|navigate|visit|refresh|reload|close|join|enter|type|write|fill|clear|toggle|mute|repeat|next|previous|back|forward|enable|disable|delete|create|add|upload|download|record|send|view|watch|answer|check|submit|mark|finish|complete|full ?screen)\b/i

export function splitWakeWord(raw: string): { hasWake: boolean; remainder: string } {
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
  return raw
    .toLowerCase()
    .replace(/[’']/g, '')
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
  return aliases.some(
    (alias) => target.startsWith(`${alias} `) || target.endsWith(` ${alias}`),
  )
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
const CONTACT_ALIASES = ['contact', 'contact us', 'contact page', 'contact support', 'support page']
const PRIVACY_ALIASES = ['privacy', 'privacy policy', 'privacy page']
const TERMS_ALIASES = ['terms', 'terms and conditions', 'terms conditions', 'terms of service', 'terms page']
const LOGIN_ALIASES = ['login', 'log in', 'sign in', 'signin', 'login page', 'student login', 'student sign in']
const REGISTER_ALIASES = ['register', 'sign up', 'signup', 'create account', 'create an account', 'get started', 'new account', 'registration']
const TEACHER_PANEL_ALIASES = ['teacher', 'teacher panel', 'teacher dashboard', 'teacher workspace', 'teacher area', 'teacher portal', 'teaching panel', 'teacher workspace home']
const TEACHER_LOGIN_ALIASES = ['teacher login', 'teacher sign in', 'teacher signin', 'teacher log in']
const ADMIN_PANEL_ALIASES = ['admin', 'admin panel', 'admin console', 'admin dashboard', 'administrator', 'admin area', 'admin section']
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
]

function resolveTeacherTarget(t: string): ResolvedTarget | null {
  if (t === 'home' || t === 'homepage' || t === 'home page' || t === 'overview' || t === 'dashboard' || t === 'teacher overview' || t === 'start') {
    return navigate('/teacher', 'Teacher Overview', 'teacher')
  }
  if (
    ['live', 'live class', 'live classes', 'live classroom', 'live lecture', 'live teaching', 'start live class', 'start live lecture', 'start a live class', 'start class', 'go live', 'present slides', 'broadcast', 'presentation', 'project slides', 'teacher live', 'teacher live class', 'start teaching'].includes(t)
  ) {
    return navigate('/teacher/live', 'Teacher Live Class', 'teacher')
  }
  if (['tests', 'test', 'quizzes', 'quiz', 'class tests', 'class test', 'create test', 'create a test', 'manage tests', 'create quiz', 'question bank'].includes(t)) {
    return navigate('/teacher/tests', 'Tests', 'teacher')
  }
  if (['students', 'student', 'my students', 'student list', 'teacher students', 'manage students'].includes(t)) {
    return navigate('/teacher/students', 'Students', 'teacher')
  }
  if (['subjects', 'subject', 'my subjects', 'classes', 'my classes', 'teacher subjects', 'subject list'].includes(t)) {
    return navigate('/teacher/subjects', 'Subjects', 'teacher')
  }
  if (['security', 'teacher security', 'password', 'change password', 'account security', 'security settings'].includes(t)) {
    return navigate('/teacher/security', 'Security', 'teacher')
  }
  return null
}

function resolveStudentTarget(t: string): ResolvedTarget | null {
  if (['home', 'homepage', 'home page', 'main page', 'landing', 'landing page', 'welcome', 'welcome page', 'start'].includes(t)) {
    return navigate('/', 'Home', 'public')
  }
  if (['dashboard', 'my dashboard', 'student dashboard', 'overview', 'main dashboard', 'home dashboard'].includes(t)) {
    return navigate('/', 'Dashboard', 'student')
  }
  if (
    ['live', 'live class', 'live classes', 'live classroom', 'online class', 'online classes', 'live lecture', 'live lectures', 'join class', 'join a class', 'join live class', 'join lecture', 'join a lecture', 'join a live class', 'join live lecture', 'join a live lecture', 'start live lecture', 'start live class', 'start a live class', 'start a live lecture', 'start class', 'go live', 'classroom'].includes(t)
  ) {
    return navigate('/live', 'Live Classroom', 'student')
  }
  if (
    ['library', 'lecture library', 'my library', 'lectures', 'my lectures', 'saved lectures', 'saved recordings', 'recordings', 'recording', 'lecture recording', 'lecture recordings', 'my recordings', 'uploaded lectures', 'audio library', 'recorded lectures', 'history', 'lecture history'].includes(t)
  ) {
    return navigate('/library', 'Lecture Library', 'student')
  }
  if (['upload', 'upload recording', 'upload a recording', 'upload lecture', 'upload a lecture', 'new lecture', 'new recording', 'add lecture', 'upload audio', 'upload file'].includes(t)) {
    return navigate('/library?upload=1', 'Upload Recording', 'student')
  }
  if (['tests', 'test', 'class tests', 'class test', 'quizzes', 'quiz', 'my tests', 'my quizzes', 'practice tests', 'exam', 'exams', 'online test', 'online tests'].includes(t)) {
    return navigate('/tests', 'Class Tests', 'student')
  }
  if (['translate', 'translator', 'translation', 'translation page', 'live translation', 'translate page'].includes(t)) {
    return navigate('/translate', 'Translate', 'student')
  }
  if (ASSISTANT_ALIASES.includes(t)) {
    return navigate('/assistant', 'Echo AI Assistant', 'student')
  }
  if (['notes', 'ai notes', 'my notes', 'lecture notes', 'study notes', 'smart notes', 'summary', 'summaries', 'lecture summary', 'lecture summaries'].includes(t)) {
    return navigate('/notes', 'AI Notes', 'student')
  }
  if (['tools', 'study tools', 'study toolkit', 'toolkit', 'study kit', 'flashcards', 'mcqs', 'study helper', 'tool box', 'toolbox'].includes(t)) {
    return navigate('/tools', 'Study Tools', 'student')
  }
  if (['search', 'search page', 'bookmarks', 'smart search', 'search and bookmarks', 'search bookmarks', 'smart search and bookmarks'].includes(t)) {
    return navigate('/search', 'Search and Bookmarks', 'student')
  }
  if (['planner', 'study planner', 'plan', 'timetable', 'schedule', 'study schedule', 'my planner'].includes(t)) {
    return navigate('/planner', 'Study Planner', 'student')
  }
  if (['diary', 'study diary', 'my diary', 'assignments', 'deadlines', 'reminders', 'my diary page'].includes(t)) {
    return navigate('/diary', 'Study Diary', 'student')
  }
  if (['tracker', 'student tracker', 'study tracker', 'progress tracker', 'mood', 'mood tracker', 'journal', 'my journal', 'wellbeing', 'well being', 'wellness', 'wellness tracker', 'mood check in'].includes(t)) {
    return navigate('/tracker', 'Student Tracker', 'student')
  }
  if (['languages', 'language', 'language settings', 'language list', 'language page'].includes(t)) {
    return navigate('/languages', 'Languages', 'student')
  }
  if (['settings', 'setting', 'preferences', 'my profile', 'profile', 'account settings', 'account', 'my account', 'profile settings'].includes(t)) {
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
  if (ABOUT_ALIASES.includes(t)) return navigate('/about', 'About', 'public')
  if (CONTACT_ALIASES.includes(t)) return navigate('/contact', 'Contact Us', 'public')
  if (PRIVACY_ALIASES.includes(t)) return navigate('/privacy', 'Privacy Policy', 'public')
  if (TERMS_ALIASES.includes(t)) return navigate('/terms', 'Terms and Conditions', 'public')
  if (t === 'student app' || t === 'student panel' || t === 'student dashboard app' || t === 'main app') {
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
  return { kind: 'click', target: target.target }
}

const TASK_VERB_RE =
  /^(?:play|pause|resume|download|upload|create|add|new|delete|remove|edit|save|cancel|start|stop|record|send|share|copy|export|import|print|bookmark|unbookmark|enable|disable|toggle|switch|mark|complete|finish|join|leave|view|watch|listen|answer|check|submit|search)\b/i

export function parseVoiceCommand(raw: string, ctx: VoiceCommandContext): VoiceCommand {
  const input = stripPoliteness(cleanRaw(raw))
  if (!input) return { kind: 'none' }
  const text = normalizePhrase(input)

  if (
    /^(?:stop listening|stop voice|stop the voice assistant|turn off (?:the )?voice(?: assistant)?|voice off|mute|mute the voice|mute voice|mute assistant|mute yourself|go to sleep|sleep|stop assistant)$/.test(text)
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

  // Typing and form input
  if (/^(?:press |hit |tap )?enter$|^(?:submit|send it|confirm)$/.test(text)) return { kind: 'enter' }
  if (
    /^(?:clear|empty|erase|reset)(?: the)?(?: (?:input|text|textbox|text box|search box|search bar|search|field|box))?$/.test(text)
  ) {
    return { kind: 'clear-input' }
  }
  const typeMatch = input.match(/^(?:type|write|fill(?:\s+(?:in|out))?|enter)\s+(?:in\s+|into\s+)?(.+)$/i)
  if (typeMatch) return { kind: 'type', text: typeMatch[1].trim() }

  // Search and AI questions
  const searchMatch = input.match(/^(?:search(?:\s+(?:for|about))?|look\s+up|look\s+for|google)\s+(.+)$/i)
  if (searchMatch) return { kind: 'search', query: searchMatch[1].trim() }
  const askMatch = input.match(/^(?:ask|tell)\s+(?:echo(?:\s+ai)?|the assistant|assistant|ai)\s+(.+)$/i)
  if (askMatch) return { kind: 'ask', query: askMatch[1].trim() }
  if (
    /^(?:what|whats|why|how|who|when|where|which|explain|define|summarize|describe|tell me about|help me understand|can you explain|teach me)\b/.test(
      text,
    )
  ) {
    return { kind: 'ask', query: input }
  }

  // Clicking and pagination
  if (/^(?:next|next slide|next page|next question|next item)$/.test(text)) return { kind: 'click', target: 'next' }
  if (/^(?:previous|prev|previous slide|previous page|previous question|back one|last slide)$/.test(text)) {
    return { kind: 'click', target: 'previous' }
  }
  const clickMatch = input.match(/^(?:click|tap|press|select|choose|hit|touch)\s+(?:on\s+)?(.+)$/i)
  if (clickMatch) return { kind: 'click', target: clickMatch[1].trim() }

  // Navigation / opening
  const navMatch = input.match(
    /^(?:open(?:\s+up)?|go\s+to|goto|go|show(?:\s+me)?|take\s+me\s+to|bring\s+me\s+to|navigate(?:\s+to)?|launch|visit|bring\s+up|switch(?:\s+to)?|jump(?:\s+to)?|start|join|enter)\s+(.+)$/i,
  )
  if (navMatch) {
    const resolved = resolveTarget(navMatch[1], ctx)
    if (resolved) return targetToCommand(resolved)
    return { kind: 'open-fallback', target: navMatch[1].trim() }
  }

  // Bare page names such as "hey echo, library"
  const bare = resolveTarget(input, ctx)
  if (bare) return targetToCommand(bare)

  if (TASK_VERB_RE.test(input)) return { kind: 'click', target: input }

  return { kind: 'unknown' }
}

export function splitCompoundCommand(raw: string): string[] {
  return raw
    .split(
      /\s+(?:and then|then|after that)\s+|\s+and\s+(?=(?:open|go|show|click|tap|press|scroll|switch|change|search|ask|play|turn|start|join|close|enable|disable|log|sign|type|read|refresh|reload|stop|mute)\b)/i,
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
