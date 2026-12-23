import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Progress as ProgressData, SubjectMarks } from '../api/progress'
import { errorResponse, jsonResponse, stubApi } from '../testUtils'
import { MemoryRouter } from 'react-router'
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

const week: Pick<ProgressData, 'hours' | 'phone'> = {
  hours: {
    total_minutes: 840,
    goal_minutes: 1080,
    subjects: [
      { id: 1, name: 'Maths', minutes: 240 },
      { id: 2, name: 'Science', minutes: 210 },
      { id: 3, name: 'English', minutes: 0 },
    ],
  },
  phone: { this_week: 310, last_week: 430 },
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Progress />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date())

function calls(fetchMock: ReturnType<typeof stubApi>, method: string) {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === method)
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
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

  it('shows one mark big with a message and no chart', async () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Science' }))
    expect(screen.getByText('Add another mark to see your line.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Marks chart for Science')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Marks chart for Maths')).not.toBeInTheDocument()
    expect(screen.getAllByText('48').length).toBeGreaterThan(0)
  })

  it('shows the empty message and opens add with that subject', async () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'English' }))
    expect(screen.getByText('Add your last term marks to see your graph.')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('tabpanel')).getByRole('button', { name: 'Add marks' }))
    expect(screen.getByRole('dialog', { name: 'Add marks' })).toBeInTheDocument()
    expect(screen.getByLabelText('Subject')).toHaveValue('3')
  })

  it('header add uses the selected tab', async () => {
    stubApi({ '/api/progress': () => jsonResponse(data) })
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Science' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Add marks' })[0])
    expect(screen.getByLabelText('Subject')).toHaveValue('2')
  })

  it('tells a student with no subjects to add one first', async () => {
    stubApi({ '/api/progress': () => jsonResponse({ ...data, subjects: [] }) })
    renderPage()
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Add marks' }))
    expect(screen.getByText('Add a subject first, then you can add marks.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('adds a mark with today as the default date', async () => {
    const fetchMock = stubApi({ '/api/progress': () => jsonResponse(data), '/api/marks': () => jsonResponse({}, 201) })
    renderPage()
    await screen.findByRole('tab', { name: 'Maths' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Add marks' })[0])
    fill('Subject', '2')
    fill('Exam name', '  Term 2 ')
    fill('Mark (0 to 100)', '64')
    expect(screen.getByLabelText('Date')).toHaveValue(today)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const [post] = calls(fetchMock, 'POST')
    expect(post[0]).toBe('/api/marks')
    expect(JSON.parse(post[1]!.body as string)).toEqual({ subject_id: 2, exam_name: 'Term 2', taken_on: today, mark: 64 })
  })

  it('blocks bad values', async () => {
    const fetchMock = stubApi({ '/api/progress': () => jsonResponse(data) })
    renderPage()
    await screen.findByRole('tab', { name: 'Maths' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Add marks' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Type the exam name.')).toBeInTheDocument()
    expect(screen.getByText('Use a whole number from 0 to 100.')).toBeInTheDocument()
    fill('Exam name', 'Term 4')
    for (const value of ['101', '-1', '12.5']) {
      fill('Mark (0 to 100)', value)
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(await screen.findByText('Use a whole number from 0 to 100.')).toBeInTheDocument()
    }
    fill('Mark (0 to 100)', '50')
    fill('Date', '2999-01-01')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('The date cannot be in the future.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST')).toHaveLength(0)
  })

  it('opens a tapped row prefilled and saves with PATCH', async () => {
    const fetchMock = stubApi({ '/api/progress': () => jsonResponse(data), '/api/marks/2': () => jsonResponse({}) })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Term 2, 12 Aug 2026, 61' }))
    expect(screen.getByRole('dialog', { name: 'Edit marks' })).toBeInTheDocument()
    expect(screen.getByLabelText('Exam name')).toHaveValue('Term 2')
    expect(screen.getByLabelText('Date')).toHaveValue('2026-08-12')
    expect(screen.getByLabelText('Mark (0 to 100)')).toHaveValue('61')
    fill('Mark (0 to 100)', '66')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const [patch] = calls(fetchMock, 'PATCH')
    expect(patch[0]).toBe('/api/marks/2')
    expect(JSON.parse(patch[1]!.body as string)).toEqual({ subject_id: 1, exam_name: 'Term 2', taken_on: '2026-08-12', mark: 66 })
  })

  it('asks before deleting', async () => {
    const fetchMock = stubApi({
      '/api/progress': () => jsonResponse(data),
      '/api/marks/2': () => new Response(null, { status: 204 }),
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Term 2, 12 Aug 2026, 61' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete Term 2 mark?')).toBeInTheDocument()
    expect(calls(fetchMock, 'DELETE')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE')).toHaveLength(1))
    expect(calls(fetchMock, 'DELETE')[0][0]).toBe('/api/marks/2')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows a server error and keeps the sheet open', async () => {
    stubApi({
      '/api/progress': () => jsonResponse(data),
      '/api/marks': () => errorResponse(422, 'INVALID', 'The date cannot be in the future.'),
    })
    renderPage()
    await screen.findByRole('tab', { name: 'Maths' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Add marks' })[0])
    fill('Exam name', 'Term 4')
    fill('Mark (0 to 100)', '70')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The date cannot be in the future.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('Exam name')).toHaveValue('Term 4')
    expect(screen.getByLabelText('Mark (0 to 100)')).toHaveValue('70')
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

  describe('this week panels', () => {
    const open = async (extra: Partial<ProgressData>) => {
      stubApi({ '/api/progress': () => jsonResponse({ ...data, ...week, ...extra }) })
      renderPage()
      return within(await screen.findByRole('region', { name: 'This week' }))
    }

    it('shows hours total, goal, rows and bars', async () => {
      const panel = await open({})
      await panel.findByText('14 h of 18 h')
      const rows = panel.getAllByRole('listitem')
      expect(rows.map((row) => row.textContent)).toEqual(['Maths4 h', 'Science3.5 h', 'English0 h'])
      const bars = panel.getAllByTestId('hours-bar').map((bar) => (bar.firstChild as HTMLElement).style.width)
      expect(bars).toEqual(['100%', '87.5%', '0%'])
    })

    it('shows phone time and a calmer comparison', async () => {
      const panel = await open({})
      expect(await panel.findByText('5 h 10 min')).toBeInTheDocument()
      expect(panel.getByText('2 h less than last week')).toBeInTheDocument()
    })

    it('shows more and same phone lines', async () => {
      let panel = await open({ phone: { this_week: 100, last_week: 60 } })
      expect(await panel.findByText('40 min more than last week')).toBeInTheDocument()
      cleanup()
      panel = await open({ phone: { this_week: 60, last_week: 60 } })
      expect(await panel.findByText('Same as last week')).toBeInTheDocument()
    })

    it('shows Study more as a link with the reason', async () => {
      let panel = await open({ study_more: { subject_id: 4, name: 'History', latest_mark: 40, week_minutes: 30 } })
      const link = await panel.findByRole('link', { name: /History/ })
      expect(link).toHaveAttribute('href', '/subjects/4')
      expect(link).toHaveTextContent('Study moreHistoryLow marks, few hours')
      cleanup()
      panel = await open({ study_more: { subject_id: 4, name: 'History', latest_mark: 40, week_minutes: 90 } })
      expect(await panel.findByText('Lowest latest mark')).toBeInTheDocument()
    })

    it('hides Study more when there is none', async () => {
      const panel = await open({})
      await panel.findByText('14 h of 18 h')
      expect(panel.queryByRole('link')).not.toBeInTheDocument()
    })
  })
})
