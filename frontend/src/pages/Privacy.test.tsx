import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'

import { errorResponse, jsonResponse, renderApp, sampleConfig, stubApi } from '../testUtils'

afterEach(() => vi.unstubAllGlobals())

describe('Privacy', () => {
  it('shows the sections and contact text without login', async () => {
    const fetchMock = stubApi({ '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/privacy')
    expect(screen.getByRole('heading', { name: 'Privacy', level: 1 })).toBeInTheDocument()
    for (const name of ['What we keep', 'What we never ask for', 'How we use it', 'Payment', 'Delete your data', 'Contact']) {
      expect(screen.getByRole('heading', { name, level: 2 })).toBeInTheDocument()
    }
    expect(await screen.findByText('Contact us to get access.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/me')).toBe(false)
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/login')
  })

  it('is linked from the login page', async () => {
    stubApi({ '/api/me': () => errorResponse(401, 'NOT_LOGGED_IN'), '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/login')
    expect(await screen.findByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
  })
})
