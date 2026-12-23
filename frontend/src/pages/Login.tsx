import { useState } from 'react'
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google'
import { Link, Navigate } from 'react-router'
import { isNotActive, useConfig, useGoogleSignIn, useMe, useTestLogin } from '../api/auth'
import { ApiError } from '../api/client'
import { APP_NAME } from '../config'
import { text } from '../text'

const buttonClass =
  'h-[52px] w-full rounded-[14px] bg-ink px-4 font-semibold text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:opacity-60'

export default function Login() {
  const me = useMe()
  const config = useConfig()
  const login = useTestLogin()
  const google = useGoogleSignIn()
  const [googleFailed, setGoogleFailed] = useState(false)
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

  if (me.data) return <Navigate to={me.data.setup_done ? '/' : '/setup'} replace />

  const notActive = isNotActive(login.error) || isNotActive(google.error) || isNotActive(me.error)

  return (
    <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-3xl border border-line bg-white">
      <header className="bg-marigold px-5 pt-5 pb-6">
        <p className="text-sm font-semibold text-ink">{APP_NAME}</p>
        <h1 className="mt-6 text-4xl leading-tight font-bold text-ink">{text.login.heading}</h1>
      </header>
      <div className="flex flex-col gap-3 p-5">
        {config.isPending && <p className="text-muted">{text.auth.loading}</p>}
        {clientId && (
          <GoogleOAuthProvider clientId={clientId}>
            <div className="flex justify-center">
              <GoogleLogin
                onSuccess={(response) => {
                  setGoogleFailed(false)
                  if (response.credential) google.mutate(response.credential)
                  else setGoogleFailed(true)
                }}
                onError={() => setGoogleFailed(true)}
              />
            </div>
          </GoogleOAuthProvider>
        )}
        {config.isError && <p role="alert">{text.health.error}</p>}
        {config.data?.test_login && (
          <>
            <button type="button" className={buttonClass} disabled={login.isPending} onClick={() => login.mutate('a')}>
              {text.login.testA}
            </button>
            <button type="button" className={buttonClass} disabled={login.isPending} onClick={() => login.mutate('b')}>
              {text.login.testB}
            </button>
          </>
        )}
        {config.data && !config.data.test_login && !clientId && <p className="text-muted">{text.login.notSetUp}</p>}
        {notActive && (
          <div role="alert" className="rounded-xl bg-pale p-3 text-ink">
            <p className="font-semibold">{text.login.notActive}</p>
            {config.data && <p>{config.data.contact_text}</p>}
          </div>
        )}
        {googleFailed && <p role="alert">{text.login.googleFailed}</p>}
        {google.error && !notActive && (
          <p role="alert">{google.error instanceof ApiError ? google.error.message : text.login.failed}</p>
        )}
        {login.isError && !notActive && <p role="alert">{text.login.failed}</p>}
        <Link to="/privacy" className="self-center text-sm text-muted underline">
          {text.login.privacy}
        </Link>
      </div>
    </div>
  )
}
