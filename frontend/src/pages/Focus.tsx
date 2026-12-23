import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { saveSession } from '../api/sessions'
import { useSubjects } from '../api/subjects'
import { useToday } from '../api/today'
import PhonePanel from '../components/PhonePanel'
import { focusClass } from '../components/styles'
import {
  BREAK_MS,
  ROUNDS,
  STUDY_MS,
  activeMs,
  clearTimer,
  loadTimer,
  pause,
  phaseAt,
  resume,
  saveTimer,
  startTimer,
  studyMinutes,
  type TimerState,
} from '../focusTimer'
import { addPending } from '../pendingSessions'
import { text } from '../text'

const RADIUS = 90
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

function colomboDay(now: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date(now))
}

function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
}

function beep() {
  const Ctx = window.AudioContext
  if (!Ctx) return
  try {
    const context = new Ctx()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.frequency.value = 660
    gain.gain.value = 0.08
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.4)
    oscillator.onended = () => void context.close()
  } catch {
    return
  }
}

const buttonBase = `min-h-11 rounded-[14px] px-4 font-semibold ${focusClass}`

export default function Focus() {
  const t = text.focus
  const [params] = useSearchParams()
  const subjects = useSubjects()
  const today = useToday()
  const [timer, setTimer] = useState<TimerState | null>(loadTimer)
  const [chosen, setChosen] = useState<number | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [, redraw] = useState(0)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const fromParam = Number(params.get('subject')) || null
  const slot = today.data?.now.state === 'running' ? today.data.now.slot : null
  const fromSlot = slot && slot.kind !== 'break' ? slot.subject_id : null
  const subjectId = timer?.subject_id ?? chosen ?? fromParam ?? fromSlot
  const subjectName = subjects.data?.find((subject) => subject.id === subjectId)?.name

  useEffect(() => {
    const id = window.setInterval(() => redraw((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [])

  const now = Date.now()
  const ms = timer ? activeMs(timer, now) : 0
  const phase = phaseAt(ms)
  const paused = timer?.paused_at != null
  const finished = timer !== null && phase.phase === 'done'

  const phaseKey = timer ? `${phase.phase}-${phase.round}` : null
  const lastKey = useRef(phaseKey)
  useEffect(() => {
    if (lastKey.current !== null && phaseKey !== null && lastKey.current !== phaseKey) beep()
    lastKey.current = phaseKey
  }, [phaseKey])

  function update(next: TimerState) {
    saveTimer(next)
    setTimer(next)
  }

  function start() {
    if (subjectId === null) return
    const at = Date.now()
    update(startTimer(subjectId, colomboDay(at), at))
  }

  function stop() {
    clearTimer()
    setTimer(null)
    setConfirming(false)
  }

  async function onFinish() {
    if (!timer || saving) return
    const minutes = studyMinutes(timer, Date.now())
    if (minutes < 1) {
      stop()
      setMessage(t.tooShort)
      return
    }
    const body = { client_id: timer.client_id, subject_id: timer.subject_id, day: timer.day, minutes }
    setSaving(true)
    setMessage(null)
    try {
      await saveSession(body)
      clearTimer()
      void queryClient.invalidateQueries({ queryKey: ['today'] })
      navigate('/')
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 422)) {
        stop()
        setMessage(error.message)
        setSaving(false)
        return
      }
      addPending(body)
      clearTimer()
      navigate('/', { state: { note: t.savedLater } })
    }
  }

  const length = phase.phase === 'break' ? BREAK_MS : STUDY_MS
  const progress = !timer ? 0 : phase.phase === 'done' ? 1 : 1 - phase.remainingMs / length
  const shown = !timer ? STUDY_MS : phase.remainingMs
  const round = timer ? phase.round : 1
  const label = phase.phase === 'break' ? t.break : t.study

  return (
    <div className="grid gap-6 pb-4 text-white lg:grid-cols-2 lg:items-start">
      <section className="flex min-w-0 flex-col items-center gap-5 pt-2">
        <h1 className="text-center font-heading text-2xl font-bold">{subjectName ?? t.pickSubject}</h1>

        {!timer && (
          <div className="w-full max-w-[320px]">
            <label htmlFor="focus-subject" className="mb-2 block text-sm font-semibold">
              {t.subject}
            </label>
            <select
              id="focus-subject"
              value={subjectId ?? ''}
              onChange={(event) => setChosen(Number(event.target.value) || null)}
              className={`min-h-12 w-full rounded-xl border border-line bg-white px-3 text-text ${focusClass}`}
            >
              <option value="">{t.pickSubject}</option>
              {subjects.data?.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="relative size-64 max-w-full">
          <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden="true">
            <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="white" strokeOpacity="0.15" strokeWidth="10" />
            <circle
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke="var(--color-marigold)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className="font-heading text-5xl font-bold tabular-nums" aria-label={t.timerLabel}>
              {clock(shown)}
            </p>
            <p className="mt-1 text-sm">{t.round(round, ROUNDS)}</p>
            <p className="text-sm font-semibold text-marigold">{label}</p>
          </div>
        </div>

        {message && (
          <p role="alert" className="text-center font-semibold text-marigold">
            {message}
          </p>
        )}

        {finished && (
          <p role="status" className="font-heading text-xl font-bold text-marigold">
            {t.wellDone}
          </p>
        )}

        {confirming ? (
          <div className="flex w-full max-w-[320px] flex-col gap-3 rounded-2xl bg-white/10 p-4">
            <p className="font-semibold">{t.stopQuestion}</p>
            <div className="flex gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirming(false)}
                className={`${buttonBase} flex-1 bg-white text-ink`}
              >
                {t.stopNo}
              </button>
              <button type="button" onClick={stop} className={`${buttonBase} flex-1 border border-white text-white`}>
                {t.stopYes}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex w-full max-w-[320px] flex-col gap-3">
            {!timer && (
              <button
                type="button"
                disabled={subjectId === null}
                onClick={start}
                className={`${buttonBase} bg-marigold text-ink disabled:opacity-60`}
              >
                {t.start}
              </button>
            )}
            {timer && !finished && (
              <button
                type="button"
                onClick={() => update(paused ? resume(timer, Date.now()) : pause(timer, Date.now()))}
                className={`${buttonBase} bg-marigold text-ink`}
              >
                {paused ? t.resume : t.pause}
              </button>
            )}
            {timer && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void onFinish()}
                  className={`${buttonBase} bg-white text-ink disabled:opacity-60`}
                >
                  {t.finish}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className={`${buttonBase} border border-white/60 text-white`}
                >
                  {t.stop}
                </button>
              </>
            )}
          </div>
        )}
      </section>

      <section aria-label={t.phoneArea} className="min-w-0">
        <PhonePanel />
      </section>
    </div>
  )
}
