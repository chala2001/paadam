import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { jsonResponse, sampleMe, stubApi } from '../testUtils'
import type { Now, Today as TodayData, TodaySlot } from '../api/today'
import Today from './Today'

function slot(over: Partial<TodaySlot> = {}): TodaySlot {
  return {
    id: 1,
    subject_id: 5,
    subject_name: 'Mathematics',
    kind: 'self_study',
    title: '',
    note: 'Quadratic equations, exercise 2',
    start_time: '16:30',
    end_time: '17:30',
    done: false,
    ...over,
  }
}

const breakSlot = slot({ id: 2, subject_id: null, subject_name: null, kind: 'break', title: 'Tea and rest', note: '', start_time: '15:00', end_time: '16:00' })

function sampleToday(over: Partial<TodayData> = {}): TodayData {
  return {
    name: 'Nimali Perera',
    date: '2026-12-23',
    weekday: 2,
    grade: 11,
    days_left: 142,
    my_words: '9 As. For Amma.',
    now: { state: 'running', slot: slot(), next_study: null },
    do_next: [],
    study_minutes: 80,
    study_goal: 180,
    phone_minutes: 35,
    phone_limit: 60,
    slots: [slot(), breakSlot, slot({ id: 3, subject_name: 'English', kind: 'past_paper', start_time: '18:30', end_time: '19:30' })],
    ...over,
  }
}

function renderToday(data: TodayData) {
  stubApi({ '/api/me': () => jsonResponse(sampleMe), '/api/today': () => jsonResponse(data) })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function now(state: Now['state'], over: Partial<Now> = {}): Now {
  return { state, slot: null, next_study: null, ...over }
}

afterEach(() => vi.unstubAllGlobals())

describe('Today', () => {
  it('shows the weekday and links the name to settings', async () => {
    renderToday(sampleToday())
    const link = await screen.findByRole('link', { name: 'Hi Nimali' })
    expect(link).toHaveAttribute('href', '/settings')
    expect(screen.getByText('Wednesday')).toBeInTheDocument()
  })

  it('shows days left to O/L', async () => {
    renderToday(sampleToday())
    expect(await screen.findByText('142 days to O/L')).toBeInTheDocument()
  })

  it('shows days left to A/L', async () => {
    renderToday(sampleToday({ grade: 13, days_left: 30 }))
    expect(await screen.findByText('30 days to A/L')).toBeInTheDocument()
  })

  it('hides days left when null', async () => {
    renderToday(sampleToday({ days_left: null }))
    await screen.findByText('Wednesday')
    expect(screen.queryByText(/days to/)).not.toBeInTheDocument()
  })

  it('shows the running slot with a start link', async () => {
    renderToday(sampleToday())
    expect(await screen.findByText('Now on your timetable, 4:30 pm to 5:30 pm')).toBeInTheDocument()
    expect(screen.getAllByText('Mathematics').length).toBeGreaterThan(0)
    expect(screen.getByText('Quadratic equations, exercise 2')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start studying' })).toHaveAttribute('href', '/focus?subject=5')
  })

  it('shows a running break with the next study slot and no start link', async () => {
    renderToday(
      sampleToday({ now: now('running', { slot: breakSlot, next_study: slot({ subject_name: 'English' }) }) }),
    )
    expect(await screen.findByText('Next study: English, 4:30 pm to 5:30 pm')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Start studying' })).not.toBeInTheDocument()
  })

  it('shows the next slot', async () => {
    renderToday(sampleToday({ now: now('next', { slot: slot({ start_time: '18:30', end_time: '19:30' }) }) }))
    expect(await screen.findByText('Next, 6:30 pm to 7:30 pm')).toBeInTheDocument()
  })

  it('shows tomorrow', async () => {
    renderToday(sampleToday({ now: now('tomorrow', { slot: slot() }) }))
    expect(await screen.findByText('Tomorrow, 4:30 pm to 5:30 pm')).toBeInTheDocument()
  })

  it('shows rest', async () => {
    renderToday(sampleToday({ now: now('rest') }))
    expect(await screen.findByText('Nothing more planned today.')).toBeInTheDocument()
  })

  it('shows the empty state with a timetable link', async () => {
    renderToday(sampleToday({ now: now('empty'), slots: [] }))
    expect(await screen.findByRole('link', { name: 'Make your timetable' })).toHaveAttribute('href', '/timetable')
  })

  it('shows the Do next placeholder', async () => {
    renderToday(sampleToday())
    expect(await screen.findByRole('heading', { name: 'Do next' })).toBeInTheDocument()
    expect(screen.getByLabelText('Do next')).toBeInTheDocument()
  })

  it('shows studied today', async () => {
    renderToday(sampleToday())
    expect(await screen.findByText('1 h 20 min of 3 h')).toBeInTheDocument()
  })

  it('lists today’s timetable', async () => {
    renderToday(sampleToday())
    const heading = await screen.findByRole('heading', { name: 'Today’s timetable' })
    const list = within(heading.closest('section')!).getByRole('list')
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[1]).toHaveTextContent('3:00 pm')
    expect(rows[1]).toHaveTextContent('Tea and rest')
    expect(rows[1]).toHaveTextContent('Break')
    expect(rows[2]).toHaveTextContent('English')
    expect(rows[2]).toHaveTextContent('Past paper')
  })

  it('shows phone time and an add link', async () => {
    renderToday(sampleToday())
    expect(await screen.findByText('35 min of 1 h')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add time' })).toHaveAttribute('href', '/focus')
  })

  it('shows my words in quotes', async () => {
    renderToday(sampleToday())
    const words = await screen.findByText('9 As. For Amma.')
    expect(words.tagName).toBe('Q')
  })

  it('hides my words when empty', async () => {
    renderToday(sampleToday({ my_words: '' }))
    await screen.findByText('Wednesday')
    expect(screen.queryByText('My words')).not.toBeInTheDocument()
  })

  it('shows an error with retry when loading fails', async () => {
    stubApi({ '/api/me': () => jsonResponse(sampleMe), '/api/today': () => new Response('{}', { status: 500 }) })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Today />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
