import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './api/client'
import { addPending, flushPending, listPending } from './pendingSessions'

const a = { client_id: 'a', subject_id: 1, day: '2026-12-23', minutes: 25 }
const b = { client_id: 'b', subject_id: 2, day: '2026-12-23', minutes: 10 }

beforeEach(() => localStorage.clear())

describe('pendingSessions', () => {
  it('adds without duplicates and ignores bad JSON', () => {
    addPending(a)
    addPending(a)
    addPending(b)
    expect(listPending()).toEqual([a, b])
    localStorage.setItem('paadam.pendingSessions', '{nope')
    expect(listPending()).toEqual([])
  })

  it('removes after success and after 404 or 422', async () => {
    addPending(a)
    addPending(b)
    const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new ApiError(422, 'X', 'bad'))
    expect(await flushPending(send)).toBe(true)
    expect(send).toHaveBeenCalledTimes(2)
    expect(listPending()).toEqual([])

    addPending(a)
    expect(await flushPending(vi.fn().mockRejectedValue(new ApiError(404, 'X', 'no')))).toBe(false)
    expect(listPending()).toEqual([])
  })

  it('keeps sessions on network errors and server errors', async () => {
    addPending(a)
    addPending(b)
    await flushPending(vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockRejectedValueOnce(new ApiError(500, 'X', 'x')))
    expect(listPending()).toEqual([a, b])
  })
})
