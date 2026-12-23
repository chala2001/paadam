import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiSend } from './client'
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

export function useTickItem() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ item, done }: { item: DoItem; done: boolean }) => {
      if (item.type === 'slot') return apiSend('PUT', `/api/today/slots/${item.id}`, { done })
      if (item.type === 'unit') return apiSend('POST', `/api/units/${item.id}/revised`)
      return apiSend('PATCH', `/api/tasks/${item.id}`, { done })
    },
    onMutate: async ({ item, done }) => {
      await client.cancelQueries({ queryKey: ['today'] })
      const previous = client.getQueryData<Today>(['today'])
      if (previous) {
        client.setQueryData<Today>(['today'], {
          ...previous,
          do_next: previous.do_next.map((entry) =>
            entry.type === item.type && entry.id === item.id ? { ...entry, done } : entry,
          ),
        })
      }
      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(['today'], context.previous)
    },
    onSettled: (_data, _error, { item }) => {
      if (item.type === 'unit') client.invalidateQueries({ queryKey: ['subject'] })
      return client.invalidateQueries({ queryKey: ['today'] })
    },
  })
}
