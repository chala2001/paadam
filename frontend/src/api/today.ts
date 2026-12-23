import { useQuery } from '@tanstack/react-query'
import { apiGet } from './client'
import type { SlotKind } from './timetable'

export type TodaySlot = {
  id: number
  subject_id: number | null
  subject_name: string | null
  kind: SlotKind
  title: string
  note: string
  start_time: string
  end_time: string
  done: boolean
}

export type Now = {
  state: 'running' | 'next' | 'tomorrow' | 'rest' | 'empty'
  slot: TodaySlot | null
  next_study: TodaySlot | null
}

export type DoItem = {
  type: 'slot' | 'unit' | 'task'
  id: number
  title: string
  subtitle_kind: 'slot_now' | 'slot_at' | 'revise' | 'task'
  minutes: number | null
  done: boolean
  subject_id: number | null
  start_time: string | null
  end_time: string | null
  due_on: string | null
  note: string
}

export type Today = {
  name: string
  date: string
  weekday: number
  grade: number
  days_left: number | null
  my_words: string
  now: Now
  do_next: DoItem[]
  study_minutes: number
  study_goal: number
  phone_minutes: number
  phone_limit: number
  slots: TodaySlot[]
}

export function useToday() {
  return useQuery({
    queryKey: ['today'],
    queryFn: () => apiGet<Today>('/api/today'),
    retry: false,
  })
}
