import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import type { SubjectSummary } from '../api/subjects'
import { errorResponse, jsonResponse, stubApi } from '../testUtils'
import Subjects from './Subjects'

afterEach(() => vi.unstubAllGlobals())

const subject = (id: number, name: string, units_done: number, units_total: number): SubjectSummary => ({
  id,
  name,
  tips_key: 'general',
  target_grade: 'A',
  target_mark: 75,
  position: id,
  units_total,
  units_done,
})

const maths = subject(1, 'Mathematics', 14, 24)
const empty = subject(2, 'Art', 0, 0)

function renderSubjects() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <Subjects />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Subjects', () => {
  it('shows counts, target, bar and link', async () => {
    stubApi({ '/api/subjects': () => jsonResponse([maths, empty]) })
    renderSubjects()
    expect(await screen.findByText('14 of 24 units, target A')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Mathematics' })).toHaveAttribute('aria-valuenow', '58')
    expect(screen.getByRole('link', { name: /Mathematics/ })).toHaveAttribute('href', '/subjects/1')
  })

  it('shows the first unit prompt and an empty bar for 0 units', async () => {
    stubApi({ '/api/subjects': () => jsonResponse([empty]) })
    renderSubjects()
    expect(await screen.findByText('Add your first unit')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Art' })).toHaveAttribute('aria-valuenow', '0')
  })

  it('shows loading blocks then the empty state', async () => {
    stubApi({ '/api/subjects': () => jsonResponse([]) })
    renderSubjects()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(await screen.findByText('Add your first subject')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows an error with a retry button', async () => {
    let calls = 0
    stubApi({
      '/api/subjects': () => (calls++ === 0 ? errorResponse(500, 'SERVER') : jsonResponse([maths])),
    })
    renderSubjects()
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('14 of 24 units, target A')).toBeInTheDocument()
  })

  it('adds a subject and shows it in the list', async () => {
    const created = subject(3, 'Science', 0, 0)
    let list = [maths]
    const fetchMock = stubApi({})
    fetchMock.mockImplementation((_input, init) => {
      if (init?.method !== 'POST') return Promise.resolve(jsonResponse(list))
      list = [maths, created]
      return Promise.resolve(jsonResponse(created, 201))
    })
    renderSubjects()
    await screen.findByText('Mathematics')
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }))
    const dialog = screen.getByRole('dialog', { name: 'Add subject' })
    fireEvent.change(within(dialog).getByLabelText('Subject name'), { target: { value: ' Science ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Science')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(post[1]!.body as string)).toEqual({ name: 'Science', target_grade: 'A', target_mark: 75 })
    expect(new Headers(post[1]!.headers).get('X-Requested-With')).toBeTruthy()
  })

  it('shows the duplicate message under the name and keeps the input', async () => {
    const fetchMock = stubApi({ '/api/subjects': () => jsonResponse([maths]) })
    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(
        init?.method === 'POST' ? errorResponse(409, 'DUPLICATE_NAME', 'You already have this subject.') : jsonResponse([maths]),
      ),
    )
    renderSubjects()
    await screen.findByText('Mathematics')
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }))
    const input = screen.getByLabelText('Subject name')
    fireEvent.change(input, { target: { value: 'mathematics' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('You already have this subject.')).toBeInTheDocument()
    expect(input).toHaveValue('mathematics')
  })

  it('shows a save error and keeps what was typed', async () => {
    const fetchMock = stubApi({})
    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(init?.method === 'POST' ? errorResponse(500, 'SERVER') : jsonResponse([maths])),
    )
    renderSubjects()
    await screen.findByText('Mathematics')
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }))
    fireEvent.change(screen.getByLabelText('Subject name'), { target: { value: 'Drama' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Could not save. Check your internet and try again.')).toBeInTheDocument()
    expect(screen.getByLabelText('Subject name')).toHaveValue('Drama')
  })

  it('validates the name and closes on Escape', async () => {
    stubApi({ '/api/subjects': () => jsonResponse([maths]) })
    renderSubjects()
    await screen.findByText('Mathematics')
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Type a subject name.')).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
