import { vi } from 'vitest'
import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import App from './App'
import type { Me } from './api/auth'
import type { Today } from './api/today'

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
  push_slots: true,
  push_morning: true,
  push_evening: true,
  push_phone: true,
}

export const sampleTodayBase: Today = {
  name: 'Nimali',
  date: '2026-12-23',
  weekday: 2,
  grade: 11,
  days_left: null,
  my_words: '',
  now: { state: 'empty', slot: null, next_study: null },
  do_next: [],
  study_minutes: 0,
  study_goal: 120,
  phone_minutes: 0,
  phone_limit: 60,
  slots: [],
}

export const sampleConfig = { contact_text: 'Contact us to get access.', test_login: true, push_key: '' }

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

export function errorResponse(status: number, code: string, message = code) {
  return jsonResponse({ error: { code, message } }, status)
}

export function stubApi(routes: Record<string, () => Response>) {
  const fetchMock = vi.fn((input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input)
    const handler = routes[url]
    if (!handler && url === '/api/today') return Promise.resolve(jsonResponse(sampleTodayBase))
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

export function stubPush({ permission = 'granted' as NotificationPermission, subscribed = false } = {}) {
  let active = subscribed
  const subscription = {
    endpoint: 'https://push.example.com/abc',
    toJSON: () => ({ endpoint: 'https://push.example.com/abc', expirationTime: null, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: vi.fn(async () => {
      active = false
      return true
    }),
  }
  const pushManager = {
    getSubscription: vi.fn(async () => (active ? subscription : null)),
    subscribe: vi.fn(async (_options: PushSubscriptionOptionsInit) => {
      active = true
      return subscription
    }),
  }
  const registration = { pushManager }
  const serviceWorker = {
    register: vi.fn(async (_url: string) => registration),
    getRegistration: vi.fn(async () => registration),
    ready: Promise.resolve(registration),
  }
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      if (notification.permission === 'default') notification.permission = 'granted'
      return notification.permission
    }),
  }
  vi.stubGlobal('navigator', { userAgent: 'test', maxTouchPoints: 0, serviceWorker })
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', notification)
  return { subscription, pushManager, serviceWorker, notification }
}
