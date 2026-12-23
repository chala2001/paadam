import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiSend } from './client'

export type SlotKind = 'self_study' | 'tuition' | 'past_paper' | 'break'

export type Slot = {
  id: number
  subject_id: number | null
  subject_name: string | null
  weekday: number
  start_time: string
  end_time: string
  kind: SlotKind
  title: string
  note: string
}

export type Gap = {
  subject_id: number
  subject_name: string
  weekday: number
  start_time: string
  end_time: string
} | null

export type Timetable = {
  slots: Slot[]
  unslotted: { id: number; name: string }[]
  gap: Gap
}

export type NewSlot = {
  weekday: number
  start_time: string
  end_time: string
  kind: SlotKind
  subject_id?: number | null
  title?: string
  note?: string
}
export type SlotChanges = Partial<NewSlot>

export function useTimetable() {
  return useQuery({
    queryKey: ['timetable'],
    queryFn: () => apiGet<Timetable>('/api/timetable'),
    retry: false,
  })
}

export function useCreateSlot() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: NewSlot) => apiSend<Slot>('POST', '/api/timetable', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['timetable'] }),
  })
}

export function useUpdateSlot() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: SlotChanges }) =>
      apiSend<Slot>('PATCH', `/api/timetable/${id}`, changes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['timetable'] }),
  })
}

export function useDeleteSlot() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiSend<void>('DELETE', `/api/timetable/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['timetable'] }),
  })
}
