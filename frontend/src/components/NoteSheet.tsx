import { useState } from 'react'
import { useDeleteNote, type Note } from '../api/subjects'
import { text } from '../text'
import ConfirmDelete from './ConfirmDelete'
import NoteForm from './NoteForm'
import Sheet from './Sheet'

type Props = { subjectId: number; note?: Note; onClose: () => void }

export default function NoteSheet({ subjectId, note, onClose }: Props) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeleteNote(subjectId)
  const t = text.subjectDetail.notes

  return (
    <Sheet title={note ? t.editTitle : t.write} onClose={onClose}>
      {confirming && note ? (
        <ConfirmDelete
          question={t.confirmDelete(note.title)}
          pending={remove.isPending}
          failed={remove.isError}
          onConfirm={() => remove.mutate(note.id, { onSuccess: onClose })}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <NoteForm
          subjectId={subjectId}
          note={note}
          onDone={onClose}
          onCancel={onClose}
          onDelete={note ? () => setConfirming(true) : undefined}
        />
      )}
    </Sheet>
  )
}
