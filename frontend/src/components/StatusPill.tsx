import type { UnitStatus } from '../api/subjects'
import { text } from '../text'
import { focusClass } from './styles'

const looks: Record<UnitStatus, string> = {
  todo: 'bg-ground text-text',
  learning: 'bg-sky text-ink',
  revise: 'bg-marigold text-ink',
  done: 'bg-ink text-white',
}

type Props = { name: string; status: UnitStatus; onTap: () => void }

export default function StatusPill({ name, status, onTap }: Props) {
  const word = text.subjectDetail.units.status[status]
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={text.subjectDetail.units.statusLabel(name, word)}
      className={`min-h-11 min-w-24 shrink-0 rounded-full px-4 text-sm font-semibold ${looks[status]} ${focusClass}`}
    >
      {word}
    </button>
  )
}
