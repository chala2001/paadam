import { useState } from 'react'
import { useSubjects } from '../api/subjects'
import { useDeleteTask } from '../api/tasks'
import type { DoItem } from '../api/today'
import { text } from '../text'
import ConfirmDelete from './ConfirmDelete'
import Sheet from './Sheet'
import TaskForm from './TaskForm'
import { rawTaskTitle } from './taskTitle'

type Props = { item?: DoItem; today: string; onClose: () => void }

export default function TaskSheet({ item, today, onClose }: Props) {
  const [confirming, setConfirming] = useState(false)
  const subjects = useSubjects()
  const remove = useDeleteTask()
  const t = text.tasks
  const list = Array.isArray(subjects.data) ? subjects.data : []
  const task = item && {
    id: item.id,
    title: rawTaskTitle(item.title, item.subject_id, list),
    subject_id: item.subject_id,
    minutes: item.minutes,
    due_on: item.due_on,
  }

  return (
    <Sheet title={task ? t.editTitle : t.addTitle} onClose={onClose}>
      {subjects.isPending ? (
        <p role="status">{text.auth.loading}</p>
      ) : confirming && task ? (
        <ConfirmDelete
          question={t.confirmDelete(task.title)}
          pending={remove.isPending}
          failed={remove.isError}
          onConfirm={() => remove.mutate(task.id, { onSuccess: onClose })}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <TaskForm
          task={task}
          today={today}
          onDone={onClose}
          onCancel={onClose}
          onDelete={task ? () => setConfirming(true) : undefined}
        />
      )}
    </Sheet>
  )
}
