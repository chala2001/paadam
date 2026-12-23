import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { errorResponse, jsonResponse, renderApp, sampleMe, stubApi } from '../testUtils'

afterEach(() => vi.unstubAllGlobals())

const me = { ...sampleMe, grade: 12, exam_date: '2027-03-01', my_words: '9 As', daily_study_minutes: 180 }

function open(meBody = me, patch: () => Response = () => jsonResponse(meBody)) {
  const fetchMock = stubApi({
    '/api/me': () => jsonResponse(meBody),
    '/api/auth/logout': () => new Response(null, { status: 204 }),
  })
  const base = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((input, init) =>
    init?.method === 'PATCH' ? Promise.resolve(patch()) : base(input, init),
  )
  renderApp('/settings')
  return fetchMock
}

const calls = (fetchMock: ReturnType<typeof open>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === method)

const field = (name: string) => screen.findByLabelText(name)
const change = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } })

describe('Settings', () => {
  it('prefills the form and shows hours', async () => {
    open()
    expect(await field('My words')).toHaveValue('9 As')
    expect(screen.getByLabelText('Exam date (optional)')).toHaveValue('2027-03-01')
    expect(screen.getByLabelText('Daily study time (minutes)')).toHaveValue(180)
    expect(screen.getByLabelText('Daily phone limit (minutes)')).toHaveValue(60)
    expect(screen.getByText('180 min, 3 h')).toBeInTheDocument()
    expect(screen.getByText('4 of 160')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Grade 12' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
  })

  it('sends only changed fields and shows Saved', async () => {
    const fetchMock = open()
    change(await field('Daily phone limit (minutes)'), '90')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(JSON.parse(calls(fetchMock, 'PATCH')[0][1]!.body as string)).toEqual({ daily_phone_minutes: 90 })
  })

  it('sends null when the exam date is cleared', async () => {
    const fetchMock = open()
    change(await field('Exam date (optional)'), '')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH')).toHaveLength(1))
    expect(JSON.parse(calls(fetchMock, 'PATCH')[0][1]!.body as string)).toEqual({ exam_date: null })
  })

  it('blocks values outside the allowed ranges', async () => {
    const fetchMock = open()
    change(await field('Daily study time (minutes)'), '10')
    change(screen.getByLabelText('Daily phone limit (minutes)'), '901')
    change(screen.getByLabelText('My words'), 'a'.repeat(161))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Use a whole number from 15 to 900.')).toBeInTheDocument()
    expect(screen.getByText('Use a whole number from 0 to 900.')).toBeInTheDocument()
    expect(screen.getByText('Use 160 letters or fewer.')).toBeInTheDocument()
    expect(calls(fetchMock, 'PATCH')).toHaveLength(0)
  })

  it('shows the server message and keeps what was typed', async () => {
    open(me, () => errorResponse(422, 'INVALID', 'Exam date is too far away.'))
    const input = await field('Daily phone limit (minutes)')
    change(input, '90')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Exam date is too far away.')
    expect(input).toHaveValue(90)
  })

  it('shows access end date or No end date', async () => {
    open({ ...me, access_ends_on: '2027-06-30' })
    expect(await screen.findByText('Access ends on 30 Jun 2027')).toBeInTheDocument()
  })

  it('shows No end date when access never ends', async () => {
    open()
    expect(await screen.findByText('No end date')).toBeInTheDocument()
  })

  it('enables delete only after DELETE is typed, then goes to login', async () => {
    const fetchMock = open()
    const button = await screen.findByRole('button', { name: 'Delete my data' })
    expect(button).toBeDisabled()
    const input = screen.getByLabelText('Type DELETE to confirm')
    change(input, 'delete')
    expect(button).toBeDisabled()
    change(input, 'DELETE')
    expect(button).toBeEnabled()
    fetchMock.mockImplementation((url, init) =>
      init?.method === 'DELETE'
        ? Promise.resolve(new Response(null, { status: 204 }))
        : Promise.resolve(url === '/api/me' ? errorResponse(401, 'UNAUTHORIZED') : jsonResponse({ contact_text: '', test_login: false })),
    )
    fireEvent.click(button)
    await waitFor(() => expect(calls(fetchMock, 'DELETE')).toHaveLength(1))
    const [url, init] = calls(fetchMock, 'DELETE')[0]
    expect(url).toBe('/api/me')
    expect(JSON.parse(init!.body as string)).toEqual({ confirm: 'DELETE' })
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Settings' })).not.toBeInTheDocument())
  })

  it('still logs out', async () => {
    const fetchMock = open()
    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(calls(fetchMock, 'POST')).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Settings' })).not.toBeInTheDocument())
  })
})
