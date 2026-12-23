import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiSend } from './client'
import type { Mark } from './progress'

export type NewMark = {
  subject_id: number
  exam_name: string
  taken_on: string
  mark: number
}

function useInvalidateProgress() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['progress'] })
}

export function useCreateMark() {
  const invalidate = useInvalidateProgress()
  return useMutation({
    mutationFn: (body: NewMark) => apiSend<Mark>('POST', '/api/marks', body),
    onSuccess: invalidate,
  })
}

export function useUpdateMark() {
  const invalidate = useInvalidateProgress()
  return useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: Partial<NewMark> }) =>
      apiSend<Mark>('PATCH', `/api/marks/${id}`, changes),
    onSuccess: invalidate,
  })
}

export function useDeleteMark() {
  const invalidate = useInvalidateProgress()
  return useMutation({
    mutationFn: (id: number) => apiSend<void>('DELETE', `/api/marks/${id}`),
    onSuccess: invalidate,
  })
}
