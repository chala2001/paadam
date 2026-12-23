import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { errorResponse, jsonResponse, renderApp, sampleConfig, sampleMe, stubApi } from '../testUtils'

afterEach(() => vi.unstubAllGlobals())

describe('RequireAuth', () => {
  it('sends a logged out user to login', async () => {
    stubApi({ '/api/me': () => errorResponse(401, 'NOT_LOGGED_IN'), '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/subjects')
    expect(await screen.findByRole('heading', { name: 'Know what to study next' })).toBeInTheDocument()
  })

  it('sends a user who has not set up to setup', async () => {
    stubApi({ '/api/me': () => jsonResponse({ ...sampleMe, setup_done: false }) })
    renderApp('/')
    expect(await screen.findByRole('button', { name: 'Save and start' })).toBeInTheDocument()
  })

  it('sends a set up user away from setup', async () => {
    stubApi({ '/api/me': () => jsonResponse(sampleMe) })
    renderApp('/setup')
    expect(await screen.findByRole('link', { name: 'Nimali' })).toBeInTheDocument()
  })

  it('shows Today with the name for a set up user', async () => {
    stubApi({ '/api/me': () => jsonResponse(sampleMe) })
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Nimali' })).toHaveAttribute('href', '/settings')
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
  })
})
