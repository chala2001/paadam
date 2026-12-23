import type { Slot, SlotKind } from '../api/timetable'
import { text } from '../text'
import { formatTime } from '../time'
import { slotLooks } from './slotLooks'
import { focusClass } from './styles'

const legendKinds: SlotKind[] = ['self_study', 'tuition', 'past_paper', 'break']

type Props = { slots: Slot[]; today: number; onSelect: (slot: Slot) => void }

export default function WeekView({ slots, today, onSelect }: Props) {
  return (
    <section aria-label={text.timetable.weekLabel} className="hidden flex-col gap-3 lg:flex">
      <div className="overflow-x-auto">
        <div className="grid min-w-[840px] grid-cols-7 gap-2">
          {text.timetable.days.map((name, index) => (
            <div key={name} className="flex min-w-0 flex-col gap-2">
              <div
                className={`rounded-xl py-2 text-center text-sm font-semibold ${
                  index === today ? 'bg-ink text-white' : 'border border-line bg-white text-ink'
                }`}
              >
                {name}
              </div>
              <ul aria-label={text.timetable.dayNames[index]} className="flex flex-col gap-2">
                {slots
                  .filter((slot) => slot.weekday === index)
                  .map((slot) => (
                    <li key={slot.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(slot)}
                        className={`flex w-full min-w-0 flex-col gap-0.5 rounded-xl p-3 text-left text-xs ${slotLooks[slot.kind]} ${focusClass}`}
                      >
                        <span>{text.timetable.timeRange(formatTime(slot.start_time), formatTime(slot.end_time))}</span>
                        <span className="break-words text-sm font-semibold">
                          {slot.kind === 'break' ? slot.title : (slot.subject_name ?? '')}
                        </span>
                        {slot.note && <span className="break-words">{slot.note}</span>}
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <ul aria-label={text.timetable.legendLabel} className="flex flex-wrap gap-4 text-sm text-text">
        {legendKinds.map((kind) => (
          <li key={kind} className="flex items-center gap-2">
            <span aria-hidden="true" className={`size-3 rounded-sm border border-ink/30 ${slotLooks[kind].split(' ')[0]}`} />
            {text.timetable.kinds[kind]}
          </li>
        ))}
      </ul>
    </section>
  )
}
