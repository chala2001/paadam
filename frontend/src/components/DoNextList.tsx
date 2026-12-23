import { useState } from 'react'
import { useTickItem, type DoItem } from '../api/today'
import { text } from '../text'
import { formatTime } from '../time'
import { focusClass, secondaryButton } from './styles'
import TaskSheet from './TaskSheet'

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000)
}

function subtitle(item: DoItem, date: string) {
  const late = item.due_on ? daysBetween(item.due_on, date) : 0
  if (item.subtitle_kind === 'slot_now') return text.today.slotNow
  if (item.subtitle_kind === 'slot_at') return text.today.slotAt(formatTime(item.start_time ?? '00:00'))
  if (item.subtitle_kind === 'revise') {
    if (item.done) return text.today.revisedToday
    return late <= 0 ? text.today.reviseToday : text.today.reviseLate(late)
  }
  return late <= 0 ? text.today.taskToday : text.today.taskLate(late)
}

function labelOf(item: DoItem, date: string) {
  return (
    <>
      <span
        id={`do-title-${item.type}-${item.id}`}
        className={`block break-words font-semibold ${item.done ? 'text-muted line-through' : 'text-ink'}`}>
        {item.title}
      </span>
      <span className="block break-words text-sm text-muted">{subtitle(item, date)}</span>
    </>
  )
}

export default function DoNextList({ items, date }: { items: DoItem[]; date: string }) {
  const tick = useTickItem()
  const [sheet, setSheet] = useState<'add' | DoItem | null>(null)
  const doneCount = items.filter((item) => item.done).length

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">{text.today.doNext}</h2>
        {items.length > 0 && (
          <p className="shrink-0 text-sm text-muted">{text.today.doneCount(doneCount, items.length)}</p>
        )}
      </div>
      {items.length === 0 && <p className="text-muted">{text.today.nothingNext}</p>}
      {items.length > 0 && (
        <ul aria-label={text.today.doNext} className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={`${item.type}-${item.id}`}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-line bg-white p-3">
                <input
                  type="checkbox"
                  checked={item.done}
                  aria-labelledby={`do-title-${item.type}-${item.id}`}
                  disabled={item.type === 'unit' && item.done}
                  onChange={(event) => tick.mutate({ item, done: event.target.checked })}
                  className={`size-6 shrink-0 accent-blue ${focusClass}`}
                />
                <span className="min-w-0 flex-1">
                  {item.type === 'task' ? (
                    <button
                      type="button"
                      aria-label={text.tasks.editLabel(item.title)}
                      onClick={(event) => {
                        event.preventDefault()
                        setSheet(item)
                      }}
                      className={`block w-full min-w-0 rounded-lg text-left ${focusClass}`}>
                      {labelOf(item, date)}
                    </button>
                  ) : (
                    labelOf(item, date)
                  )}
                </span>
                {item.minutes !== null && (
                  <span className="shrink-0 text-sm text-text">{text.today.minutes(item.minutes)}</span>
                )}
              </label>
            </li>
          ))}
        </ul>
      )}
      {tick.isError && <p role="alert" className="text-sm font-semibold text-ink">{text.today.saveFailed}</p>}
      <button type="button" onClick={() => setSheet('add')} className={`${secondaryButton} self-start`}>
        {text.tasks.add}
      </button>
      {sheet && (
        <TaskSheet
          key={sheet === 'add' ? 'add' : sheet.id}
          item={sheet === 'add' ? undefined : sheet}
          today={date}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  )
}
