import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiSend } from './client'

export type Task = {
  id: number
  subject_id: number | null
  subject_name: string | null
  title: string
  minutes: number | null
  due_on: string | null
  done: boolean
}

export type NewTask = {
  title: string
  subject_id?: number | null
  minutes?: number | null
  due_on?: string
}

function useInvalidateToday() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['today'] })
}

export function useCreateTask() {
  const invalidate = useInvalidateToday()
  return useMutation({
    mutationFn: (body: NewTask) => apiSend<Task>('POST', '/api/tasks', body),
    onSuccess: invalidate,
  })
}

export function useUpdateTask() {
  const invalidate = useInvalidateToday()
  return useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: Partial<NewTask> }) =>
      apiSend<Task>('PATCH', `/api/tasks/${id}`, changes),
    onSuccess: invalidate,
  })
}

export function useDeleteTask() {
  const invalidate = useInvalidateToday()
  return useMutation({
    mutationFn: (id: number) => apiSend<void>('DELETE', `/api/tasks/${id}`),
    onSuccess: invalidate,
  })
}
