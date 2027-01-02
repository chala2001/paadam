import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { errorResponse, jsonResponse, renderApp, sampleConfig, sampleMe, stubApi, stubPush } from '../testUtils'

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
        : Promise.resolve(url === '/api/me' ? errorResponse(401, 'UNAUTHORIZED') : jsonResponse({ contact_text: '', test_login: false, push_key: '' })),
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

function openReminders(routes: Record<string, () => Response> = {}, patch?: () => Response) {
  let current = me
  const fetchMock = stubApi({
    '/api/me': () => jsonResponse(current),
    '/api/config': () => jsonResponse({ ...sampleConfig, push_key: 'AQID' }),
    ...routes,
  })
  const base = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((input, init) => {
    if (init?.method !== 'PATCH') return base(input, init)
    if (patch) return Promise.resolve(patch())
    current = { ...current, ...JSON.parse(init.body as string) }
    return Promise.resolve(jsonResponse(current))
  })
  renderApp('/settings')
  return fetchMock
}

const button = (name: string) => screen.findByRole('button', { name })

describe('Settings reminders', () => {
  it('is hidden when push is not enabled', async () => {
    stubPush()
    const fetchMock = open()
    await field('My words')
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url === '/api/config')).toBe(true))
    expect(screen.queryByRole('heading', { name: 'Reminders' })).not.toBeInTheDocument()
  })

  it('says when the browser cannot show reminders', async () => {
    openReminders()
    expect(await screen.findByText('This browser cannot show reminders.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Turn on' })).not.toBeInTheDocument()
  })

  it('asks iPhone users to add the app to the Home Screen', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })
    openReminders()
    expect(
      await screen.findByText('Add Paadam to your Home Screen first, then open it from there'),
    ).toBeInTheDocument()
  })

  it('says when notifications are blocked', async () => {
    stubPush({ permission: 'denied' })
    openReminders()
    expect(await screen.findByText(/Notifications are blocked/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Turn on' })).not.toBeInTheDocument()
  })

  it('turns reminders on and off', async () => {
    const push = stubPush({ permission: 'default' })
    const fetchMock = openReminders({
      '/api/push/subscriptions': () => new Response(null, { status: 204 }),
      '/api/push/unsubscribe': () => new Response(null, { status: 204 }),
    })
    fireEvent.click(await button('Turn on'))
    fireEvent.click(await button('Turn off'))
    expect(await button('Turn on')).toBeInTheDocument()
    expect(push.subscription.unsubscribe).toHaveBeenCalled()
    expect(calls(fetchMock, 'POST').map(([url]) => url)).toEqual([
      '/api/push/subscriptions',
      '/api/push/unsubscribe',
    ])
  })

  it('shows an error when turning on fails', async () => {
    stubPush()
    openReminders({ '/api/push/subscriptions': () => errorResponse(422, 'INVALID', 'Bad subscription.') })
    fireEvent.click(await button('Turn on'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Bad subscription.')
    expect(await button('Turn on')).toBeInTheDocument()
  })

  it('sends a test', async () => {
    stubPush({ subscribed: true })
    openReminders({ '/api/push/test': () => jsonResponse({ sent: 1 }) })
    fireEvent.click(await button('Send a test'))
    expect(await screen.findByText('Test sent.')).toBeInTheDocument()
  })

  it('shows why a test failed', async () => {
    stubPush({ subscribed: true })
    openReminders({ '/api/push/test': () => errorResponse(409, 'NO_DEVICE', 'No device is set up.') })
    fireEvent.click(await button('Send a test'))
    expect(await screen.findByRole('alert')).toHaveTextContent('No device is set up.')
  })

  it('saves each switch at once and keeps unsaved form edits', async () => {
    stubPush()
    const fetchMock = openReminders()
    change(await field('My words'), 'not saved yet')
    const toggle = await screen.findByRole('switch', { name: 'Evening nudge' })
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    await waitFor(() => expect(calls(fetchMock, 'PATCH')).toHaveLength(1))
    await waitFor(() => expect(toggle).toBeEnabled())
    await waitFor(() => expect(toggle).not.toBeChecked())
    expect(screen.getAllByRole('switch')).toHaveLength(4)
    expect(calls(fetchMock, 'PATCH').map(([, init]) => JSON.parse(init!.body as string))).toEqual([
      { push_evening: false },
    ])
    expect(screen.getByLabelText('My words')).toHaveValue('not saved yet')
  })

  it('puts a switch back when saving fails', async () => {
    stubPush()
    openReminders({}, () => errorResponse(500, 'SERVER', 'Server problem.'))
    const toggle = await screen.findByRole('switch', { name: 'Phone limit passed' })
    fireEvent.click(toggle)
    expect(await screen.findByRole('alert')).toHaveTextContent('Server problem.')
    expect(toggle).toBeChecked()
  })
})

describe('Settings log out with reminders', () => {
  it.each([
    ['works', () => new Response(null, { status: 204 })],
    ['fails', () => errorResponse(500, 'SERVER')],
  ])('forgets this device first and logs out when that %s', async (_name, unsubscribe) => {
    const push = stubPush({ subscribed: true })
    const fetchMock = openReminders({
      '/api/push/unsubscribe': unsubscribe,
      '/api/auth/logout': () => new Response(null, { status: 204 }),
    })
    fireEvent.click(await button('Log out'))
    await waitFor(() =>
      expect(calls(fetchMock, 'POST').map(([url]) => url)).toEqual(['/api/push/unsubscribe', '/api/auth/logout']),
    )
    expect(push.subscription.unsubscribe).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Settings' })).not.toBeInTheDocument())
  })
})
