import { Link } from 'react-router'
import { useConfig } from '../api/auth'
import { text } from '../text'

export default function Privacy() {
  const config = useConfig()
  const t = text.privacy
  const sections = [
    [t.keepHeading, t.keep],
    [t.neverHeading, t.never],
    [t.useHeading, t.use],
    [t.paymentHeading, t.payment],
    [t.deleteHeading, t.delete],
  ]

  return (
    <div className="mx-auto w-full max-w-[420px] rounded-3xl border border-line bg-white p-5">
      <Link to="/login" className="text-sm text-muted underline">
        {t.back}
      </Link>
      <h1 className="mt-3 text-3xl font-bold text-ink">{t.heading}</h1>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-5">
          <h2 className="font-semibold text-ink">{heading}</h2>
          <p className="mt-1 break-words">{body}</p>
        </section>
      ))}
      <section className="mt-5">
        <h2 className="font-semibold text-ink">{t.contactHeading}</h2>
        {config.data && <p className="mt-1 break-words">{config.data.contact_text}</p>}
      </section>
    </div>
  )
}
