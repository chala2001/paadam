import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { apiGet, apiSend } from './client'

export type PhoneApp = { app: string; minutes: number }

export type PhoneDay = { day: string; limit: number; total: number; apps: PhoneApp[] }

const saved = new WeakMap<QueryClient, PhoneDay>()

const pendingSaves = (client: QueryClient) => client.isMutating({ mutationKey: ['phone'] })

export function usePhone() {
  const client = useQueryClient()
  const idle = () => pendingSaves(client) === 0
  return useQuery({
    queryKey: ['phone'],
    queryFn: () => apiGet<PhoneDay>('/api/phone'),
    retry: false,
    refetchOnMount: idle,
    refetchOnWindowFocus: idle,
    refetchOnReconnect: idle,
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

// The server reply replaces the optimistic value only after the last queued save
function showSaved(client: QueryClient) {
  if (pendingSaves(client) > 1) return
  const data = saved.get(client)
  if (data) client.setQueryData(['phone'], data)
  saved.delete(client)
}

export function useSetPhone() {
  const client = useQueryClient()
  return useMutation({
    mutationKey: ['phone'],
    scope: { id: 'phone' },
    mutationFn: (change: Change) => apiSend<PhoneDay>('PUT', '/api/phone', change),
    onMutate: async ({ app, minutes }) => {
      await client.cancelQueries({ queryKey: ['phone'] })
      const current = client.getQueryData<PhoneDay>(['phone'])
      if (!current) return
      if (!saved.has(client)) saved.set(client, current)
      client.setQueryData<PhoneDay>(['phone'], withApp(current, app, minutes))
    },
    onSuccess: (data) => {
      saved.set(client, data)
      showSaved(client)
    },
    onError: () => showSaved(client),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['today'] })
    },
  })
}
