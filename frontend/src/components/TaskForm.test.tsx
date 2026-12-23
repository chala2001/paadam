import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { errorResponse, jsonResponse, sampleMe, sampleTodayBase, stubApi } from '../testUtils'
import type { DoItem } from '../api/today'
import Today from '../pages/Today'

const subjects = [{ id: 3, name: 'Maths' }]
const task: DoItem = {
  type: 'task',
  id: 9,
  title: 'Maths: Finish worksheet',
  subtitle_kind: 'task',
  minutes: 40,
  done: false,
  subject_id: 3,
  start_time: null,
  end_time: null,
  due_on: '2026-12-25',
  note: '',
}

function setup(doNext: DoItem[], routes: Record<string, () => Response> = {}) {
  const fetchMock = stubApi({
    '/api/me': () => jsonResponse(sampleMe),
    '/api/today': () => jsonResponse({ ...sampleTodayBase, do_next: doNext }),
    '/api/subjects': () => jsonResponse(subjects),
    ...routes,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

function calls(fetchMock: ReturnType<typeof stubApi>, method: string, url: string) {
  return fetchMock.mock.calls.filter(([input, init]) => String(input) === url && init?.method === method)
}
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body))

afterEach(() => vi.unstubAllGlobals())

describe('task form', () => {
  it('adds a task with today as the default due date', async () => {
    const fetchMock = setup([])
    fireEvent.click(await screen.findByRole('button', { name: 'Add task' }))
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Read chapter' } })
    expect(screen.getByLabelText('Due date')).toHaveValue('2026-12-23')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/api/tasks')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/api/tasks')[0])).toEqual({
      title: 'Read chapter',
      subject_id: null,
      minutes: null,
      due_on: '2026-12-23',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('sends subject and minutes when filled', async () => {
    const fetchMock = setup([])
    fireEvent.click(await screen.findByRole('button', { name: 'Add task' }))
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Read' } })
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('Minutes (optional)'), { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/api/tasks')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/api/tasks')[0])).toMatchObject({ subject_id: 3, minutes: 25 })
  })

  it('blocks an empty title and zero minutes', async () => {
    const fetchMock = setup([])
    fireEvent.click(await screen.findByRole('button', { name: 'Add task' }))
    await screen.findByLabelText('Title')
    fireEvent.change(screen.getByLabelText('Minutes (optional)'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Type a title.')).toBeInTheDocument()
    expect(screen.getByText('Use a whole number from 1 to 600.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/api/tasks')).toHaveLength(0)
  })

  it('opens the edit form with the raw title and sends PATCH', async () => {
    const fetchMock = setup([task])
    fireEvent.click(await screen.findByRole('button', { name: 'Edit task Maths: Finish worksheet' }))
    const title = await screen.findByLabelText('Title')
    expect(title).toHaveValue('Finish worksheet')
    expect(screen.getByLabelText('Subject')).toHaveValue('3')
    expect(screen.getByLabelText('Minutes (optional)')).toHaveValue('40')
    expect(screen.getByLabelText('Due date')).toHaveValue('2026-12-25')
    fireEvent.change(title, { target: { value: 'Finish it' } })
    fireEvent.change(screen.getByLabelText('Minutes (optional)'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/api/tasks/9')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/api/tasks/9')[0])).toEqual({
      title: 'Finish it',
      subject_id: null,
      minutes: null,
      due_on: '2026-12-25',
    })
  })

  it('deletes after confirming', async () => {
    const fetchMock = setup([task])
    fireEvent.click(await screen.findByRole('button', { name: 'Edit task Maths: Finish worksheet' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete the task Finish worksheet?')).toBeInTheDocument()
    expect(calls(fetchMock, 'DELETE', '/api/tasks/9')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/api/tasks/9')).toHaveLength(1))
  })

  it('shows the server error', async () => {
    setup([], { '/api/tasks': () => errorResponse(422, 'INVALID', 'Title is not allowed.') })
    fireEvent.click(await screen.findByRole('button', { name: 'Add task' }))
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Bad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Title is not allowed.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('ticking a task sends PATCH done and does not open the form', async () => {
    const fetchMock = setup([task])
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Maths: Finish worksheet' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/api/tasks/9')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/api/tasks/9')[0])).toEqual({ done: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
