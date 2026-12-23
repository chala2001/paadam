import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { errorResponse, jsonResponse, renderApp, sampleMe, stubApi } from '../testUtils'

afterEach(() => vi.unstubAllGlobals())

const sub = (name: string, tips_key = 'general') => ({ name, tips_key })
const olPresets = {
  level: 'ol',
  core: [sub('Buddhism', 'memory'), sub('Sinhala', 'language'), sub('English', 'language')],
  options: [sub('Commerce'), sub('ICT')],
}
const alPresets = {
  level: 'al',
  groups: [
    { name: 'Physical science', subjects: [sub('Combined Maths'), sub('Physics'), sub('Chemistry')] },
    { name: 'Arts', subjects: [] },
  ],
  common: [sub('General English'), sub('Common General Test')],
}

const routes = (extra: Record<string, () => Response> = {}) => ({
  '/api/me': () => jsonResponse({ ...sampleMe, setup_done: false }),
  '/api/presets?grade=11': () => jsonResponse(olPresets),
  '/api/presets?grade=13': () => jsonResponse(alPresets),
  ...extra,
})

const chosenList = () => screen.getByRole('heading', { name: 'My subjects' }).parentElement!.parentElement!

async function openSetup(extra?: Record<string, () => Response>) {
  const fetchMock = stubApi(routes(extra))
  renderApp('/setup')
  await screen.findByRole('button', { name: 'Grade 11, O/L' })
  return fetchMock
}

describe('Setup', () => {
  it('fills the O/L core subjects and shows the count', async () => {
    await openSetup()
    fireEvent.click(screen.getByRole('button', { name: 'Grade 11, O/L' }))
    expect(await screen.findByText('Buddhism')).toBeInTheDocument()
    expect(screen.getByText('3 chosen')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Grade 11, O/L' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('fills an A/L group plus the common subjects', async () => {
    await openSetup()
    fireEvent.click(screen.getByRole('button', { name: 'Grade 13, A/L' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Physical science' }))
    expect(screen.getByText('5 chosen')).toBeInTheDocument()
    expect(within(chosenList()).getByText('Common General Test')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Arts' }))
    expect(screen.getByText('2 chosen')).toBeInTheDocument()
  })

  it('removes and adds subjects', async () => {
    await openSetup()
    fireEvent.click(screen.getByRole('button', { name: 'Grade 11, O/L' }))
    await screen.findByText('Buddhism')
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Buddhism' }))
    expect(screen.getByText('2 chosen')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add Commerce' }))
    fireEvent.change(screen.getByLabelText('New subject'), { target: { value: 'Drama' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }))
    expect(screen.getByText('4 chosen')).toBeInTheDocument()
  })

  it('shows an error for a duplicate name', async () => {
    await openSetup()
    fireEvent.click(screen.getByRole('button', { name: 'Grade 11, O/L' }))
    await screen.findByText('Buddhism')
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    fireEvent.change(screen.getByLabelText('New subject'), { target: { value: ' sinhala ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add subject' }))
    expect(await screen.findByText('This subject is already in your list.')).toBeInTheDocument()
    expect(screen.getByText('3 chosen')).toBeInTheDocument()
  })

  it('posts the setup body and lands on Today', async () => {
    const fetchMock = await openSetup({
      '/api/setup': () => jsonResponse({ ...sampleMe, grade: 11, setup_done: true }),
    })
    fireEvent.click(screen.getByRole('button', { name: 'Grade 11, O/L' }))
    await screen.findByText('Buddhism')
    fireEvent.change(screen.getByLabelText('My goal, in my own words'), { target: { value: '9 As.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and start' }))
    await waitFor(() => expect(screen.getByRole('link', { name: 'Hi Nimali' })).toBeInTheDocument())
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/setup')!
    const init = call[1] as RequestInit
    expect(JSON.parse(init.body as string)).toEqual({
      grade: 11,
      exam_date: null,
      my_words: '9 As.',
      subjects: olPresets.core,
    })
    expect(new Headers(init.headers).get('X-Requested-With')).toBeTruthy()
  })

  it('blocks submit with no subjects', async () => {
    const fetchMock = await openSetup()
    fireEvent.click(screen.getByRole('button', { name: 'Grade 13, A/L' }))
    await screen.findByRole('button', { name: 'Arts' })
    fireEvent.click(screen.getByRole('button', { name: 'Save and start' }))
    expect(await screen.findByText('Choose at least 1 subject.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/setup')).toBe(false)
  })

  it('shows the server error message', async () => {
    await openSetup({ '/api/setup': () => errorResponse(422, 'INVALID', 'Check your details.') })
    fireEvent.click(screen.getByRole('button', { name: 'Grade 11, O/L' }))
    await screen.findByText('Buddhism')
    fireEvent.click(screen.getByRole('button', { name: 'Save and start' }))
    expect(await screen.findByText('Check your details.')).toBeInTheDocument()
  })
})
