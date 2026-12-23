import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Slot, Timetable as TimetableData } from '../api/timetable'
import { errorResponse, jsonResponse, stubApi } from '../testUtils'
import Timetable from './Timetable'

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T06:00:00Z') }))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const slot = (id: number, weekday: number, start: string, end: string, extra: Partial<Slot>): Slot => ({
  id,
  subject_id: 1,
  subject_name: 'Science',
  weekday,
  start_time: start,
  end_time: end,
  kind: 'self_study',
  title: '',
  note: '',
  ...extra,
})

const data: TimetableData = {
  slots: [
    slot(1, 2, '15:00', '16:00', { note: 'Acids and bases' }),
    slot(2, 2, '16:00', '16:30', { subject_id: null, subject_name: null, kind: 'break', title: 'Tea and rest', note: 'No phone' }),
    slot(3, 2, '18:30', '19:30', { subject_name: 'English', kind: 'past_paper' }),
    slot(4, 2, '19:30', '20:30', { subject_name: 'Commerce', kind: 'tuition' }),
    slot(5, 4, '07:30', '08:30', { subject_name: 'Mathematics' }),
  ],
  unslotted: [],
  gap: null,
}

function renderTimetable(onSelect?: (slot: Slot) => void) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Timetable onSelect={onSelect} />
    </QueryClientProvider>,
  )
}

describe('Timetable', () => {
  it('opens on today in Colombo with its slots, times and kinds', async () => {
    stubApi({ '/api/timetable': () => jsonResponse(data) })
    renderTimetable()
    expect(screen.getByRole('heading', { name: 'My timetable' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add slot' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Wednesday' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Monday' })).toHaveAttribute('aria-pressed', 'false')
    expect(await screen.findByText('Science')).toBeInTheDocument()
    expect(screen.getByText('3:00 pm')).toBeInTheDocument()
    expect(screen.getByText('6:30 pm')).toBeInTheDocument()
    expect(screen.getByText('Acids and bases')).toBeInTheDocument()
    expect(screen.getByText('Tea and rest')).toBeInTheDocument()
    expect(screen.getByText('Self study')).toBeInTheDocument()
    expect(screen.getByText('Break')).toBeInTheDocument()
    expect(screen.getByText('Past paper')).toBeInTheDocument()
    expect(screen.getByText('Tuition')).toBeInTheDocument()
    expect(screen.queryByText('Mathematics')).not.toBeInTheDocument()
  })

  it('switches day', async () => {
    stubApi({ '/api/timetable': () => jsonResponse(data) })
    renderTimetable()
    await screen.findByText('Science')
    fireEvent.click(screen.getByRole('button', { name: 'Friday' }))
    expect(screen.getByText('Mathematics')).toBeInTheDocument()
    expect(screen.getByText('7:30 am')).toBeInTheDocument()
    expect(screen.queryByText('Science')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Friday' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a message for an empty day', async () => {
    stubApi({ '/api/timetable': () => jsonResponse(data) })
    renderTimetable()
    await screen.findByText('Science')
    fireEvent.click(screen.getByRole('button', { name: 'Sunday' }))
    expect(screen.getByText('No slots on this day.')).toBeInTheDocument()
  })

  it('calls onSelect when a slot is tapped', async () => {
    stubApi({ '/api/timetable': () => jsonResponse(data) })
    const onSelect = vi.fn()
    renderTimetable(onSelect)
    fireEvent.click(await screen.findByRole('button', { name: /Science/ }))
    expect(onSelect).toHaveBeenCalledWith(data.slots[0])
  })

  it('shows loading then an error with retry', async () => {
    let calls = 0
    stubApi({ '/api/timetable': () => (calls++ === 0 ? errorResponse(500, 'SERVER') : jsonResponse(data)) })
    renderTimetable()
    expect(screen.getByRole('status')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Science')).toBeInTheDocument()
  })
})
