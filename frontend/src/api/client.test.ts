import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiGet, apiSend } from './client'

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('api client', () => {
  it('sends credentials and no marker header on GET', async () => {
    const fetchMock = mockFetch(200, { status: 'ok' })
    await apiGet('/api/health')
    const [, init] = fetchMock.mock.calls[0]
    expect(init.credentials).toBe('include')
    expect(new Headers(init.headers).has('X-Requested-With')).toBe(false)
  })

  it('adds the marker header and JSON body on POST', async () => {
    const fetchMock = mockFetch(200, { id: 1 })
    await apiSend('POST', '/api/subjects', { name: 'Maths' })
    const [, init] = fetchMock.mock.calls[0]
    const headers = new Headers(init.headers)
    expect(headers.get('X-Requested-With')).toBe('paadam')
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(init.body).toBe('{"name":"Maths"}')
  })

  it('throws ApiError with the error shape', async () => {
    mockFetch(409, { error: { code: 'SLOT_OVERLAP', message: 'This time overlaps.' } })
    const error = await apiSend('POST', '/api/timetable', {}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: 'SLOT_OVERLAP', message: 'This time overlaps.' })
  })
})
