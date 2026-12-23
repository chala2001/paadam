import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { jsonResponse, sampleMe, stubApi } from '../testUtils'
import Today from './Today'

function renderToday() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('Today', () => {
  it('shows API ok when the health check works', async () => {
    stubApi({ '/api/me': () => jsonResponse(sampleMe), '/api/health': () => jsonResponse({ ok: true }) })
    renderToday()
    expect(await screen.findByText('API ok')).toBeInTheDocument()
  })

  it('shows an error when the health check fails', async () => {
    stubApi({ '/api/me': () => jsonResponse(sampleMe), '/api/health': () => new Response('{}', { status: 500 }) })
    renderToday()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
