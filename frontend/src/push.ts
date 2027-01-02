import { apiSend } from './api/client'

export type PushState = 'unsupported' | 'ios' | 'blocked' | 'off' | 'on'

export const isPushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export function isIosNotInstalled() {
  // iPadOS reports itself as a Mac, but Macs have no touch screen.
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  const installed =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios && !installed
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

export async function getPushState(): Promise<PushState> {
  if (isIosNotInstalled()) return 'ios'
  if (!isPushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  if (Notification.permission !== 'granted') return 'off'
  return (await currentSubscription()) ? 'on' : 'off'
}

function keyBytes(key: string) {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

export async function enablePush(pushKey: string) {
  if ((await Notification.requestPermission()) !== 'granted') return
  await navigator.serviceWorker.register('/sw.js')
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(pushKey),
  })
  const { endpoint, keys } = subscription.toJSON()
  try {
    await apiSend<void>('POST', '/api/push/subscriptions', { endpoint, keys })
  } catch (error) {
    await subscription.unsubscribe()
    throw error
  }
}

export async function disablePush() {
  const subscription = await currentSubscription()
  if (!subscription) return
  await subscription.unsubscribe()
  await apiSend<void>('POST', '/api/push/unsubscribe', { endpoint: subscription.endpoint })
}

const FORGET_TIMEOUT_MS = 4000

export async function forgetDevice() {
  if (!isPushSupported()) return
  await Promise.race([
    disablePush().catch(() => {}),
    new Promise<void>((done) => setTimeout(done, FORGET_TIMEOUT_MS)),
  ])
}

export const sendTestPush = () => apiSend<{ sent: number }>('POST', '/api/push/test')
