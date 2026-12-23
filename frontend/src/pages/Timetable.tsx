import { useState } from 'react'
import { useTimetable, type Slot } from '../api/timetable'
import SlotSheet from '../components/SlotSheet'
import type { SlotInitial } from '../components/SlotForm'
import { slotLooks } from '../components/slotLooks'
import WeekView from '../components/WeekView'
import { focusClass, primaryButton } from '../components/styles'
import { text } from '../text'
import { colomboWeekday, formatTime } from '../time'

function SlotRow({ slot, onSelect }: { slot: Slot; onSelect: (slot: Slot) => void }) {
  const name = slot.kind === 'break' ? slot.title : (slot.subject_name ?? '')
  return (
    <li className="flex items-start gap-3">
      <span className="w-16 shrink-0 pt-3 text-sm text-muted">{formatTime(slot.start_time)}</span>
      <button
        type="button"
        onClick={() => onSelect(slot)}
        className={`min-h-11 min-w-0 flex-1 rounded-2xl px-4 py-3 text-left ${slotLooks[slot.kind]} ${focusClass}`}
      >
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 break-words font-semibold">{name}</span>
          <span className="shrink-0 text-xs font-semibold">{text.timetable.kinds[slot.kind]}</span>
        </span>
        <span className="mt-1 block text-sm">
          {text.timetable.timeRange(formatTime(slot.start_time), formatTime(slot.end_time))}
        </span>
        {slot.note && <span className="mt-1 block break-words text-sm">{slot.note}</span>}
      </button>
    </li>
  )
}

export default function Timetable() {
  const timetable = useTimetable()
  const [day, setDay] = useState(() => colomboWeekday())
  const [sheet, setSheet] = useState<{ slot?: Slot; initial?: SlotInitial } | null>(null)
  const gap = timetable.data?.gap
  const onAdd = () => setSheet({})
  const onSelect = (slot: Slot) => setSheet({ slot })
  const today = colomboWeekday()
  const slots = timetable.data?.slots.filter((slot) => slot.weekday === day)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">{text.timetable.heading}</h1>
        <button type="button" onClick={onAdd} className={primaryButton}>
          {text.timetable.add}
        </button>
      </div>
      {timetable.isPending && (
        <div role="status" aria-label={text.auth.loading}>
          <ul aria-hidden="true" className="flex flex-col gap-3">
            {[0, 1, 2].map((key) => (
              <li key={key} className="h-16 rounded-2xl bg-pale" />
            ))}
          </ul>
        </div>
      )}
      {timetable.isError && (
        <div role="alert" className="flex flex-col items-start gap-3 p-2">
          <p>{text.timetable.loadFailed}</p>
          <button type="button" onClick={() => timetable.refetch()} className={primaryButton}>
            {text.timetable.retry}
          </button>
        </div>
      )}
      <section aria-label={text.timetable.dayViewLabel} className="flex flex-col gap-4 lg:hidden">
        <div role="group" aria-label={text.timetable.daysLabel} className="grid grid-cols-7 gap-1">
          {text.timetable.days.map((name, index) => (
            <button
              key={name}
              type="button"
              aria-pressed={index === day}
              aria-label={text.timetable.dayNames[index]}
              onClick={() => setDay(index)}
              className={`min-h-11 rounded-xl text-sm font-semibold ${
                index === day ? 'bg-ink text-white' : 'border border-line bg-white text-ink'
              } ${focusClass}`}
            >
              {name}
            </button>
          ))}
        </div>
        {slots && (
          <div className="rounded-2xl border border-line bg-white p-3">
            {slots.length === 0 && <p className="p-2 text-muted">{text.timetable.empty}</p>}
            {slots.length > 0 && (
              <ul className="flex flex-col gap-3">
                {slots.map((slot) => (
                  <SlotRow key={slot.id} slot={slot} onSelect={onSelect} />
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      <WeekView slots={timetable.data?.slots ?? []} today={today} onSelect={onSelect} />
      {gap && (
        <section
          aria-label={text.timetable.gapLabel}
          className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
        >
          <p className="min-w-0 break-words text-text">
            <span className="font-semibold text-ink">{text.timetable.gapNoSlot(gap.subject_name)}</span>{' '}
            {text.timetable.gapOffer(text.timetable.dayNames[gap.weekday])}
          </p>
          <button
            type="button"
            onClick={() =>
              setSheet({
                initial: {
                  subject_id: gap.subject_id,
                  weekday: gap.weekday,
                  start_time: gap.start_time,
                  end_time: gap.end_time,
                  kind: 'self_study',
                },
              })
            }
            className={`min-h-11 shrink-0 rounded-[14px] bg-marigold px-4 font-semibold text-ink ${focusClass}`}
          >
            {text.timetable.gapAdd}
          </button>
        </section>
      )}
      {sheet && <SlotSheet slot={sheet.slot} initial={sheet.initial} defaultWeekday={day} onClose={() => setSheet(null)} />}
    </div>
  )
}
