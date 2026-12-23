import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  activeMs,
  clearTimer,
  loadTimer,
  pause,
  phaseAt,
  resume,
  saveTimer,
  startTimer,
  studyMinutes,
} from './focusTimer'

const MIN = 60_000
const T0 = 1_700_000_000_000

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('phaseAt', () => {
  it('starts in study round 1', () => {
    expect(phaseAt(0)).toEqual({ phase: 'study', round: 1, remainingMs: 25 * MIN })
  })

  it('moves to break after 25 minutes', () => {
    expect(phaseAt(25 * MIN)).toEqual({ phase: 'break', round: 1, remainingMs: 5 * MIN })
  })

  it('starts round 2 after 30 minutes', () => {
    expect(phaseAt(30 * MIN)).toEqual({ phase: 'study', round: 2, remainingMs: 25 * MIN })
  })

  it('has no break after round 4', () => {
    expect(phaseAt(90 * MIN).round).toBe(4)
    expect(phaseAt(114 * MIN)).toMatchObject({ phase: 'study', round: 4 })
    expect(phaseAt(115 * MIN)).toEqual({ phase: 'done', round: 4, remainingMs: 0 })
  })
})

describe('studyMinutes', () => {
  const state = startTimer(1, '2026-12-23', T0)

  it('counts whole minutes', () => {
    expect(studyMinutes(state, T0 + 10 * MIN + 59_000)).toBe(10)
  })

  it('leaves out breaks', () => {
    expect(studyMinutes(state, T0 + 28 * MIN)).toBe(25)
    expect(studyMinutes(state, T0 + 35 * MIN)).toBe(30)
  })

  it('gives 100 past the end', () => {
    expect(studyMinutes(state, T0 + 115 * MIN)).toBe(100)
    expect(studyMinutes(state, T0 + 500 * MIN)).toBe(100)
    expect(phaseAt(activeMs(state, T0 + 500 * MIN)).phase).toBe('done')
  })
})

describe('pause and resume', () => {
  it('excludes paused time', () => {
    const paused = pause(startTimer(1, 'd', T0), T0 + 10 * MIN)
    expect(activeMs(paused, T0 + 50 * MIN)).toBe(10 * MIN)
    expect(studyMinutes(paused, T0 + 50 * MIN)).toBe(10)
  })

  it('continues after resume', () => {
    const paused = pause(startTimer(1, 'd', T0), T0 + 10 * MIN)
    const running = resume(paused, T0 + 40 * MIN)
    expect(running.paused_at).toBeNull()
    expect(activeMs(running, T0 + 45 * MIN)).toBe(15 * MIN)
  })
})

describe('saved timer', () => {
  it('gives the same numbers after a refresh', () => {
    const state = pause(startTimer(3, '2026-12-23', T0), T0 + 12 * MIN)
    saveTimer(state)
    const loaded = loadTimer()!
    expect(loaded).toEqual(state)
    expect(activeMs(loaded, T0 + 99 * MIN)).toBe(activeMs(state, T0 + 99 * MIN))
    expect(studyMinutes(loaded, T0 + 99 * MIN)).toBe(12)
  })

  it('is right after the device sleeps for 40 minutes', () => {
    const state = startTimer(1, 'd', T0)
    saveTimer(state)
    const later = T0 + 17 * MIN + 40 * MIN
    const loaded = loadTimer()!
    expect(phaseAt(activeMs(loaded, later))).toMatchObject({ phase: 'break', round: 2 })
    expect(studyMinutes(loaded, later)).toBe(50)
  })

  it('ignores bad data and can be cleared', () => {
    localStorage.setItem('paadam.focus', '{nope')
    expect(loadTimer()).toBeNull()
    localStorage.setItem('paadam.focus', '{"a":1}')
    expect(loadTimer()).toBeNull()
    saveTimer(startTimer(1, 'd', T0))
    clearTimer()
    expect(loadTimer()).toBeNull()
  })
})
