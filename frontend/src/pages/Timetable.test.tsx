import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

const subjects = [
  { id: 1, name: 'Science' },
  { id: 2, name: 'English' },
]

const gapData: TimetableData = {
  ...data,
  gap: { subject_id: 2, subject_name: 'English', weekday: 5, start_time: '16:00', end_time: '16:30' },
}

function stubTimetable(onWrite?: () => Response, body: TimetableData = data) {
  const fetchMock = stubApi({})
  fetchMock.mockImplementation((input, init) => {
    const method = init?.method ?? 'GET'
    if (method !== 'GET') return Promise.resolve(onWrite ? onWrite() : method === 'DELETE' ? new Response(null, { status: 204 }) : jsonResponse(data.slots[0]))
    return Promise.resolve(jsonResponse(String(input) === '/api/subjects' ? subjects : body))
  })
  return fetchMock
}

const dayView = () => within(screen.getByRole('region', { name: 'Day view' }))

function renderTimetable() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Timetable />
    </QueryClientProvider>,
  )
}

describe('Timetable', () => {
  it('opens on today in Colombo with its slots, times and kinds', async () => {
    stubApi({ '/api/timetable': () => jsonResponse(data) })
    renderTimetable()
    expect(screen.getByRole('heading', { name: 'My timetable' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add slot' })).toBeInTheDocument()
    expect(dayView().getByRole('button', { name: 'Wednesday' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Monday' })).toHaveAttribute('aria-pressed', 'false')
    expect(await dayView().findByText('Science')).toBeInTheDocument()
    expect(dayView().getByText('3:00 pm')).toBeInTheDocument()
    expect(dayView().getByText('6:30 pm')).toBeInTheDocument()
    expect(dayView().getByText('3:00 pm to 4:00 pm')).toBeInTheDocument()
    expect(dayView().getByText('4:00 pm to 4:30 pm')).toBeInTheDocument()
    expect(dayView().getByText('Acids and bases')).toBeInTheDocument()
    expect(dayView().getByText('Tea and rest')).toBeInTheDocument()
    expect(dayView().getByText('Self study')).toBeInTheDocument()
    expect(dayView().getByText('Break')).toBeInTheDocument()
    expect(dayView().getByText('Past paper')).toBeInTheDocument()
    expect(dayView().getByText('Tuition')).toBeInTheDocument()
    expect(dayView().queryByText('Mathematics')).not.toBeInTheDocument()
  })

  it('switches day', async () => {
    stubApi({ '/api/timetable': () => jsonResponse(data) })
    renderTimetable()
    await dayView().findByText('Science')
    fireEvent.click(screen.getByRole('button', { name: 'Friday' }))
    expect(dayView().getByText('Mathematics')).toBeInTheDocument()
    expect(dayView().getByText('7:30 am')).toBeInTheDocument()
    expect(dayView().queryByText('Science')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Friday' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a message for an empty day', async () => {
    stubApi({ '/api/timetable': () => jsonResponse(data) })
    renderTimetable()
    await dayView().findByText('Science')
    fireEvent.click(screen.getByRole('button', { name: 'Sunday' }))
    expect(dayView().getByText('No slots on this day.')).toBeInTheDocument()
  })

  it('opens the edit sheet prefilled when a slot is tapped', async () => {
    stubTimetable()
    renderTimetable()
    fireEvent.click(await dayView().findByRole('button', { name: /Science/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit slot' })
    await within(dialog).findByLabelText('Start')
    expect(within(dialog).getByLabelText('Start')).toHaveValue('15:00')
    expect(within(dialog).getByLabelText('End')).toHaveValue('16:00')
    expect(within(dialog).getByLabelText('Day')).toHaveValue('2')
    await waitFor(() => expect(within(dialog).getByLabelText('Subject')).toHaveValue('1'))
  })

  it('adds a slot on the selected day', async () => {
    const fetchMock = stubTimetable()
    renderTimetable()
    await dayView().findByText('Science')
    fireEvent.click(screen.getByRole('button', { name: 'Friday' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add slot' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add slot' })
    expect(await within(dialog).findByText('Slots cannot cross midnight.')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Day')).toHaveValue('4')
    await screen.findByRole('option', { name: 'English' })
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '17:00' } })
    fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: '17:30' } })
    fireEvent.change(within(dialog).getByLabelText('Subject'), { target: { value: '2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(post[0]).toBe('/api/timetable')
    expect(JSON.parse(post[1]!.body as string)).toEqual({
      weekday: 4,
      start_time: '17:00',
      end_time: '17:30',
      kind: 'self_study',
      subject_id: 2,
      title: '',
      note: '',
    })
  })

  it('blocks an end before the start', async () => {
    const fetchMock = stubTimetable()
    renderTimetable()
    fireEvent.click(await screen.findByRole('button', { name: 'Add slot' }))
    const dialog = await screen.findByRole('dialog')
    await screen.findByRole('option', { name: 'English' })
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '17:00' } })
    fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: '16:00' } })
    fireEvent.change(within(dialog).getByLabelText('Subject'), { target: { value: '2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByText('End must be after start.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('hides the subject and asks for a title on a break', async () => {
    const fetchMock = stubTimetable()
    renderTimetable()
    fireEvent.click(await screen.findByRole('button', { name: 'Add slot' }))
    const dialog = await screen.findByRole('dialog')
    await screen.findByRole('option', { name: 'English' })
    expect(within(dialog).queryByLabelText('Title')).not.toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Type'), { target: { value: 'break' } })
    expect(within(dialog).queryByLabelText('Subject')).not.toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '17:00' } })
    fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: '17:30' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByText('Type a title.')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Tea' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(post[1]!.body as string)).toMatchObject({ kind: 'break', subject_id: null, title: 'Tea' })
  })

  it('sends a PATCH when a slot is edited', async () => {
    const fetchMock = stubTimetable()
    renderTimetable()
    fireEvent.click(await dayView().findByRole('button', { name: /Science/ }))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(within(dialog).getByLabelText('Subject')).toHaveValue('1'))
    fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: '16:30' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!
    expect(patch[0]).toBe('/api/timetable/1')
    expect(JSON.parse(patch[1]!.body as string)).toMatchObject({ weekday: 2, start_time: '15:00', end_time: '16:30', subject_id: 1 })
  })

  it('deletes a slot after confirming', async () => {
    const fetchMock = stubTimetable()
    renderTimetable()
    fireEvent.click(await dayView().findByRole('button', { name: /Science/ }))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(within(dialog).getByLabelText('Subject')).toHaveValue('1'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete the slot Science?')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const del = fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')!
    expect(del[0]).toBe('/api/timetable/1')
  })

  it('shows the server message on an overlap and keeps the sheet open', async () => {
    stubTimetable(() => errorResponse(409, 'SLOT_OVERLAP', 'This time overlaps with Science, 3:00 pm to 4:00 pm.'))
    renderTimetable()
    fireEvent.click(await screen.findByRole('button', { name: 'Add slot' }))
    const dialog = await screen.findByRole('dialog')
    await screen.findByRole('option', { name: 'English' })
    fireEvent.change(within(dialog).getByLabelText('Start'), { target: { value: '15:30' } })
    fireEvent.change(within(dialog).getByLabelText('End'), { target: { value: '16:30' } })
    fireEvent.change(within(dialog).getByLabelText('Subject'), { target: { value: '2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByText('This time overlaps with Science, 3:00 pm to 4:00 pm.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('asks for a subject first when there are none', async () => {
    const fetchMock = stubTimetable()
    fetchMock.mockImplementation((input) =>
      Promise.resolve(String(input) === '/api/subjects' ? jsonResponse([]) : jsonResponse(data)),
    )
    renderTimetable()
    fireEvent.click(await screen.findByRole('button', { name: 'Add slot' }))
    expect(await screen.findByText('Add a subject first, then you can plan a slot for it.')).toBeInTheDocument()
  })

  it('shows loading then an error with retry', async () => {
    let calls = 0
    stubApi({ '/api/timetable': () => (calls++ === 0 ? errorResponse(500, 'SERVER') : jsonResponse(data)) })
    renderTimetable()
    expect(screen.getByRole('status')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await dayView().findByText('Science')).toBeInTheDocument()
  })

  it('shows the whole week with a legend', async () => {
    stubApi({ '/api/timetable': () => jsonResponse(data) })
    renderTimetable()
    const week = within(screen.getByRole('region', { name: 'Week view' }))
    await week.findByText('Acids and bases')
    for (const name of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
      expect(week.getByRole('list', { name })).toBeInTheDocument()
    }
    expect(within(week.getByRole('list', { name: 'Wednesday' })).getAllByRole('button')).toHaveLength(4)
    expect(within(week.getByRole('list', { name: 'Friday' })).getByText('7:30 am to 8:30 am')).toBeInTheDocument()
    expect(within(week.getByRole('list', { name: 'Monday' })).queryAllByRole('button')).toHaveLength(0)
    expect(week.getByText('Tea and rest')).toBeInTheDocument()
    const legend = within(week.getByRole('list', { name: 'Slot colours' }))
    for (const kind of ['Self study', 'Tuition', 'Past paper', 'Break']) expect(legend.getByText(kind)).toBeInTheDocument()
  })

  it('shows the gap panel once with the suggestion', async () => {
    stubTimetable(undefined, gapData)
    renderTimetable()
    const panel = within(await screen.findByRole('region', { name: 'Suggestion' }))
    expect(panel.getByText('English has no slot this week.')).toBeInTheDocument()
    expect(panel.getByText(/Add 30 minutes on Saturday\?/)).toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: 'Suggestion' })).toHaveLength(1)
  })

  it('opens the form prefilled from the gap and saves only on Save', async () => {
    const fetchMock = stubTimetable(undefined, gapData)
    renderTimetable()
    fireEvent.click(await screen.findByRole('button', { name: 'Add' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add slot' })
    await waitFor(() => expect(within(dialog).getByLabelText('Subject')).toHaveValue('2'))
    expect(within(dialog).getByLabelText('Day')).toHaveValue('5')
    expect(within(dialog).getByLabelText('Start')).toHaveValue('16:00')
    expect(within(dialog).getByLabelText('End')).toHaveValue('16:30')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(post[1]!.body as string)).toEqual({
      weekday: 5,
      start_time: '16:00',
      end_time: '16:30',
      kind: 'self_study',
      subject_id: 2,
      title: '',
      note: '',
    })
  })

  it('shows no gap panel when there is no gap', async () => {
    stubTimetable()
    renderTimetable()
    await dayView().findByText('Science')
    expect(screen.queryByRole('region', { name: 'Suggestion' })).not.toBeInTheDocument()
  })

  it('opens the edit sheet from a week card', async () => {
    stubTimetable()
    renderTimetable()
    const week = within(screen.getByRole('region', { name: 'Week view' }))
    fireEvent.click(await week.findByRole('button', { name: /Mathematics/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit slot' })
    expect(await within(dialog).findByLabelText('Day')).toHaveValue('4')
  })
})
