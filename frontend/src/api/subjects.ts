import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiSend } from './client'

export type SubjectSummary = {
  id: number
  name: string
  tips_key: string
  target_grade: string
  target_mark: number
  position: number
  units_total: number
  units_done: number
}

export type UnitStatus = 'todo' | 'learning' | 'revise' | 'done'

export type Unit = {
  id: number
  subject_id: number
  name: string
  status: UnitStatus
  revise_step: number
  next_revise_on: string | null
  position: number
}

export type Note = {
  id: number
  subject_id: number
  kind: 'note' | 'mistake' | 'plan'
  title: string
  body: string
  updated_at: string
}

export type SubjectDetail = {
  subject: SubjectSummary
  units: Unit[]
  notes: Note[]
  tips: string[]
  last_mark: number | null
  week_minutes: number
}

export type NewSubject = { name: string; target_grade: string; target_mark: number }
export type SubjectChanges = Partial<NewSubject & { tips_key: string; position: number }>

export function useSubjects() {
  return useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiGet<SubjectSummary[]>('/api/subjects'),
    retry: false,
  })
}

export function useSubject(id: number) {
  return useQuery({
    queryKey: ['subject', id],
    queryFn: () => apiGet<SubjectDetail>(`/api/subjects/${id}`),
    retry: false,
  })
}

export function useCreateSubject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: NewSubject) => apiSend<SubjectSummary>('POST', '/api/subjects', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['subjects'] }),
  })
}

export function useUpdateSubject(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: SubjectChanges) => apiSend<SubjectSummary>('PATCH', `/api/subjects/${id}`, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] })
      queryClient.invalidateQueries({ queryKey: ['subject', id] })
    },
  })
}

export function useDeleteSubject(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiSend<void>('DELETE', `/api/subjects/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] })
      queryClient.removeQueries({ queryKey: ['subject', id] })
    },
  })
}
