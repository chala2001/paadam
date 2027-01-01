import type { ReactNode } from 'react'
import { Link } from 'react-router'
import AppDemo from '../components/AppDemo'
import HelpAssistant from '../components/HelpAssistant'
import LogoMark from '../components/LogoMark'
import {
  ArrowIcon,
  FocusIcon,
  PhoneIcon,
  ProgressIcon,
  SubjectsIcon,
  TimetableIcon,
  TodayIcon,
} from '../components/icons'
import { APP_NAME, whatsappLink } from '../config'
import { text } from '../text'

const t = text.landing
const focusRing = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue'
const featureIcons: ReactNode[] = [
  <TodayIcon key="today" />,
  <TimetableIcon key="timetable" />,
  <FocusIcon key="focus" />,
  <SubjectsIcon key="subjects" />,
  <ProgressIcon key="progress" />,
  <PhoneIcon key="phone" />,
]
const joinLink = whatsappLink(t.whatsappMessage)

function Logo() {
  return (
    <span className="flex items-center gap-2 font-heading text-xl font-bold text-ink">
      <LogoMark />
      {APP_NAME}
    </span>
  )
}

function WhatsAppButton({ className = '' }: { className?: string }) {
  return (
    <a
      href={joinLink}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-ink px-6 font-semibold text-white hover:bg-blue ${focusRing} ${className}`}
    >
      {t.whatsapp}
      <ArrowIcon />
    </a>
  )
}

function SectionHeading({ id, title, line }: { id: string; title: string; line?: string }) {
  return (
    <div className="mx-auto max-w-[640px] text-center">
      <h2 id={id} className="text-3xl font-bold text-ink lg:text-4xl">
        {title}
      </h2>
      {line && <p className="mt-3 text-lg text-muted">{line}</p>}
    </div>
  )
}

export default function Landing() {
  const navLinks = [
    { href: '#features', label: t.nav.features },
    { href: '#demo', label: t.nav.demo },
    { href: '#how', label: t.nav.how },
    { href: '#about', label: t.nav.about },
    { href: '#faq', label: t.nav.faq },
  ]

  return (
    <div className="min-h-dvh overflow-x-hidden bg-white">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <nav className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4">
          <Logo />
          <ul className="hidden items-center gap-6 md:flex">
            {navLinks.map((link) => (
              <li key={link.href}>
                <a href={link.href} className={`rounded text-muted hover:text-ink ${focusRing}`}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <Link
            to="/login"
            className={`inline-flex h-10 items-center rounded-xl border-2 border-ink px-4 font-semibold text-ink hover:bg-ink hover:text-white ${focusRing}`}
          >
            {t.login}
          </Link>
        </nav>
      </header>

      <main>
        <section className="bg-marigold">
          <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 py-14 lg:grid-cols-2 lg:py-20">
            <div>
              <p className="inline-block rounded-full bg-white/70 px-3 py-1 text-sm font-semibold text-ink">{t.badge}</p>
              <h1 className="mt-5 text-5xl leading-tight font-bold text-ink lg:text-6xl">{t.heading}</h1>
              <p className="mt-5 max-w-[520px] text-lg text-text">{t.line}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <WhatsAppButton />
                <Link
                  to="/login"
                  className={`inline-flex h-[52px] items-center justify-center rounded-[14px] bg-white px-6 font-semibold text-ink hover:bg-pale ${focusRing}`}
                >
                  {t.login}
                </Link>
              </div>
            </div>
            <AppDemo />
          </div>
        </section>

        <section aria-labelledby="features" className="scroll-mt-16 px-4 py-16 lg:py-24">
          <SectionHeading id="features" title={t.featuresHeading} line={t.featuresLine} />
          <ul className="mx-auto mt-10 grid max-w-[1200px] gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {t.features.map((feature, index) => (
              <li key={feature.title} className="rounded-3xl border border-line bg-ground p-6">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-ink text-marigold">
                  {featureIcons[index]}
                </span>
                <h3 className="mt-4 text-xl font-bold text-ink">{feature.title}</h3>
                <p className="mt-2 text-muted">{feature.line}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="demo" className="scroll-mt-16 bg-ink px-4 py-16 lg:py-24">
          <div className="mx-auto max-w-[640px] text-center">
            <h2 id="demo" className="text-3xl font-bold text-white lg:text-4xl">
              {t.demoHeading}
            </h2>
            <p className="mt-3 text-lg text-sky">{t.demoLine}</p>
          </div>
          <video
            className="mx-auto mt-10 block aspect-[9/16] w-full max-w-[360px] rounded-3xl bg-ink shadow-2xl"
            src="/demo/paadam-demo.mp4"
            poster="/demo/paadam-demo-poster.jpg"
            controls
            playsInline
            preload="none"
            aria-label={t.demoVideoLabel}
          />
        </section>

        <section aria-labelledby="how" className="scroll-mt-16 bg-pale px-4 py-16 lg:py-24">
          <SectionHeading id="how" title={t.howHeading} />
          <ol className="mx-auto mt-10 grid max-w-[1000px] gap-4 md:grid-cols-3">
            {t.steps.map((step, index) => (
              <li key={step.title} className="rounded-3xl bg-white p-6">
                <span className="flex size-10 items-center justify-center rounded-full bg-marigold font-heading text-lg font-bold text-ink">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-xl font-bold text-ink">{step.title}</h3>
                <p className="mt-2 text-muted">{step.line}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="about" className="scroll-mt-16 px-4 py-16 lg:py-24">
          <div className="mx-auto grid max-w-[1000px] gap-8 lg:grid-cols-[1fr_2fr]">
            <h2 id="about" className="text-3xl font-bold text-ink lg:text-4xl">
              {t.aboutHeading}
            </h2>
            <div className="flex flex-col gap-4 text-lg text-text">
              {t.about.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="faq" className="scroll-mt-16 bg-ground px-4 py-16 lg:py-24">
          <SectionHeading id="faq" title={t.faqHeading} />
          <div className="mx-auto mt-10 flex max-w-[760px] flex-col gap-3">
            {text.help.questions.map((item) => (
              <details key={item.q} className="group rounded-2xl border border-line bg-white">
                <summary
                  className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-5 font-semibold text-ink ${focusRing}`}
                >
                  {item.q}
                  <span className="text-2xl leading-none text-blue transition-transform group-open:rotate-45 motion-reduce:transition-none">
                    +
                  </span>
                </summary>
                <p className="px-5 pb-5 text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="px-4 py-16 lg:py-24">
          <div className="mx-auto flex max-w-[1000px] flex-col items-center gap-5 rounded-[32px] bg-ink px-6 py-12 text-center text-white">
            <h2 className="text-3xl font-bold lg:text-4xl">{t.contactHeading}</h2>
            <p className="max-w-[480px] text-lg text-sky">{t.contactLine}</p>
            <a
              href={joinLink}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-marigold px-6 font-semibold text-ink hover:bg-nav ${focusRing}`}
            >
              {t.whatsapp}
              <ArrowIcon />
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-4 py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-4 pb-16 sm:flex-row sm:pb-0">
          <Logo />
          <div className="flex items-center gap-6 text-muted">
            <Link to="/privacy" className={`underline ${focusRing}`}>
              {t.privacy}
            </Link>
            <span>{t.rights(new Date().getFullYear())}</span>
          </div>
        </div>
      </footer>

      <HelpAssistant />
    </div>
  )
}
