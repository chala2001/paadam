import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { isNotActive, useMe } from '../api/auth'
import Landing from '../pages/Landing'
import { text } from '../text'
import WakingUp from './WakingUp'

const SIGNED_IN_KEY = 'paadam.signedIn'

export default function RequireAuth() {
  const me = useMe()
  const { pathname } = useLocation()
  const onHome = pathname === '/'

  useEffect(() => {
    if (me.data) localStorage.setItem(SIGNED_IN_KEY, '1')
    else if (me.data === null) localStorage.removeItem(SIGNED_IN_KEY)
  }, [me.data])

  if (onHome && me.isPending && !localStorage.getItem(SIGNED_IN_KEY)) return <Landing />
  if (onHome && me.data === null) return <Landing />

  if (me.isPending) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col justify-center p-4">
        <WakingUp />
        <p role="status" className="text-center text-muted">
          {text.auth.loading}
        </p>
      </main>
    )
  }
  if (isNotActive(me.error)) return <Navigate to="/login" replace />
  if (me.isError) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col justify-center p-4">
        <p role="alert" className="text-center text-muted">
          {text.health.error}
        </p>
      </main>
    )
  }
  if (!me.data) return <Navigate to="/login" replace />

  const onSetup = pathname === '/setup'
  if (!me.data.setup_done && !onSetup) return <Navigate to="/setup" replace />
  if (me.data.setup_done && onSetup) return <Navigate to="/" replace />
  return <Outlet />
}
