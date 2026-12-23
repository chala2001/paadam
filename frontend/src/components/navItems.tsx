import type { ReactNode } from 'react'
import { text } from '../text'
import { FocusIcon, ProgressIcon, SubjectsIcon, TimetableIcon, TodayIcon } from './icons'

export const navItems: { to: string; label: string; icon: ReactNode }[] = [
  { to: '/', label: text.nav.today, icon: <TodayIcon /> },
  { to: '/timetable', label: text.nav.timetable, icon: <TimetableIcon /> },
  { to: '/focus', label: text.nav.focus, icon: <FocusIcon /> },
  { to: '/subjects', label: text.nav.subjects, icon: <SubjectsIcon /> },
  { to: '/progress', label: text.nav.progress, icon: <ProgressIcon /> },
]

export const linkFocus =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue'
