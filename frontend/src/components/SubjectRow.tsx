import { Link } from 'react-router'
import type { SubjectSummary } from '../api/subjects'
import { text } from '../text'

export default function SubjectRow({ subject }: { subject: SubjectSummary }) {
  const { id, name, units_done, units_total, target_grade } = subject
  const percent = units_total === 0 ? 0 : Math.round((units_done / units_total) * 100)

  return (
    <li>
      <Link
        to={`/subjects/${id}`}
        className="block min-h-11 rounded-xl px-2 py-3 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue"
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 break-words font-semibold text-ink">{name}</span>
          <span className="shrink-0 text-sm text-muted">
            {units_total === 0 ? text.subjects.addFirstUnit : text.subjects.count(units_done, units_total, target_grade)}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-2 h-2 overflow-hidden rounded-full bg-line"
        >
          <div className="h-full rounded-full bg-blue" style={{ width: `${percent}%` }} />
        </div>
      </Link>
    </li>
  )
}
