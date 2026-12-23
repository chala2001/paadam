import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiSend } from './client'

export type PhoneApp = { app: string; minutes: number }

export type PhoneDay = { day: string; limit: number; total: number; apps: PhoneApp[] }

export function usePhone() {
  return useQuery({
    queryKey: ['phone'],
    queryFn: () => apiGet<PhoneDay>('/api/phone'),
    retry: false,
  })
}

type Change = { day: string; app: string; minutes: number }

export function withApp(data: PhoneDay, app: string, minutes: number): PhoneDay {
  const key = app.toLowerCase()
  const exists = data.apps.some((item) => item.app.toLowerCase() === key)
  const apps = exists
    ? data.apps.map((item) => (item.app.toLowerCase() === key ? { ...item, minutes } : item))
    : [...data.apps, { app, minutes }]
  return { ...data, apps, total: apps.reduce((sum, item) => sum + item.minutes, 0) }
}

export function useSetPhone() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (change: Change) => apiSend<PhoneDay>('PUT', '/api/phone', change),
    onMutate: async ({ app, minutes }) => {
      await client.cancelQueries({ queryKey: ['phone'] })
      const previous = client.getQueryData<PhoneDay>(['phone'])
      if (previous) client.setQueryData<PhoneDay>(['phone'], withApp(previous, app, minutes))
      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(['phone'], context.previous)
    },
    onSuccess: (data) => client.setQueryData(['phone'], data),
    onSettled: () => client.invalidateQueries({ queryKey: ['today'] }),
  })
}
