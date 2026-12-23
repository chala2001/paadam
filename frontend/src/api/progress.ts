import { useQuery } from '@tanstack/react-query'
import { apiGet } from './client'

export type Mark = {
  id: number
  subject_id: number
  exam_name: string
  taken_on: string
  mark: number
}

export type SubjectMarks = {
  id: number
  name: string
  target_grade: string
  target_mark: number
  marks: Mark[]
}

export type Hours = {
  total_minutes: number
  goal_minutes: number
  subjects: { id: number; name: string; minutes: number }[]
}

export type PhoneWeek = { this_week: number; last_week: number }

export type StudyMore = {
  subject_id: number
  name: string
  latest_mark: number
  week_minutes: number
}

export type Progress = {
  subjects: SubjectMarks[]
  hours: Hours
  phone: PhoneWeek
  study_more: StudyMore | null
}

export function useProgress() {
  return useQuery({
    queryKey: ['progress'],
    queryFn: () => apiGet<Progress>('/api/progress'),
    retry: false,
  })
}
