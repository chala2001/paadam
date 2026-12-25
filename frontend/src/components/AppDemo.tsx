import { useEffect, useState } from 'react'
import { text } from '../text'
import { CheckIcon } from './icons'

const d = text.landing.demo
const p = text.landing.preview
const STEP_MS = 3600
const focusRing = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue'

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

function TimetableScene() {
  const filled: Record<number, string> = { 0: 'bg-sky', 2: 'bg-marigold', 4: 'bg-sky', 5: 'bg-ink' }
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5">
        {d.days.map((day, index) => (
          <div key={day} className="flex flex-col gap-1.5">
            <p className="text-center text-xs font-semibold text-muted">{day}</p>
            <div className={`h-10 rounded-lg ${filled[index] ?? 'bg-ground'}`} />
            <div className={`h-14 rounded-lg ${index === 1 ? 'demo-pop bg-sky ring-2 ring-blue [animation-delay:900ms]' : 'bg-ground'}`} />
            <div className={`h-8 rounded-lg ${index % 3 === 0 ? 'bg-marigold' : 'bg-ground'}`} />
          </div>
        ))}
      </div>
      <div className="demo-pop mt-5 flex items-center gap-3 rounded-2xl bg-ink p-3 text-white [animation-delay:1300ms]">
        <span className="flex size-8 items-center justify-center rounded-full bg-marigold text-ink">
          <CheckIcon />
        </span>
        <div>
          <p className="font-semibold">{d.added}</p>
          <p className="text-sm text-sky">{d.newSlot}</p>
        </div>
      </div>
    </div>
  )
}

function TodayScene() {
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="font-heading text-lg font-bold text-ink">{p.hi}</p>
        <span className="rounded-full bg-pale px-3 py-1 text-xs text-ink">{p.daysLeft}</span>
      </div>
      <div className="mt-3 rounded-2xl bg-ink p-4 text-white">
        <p className="text-sm text-sky">{p.now}</p>
        <p className="mt-1 font-heading text-2xl font-bold">{p.nowSubject}</p>
        <p className="text-sm text-sky">{p.nowTime}</p>
        <span className="mt-3 inline-flex h-10 animate-pulse items-center rounded-xl bg-marigold px-4 font-semibold text-ink motion-reduce:animate-none">
          {p.start}
        </span>
      </div>
      <p className="mt-4 font-semibold text-ink">{p.doNext}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {p.items.slice(0, 2).map((item, index) => (
          <li
            key={item}
            className="demo-in flex items-center gap-3 rounded-xl bg-ground px-3 py-2 text-text"
            style={{ animationDelay: `${400 + index * 250}ms` }}
          >
            <span className="size-5 shrink-0 rounded-md border-2 border-line bg-white" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

function FocusScene() {
  const [seconds, setSeconds] = useState(25 * 60)
  useEffect(() => {
    if (prefersReducedMotion()) return
    const id = window.setInterval(() => setSeconds((value) => Math.max(value - 7, 0)), 100)
    return () => window.clearInterval(id)
  }, [])
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col items-center justify-center rounded-[22px] bg-ink p-4 text-white">
      <p className="font-semibold text-sky">{d.focusSubject}</p>
      <div className="relative mt-3 size-44">
        <svg viewBox="0 0 22 22" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="11" cy="11" r="9.5" fill="none" stroke="#2F4BB8" strokeWidth="1.5" />
          <circle
            cx="11"
            cy="11"
            r="9.5"
            fill="none"
            stroke="#FFC93C"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="60"
            className="demo-ring"
          />
        </svg>
        <p className="absolute inset-0 flex items-center justify-center font-heading text-4xl font-bold">{clock}</p>
      </div>
      <p className="mt-3 text-sm text-sky">{d.focusRound}</p>
      <span className="mt-4 inline-flex h-10 items-center rounded-xl bg-marigold px-5 font-semibold text-ink">{d.finish}</span>
    </div>
  )
}

function TickScene() {
  return (
    <div>
      <p className="font-semibold text-ink">{p.doNext}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {p.items.map((item, index) => (
          <li key={item} className="flex items-center gap-3 rounded-xl bg-ground px-3 py-2 text-text">
            <span className="relative size-6 shrink-0 rounded-md border-2 border-line bg-white">
              {index === 0 && (
                <span className="demo-pop absolute -inset-0.5 flex items-center justify-center rounded-md bg-ink text-white [animation-delay:700ms]">
                  <CheckIcon />
                </span>
              )}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <div className="demo-pop mt-5 rounded-2xl bg-nav p-3 text-ink [animation-delay:1200ms]">
        <p className="font-semibold">{d.saved}</p>
        <div className="mt-1 flex items-center justify-between text-sm">
          <span>{p.studied}</span>
          <span className="font-semibold">{p.studiedValue}</span>
        </div>
      </div>
    </div>
  )
}

function ProgressScene() {
  const hours = [62, 45, 80]
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="font-semibold text-ink">{d.week}</p>
        <span className="rounded-full bg-pale px-3 py-1 text-xs text-ink">{d.goal}</span>
      </div>
      <div className="mt-4 flex h-48 items-end justify-around gap-4 rounded-2xl bg-ground p-4">
        {hours.map((height, index) => (
          <div key={d.subjects[index]} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <div
              className={`demo-grow w-full rounded-t-xl ${index === 2 ? 'bg-marigold' : 'bg-blue'}`}
              style={{ height: `${height}%`, animationDelay: `${300 + index * 250}ms` }}
            />
            <p className="text-xs font-semibold text-muted">{d.subjects[index]}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

const scenes = [TimetableScene, TodayScene, FocusScene, TickScene, ProgressScene]

export default function AppDemo() {
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())

  useEffect(() => {
    if (!playing) return
    const id = window.setTimeout(() => setStep((value) => (value + 1) % scenes.length), STEP_MS)
    return () => window.clearTimeout(id)
  }, [playing, step])

  const Scene = scenes[step]

  return (
    <figure aria-label={d.label} className="mx-auto w-full max-w-[380px]">
      <div className="rounded-[34px] bg-ink p-2.5 shadow-2xl">
        <div className="overflow-hidden rounded-[26px] bg-white">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <p className="text-sm font-semibold text-ink">
              {step + 1}. {d.steps[step]}
            </p>
            <button
              type="button"
              onClick={() => setPlaying((value) => !value)}
              aria-label={playing ? d.pause : d.play}
              className={`flex size-8 items-center justify-center rounded-full bg-pale text-ink ${focusRing}`}
            >
              {playing ? (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="2" y="1" width="3" height="10" rx="1" fill="currentColor" />
                  <rect x="7" y="1" width="3" height="10" rx="1" fill="currentColor" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M3 1.5v9l7-4.5z" fill="currentColor" />
                </svg>
              )}
            </button>
          </div>
          <div className="mx-4 h-1 overflow-hidden rounded-full bg-pale">
            {playing && <div key={step} className="demo-progress h-full bg-marigold" />}
          </div>
          <div key={step} className="demo-in h-[360px] p-4">
            <Scene />
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-center gap-2">
        {scenes.map((_, index) => (
          <button
            key={index}
            type="button"
            aria-label={d.show(index + 1)}
            aria-current={index === step ? 'step' : undefined}
            onClick={() => setStep(index)}
            className={`h-2.5 rounded-full transition-all motion-reduce:transition-none ${
              index === step ? 'w-7 bg-ink' : 'w-2.5 bg-ink/30'
            } ${focusRing}`}
          />
        ))}
      </div>
    </figure>
  )
}
