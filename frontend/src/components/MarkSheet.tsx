import { useState } from 'react'
import { useDeleteMark } from '../api/marks'
import type { Mark, SubjectMarks } from '../api/progress'
import { text } from '../text'
import ConfirmDelete from './ConfirmDelete'
import MarkForm from './MarkForm'
import Sheet from './Sheet'

type Props = { subjects: SubjectMarks[]; mark?: Mark; subjectId?: number; onClose: () => void }

export default function MarkSheet({ subjects, mark, subjectId, onClose }: Props) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeleteMark()
  const t = text.progress.form

  return (
    <Sheet title={mark ? t.editTitle : t.addTitle} onClose={onClose}>
      {confirming && mark ? (
        <ConfirmDelete
          question={t.confirmDelete(mark.exam_name)}
          pending={remove.isPending}
          failed={remove.isError}
          onConfirm={() => remove.mutate(mark.id, { onSuccess: onClose })}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <MarkForm
          subjects={subjects}
          mark={mark}
          subjectId={subjectId}
          onDone={onClose}
          onCancel={onClose}
          onDelete={mark ? () => setConfirming(true) : undefined}
        />
      )}
    </Sheet>
  )
}
