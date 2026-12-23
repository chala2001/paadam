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

export type NewUnit = { name: string }
export type UnitChanges = Partial<{ name: string; status: UnitStatus }>
export type NewNote = { kind: Note['kind']; title: string; body: string }

export const nextStatus: Record<UnitStatus, UnitStatus> = {
  todo: 'learning',
  learning: 'revise',
  revise: 'done',
  done: 'todo',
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

function useRefreshSubject(subjectId: number) {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: ['subject', subjectId] })
    queryClient.invalidateQueries({ queryKey: ['subjects'] })
  }
}

export function useCreateUnit(subjectId: number) {
  const refresh = useRefreshSubject(subjectId)
  return useMutation({
    mutationFn: (body: NewUnit) => apiSend<Unit>('POST', `/api/subjects/${subjectId}/units`, body),
    onSuccess: refresh,
  })
}

export function useUpdateUnit(subjectId: number) {
  const queryClient = useQueryClient()
  const refresh = useRefreshSubject(subjectId)
  const key = ['subject', subjectId]
  return useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: UnitChanges }) =>
      apiSend<Unit>('PATCH', `/api/units/${id}`, changes),
    onMutate: async ({ id, changes }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<SubjectDetail>(key)
      if (previous) {
        queryClient.setQueryData<SubjectDetail>(key, {
          ...previous,
          units: previous.units.map((unit) => (unit.id === id ? { ...unit, ...changes } : unit)),
        })
      }
      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous)
    },
    onSettled: refresh,
  })
}

export function useDeleteUnit(subjectId: number) {
  const refresh = useRefreshSubject(subjectId)
  return useMutation({
    mutationFn: (id: number) => apiSend<void>('DELETE', `/api/units/${id}`),
    onSuccess: refresh,
  })
}

export function useCreateNote(subjectId: number) {
  const refresh = useRefreshSubject(subjectId)
  return useMutation({
    mutationFn: (body: NewNote) => apiSend<Note>('POST', `/api/subjects/${subjectId}/notes`, body),
    onSuccess: refresh,
  })
}

export function useUpdateNote(subjectId: number) {
  const refresh = useRefreshSubject(subjectId)
  return useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: Partial<NewNote> }) =>
      apiSend<Note>('PATCH', `/api/notes/${id}`, changes),
    onSuccess: refresh,
  })
}

export function useDeleteNote(subjectId: number) {
  const refresh = useRefreshSubject(subjectId)
  return useMutation({
    mutationFn: (id: number) => apiSend<void>('DELETE', `/api/notes/${id}`),
    onSuccess: refresh,
  })
}
