import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../api/client'
import { useCreateMark, useUpdateMark, type NewMark } from '../api/marks'
import type { Mark, SubjectMarks } from '../api/progress'
import { text } from '../text'
import { inputClass, labelClass, primaryButton, secondaryButton } from './styles'

const t = text.progress.form

function colomboToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(now)
}

type FormValues = {
  subject_id: string
  exam_name: string
  taken_on: string
  mark: string
}

type Props = {
  subjects: SubjectMarks[]
  mark?: Mark
  subjectId?: number
  onDone: () => void
  onCancel: () => void
  onDelete?: () => void
}

export default function MarkForm({ subjects, mark, subjectId, onDone, onCancel, onDelete }: Props) {
  const today = colomboToday()
  const create = useCreateMark()
  const update = useUpdateMark()
  const save = mark ? update : create

  const schema = z.object({
    subject_id: z.string().min(1),
    exam_name: z.string().trim().min(1, t.examRequired).max(60, t.examTooLong),
    taken_on: z
      .string()
      .min(1, t.dateRequired)
      .refine((value) => value <= today, t.dateFuture),
    mark: z
      .string()
      .trim()
      .refine((value) => /^\d+$/.test(value) && Number(value) <= 100, t.markInvalid),
  })

  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      subject_id: String(mark?.subject_id ?? subjectId ?? subjects[0]?.id ?? ''),
      exam_name: mark?.exam_name ?? '',
      taken_on: mark?.taken_on ?? today,
      mark: mark ? String(mark.mark) : '',
    },
  })
  const { errors } = formState

  const onSubmit = handleSubmit((values) => {
    const body: NewMark = {
      subject_id: Number(values.subject_id),
      exam_name: values.exam_name,
      taken_on: values.taken_on,
      mark: Number(values.mark),
    }
    if (mark) update.mutate({ id: mark.id, changes: body }, { onSuccess: onDone })
    else create.mutate(body, { onSuccess: onDone })
  })

  const message = save.error instanceof ApiError && save.error.message ? save.error.message : text.subjectDetail.saveFailed

  const fieldError = (name: keyof FormValues) =>
    errors[name] && (
      <p id={`mark-${name}-error`} role="alert" className="mt-1 text-sm text-ink">
        {errors[name]?.message}
      </p>
    )
  const aria = (name: keyof FormValues) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `mark-${name}-error` : undefined,
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="mark-subject_id" className={labelClass}>
          {t.subject}
        </label>
        <select id="mark-subject_id" className={inputClass} {...register('subject_id')}>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="mark-exam_name" className={labelClass}>
          {t.exam}
        </label>
        <input
          id="mark-exam_name"
          type="text"
          autoComplete="off"
          placeholder={t.examPlaceholder}
          className={inputClass}
          {...aria('exam_name')}
          {...register('exam_name')}
        />
        {fieldError('exam_name')}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="mark-taken_on" className={labelClass}>
            {t.date}
          </label>
          <input id="mark-taken_on" type="date" max={today} className={inputClass} {...aria('taken_on')} {...register('taken_on')} />
          {fieldError('taken_on')}
        </div>
        <div className="min-w-0">
          <label htmlFor="mark-mark" className={labelClass}>
            {t.mark}
          </label>
          <input id="mark-mark" type="text" inputMode="numeric" autoComplete="off" className={inputClass} {...aria('mark')} {...register('mark')} />
          {fieldError('mark')}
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
