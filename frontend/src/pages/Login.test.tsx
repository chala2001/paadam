import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { fireEvent, screen, waitFor } from '@testing-library/react'

import { errorResponse, jsonResponse, renderApp, sampleConfig, sampleMe, stubApi } from '../testUtils'

vi.mock('@react-oauth/google', () => ({
  GoogleOAuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  GoogleLogin: ({ onSuccess, onError }: { onSuccess: (r: { credential: string }) => void; onError: () => void }) => (
    <>
      <button onClick={() => onSuccess({ credential: 'tok' })}>Google test button</button>
      <button onClick={() => onError()}>Google error button</button>
    </>
  ),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const loggedOut = () => errorResponse(401, 'NOT_LOGGED_IN')

describe('Login', () => {
  it('shows the test buttons when test login is on', async () => {
    stubApi({ '/api/me': loggedOut, '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/login')
    expect(await screen.findByRole('button', { name: 'Log in as Test student A' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in as Test student B' })).toBeInTheDocument()
  })

  it('hides the test buttons when test login is off', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    stubApi({
      '/api/me': loggedOut,
      '/api/config': () => jsonResponse({ ...sampleConfig, test_login: false }),
    })
    renderApp('/login')
    expect(await screen.findByText('Login is not set up yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Test student/ })).not.toBeInTheDocument()
  })

  it('links to WhatsApp for students without access', async () => {
    stubApi({ '/api/me': loggedOut, '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/login')
    const link = await screen.findByRole('link', { name: 'Get access on WhatsApp' })
    expect(link.getAttribute('href')).toContain('https://wa.me/94785104489')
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

  describe('with a Google client ID', () => {
    const setup = (google: () => Response) => {
      vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-id')
      const fetchMock = stubApi({
        '/api/me': loggedOut,
        '/api/config': () => jsonResponse(sampleConfig),
        '/api/auth/google': google,
      })
      renderApp('/login')
      return fetchMock
    }

    it('posts the credential and opens the app', async () => {
      const fetchMock = setup(() => jsonResponse(sampleMe))
      fireEvent.click(await screen.findByRole('button', { name: 'Google test button' }))
      await waitFor(() => expect(screen.getByRole('link', { name: 'Hi Nimali' })).toBeInTheDocument())
      const call = fetchMock.mock.calls.find(([url]) => url === '/api/auth/google')!
      expect((call[1] as RequestInit).body).toBe('{"credential":"tok"}')
    })

    it('opens setup when setup is not done', async () => {
      setup(() => jsonResponse({ ...sampleMe, setup_done: false }))
      fireEvent.click(await screen.findByRole('button', { name: 'Google test button' }))
      expect(await screen.findByText('I am studying for')).toBeInTheDocument()
    })

    it('shows the not active message', async () => {
      setup(() => errorResponse(403, 'NOT_ACTIVE'))
      fireEvent.click(await screen.findByRole('button', { name: 'Google test button' }))
      expect(await screen.findByText('This Gmail is not active yet.')).toBeInTheDocument()
    })

    it('shows the server message for too many tries', async () => {
      setup(() => errorResponse(429, 'TOO_MANY', 'Too many tries. Wait a minute.'))
      fireEvent.click(await screen.findByRole('button', { name: 'Google test button' }))
      expect(await screen.findByText('Too many tries. Wait a minute.')).toBeInTheDocument()
    })

    it('shows a message when Google itself fails', async () => {
      setup(() => jsonResponse(sampleMe))
      fireEvent.click(await screen.findByRole('button', { name: 'Google error button' }))
      expect(await screen.findByText('Google login failed. Please try again.')).toBeInTheDocument()
    })
  })
})
