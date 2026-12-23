export const STUDY_MS = 25 * 60_000
export const BREAK_MS = 5 * 60_000
export const ROUNDS = 4
const CYCLE_MS = STUDY_MS + BREAK_MS
export const PLAN_MS = ROUNDS * STUDY_MS + (ROUNDS - 1) * BREAK_MS
export const MAX_STUDY_MINUTES = (ROUNDS * STUDY_MS) / 60_000

const KEY = 'paadam.focus'

export type TimerState = {
  client_id: string
  subject_id: number
  day: string
  started_at: number
  paused_at: number | null
  paused_ms: number
}

export type Phase = { phase: 'study' | 'break' | 'done'; round: number; remainingMs: number }

export function startTimer(subject_id: number, day: string, now: number): TimerState {
  return { client_id: crypto.randomUUID(), subject_id, day, started_at: now, paused_at: null, paused_ms: 0 }
}

export function pause(state: TimerState, now: number): TimerState {
  return state.paused_at === null ? { ...state, paused_at: now } : state
}

export function resume(state: TimerState, now: number): TimerState {
  if (state.paused_at === null) return state
  return { ...state, paused_at: null, paused_ms: state.paused_ms + (now - state.paused_at) }
}

export function activeMs(state: TimerState, now: number): number {
  return Math.max(0, (state.paused_at ?? now) - state.started_at - state.paused_ms)
}

export function phaseAt(ms: number): Phase {
  if (ms >= PLAN_MS) return { phase: 'done', round: ROUNDS, remainingMs: 0 }
  const round = Math.floor(ms / CYCLE_MS) + 1
  const within = ms - (round - 1) * CYCLE_MS
  if (within < STUDY_MS) return { phase: 'study', round, remainingMs: STUDY_MS - within }
  return { phase: 'break', round, remainingMs: CYCLE_MS - within }
}

export function studyMinutes(state: TimerState, now: number): number {
  const ms = activeMs(state, now)
  if (ms >= PLAN_MS) return MAX_STUDY_MINUTES
  const studied = Math.floor(ms / CYCLE_MS) * STUDY_MS + Math.min(ms % CYCLE_MS, STUDY_MS)
  return Math.floor(studied / 60_000)
}

export function loadTimer(): TimerState | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const value = JSON.parse(raw)
    if (
      value &&
      typeof value.client_id === 'string' &&
      typeof value.subject_id === 'number' &&
      typeof value.day === 'string' &&
      typeof value.started_at === 'number' &&
      typeof value.paused_ms === 'number' &&
      (value.paused_at === null || typeof value.paused_at === 'number')
    ) {
      return value as TimerState
    }
  } catch {
    return null
  }
  return null
}

export function saveTimer(state: TimerState): void {
  localStorage.setItem(KEY, JSON.stringify(state))
}

export function clearTimer(): void {
  localStorage.removeItem(KEY)
}
