import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Today from './Today'

function renderToday() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Today />
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('Today', () => {
  it('shows API ok when the health check works', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })))
    renderToday()
    expect(await screen.findByText('API ok')).toBeInTheDocument()
  })

  it('shows an error when the health check fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 500 })))
    renderToday()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
