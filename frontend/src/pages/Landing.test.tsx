import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { errorResponse, jsonResponse, renderApp, sampleConfig, sampleMe, stubApi } from '../testUtils'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

const loggedOut = () => errorResponse(401, 'NOT_LOGGED_IN')

describe('Landing', () => {
  it('shows the landing page at / when logged out', async () => {
    stubApi({ '/api/me': loggedOut, '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Know what to study next' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How it works' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Log in' })[0]).toHaveAttribute('href', '/login')
    const whatsapp = screen.getAllByRole('link', { name: 'Chat on WhatsApp' })[0]
    expect(whatsapp.getAttribute('href')).toContain('https://wa.me/94785104489')
  })

  it('still shows Today at / when logged in', async () => {
    stubApi({ '/api/me': () => jsonResponse(sampleMe) })
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Hi Nimali' })).toBeInTheDocument()
    expect(localStorage.getItem('paadam.signedIn')).toBe('1')
  })

  it('sends other pages to login when logged out', async () => {
    stubApi({ '/api/me': loggedOut, '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/timetable')
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  })
})

describe('HelpAssistant', () => {
  it('answers a ready question', async () => {
    stubApi({ '/api/me': loggedOut, '/api/config': () => jsonResponse(sampleConfig) })
    renderApp('/')
    fireEvent.click(await screen.findByRole('button', { name: 'Open help' }))
    const panel = screen.getByRole('region', { name: 'Paadam help' })
    expect(panel).toHaveTextContent('Pick a question')
    fireEvent.click(screen.getByRole('button', { name: 'How do I make my timetable?' }))
    expect(panel).toHaveTextContent('Open Timetable and tap Add slot.')
    fireEvent.click(screen.getByRole('button', { name: 'Close help' }))
    expect(screen.queryByRole('region', { name: 'Paadam help' })).not.toBeInTheDocument()
  })
})
