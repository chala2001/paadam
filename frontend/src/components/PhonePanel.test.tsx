import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { errorResponse, jsonResponse, sampleTodayBase } from '../testUtils'
import type { PhoneDay } from '../api/phone'
import PhonePanel from './PhonePanel'

const base: PhoneDay = {
  day: '2026-12-23',
  limit: 60,
  total: 35,
  apps: [
    { app: 'TikTok', minutes: 15 },
    { app: 'YouTube', minutes: 20 },
    { app: 'WhatsApp', minutes: 0 },
    { app: 'Games', minutes: 0 },
  ],
}

function setup(initial: PhoneDay = base, fail = false) {
  const puts: unknown[] = []
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url === '/api/phone' && init?.method === 'PUT') {
      const body = JSON.parse(String(init.body))
      puts.push(body)
      if (fail) return Promise.resolve(errorResponse(500, 'SERVER'))
      const apps = initial.apps.map((a) => (a.app === body.app ? { ...a, minutes: body.minutes } : a))
      return Promise.resolve(
        jsonResponse({ ...initial, apps, total: apps.reduce((sum, a) => sum + a.minutes, 0) }),
      )
    }
    if (url === '/api/phone') return Promise.resolve(jsonResponse(initial))
    return Promise.resolve(jsonResponse(sampleTodayBase))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PhonePanel />
    </QueryClientProvider>,
  )
  return puts
}

afterEach(() => vi.unstubAllGlobals())

describe('PhonePanel', () => {
  it('shows total, limit, minutes left and the explanation', async () => {
    setup()
    expect(await screen.findByText('Limit 60 min')).toBeInTheDocument()
    expect(screen.getByText('35 min')).toBeInTheDocument()
    expect(screen.getByText('25 min left')).toBeInTheDocument()
    expect(screen.getByText('A website cannot read your phone apps. Type the time yourself.')).toBeInTheDocument()
    expect(screen.getByText('Tap an app to add 5 minutes.')).toBeInTheDocument()
  })

  it('shows a calm line when over the limit', async () => {
    setup({ ...base, total: 70 })
    expect(await screen.findByText('10 min over your limit')).toBeInTheDocument()
  })

  it('adds 5 minutes at once and sends the PUT', async () => {
    const puts = setup()
    fireEvent.click(await screen.findByRole('button', { name: /^TikTok/ }))
    expect(await screen.findByText('40 min')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^TikTok/ })).toHaveTextContent('20 min')
    await waitFor(() => expect(puts).toEqual([{ day: '2026-12-23', app: 'TikTok', minutes: 20 }]))
  })

  it('rolls back and shows an alert when saving fails', async () => {
    setup(base, true)
    fireEvent.click(await screen.findByRole('button', { name: /^TikTok/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save. Check your internet and try again.')
    expect(screen.getByText('35 min')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^TikTok/ })).toHaveTextContent('15 min')
  })

  it('sets an exact total in the edit sheet', async () => {
    const puts = setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit times' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Games minutes (0 to 1440)'), { target: { value: '45' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(puts).toEqual([{ day: '2026-12-23', app: 'Games', minutes: 45 }]))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText('80 min')).toBeInTheDocument()
  })

  it('shows a new tile with 0 after adding an app', async () => {
    const puts = setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit times' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('App name'), { target: { value: 'Snapchat' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }))
    expect(within(dialog).getByLabelText('Snapchat minutes (0 to 1440)')).toHaveValue(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: /^Snapchat/ })).toHaveTextContent('0 min')
    expect(puts).toEqual([])
  })
})
