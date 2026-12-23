import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../api/client'
import { useSubjects } from '../api/subjects'
import { useCreateTask, useUpdateTask, type NewTask } from '../api/tasks'
import { text } from '../text'
import { inputClass, labelClass, primaryButton, secondaryButton } from './styles'

const t = text.tasks

const schema = z.object({
  title: z.string().trim().min(1, t.titleRequired).max(120, t.titleTooLong),
  subject_id: z.string(),
  minutes: z
    .string()
    .trim()
    .refine((value) => value === '' || (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 600), t.minutesInvalid),
  due_on: z.string().min(1, t.dueRequired),
})

type FormValues = z.infer<typeof schema>

export type TaskInitial = { id: number; title: string; subject_id: number | null; minutes: number | null; due_on: string | null }

type Props = {
  task?: TaskInitial
  today: string
  onDone: () => void
  onCancel: () => void
  onDelete?: () => void
}

export default function TaskForm({ task, today, onDone, onCancel, onDelete }: Props) {
  const subjects = useSubjects()
  const create = useCreateTask()
  const update = useUpdateTask()
  const save = task ? update : create
  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: task?.title ?? '',
      subject_id: task?.subject_id ? String(task.subject_id) : '',
      minutes: task?.minutes ? String(task.minutes) : '',
      due_on: task?.due_on ?? today,
    },
  })
  const { errors } = formState
  const list = Array.isArray(subjects.data) ? subjects.data : []

  const onSubmit = handleSubmit((values) => {
    const body: NewTask = {
      title: values.title,
      subject_id: values.subject_id === '' ? null : Number(values.subject_id),
      minutes: values.minutes === '' ? null : Number(values.minutes),
      due_on: values.due_on,
    }
    if (task) update.mutate({ id: task.id, changes: body }, { onSuccess: onDone })
    else create.mutate(body, { onSuccess: onDone })
  })

  const message = save.error instanceof ApiError && save.error.message ? save.error.message : text.subjectDetail.saveFailed

  const fieldError = (name: keyof FormValues) =>
    errors[name] && (
      <p id={`task-${name}-error`} role="alert" className="mt-1 text-sm text-ink">
        {errors[name]?.message}
      </p>
    )
  const aria = (name: keyof FormValues) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `task-${name}-error` : undefined,
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="task-title" className={labelClass}>
          {t.title}
        </label>
        <input id="task-title" type="text" autoComplete="off" className={inputClass} {...aria('title')} {...register('title')} />
        {fieldError('title')}
      </div>
      <div>
        <label htmlFor="task-subject_id" className={labelClass}>
          {t.subject}
        </label>
        <select id="task-subject_id" className={inputClass} {...register('subject_id')}>
          <option value="">{t.noSubject}</option>
          {list.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="task-minutes" className={labelClass}>
            {t.minutes}
          </label>
          <input id="task-minutes" type="text" inputMode="numeric" autoComplete="off" className={inputClass} {...aria('minutes')} {...register('minutes')} />
          {fieldError('minutes')}
        </div>
        <div className="min-w-0">
          <label htmlFor="task-due_on" className={labelClass}>
            {t.due}
          </label>
          <input id="task-due_on" type="date" className={inputClass} {...aria('due_on')} {...register('due_on')} />
          {fieldError('due_on')}
        </div>
      </div>
      {save.isError && (
        <p role="alert" className="rounded-xl bg-pale p-3 text-ink">
          {message}
        </p>
      )}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className={`${secondaryButton} flex-1`}>
          {text.subjectDetail.cancel}
        </button>
        <button type="submit" disabled={save.isPending} className={`${primaryButton} flex-1`}>
          {save.isPending ? text.subjectDetail.saving : text.subjectDetail.save}
        </button>
      </div>
      {onDelete && (
        <button type="button" onClick={onDelete} className={secondaryButton}>
          {text.subjectDetail.delete}
        </button>
      )}
    </form>
  )
}
