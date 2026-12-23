import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { errorResponse, jsonResponse, sampleMe, sampleTodayBase, stubApi } from '../testUtils'
import type { DoItem, Today as TodayData } from '../api/today'
import Today from '../pages/Today'

function item(over: Partial<DoItem>): DoItem {
  return {
    type: 'task',
    id: 1,
    title: 'Task',
    subtitle_kind: 'task',
    minutes: null,
    done: false,
    subject_id: null,
    start_time: null,
    end_time: null,
    due_on: '2026-12-23',
    note: '',
    ...over,
  }
}

const slotItem = item({ type: 'slot', id: 1, title: 'Mathematics: Algebra', subtitle_kind: 'slot_now', minutes: 60, due_on: null })
const slotLater = item({ type: 'slot', id: 2, title: 'English', subtitle_kind: 'slot_at', minutes: 30, start_time: '18:30', due_on: null })
const unitItem = item({ type: 'unit', id: 7, title: 'Science: Cells', subtitle_kind: 'revise', due_on: '2026-12-20' })
const taskItem = item({ type: 'task', id: 9, title: 'Finish worksheet', minutes: 40, due_on: '2026-12-21' })

function setup(doNext: DoItem[], routes: (data: TodayData) => Record<string, () => Response> = () => ({})) {
  const data: TodayData = { ...sampleTodayBase, do_next: doNext }
  const fetchMock = stubApi({ '/api/me': () => jsonResponse(sampleMe), '/api/today': () => jsonResponse(data), ...routes(data) })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { fetchMock, data }
}

function saves(data: TodayData, index: number, done: boolean) {
  return () => {
    data.do_next[index].done = done
    return jsonResponse({ ok: true })
  }
}

function calls(fetchMock: ReturnType<typeof stubApi>, method: string, url: string) {
  return fetchMock.mock.calls.filter(([input, init]) => String(input) === url && init?.method === method)
}

afterEach(() => vi.unstubAllGlobals())

describe('DoNextList', () => {
  it('lists items in order with subtitles, minutes and counter', async () => {
    setup([slotItem, slotLater, unitItem, taskItem, item({ id: 10, title: 'Done thing', done: true })])
    const boxes = await screen.findAllByRole('checkbox')
    expect(boxes.map((box) => box.getAttribute('aria-labelledby'))).toHaveLength(5)
    expect(screen.getByRole('checkbox', { name: 'Mathematics: Algebra' })).toBeInTheDocument()
    expect(screen.getByText('On your timetable now')).toBeInTheDocument()
    expect(screen.getByText('On your timetable at 6:30 pm')).toBeInTheDocument()
    expect(screen.getByText('Revision was due 3 days ago')).toBeInTheDocument()
    expect(screen.getByText('Was due 2 days ago')).toBeInTheDocument()
    expect(screen.getByText('Due today')).toBeInTheDocument()
    expect(screen.getByText('40 min')).toBeInTheDocument()
    expect(screen.getByText('1 of 5 done')).toBeInTheDocument()
    expect(screen.getAllByText(/ min$/)).toHaveLength(3)
  })

  it('shows the empty message', async () => {
    setup([])
    expect(await screen.findByText('Nothing to do next. Add a task or plan your timetable.')).toBeInTheDocument()
  })

  it('ticking a slot sends PUT and checks at once', async () => {
    const { fetchMock } = setup([slotItem], (data) => ({ '/api/today/slots/1': saves(data, 0, true) }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Mathematics: Algebra' }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Mathematics: Algebra' })).toBeChecked())
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/api/today/slots/1')).toHaveLength(1))
    expect(JSON.parse(String(calls(fetchMock, 'PUT', '/api/today/slots/1')[0][1]?.body))).toEqual({ done: true })
  })

  it('ticking a unit sends POST revised and it cannot be unticked', async () => {
    const { fetchMock } = setup([unitItem], (data) => ({ '/api/units/7/revised': saves(data, 0, true) }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Science: Cells' }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Science: Cells' })).toBeChecked())
    expect(screen.getByRole('checkbox', { name: 'Science: Cells' })).toBeDisabled()
    expect(screen.getByText('Revised today')).toBeInTheDocument()
    await waitFor(() => expect(calls(fetchMock, 'POST', '/api/units/7/revised')).toHaveLength(1))
  })

  it('ticks and unticks a task', async () => {
    const { fetchMock } = setup([taskItem], (data) => ({ '/api/tasks/9': () => {
      const entry = data.do_next[0]
      entry.done = !entry.done
      return jsonResponse({ ok: true })
    } }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Finish worksheet' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/api/tasks/9')).toHaveLength(1))
    expect(JSON.parse(String(calls(fetchMock, 'PATCH', '/api/tasks/9')[0][1]?.body))).toEqual({ done: true })
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Finish worksheet' })).toBeChecked())
    fireEvent.click(screen.getByRole('checkbox', { name: 'Finish worksheet' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/api/tasks/9')).toHaveLength(2))
    expect(JSON.parse(String(calls(fetchMock, 'PATCH', '/api/tasks/9')[1][1]?.body))).toEqual({ done: false })
  })

  it('rolls back and shows an alert when saving fails', async () => {
    setup([taskItem], () => ({ '/api/tasks/9': () => errorResponse(500, 'SERVER') }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Finish worksheet' }))
    expect(await screen.findByText('Could not save. Try again.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Finish worksheet' })).not.toBeChecked())
  })
})
