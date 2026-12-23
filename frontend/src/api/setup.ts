import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Me } from './auth'
import { apiGet, apiSend } from './client'

export type PresetSubject = { name: string; tips_key: string }

export type OlPresets = { level: 'ol'; core: PresetSubject[]; options: PresetSubject[] }
export type AlPresets = {
  level: 'al'
  groups: { name: string; subjects: PresetSubject[] }[]
  common: PresetSubject[]
}
export type Presets = OlPresets | AlPresets

export type SetupBody = {
  grade: number
  exam_date: string | null
  my_words: string
  subjects: PresetSubject[]
}

export function usePresets(grade: number | null) {
  return useQuery({
    queryKey: ['presets', grade],
    queryFn: () => apiGet<Presets>(`/api/presets?grade=${grade}`),
    enabled: grade !== null,
    retry: false,
  })
}

export function useSetup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: SetupBody) => apiSend<Me>('POST', '/api/setup', body),
    onSuccess: (me) => queryClient.setQueryData(['me'], me),
  })
}
