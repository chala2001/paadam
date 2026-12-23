import { useState } from 'react'
import { useSubjects } from '../api/subjects'
import { useDeleteSlot, type Slot } from '../api/timetable'
import { text } from '../text'
import ConfirmDelete from './ConfirmDelete'
import Sheet from './Sheet'
import SlotForm, { type SlotInitial } from './SlotForm'

type Props = { slot?: Slot; initial?: SlotInitial; defaultWeekday: number; onClose: () => void }

export default function SlotSheet({ slot, initial, defaultWeekday, onClose }: Props) {
  const [confirming, setConfirming] = useState(false)
  const subjects = useSubjects()
  const remove = useDeleteSlot()
  const t = text.timetable

  return (
    <Sheet title={slot ? t.editTitle : t.addTitle} onClose={onClose}>
      {subjects.isPending ? (
        <p role="status">{text.auth.loading}</p>
      ) : confirming && slot ? (
        <ConfirmDelete
          question={t.confirmDelete(slot.kind === 'break' ? slot.title : (slot.subject_name ?? ''))}
          pending={remove.isPending}
          failed={remove.isError}
          onConfirm={() => remove.mutate(slot.id, { onSuccess: onClose })}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <SlotForm
          slot={slot}
          initial={initial}
          defaultWeekday={defaultWeekday}
          onDone={onClose}
          onCancel={onClose}
          onDelete={slot ? () => setConfirming(true) : undefined}
        />
      )}
    </Sheet>
  )
}
