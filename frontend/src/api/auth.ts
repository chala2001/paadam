import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { forgetDevice } from '../push'
import { ApiError, apiGet, apiSend } from './client'

export type Me = {
  id: number
  name: string
  email: string
  grade: number | null
  exam_date: string | null
  my_words: string
  daily_study_minutes: number
  daily_phone_minutes: number
  setup_done: boolean
  access_ends_on: string | null
  push_slots: boolean
  push_morning: boolean
  push_evening: boolean
  push_phone: boolean
}

export type AppConfig = {
  contact_text: string
  test_login: boolean
  push_key: string
}

export function useConfig() {
  return useQuery({
    queryKey: ['config'],
    queryFn: () => apiGet<AppConfig>('/api/config'),
    retry: false,
  })
}

async function fetchMe(): Promise<Me | null> {
  try {
    return await apiGet<Me>('/api/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export const isNotActive = (error: unknown) => error instanceof ApiError && error.code === 'NOT_ACTIVE'

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: fetchMe, retry: false })
}

export function useTestLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (student: 'a' | 'b') => apiSend<Me>('POST', '/api/auth/test-login', { student }),
    onSuccess: (me) => queryClient.setQueryData(['me'], me),
  })
}

export function useGoogleSignIn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (credential: string) => apiSend<Me>('POST', '/api/auth/google', { credential }),
    onSuccess: (me) => queryClient.setQueryData(['me'], me),
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await forgetDevice()
      return apiSend<void>('POST', '/api/auth/logout')
    },
    onSuccess: () => queryClient.setQueryData(['me'], null),
  })
}

export type MeChanges = Partial<
  Pick<
    Me,
    | 'grade'
    | 'exam_date'
    | 'my_words'
    | 'daily_study_minutes'
    | 'daily_phone_minutes'
    | 'push_slots'
    | 'push_morning'
    | 'push_evening'
    | 'push_phone'
  >
>

export function useUpdateMe() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (changes: MeChanges) => apiSend<Me>('PATCH', '/api/me', changes),
    onSuccess: (me) => {
      queryClient.setQueryData(['me'], me)
      void queryClient.invalidateQueries({ queryKey: ['today'] })
      void queryClient.invalidateQueries({ queryKey: ['progress'] })
    },
  })
}

export function useDeleteMe() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await apiSend<void>('DELETE', '/api/me', { confirm: 'DELETE' })
      await forgetDevice()
    },
    onSuccess: () => queryClient.clear(),
  })
}
