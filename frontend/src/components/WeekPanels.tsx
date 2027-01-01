import { Link } from 'react-router'
import type { Hours, PhoneWeek, StudyMore } from '../api/progress'
import { text } from '../text'
import { formatHours, formatMinutes } from '../time'
import { focusClass } from './styles'

type Props = { hours: Hours; phone: PhoneWeek; studyMore: StudyMore | null }

function phoneLine(phone: PhoneWeek): string {
  const diff = phone.this_week - phone.last_week
  if (diff === 0) return text.progress.phoneSame
  return diff < 0 ? text.progress.phoneLess(formatMinutes(-diff)) : text.progress.phoneMore(formatMinutes(diff))
}

export default function WeekPanels({ hours, phone, studyMore }: Props) {
  const largest = Math.max(0, ...hours.subjects.map((entry) => entry.minutes))
  return (
    <>
      <section aria-labelledby="hours-heading" className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="hours-heading" className="text-lg font-bold text-ink">
            {text.progress.hoursHeading}
          </h2>
          <p className="text-sm text-text">
            {text.progress.hoursOf(formatHours(hours.total_minutes), formatHours(hours.goal_minutes))}
          </p>
        </div>
        <ul className="flex flex-col gap-2">
          {hours.subjects.map((entry) => (
            <li key={entry.id} className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-2 text-sm text-ink">
              <span className="truncate">{entry.name}</span>
              <div aria-hidden="true" data-testid="hours-bar" className="h-2.5 rounded-full bg-pale">
                <div
                  className="h-full rounded-full bg-blue"
                  style={{ width: largest === 0 ? '0%' : `${(entry.minutes / largest) * 100}%` }}
                />
              </div>
              <span className="text-right font-semibold">{formatHours(entry.minutes)}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
        <section aria-labelledby="phone-heading" className="flex flex-col gap-1 rounded-2xl border border-line bg-white p-4">
          <h2 id="phone-heading" className="text-sm text-text">
            {text.progress.phoneHeading}
          </h2>
          <p className="text-2xl font-bold text-ink">{formatMinutes(phone.this_week)}</p>
          <p className="text-sm text-text">{phoneLine(phone)}</p>
        </section>
        {studyMore && (
          <Link
            to={`/subjects/${studyMore.subject_id}`}
            className={`flex min-w-0 flex-col gap-1 rounded-2xl bg-marigold p-4 text-ink ${focusClass}`}
          >
            <span className="text-sm">{text.progress.studyMore}</span>
            <span className="text-2xl font-bold [overflow-wrap:anywhere]">{studyMore.name}</span>
            <span className="text-sm">
              {studyMore.week_minutes < 60 ? text.progress.studyLowBoth : text.progress.studyLowest}
            </span>
          </Link>
        )}
      </div>
    </>
  )
}
