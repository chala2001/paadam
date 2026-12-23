import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Progress as ProgressData, SubjectMarks } from '../api/progress'
import { errorResponse, jsonResponse, stubApi } from '../testUtils'
import Progress from './Progress'

afterEach(() => vi.unstubAllGlobals())

const mark = (id: number, subject_id: number, exam_name: string, taken_on: string, value: number) => ({
  id,
  subject_id,
  exam_name,
  taken_on,
  mark: value,
})

const subjects: SubjectMarks[] = [
  {
    id: 1,
    name: 'Maths',
    target_grade: 'A',
    target_mark: 75,
    marks: [
      mark(1, 1, 'Term 1', '2026-04-10', 52),
      mark(2, 1, 'Term 2', '2026-08-12', 61),
      mark(3, 1, 'Term 3', '2026-12-12', 70),
    ],
  },
  { id: 2, name: 'Science', target_grade: 'B', target_mark: 65, marks: [mark(4, 2, 'Term 1', '2026-04-11', 48)] },
  { id: 3, name: 'English', target_grade: 'A', target_mark: 75, marks: [] },
]

const data: ProgressData = {
  subjects,
  hours: { total_minutes: 0, goal_minutes: 0, subjects: [] },
  phone: { this_week: 0, last_week: 0 },
  study_more: null,
}

function renderPage(onAdd = vi.fn(), onSelectMark = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Progress onAdd={onAdd} onSelectMark={onSelectMark} />
    </QueryClientProvider>,
  )
  return { onAdd, onSelectMark }
}

describe('Progress page', () => {
  it('shows a tab for every subject', async () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'My progress' })).toBeInTheDocument()
    const tabs = within(await screen.findByRole('tablist', { name: 'Subjects' })).getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Maths', 'Science', 'English'])
    expect(screen.getByRole('region', { name: 'This week' })).toBeInTheDocument()
  })

  it('shows the chart wrapper and the list in date order for many marks', async () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    renderPage()
    expect(await screen.findByLabelText('Marks chart for Maths')).toBeInTheDocument()
    const rows = within(screen.getByRole('list', { name: 'Marks for Maths' })).getAllByRole('button')
    expect(rows.map((row) => row.textContent)).toEqual([
      'Term 110 Apr 202652',
      'Term 212 Aug 202661',
      'Term 312 Dec 202670',
    ])
  })

  it('calls the select handler when a row is tapped', async () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    const { onSelectMark } = renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Term 2, 12 Aug 2026, 61' }))
    expect(onSelectMark).toHaveBeenCalledWith(subjects[0].marks[1])
  })

  it('shows one mark big with a message and no chart', async () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Science' }))
    expect(screen.getByText('Add another mark to see your line.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Marks chart for Science')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Marks chart for Maths')).not.toBeInTheDocument()
    expect(screen.getAllByText('48').length).toBeGreaterThan(0)
  })

  it('shows the empty message and adds marks for that subject', async () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    const { onAdd } = renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'English' }))
    expect(screen.getByText('Add your last term marks to see your graph.')).toBeInTheDocument()
    const panel = screen.getByRole('tabpanel')
    fireEvent.click(within(panel).getByRole('button', { name: 'Add marks' }))
    expect(onAdd).toHaveBeenCalledWith(3)
  })

  it('shows a loading state', () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    renderPage()
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('shows an error with a retry', async () => {
    stubApi({ '/api/progress': () => errorResponse(500, 'SERVER_ERROR') })
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your progress.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
