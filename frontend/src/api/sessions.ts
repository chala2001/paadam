import { apiSend } from './client'

export type SessionBody = { client_id: string; subject_id: number; day: string; minutes: number }

export const saveSession = (body: SessionBody) => apiSend('POST', '/api/sessions', body)
