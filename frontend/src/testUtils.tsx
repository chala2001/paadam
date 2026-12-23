import { vi } from 'vitest'
import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import App from './App'
import type { Me } from './api/auth'

export const sampleMe: Me = {
  id: 1,
  name: 'Nimali',
  email: 'nimali@example.com',
  grade: 11,
  exam_date: null,
  my_words: '',
  daily_study_minutes: 120,
  daily_phone_minutes: 60,
  setup_done: true,
  access_ends_on: null,
}

export const sampleConfig = { contact_text: 'Contact us to get access.', test_login: true }

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

export function errorResponse(status: number, code: string, message = code) {
  return jsonResponse({ error: { code, message } }, status)
}

export function stubApi(routes: Record<string, () => Response>) {
  const fetchMock = vi.fn((input: RequestInfo | URL, _init?: RequestInit) => {
    const handler = routes[String(input)]
    return Promise.resolve(handler ? handler() : jsonResponse({ ok: true }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function renderApp(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
