import { useEffect, useRef, useState } from 'react'
import { whatsappLink } from '../config'
import { text } from '../text'
import { ChatIcon, CloseIcon } from './icons'

type Message = { from: 'bot' | 'me'; body: string }

const focusRing = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue'

export default function HelpAssistant({ raised = false }: { raised?: boolean }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([{ from: 'bot', body: text.help.hello }])
  const endRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [messages, open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggleRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const ask = (index: number) => {
    const { q, a } = text.help.questions[index]
    setMessages((current) => [...current, { from: 'me', body: q }, { from: 'bot', body: a }])
  }

  const bottom = raised
    ? 'bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-6'
    : 'bottom-[calc(1.5rem+env(safe-area-inset-bottom))]'

  return (
    <div className={`fixed right-4 z-40 flex flex-col items-end gap-3 ${bottom}`}>
      {open && (
        <section
          aria-label={text.help.title}
          className="flex max-h-[min(560px,calc(100dvh-11.5rem-env(safe-area-inset-bottom)))] w-[calc(100vw-32px)] max-w-[360px] flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-xl"
        >
          <header className="flex items-center gap-3 bg-ink px-4 py-3 text-white">
            <span className="flex size-9 items-center justify-center rounded-full bg-marigold text-ink">
              <ChatIcon />
            </span>
            <div className="min-w-0">
              <h2 className="font-semibold">{text.help.title}</h2>
              <p className="text-sm text-sky">{text.help.subtitle}</p>
            </div>
          </header>
          <div className="flex flex-1 flex-col gap-2 overflow-y-auto bg-ground p-3" aria-live="polite">
            {messages.map((message, index) => (
              <p
                key={index}
                className={
                  message.from === 'bot'
                    ? 'max-w-[85%] self-start rounded-2xl rounded-tl-md bg-white px-3 py-2 text-text'
                    : 'max-w-[85%] self-end rounded-2xl rounded-tr-md bg-blue px-3 py-2 text-white'
                }
              >
                {message.body}
              </p>
            ))}
            <div ref={endRef} />
          </div>
          <div className="border-t border-line bg-white p-3">
            <p className="mb-2 text-sm font-semibold text-muted">{text.help.more}</p>
            <ul className="flex max-h-36 flex-wrap gap-2 overflow-y-auto">
              {text.help.questions.map((item, index) => (
                <li key={item.q}>
                  <button
                    type="button"
                    onClick={() => ask(index)}
                    className={`rounded-full bg-pale px-3 py-1.5 text-left text-sm text-ink hover:bg-sky ${focusRing}`}
                  >
                    {item.q}
                  </button>
                </li>
              ))}
            </ul>
            <a
              href={whatsappLink(text.help.whatsappMessage)}
              target="_blank"
              rel="noreferrer"
              className={`mt-3 flex h-11 items-center justify-center rounded-xl bg-marigold font-semibold text-ink ${focusRing}`}
            >
              {text.help.whatsapp}
            </a>
          </div>
        </section>
      )}
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-label={open ? text.help.close : text.help.open}
        onClick={() => setOpen((value) => !value)}
        className={`flex size-14 items-center justify-center rounded-full bg-ink text-white shadow-lg transition-transform hover:scale-105 motion-reduce:transition-none ${focusRing}`}
      >
        {open ? <CloseIcon /> : <ChatIcon />}
      </button>
    </div>
  )
}
