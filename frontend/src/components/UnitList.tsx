import { useState } from 'react'
import { nextStatus, useUpdateUnit, type Unit } from '../api/subjects'
import { text } from '../text'
import StatusPill from './StatusPill'
import { focusClass, primaryButton } from './styles'
import UnitSheet from './UnitSheet'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function shortDate(iso: string) {
  const [, month, day] = iso.split('-').map(Number)
  return `${day} ${months[month - 1]}`
}

type Props = { subjectId: number; units: Unit[] }

export default function UnitList({ subjectId, units }: Props) {
  const t = text.subjectDetail.units
  const update = useUpdateUnit(subjectId)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Unit | null>(null)

  return (
    <div className="flex flex-col gap-3">
      {units.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-white p-4">
          <p className="font-semibold text-ink">{t.empty}</p>
          <button type="button" onClick={() => setAdding(true)} className={primaryButton}>
            {t.add}
          </button>
        </div>
      ) : (
        <>
          <ul className="rounded-2xl border border-line bg-white px-3">
            {units.map((unit) => (
              <li key={unit.id} className="flex items-center gap-2 border-b border-line py-2 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-ink">{unit.name}</p>
                  {unit.status === 'revise' && unit.next_revise_on && (
                    <p className="text-xs text-muted">{t.reviseOn(shortDate(unit.next_revise_on))}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(unit)}
                  aria-label={t.editLabel(unit.name)}
                  className={`min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-blue underline ${focusClass}`}
                >
                  {t.edit}
                </button>
                <StatusPill
                  name={unit.name}
                  status={unit.status}
                  onTap={() => update.mutate({ id: unit.id, changes: { status: nextStatus[unit.status] } })}
                />
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{t.hint}</p>
          <button type="button" onClick={() => setAdding(true)} className={primaryButton}>
            {t.add}
          </button>
        </>
      )}
      {adding && <UnitSheet subjectId={subjectId} onClose={() => setAdding(false)} />}
      {editing && <UnitSheet subjectId={subjectId} unit={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
