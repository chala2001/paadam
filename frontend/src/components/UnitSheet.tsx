import { useState } from 'react'
import { useDeleteUnit, type Unit } from '../api/subjects'
import { text } from '../text'
import ConfirmDelete from './ConfirmDelete'
import Sheet from './Sheet'
import UnitForm from './UnitForm'

type Props = { subjectId: number; unit?: Unit; onClose: () => void }

export default function UnitSheet({ subjectId, unit, onClose }: Props) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeleteUnit(subjectId)
  const t = text.subjectDetail.units
  const title = unit ? t.editTitle : t.add

  return (
    <Sheet title={title} onClose={onClose}>
      {confirming && unit ? (
        <ConfirmDelete
          question={t.confirmDelete(unit.name)}
          pending={remove.isPending}
          failed={remove.isError}
          onConfirm={() => remove.mutate(unit.id, { onSuccess: onClose })}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <UnitForm
          subjectId={subjectId}
          unit={unit}
          onDone={onClose}
          onCancel={onClose}
          onDelete={unit ? () => setConfirming(true) : undefined}
        />
      )}
    </Sheet>
  )
}
