import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'

import { errorResponse, jsonResponse, renderApp, sampleConfig, sampleMe, stubApi } from '../testUtils'

afterEach(() => vi.unstubAllGlobals())

const loggedOut = () => errorResponse(401, 'NOT_LOGGED_IN')

describe('Login', () => {
  it('shows the test buttons when test login is on', async () => {
    stubApi({ '/api/me': loggedOut, '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/login')
    expect(await screen.findByRole('button', { name: 'Log in as Test student A' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in as Test student B' })).toBeInTheDocument()
  })

  it('hides the test buttons when test login is off', async () => {
    stubApi({
      '/api/me': loggedOut,
      '/api/config': () => jsonResponse({ ...sampleConfig, test_login: false }),
    })
    renderApp('/login')
    expect(await screen.findByText('Google sign-in is coming soon.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('posts the chosen student with the request header', async () => {
    const fetchMock = stubApi({
      '/api/me': loggedOut,
      '/api/config': () => jsonResponse(sampleConfig),
      '/api/auth/test-login': () => jsonResponse(sampleMe),
    })
    renderApp('/login')
    fireEvent.click(await screen.findByRole('button', { name: 'Log in as Test student A' }))
    await waitFor(() => expect(screen.getByRole('link', { name: 'Hi Nimali' })).toBeInTheDocument())
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/auth/test-login')!
    const init = call[1] as RequestInit
    expect(init.body).toBe('{"student":"a"}')
    expect(new Headers(init.headers).get('X-Requested-With')).toBeTruthy()
  })

  it('shows the not active message with the contact text', async () => {
    stubApi({
      '/api/me': loggedOut,
      '/api/config': () => jsonResponse(sampleConfig),
      '/api/auth/test-login': () => errorResponse(403, 'NOT_ACTIVE'),
    })
    renderApp('/login')
    fireEvent.click(await screen.findByRole('button', { name: 'Log in as Test student B' }))
    expect(await screen.findByText('This Gmail is not active yet.')).toBeInTheDocument()
    expect(screen.getByText('Contact us to get access.')).toBeInTheDocument()
  })

  it('sends a blocked student from a page to login with the not active message', async () => {
    stubApi({
      '/api/me': () => errorResponse(403, 'NOT_ACTIVE'),
      '/api/config': () => jsonResponse(sampleConfig),
    })
    renderApp('/timetable')
    expect(await screen.findByText('This Gmail is not active yet.')).toBeInTheDocument()
  })
})
