import { ApiError } from './api/client'

const KEY = 'paadam.pendingSessions'

export type PendingSession = { client_id: string; subject_id: number; day: string; minutes: number }

export function listPending(): PendingSession[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(value)) return []
    return value.filter(
      (item) =>
        item &&
        typeof item.client_id === 'string' &&
        typeof item.subject_id === 'number' &&
        typeof item.day === 'string' &&
        typeof item.minutes === 'number',
    )
  } catch {
    return []
  }
}

function write(items: PendingSession[]) {
  localStorage.setItem(KEY, JSON.stringify(items))
}

export function addPending(session: PendingSession): void {
  const items = listPending()
  if (items.some((item) => item.client_id === session.client_id)) return
  write([...items, session])
}

export function removePending(clientId: string): void {
  write(listPending().filter((item) => item.client_id !== clientId))
}

export async function flushPending(send: (session: PendingSession) => Promise<unknown>): Promise<boolean> {
  let sent = false
  for (const session of listPending()) {
    try {
      await send(session)
      removePending(session.client_id)
      sent = true
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 422)) {
        removePending(session.client_id)
      }
    }
  }
  return sent
}
