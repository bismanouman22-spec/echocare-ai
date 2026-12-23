import type { PictoName } from './PictoIcon'

export interface NavEntry {
  to: string
  label: string
  picto: PictoName
  end?: boolean
}

export interface NavSection {
  title: string
  items: NavEntry[]
}

export const STUDENT_SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [{ to: '/', label: 'Dashboard', picto: 'dashboard', end: true }],
  },
  {
    title: 'Classroom',
    items: [
      { to: '/live', label: 'Live Classroom', picto: 'live' },
      { to: '/library', label: 'Lecture Library', picto: 'library' },
      { to: '/tests', label: 'Class Tests', picto: 'tests' },
      { to: '/translate', label: 'Translate', picto: 'translate' },
    ],
  },
  {
    title: 'Study & AI',
    items: [
      { to: '/assistant', label: 'Echo AI Assistant', picto: 'assistant' },
      { to: '/notes', label: 'AI Notes', picto: 'notes' },
      { to: '/tools', label: 'Study Tools', picto: 'tools' },
      { to: '/search', label: 'Search & Bookmarks', picto: 'search' },
    ],
  },
  {
    title: 'Planning & Progress',
    items: [
      { to: '/planner', label: 'Study Planner', picto: 'planner' },
      { to: '/diary', label: 'Study Diary', picto: 'diary' },
      { to: '/tracker', label: 'Student Tracker', picto: 'tracker' },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/languages', label: 'Languages', picto: 'languages' },
      { to: '/settings', label: 'Settings', picto: 'settings' },
      { to: '/about', label: 'About', picto: 'about' },
      { to: '/contact', label: 'Contact Us', picto: 'contact' },
      { to: '/privacy', label: 'Privacy Policy', picto: 'privacy' },
      { to: '/terms', label: 'Terms & Conditions', picto: 'terms' },
    ],
  },
]

export const STUDENT_NAV_ITEMS = STUDENT_SECTIONS.flatMap((section) => section.items)
