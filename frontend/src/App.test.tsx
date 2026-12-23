import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import { errorResponse, jsonResponse, renderApp, sampleConfig, sampleMe, stubApi } from './testUtils'

const renderAt = renderApp

beforeEach(() => {
  stubApi({ '/api/me': () => jsonResponse(sampleMe), '/api/config': () => jsonResponse(sampleConfig) })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('App routes', () => {
  it('renders five menu links and marks the active one', async () => {
    renderAt('/timetable')
    await screen.findAllByRole('navigation', { name: 'Main menu' })
    const menus = screen.getAllByRole('navigation', { name: 'Main menu' })
    const links = menus[0].querySelectorAll('a')
    expect(links).toHaveLength(5)
    expect(screen.getAllByRole('link', { name: 'Timetable' })[0]).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByRole('link', { name: 'Today' })[0]).not.toHaveAttribute('aria-current')
  })

  it('shows not found for an unknown path', async () => {
    renderAt('/nope')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Today' })).toHaveAttribute('href', '/')
  })

  it('has no menu on the login page', async () => {
    stubApi({ '/api/me': () => errorResponse(401, 'NOT_LOGGED_IN'), '/api/config': () => jsonResponse(sampleConfig) })
    renderAt('/login')
    expect(await screen.findByRole('heading', { name: 'Know what to study next' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('shows the waking up message only after 3 seconds', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    renderAt('/')
    await act(() => vi.advanceTimersByTimeAsync(2900))
    expect(screen.queryByText('Waking up, please wait.')).not.toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(screen.getByText('Waking up, please wait.')).toBeInTheDocument()
  })
})
