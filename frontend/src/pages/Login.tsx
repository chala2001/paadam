import { useState } from 'react'
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google'
import { Link, Navigate } from 'react-router'
import { isNotActive, useConfig, useGoogleSignIn, useMe, useTestLogin } from '../api/auth'
import { ApiError } from '../api/client'
import HelpAssistant from '../components/HelpAssistant'
import LogoMark from '../components/LogoMark'
import { CheckIcon } from '../components/icons'
import WakingUp from '../components/WakingUp'
import { APP_NAME, whatsappLink } from '../config'
import { text } from '../text'

const focusRing = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue'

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
    <div className="flex min-h-screen flex-col bg-ground lg:flex-row">
      <section className="bg-marigold px-5 pt-5 pb-8 lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:p-12">
        <Link to="/" className={`inline-flex items-center gap-2 rounded font-heading text-xl font-bold text-ink ${focusRing}`}>
          <LogoMark />
          {APP_NAME}
        </Link>
        <div className="mt-8 lg:mt-0">
          <h1 className="text-4xl leading-tight font-bold text-ink lg:text-6xl">{text.login.heading}</h1>
          <ul className="mt-6 hidden flex-col gap-3 lg:flex">
            {text.login.points.map((point) => (
              <li key={point} className="flex items-center gap-3 text-lg text-ink">
                <span className="flex size-7 items-center justify-center rounded-full bg-ink text-marigold">
                  <CheckIcon />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="hidden text-ink lg:block">{text.landing.badge}</p>
      </section>
      <main className="flex flex-1 items-start justify-center p-4 lg:items-center">
        <div className="-mt-6 w-full max-w-[420px] rounded-3xl border border-line bg-white p-6 shadow-lg lg:mt-0">
          <WakingUp />
          <h2 className="text-2xl font-bold text-ink">{text.login.title}</h2>
          <p className="mt-1 text-muted">{text.login.line}</p>
          <div className="mt-5 flex flex-col gap-3">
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
            <div className="mt-3 rounded-2xl bg-pale p-4 text-center">
              <p className="text-sm text-muted">{text.login.noAccess}</p>
              <a
                href={whatsappLink(text.landing.whatsappMessage)}
                target="_blank"
                rel="noreferrer"
                className={`mt-1 inline-block rounded font-semibold text-blue underline ${focusRing}`}
              >
                {text.login.getAccess}
              </a>
            </div>
            <div className="flex justify-center gap-6 text-sm text-muted">
              <Link to="/" className={`rounded underline ${focusRing}`}>
                {text.login.back}
              </Link>
              <Link to="/privacy" className={`rounded underline ${focusRing}`}>
                {text.login.privacy}
              </Link>
            </div>
          </div>
        </div>
      </main>
      <HelpAssistant />
    </div>
  )
}
