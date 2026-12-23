import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { errorResponse, jsonResponse, sampleMe, sampleTodayBase, stubApi } from '../testUtils'
import TodayPage from './Today'
import type { SubjectSummary } from '../api/subjects'
import type { Today } from '../api/today'
import { saveTimer, startTimer } from '../focusTimer'
import Focus from './Focus'

const MIN = 60_000
const T0 = new Date('2026-12-23T10:00:00Z').getTime()

function subject(id: number, name: string): SubjectSummary {
  return { id, name, tips_key: '', target_grade: 'A', target_mark: 75, position: id, units_total: 0, units_done: 0 }
}

const subjects = [subject(1, 'Mathematics'), subject(2, 'English')]

function runningToday(): Today {
  return {
    ...sampleTodayBase,
    now: {
      state: 'running',
      slot: {
        id: 9,
        subject_id: 2,
        subject_name: 'English',
        kind: 'self_study',
        title: '',
        note: '',
        start_time: '10:00',
        end_time: '11:00',
        done: false,
      },
      next_study: null,
    },
  }
}

function renderFocus(
  path = '/focus',
  today: Today = sampleTodayBase,
  sessions: () => Response = () => jsonResponse({ id: 1 }, 201),
) {
  const fetchMock = stubApi({
    '/api/me': () => jsonResponse(sampleMe),
    '/api/today': () => jsonResponse(today),
    '/api/subjects': () => jsonResponse(subjects),
    '/api/phone': () => jsonResponse({ day: '2026-12-23', limit: 60, total: 0, apps: [] }),
    '/api/sessions': sessions,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/focus" element={<Focus />} />
          <Route path="/" element={<TodayPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

function sessionCalls(fetchMock: ReturnType<typeof stubApi>) {
  return fetchMock.mock.calls.filter(([url]) => String(url) === '/api/sessions')
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: T0 })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('Focus subject', () => {
  it('uses the subject in the address', async () => {
    renderFocus('/focus?subject=1')
    expect(await screen.findByRole('heading', { name: 'Mathematics' })).toBeInTheDocument()
    expect(screen.getByLabelText('Subject')).toHaveValue('1')
  })

  it('uses the subject of the running slot', async () => {
    renderFocus('/focus', runningToday())
    expect(await screen.findByRole('heading', { name: 'English' })).toBeInTheDocument()
  })

  it('lets the student pick when there is none', async () => {
    renderFocus()
    const select = await screen.findByLabelText('Subject')
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
    await screen.findByRole('option', { name: 'English' })
    fireEvent.change(select, { target: { value: '2' } })
    expect(screen.getByRole('heading', { name: 'English' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled()
  })
})

describe('Focus timer', () => {
  it('starts at 25:00 in round 1 and hides the picker', async () => {
    renderFocus('/focus?subject=1')
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }))
    expect(screen.getByText('25:00')).toBeInTheDocument()
    expect(screen.getByText('Round 1 of 4')).toBeInTheDocument()
    expect(screen.queryByLabelText('Subject')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Finish and save' })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('paadam.focus')!)).toMatchObject({ subject_id: 1, day: '2026-12-23' })
  })

  it('counts down, freezes on pause and continues on resume', async () => {
    renderFocus('/focus?subject=1')
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }))
    advance(65_000)
    expect(screen.getByText('23:55')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    advance(10 * MIN)
    expect(screen.getByText('23:55')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    advance(5_000)
    expect(screen.getByText('23:50')).toBeInTheDocument()
  })

  it('shows the break and then well done', async () => {
    renderFocus('/focus?subject=1')
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }))
    advance(26 * MIN)
    expect(screen.getByText('Break')).toBeInTheDocument()
    expect(screen.getByText('04:00')).toBeInTheDocument()
    advance(100 * MIN)
    expect(screen.getByText('Well done')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument()
  })

  it('restores a stored timer after a refresh', async () => {
    saveTimer(startTimer(2, '2026-12-23', T0 - 7 * MIN))
    renderFocus('/focus')
    expect(await screen.findByText('18:00')).toBeInTheDocument()
    expect(screen.getByText('Round 1 of 4')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'English' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument()
  })

  it('asks before stopping and then clears the timer', async () => {
    saveTimer(startTimer(1, '2026-12-23', T0))
    renderFocus('/focus')
    fireEvent.click(await screen.findByRole('button', { name: 'Stop without saving' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep going' }))
    expect(localStorage.getItem('paadam.focus')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Stop without saving' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, stop' }))
    expect(localStorage.getItem('paadam.focus')).toBeNull()
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  })
})

describe('Focus finish and save', () => {
  it('does not send under 1 minute', async () => {
    saveTimer(startTimer(1, '2026-12-23', T0 - 30_000))
    const fetchMock = renderFocus('/focus')
    fireEvent.click(await screen.findByRole('button', { name: 'Finish and save' }))
    expect(await screen.findByText('Less than 1 minute is not saved.')).toBeInTheDocument()
    expect(sessionCalls(fetchMock)).toHaveLength(0)
    expect(localStorage.getItem('paadam.focus')).toBeNull()
  })

  it('sends the study minutes and goes to Today', async () => {
    const state = startTimer(2, '2026-12-23', T0 - 30 * MIN)
    saveTimer(state)
    const fetchMock = renderFocus('/focus')
    fireEvent.click(await screen.findByRole('button', { name: 'Finish and save' }))
    expect(await screen.findByText('Studied today')).toBeInTheDocument()
    const calls = sessionCalls(fetchMock)
    expect(calls).toHaveLength(1)
    expect(JSON.parse(String(calls[0][1]?.body))).toEqual({
      client_id: state.client_id,
      subject_id: 2,
      day: '2026-12-23',
      minutes: 25,
    })
    expect(localStorage.getItem('paadam.focus')).toBeNull()
    expect(localStorage.getItem('paadam.pendingSessions')).toBeNull()
  })

  it('keeps a failed save for later and shows the note on Today', async () => {
    const state = startTimer(1, '2026-12-23', T0 - 10 * MIN)
    saveTimer(state)
    renderFocus('/focus', sampleTodayBase, () => errorResponse(500, 'SERVER'))
    fireEvent.click(await screen.findByRole('button', { name: 'Finish and save' }))
    expect(
      await screen.findByText('Your minutes are saved on this device and will be sent when you are back online.'),
    ).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('paadam.pendingSessions')!)).toEqual([
      { client_id: state.client_id, subject_id: 1, day: '2026-12-23', minutes: 10 },
    ])
    expect(localStorage.getItem('paadam.focus')).toBeNull()
  })

  it('shows the server message on a rejected save', async () => {
    saveTimer(startTimer(1, '2026-12-23', T0 - 10 * MIN))
    renderFocus('/focus', sampleTodayBase, () => errorResponse(422, 'INVALID', 'Minutes are not valid.'))
    fireEvent.click(await screen.findByRole('button', { name: 'Finish and save' }))
    expect(await screen.findByText('Minutes are not valid.')).toBeInTheDocument()
    expect(localStorage.getItem('paadam.focus')).toBeNull()
    expect(localStorage.getItem('paadam.pendingSessions')).toBeNull()
  })
})
