import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { errorResponse, jsonResponse } from '../testUtils'
import type { PhoneDay } from '../api/phone'
import PhonePanel from './PhonePanel'

const base: PhoneDay = {
  day: '2026-12-23',
  limit: 60,
  total: 15,
  apps: [
    { app: 'TikTok', minutes: 15 },
    { app: 'YouTube', minutes: 0 },
  ],
}

type Put = { app: string; minutes: number; done: boolean; reply: (ok?: boolean) => Promise<void> }

function setup() {
  let saved = base
  const puts: Put[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method !== 'PUT') return Promise.resolve(jsonResponse(saved))
      const body = JSON.parse(String(init.body))
      let resolve: (response: Response) => void
      const response = new Promise<Response>((done) => (resolve = done))
      const put: Put = {
        app: body.app,
        minutes: body.minutes,
        done: false,
        reply: async (ok = true) => {
          put.done = true
          if (ok) {
            const apps = saved.apps.map((a) => (a.app === body.app ? { ...a, minutes: body.minutes } : a))
            saved = { ...saved, apps, total: apps.reduce((sum, a) => sum + a.minutes, 0) }
          }
          await act(async () => {
            resolve(ok ? jsonResponse(saved) : errorResponse(500, 'SERVER'))
            await new Promise((next) => setTimeout(next, 10))
          })
        },
      }
      puts.push(put)
      return response
    }),
  )
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <PhonePanel />
    </QueryClientProvider>,
  )
  return { puts, client, saved: () => saved }
}

const tile = (name = 'TikTok') => screen.getByRole('button', { name: new RegExp(`^${name}`) })

async function tap(times: number, name = 'TikTok') {
  await screen.findByRole('button', { name: new RegExp(`^${name}`) })
  for (let i = 0; i < times; i++) {
    await act(async () => {
      fireEvent.click(tile(name))
      await new Promise((next) => setTimeout(next, 10))
    })
  }
}

const newestPending = (puts: Put[]) => [...puts].reverse().find((put) => !put.done)

afterEach(() => vi.unstubAllGlobals())

describe('PhonePanel fast taps', () => {
  it('only counts up and saves the last tapped value', async () => {
    const { puts, client, saved } = setup()
    await tap(3)
    expect(tile()).toHaveTextContent('30 min')

    for (let put = newestPending(puts); put; put = newestPending(puts)) {
      await put.reply()
      expect(tile()).toHaveTextContent('30 min')
    }

    expect(puts.map((put) => put.minutes)).toEqual([20, 25, 30])
    expect(saved().total).toBe(30)
    expect(client.getQueryData(['phone'])).toEqual(saved())
  })

  it('sends one request at a time', async () => {
    const { puts } = setup()
    await tap(3)
    expect(puts).toHaveLength(1)
    await puts[0].reply()
    expect(puts).toHaveLength(2)
  })

  it('builds on a tap that has not been drawn yet', async () => {
    const { puts } = setup()
    await screen.findByRole('button', { name: /^TikTok/ })
    await act(async () => {
      fireEvent.click(tile())
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
      fireEvent.click(tile())
    })
    await waitFor(() => expect(puts).toHaveLength(1))
    await puts[0].reply()
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts.map((put) => put.minutes)).toEqual([20, 25])
  })

  it('goes back to the last saved value when the last tap fails', async () => {
    const { puts } = setup()
    await tap(2)
    await puts[0].reply()
    await puts[1].reply(false)
    expect(tile()).toHaveTextContent('20 min')
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('keeps later taps when an earlier one fails', async () => {
    const { puts, client, saved } = setup()
    await tap(2)
    await puts[0].reply(false)
    expect(tile()).toHaveTextContent('25 min')
    await puts[1].reply()
    expect(tile()).toHaveTextContent('25 min')
    expect(client.getQueryData(['phone'])).toEqual(saved())
  })

  it('goes back to the first server value when every tap fails', async () => {
    const { puts, client } = setup()
    await tap(2)
    await puts[0].reply(false)
    await puts[1].reply(false)
    expect(tile()).toHaveTextContent('15 min')
    expect(client.getQueryData(['phone'])).toEqual(base)
  })

  it('saves several edits from the sheet in turn', async () => {
    const { puts } = setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit times' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('TikTok minutes (0 to 1440)'), { target: { value: '40' } })
    fireEvent.change(within(dialog).getByLabelText('YouTube minutes (0 to 1440)'), { target: { value: '10' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    await puts[0].reply()
    await waitFor(() => expect(puts).toHaveLength(2))
    await puts[1].reply()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText('50 min')).toBeInTheDocument()
  })
})
