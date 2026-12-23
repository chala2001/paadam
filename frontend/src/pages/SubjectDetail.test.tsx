import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { Note, SubjectDetail as Detail, Unit } from '../api/subjects'
import { errorResponse, jsonResponse, stubApi } from '../testUtils'
import SubjectDetail from './SubjectDetail'

afterEach(() => vi.unstubAllGlobals())

const unit = (id: number, name: string, status: Unit['status'], next_revise_on: string | null = null): Unit => ({
  id,
  subject_id: 1,
  name,
  status,
  revise_step: status === 'revise' ? 1 : 0,
  next_revise_on,
  position: id,
})

const note: Note = { id: 5, subject_id: 1, kind: 'mistake', title: 'Signs', body: 'Line one\nLine two', updated_at: '2026-12-20T10:00:00Z' }

const detail = (overrides: Partial<Detail> = {}): Detail => ({
  subject: {
    id: 1,
    name: 'Mathematics',
    tips_key: 'maths',
    target_grade: 'A',
    target_mark: 75,
    position: 1,
    units_total: 2,
    units_done: 0,
  },
  units: [unit(1, 'Fractions', 'todo'), unit(2, 'Factors', 'revise', '2026-12-24')],
  notes: [note],
  tips: ['Do a few questions every day.', 'Show every step.'],
  last_mark: 68,
  week_minutes: 90,
  ...overrides,
})

function renderPage(path = '/subjects/1') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/subjects/:id" element={<SubjectDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function stubDetail(data: Detail, handle?: (method: string, url: string, body: unknown) => Response | undefined) {
  const fetchMock = stubApi({})
  fetchMock.mockImplementation((input, init) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(init.body as string) : undefined
    const custom = handle?.(method, String(input), body)
    if (custom) return Promise.resolve(custom)
    return Promise.resolve(method === 'GET' ? jsonResponse(data) : jsonResponse({}))
  })
  return fetchMock
}

describe('SubjectDetail', () => {
  it('shows the header with target, last mark and week time', async () => {
    stubDetail(detail())
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Mathematics' })).toBeInTheDocument()
    expect(screen.getByText('Target')).toHaveTextContent('Target A')
    expect(screen.getByText('Last mark')).toHaveTextContent('Last mark 68')
    expect(screen.getByText('This week')).toHaveTextContent('This week 1 h 30 min')
    expect(screen.getByRole('link', { name: /My subjects/ })).toHaveAttribute('href', '/subjects')
  })

  it('hides the last mark when there is none', async () => {
    stubDetail(detail({ last_mark: null, week_minutes: 0 }))
    renderPage()
    await screen.findByText('Target')
    expect(screen.queryByText('Last mark')).not.toBeInTheDocument()
    expect(screen.getByText('This week')).toHaveTextContent('This week 0 min')
  })

  it('shows units with the revise date and moves to the next status at once', async () => {
    const data = detail()
    const fetchMock = stubDetail(data, (method, _url, body) => {
      if (method !== 'PATCH') return undefined
      data.units[0] = { ...data.units[0], ...(body as object) }
      return jsonResponse(data.units[0])
    })
    renderPage()
    expect(await screen.findByText('Revise on 24 Dec')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Fractions: To do/ }))
    expect(await screen.findByRole('button', { name: /^Fractions: Learning/ })).toBeInTheDocument()
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(true))
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!
    expect(String(patch[0])).toBe('/api/units/1')
    expect(JSON.parse(patch[1]!.body as string)).toEqual({ status: 'learning' })
  })

  it('rolls back the status when saving fails', async () => {
    stubDetail(detail(), (method) => (method === 'PATCH' ? errorResponse(500, 'SERVER') : undefined))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Fractions: To do/ }))
    expect(await screen.findByRole('button', { name: /^Fractions: To do/ })).toBeInTheDocument()
  })

  it('adds a unit', async () => {
    let data = detail()
    const fetchMock = stubDetail(data)
    fetchMock.mockImplementation((_input, init) => {
      if (init?.method === 'POST') {
        data = { ...data, units: [...data.units, unit(9, JSON.parse(init.body as string).name, 'todo')] }
        return Promise.resolve(jsonResponse(data.units[2], 201))
      }
      return Promise.resolve(jsonResponse(data))
    })
    renderPage()
    await screen.findByText('Fractions')
    fireEvent.click(screen.getByRole('button', { name: 'Add unit' }))
    const dialog = screen.getByRole('dialog', { name: 'Add unit' })
    expect(within(dialog).getByLabelText('Unit name')).toHaveFocus()
    fireEvent.change(within(dialog).getByLabelText('Unit name'), { target: { value: ' Algebra ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Algebra')).toBeInTheDocument()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(String(post[0])).toBe('/api/subjects/1/units')
    expect(JSON.parse(post[1]!.body as string)).toEqual({ name: 'Algebra' })
  })

  it('asks before deleting a unit and names it', async () => {
    const fetchMock = stubDetail(detail())
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Fractions' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete the unit Fractions?')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true))
    expect(String(fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')![0])).toBe('/api/units/1')
  })

  it('shows notes and posts a new one', async () => {
    const fetchMock = stubDetail(detail())
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'My notes' }))
    expect(screen.getByText('Signs')).toBeInTheDocument()
    expect(screen.getByText('Mistake')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Write a note' }))
    const dialog = screen.getByRole('dialog', { name: 'Write a note' })
    fireEvent.click(within(dialog).getByLabelText('Plan'))
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Week plan' } })
    fireEvent.change(within(dialog).getByLabelText('Details'), { target: { value: 'One paper' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true))
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(String(post[0])).toBe('/api/subjects/1/notes')
    expect(JSON.parse(post[1]!.body as string)).toEqual({ kind: 'plan', title: 'Week plan', body: 'One paper' })
  })

  it('lists the study tips and moves between tabs with arrow keys', async () => {
    stubDetail(detail())
    renderPage()
    const units = await screen.findByRole('tab', { name: 'Units' })
    fireEvent.keyDown(units, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'My notes' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(screen.getByRole('tab', { name: 'My notes' }), { key: 'ArrowRight' })
    expect(screen.getByRole('heading', { name: 'How to study Mathematics' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Do a few questions every day.',
      'Show every step.',
    ])
  })

  it('shows not found with a link back', async () => {
    stubApi({ '/api/subjects/7': () => errorResponse(404, 'NOT_FOUND') })
    renderPage('/subjects/7')
    expect(await screen.findByText('We could not find this subject.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'My subjects' })).toHaveAttribute('href', '/subjects')
  })

  it('links Study now to focus for this subject', async () => {
    stubDetail(detail())
    renderPage()
    expect(await screen.findByRole('link', { name: 'Study Mathematics now' })).toHaveAttribute('href', '/focus?subject=1')
  })
})
