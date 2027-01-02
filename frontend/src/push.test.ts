import { afterEach, describe, expect, it, vi } from 'vitest'
import { disablePush, enablePush, getPushState, isIosNotInstalled, isPushSupported, sendTestPush } from './push'
import { errorResponse, jsonResponse, stubApi, stubPush } from './testUtils'

afterEach(() => vi.unstubAllGlobals())

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'
const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'

const noContent = () => new Response(null, { status: 204 })

describe('push', () => {
  it('knows when push is not supported', async () => {
    expect(isPushSupported()).toBe(false)
    expect(await getPushState()).toBe('unsupported')
  })

  it('spots an iPhone or iPad that has not installed the app', async () => {
    vi.stubGlobal('navigator', { userAgent: iphone })
    expect(await getPushState()).toBe('ios')
    vi.stubGlobal('navigator', { userAgent: ipad, maxTouchPoints: 5 })
    expect(isIosNotInstalled()).toBe(true)
    vi.stubGlobal('navigator', { userAgent: ipad, maxTouchPoints: 0 })
    expect(isIosNotInstalled()).toBe(false)
    vi.stubGlobal('navigator', { userAgent: iphone, standalone: true })
    expect(isIosNotInstalled()).toBe(false)
  })

  it('reads the current state', async () => {
    stubPush({ permission: 'denied' })
    expect(await getPushState()).toBe('blocked')
    stubPush({ permission: 'default' })
    expect(await getPushState()).toBe('off')
    stubPush()
    expect(await getPushState()).toBe('off')
    stubPush({ subscribed: true })
    expect(await getPushState()).toBe('on')
  })

  it('subscribes and saves the subscription', async () => {
    const push = stubPush({ permission: 'default' })
    const fetchMock = stubApi({ '/api/push/subscriptions': noContent })
    await enablePush('-_8')
    expect(push.serviceWorker.register).toHaveBeenCalledWith('/sw.js')
    expect(push.pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: new Uint8Array([251, 255]),
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/push/subscriptions')
    expect(new Headers(init!.headers).get('X-Requested-With')).toBe('paadam')
    expect(JSON.parse(init!.body as string)).toEqual({
      endpoint: 'https://push.example.com/abc',
      keys: { p256dh: 'p', auth: 'a' },
    })
  })

  it('does nothing when permission is refused', async () => {
    const push = stubPush({ permission: 'denied' })
    const fetchMock = stubApi({})
    await enablePush('AQID')
    expect(push.serviceWorker.register).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('unsubscribes again when saving fails', async () => {
    const push = stubPush()
    stubApi({ '/api/push/subscriptions': () => errorResponse(500, 'SERVER') })
    await expect(enablePush('AQID')).rejects.toThrow()
    expect(push.subscription.unsubscribe).toHaveBeenCalled()
  })

  it('turns off in the browser and on the server', async () => {
    const push = stubPush({ subscribed: true })
    const fetchMock = stubApi({ '/api/push/unsubscribe': noContent })
    await disablePush()
    expect(push.subscription.unsubscribe).toHaveBeenCalled()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/push/unsubscribe')
    expect(JSON.parse(init!.body as string)).toEqual({ endpoint: 'https://push.example.com/abc' })
  })

  it('sends a test', async () => {
    const fetchMock = stubApi({ '/api/push/test': () => jsonResponse({ sent: 2 }) })
    expect(await sendTestPush()).toEqual({ sent: 2 })
    expect(fetchMock.mock.calls[0][1]!.method).toBe('POST')
  })
})
