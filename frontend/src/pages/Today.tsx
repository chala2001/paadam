import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { useToday, type Now, type TodaySlot } from '../api/today'
import DoNextList from '../components/DoNextList'
import { slotLooks } from '../components/slotLooks'
import { focusClass, primaryButton } from '../components/styles'
import { text } from '../text'
import { formatMinutes, formatTime } from '../time'

const panel = 'rounded-2xl border border-line bg-white p-4'
const marigoldLink = `inline-flex min-h-11 shrink-0 items-center justify-center rounded-[14px] bg-marigold px-4 font-semibold text-ink ${focusClass}`

function slotName(slot: TodaySlot) {
  return slot.kind === 'break' ? slot.title : (slot.subject_name ?? slot.title)
}

function range(slot: TodaySlot) {
  return text.timetable.timeRange(formatTime(slot.start_time), formatTime(slot.end_time))
}

function NowPanel({ now }: { now: Now }) {
  const { slot, next_study: nextStudy } = now
  let body: ReactNode
  if (slot && (now.state === 'running' || now.state === 'next' || now.state === 'tomorrow')) {
    const canStart = slot.kind !== 'break' && slot.subject_id !== null
    body = (
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm">{text.today.nowLabel(text.today.nowNames[now.state], range(slot))}</p>
          <p className="mt-1 break-words text-2xl font-bold">{slotName(slot)}</p>
          {slot.note && <p className="mt-1 break-words text-sm">{slot.note}</p>}
          {slot.kind === 'break' && nextStudy && (
            <p className="mt-2 break-words text-sm">{text.today.nextStudy(slotName(nextStudy), range(nextStudy))}</p>
          )}
        </div>
        {canStart && (
          <Link to={`/focus?subject=${slot.subject_id}`} className={`${marigoldLink} lg:min-w-40`}>
            {text.today.startStudying}
          </Link>
        )}
      </div>
    )
  } else if (now.state === 'rest') {
    body = <p className="text-lg font-semibold">{text.today.rest}</p>
  } else {
    body = (
      <Link to="/timetable" className={marigoldLink}>
        {text.today.makeTimetable}
      </Link>
    )
  }
  return <section className="rounded-2xl bg-ink p-4 text-white lg:col-start-1 lg:row-start-2">{body}</section>
}

export default function Today() {
  const today = useToday()
  const data = today.data
  const note = (useLocation().state as { note?: string } | null)?.note

  if (today.isPending) {
    return (
      <div role="status" aria-label={text.auth.loading} className="flex flex-col gap-4">
        {[0, 1, 2].map((key) => (
          <div key={key} aria-hidden="true" className="h-24 rounded-2xl bg-pale" />
        ))}
      </div>
    )
  }
  if (!data) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 p-2">
        <p>{text.today.loadFailed}</p>
        <button type="button" onClick={() => today.refetch()} className={primaryButton}>
          {text.today.retry}
        </button>
      </div>
    )
  }

  const exam = data.grade >= 12 ? 'A/L' : 'O/L'
  const percent = data.study_goal > 0 ? Math.min(100, Math.round((data.study_minutes / data.study_goal) * 100)) : 0

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <header className="flex items-start justify-between gap-3 lg:col-span-2">
        <div className="min-w-0">
          <p className="text-sm text-muted">{text.timetable.dayNames[data.weekday]}</p>
          <h1 className="break-words text-2xl font-bold text-ink">
            <Link to="/settings" className={`rounded-lg ${focusClass}`}>
              {text.today.greeting(data.name.split(' ')[0])}
            </Link>
          </h1>
        </div>
        {data.days_left !== null && (
          <p className="shrink-0 rounded-2xl bg-marigold px-3 py-2 font-bold text-ink">
            {text.today.daysLeft(data.days_left, exam)}
          </p>
        )}
      </header>

      {note && (
        <p role="status" className="rounded-2xl bg-pale p-3 text-sm text-ink lg:col-span-2">
          {note}
        </p>
      )}

      <NowPanel now={data.now} />

      <section className="flex flex-col gap-2 lg:col-start-1 lg:row-start-3">
        <DoNextList items={data.do_next} date={data.date} />
      </section>

      <div className="contents lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:flex lg:flex-col lg:gap-4">
        <section className={panel}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-bold text-ink">{text.today.studiedToday}</h2>
            <p className="text-sm text-text">
              {text.today.studiedOf(formatMinutes(data.study_minutes), formatMinutes(data.study_goal))}
            </p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-pale">
            <div className="h-full rounded-full bg-blue" style={{ width: `${percent}%` }} />
          </div>
        </section>

        <section className={panel}>
          <h2 className="font-bold text-ink">{text.today.timetableToday}</h2>
          {data.slots.length === 0 && <p className="mt-2 text-muted">{text.today.noSlots}</p>}
          {data.slots.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {data.slots.map((slot) => (
                <li key={slot.id} className="flex items-center gap-3 text-sm">
                  <span className="w-16 shrink-0 text-muted">{formatTime(slot.start_time)}</span>
                  <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${slotLooks[slot.kind]}`} />
                  <span className="min-w-0 flex-1 break-words font-semibold text-ink">{slotName(slot)}</span>
                  <span className="shrink-0 text-xs text-muted">{text.timetable.kinds[slot.kind]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${panel} flex items-center justify-between gap-3`}>
          <div className="min-w-0">
            <h2 className="font-bold text-ink">{text.today.phoneToday}</h2>
            <p className="text-sm text-text">
              {text.today.phoneOf(formatMinutes(data.phone_minutes), formatMinutes(data.phone_limit))}
            </p>
          </div>
          <Link
            to="/focus"
            className={`inline-flex min-h-11 shrink-0 items-center rounded-[14px] bg-pale px-4 font-semibold text-ink ${focusClass}`}
          >
            {text.today.addTime}
          </Link>
        </section>
      </div>

      {data.my_words && (
        <p className="text-center text-sm text-ink lg:col-span-2 lg:text-left">
          <q>{data.my_words}</q> <span className="text-muted">{text.today.myWords}</span>
        </p>
      )}
    </div>
  )
}
