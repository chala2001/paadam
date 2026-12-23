import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { jsonResponse, stubApi } from '../testUtils'
import { addPending } from '../pendingSessions'
import AppLayout from './AppLayout'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('AppLayout pending sessions', () => {
  it('sends a stored session on mount and removes it', async () => {
    const session = { client_id: 'abc', subject_id: 3, day: '2026-12-23', minutes: 20 }
    addPending(session)
    const fetchMock = stubApi({ '/api/sessions': () => jsonResponse({ id: 1 }, 201) })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/x']}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/x" element={<p>page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await waitFor(() => expect(localStorage.getItem('paadam.pendingSessions')).toBe('[]'))
    const call = fetchMock.mock.calls.find(([url]) => String(url) === '/api/sessions')
    expect(JSON.parse(String(call?.[1]?.body))).toEqual(session)
  })
})
