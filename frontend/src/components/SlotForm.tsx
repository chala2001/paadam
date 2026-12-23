import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../api/client'
import { useSubjects } from '../api/subjects'
import { useCreateSlot, useUpdateSlot, type NewSlot, type Slot, type SlotKind } from '../api/timetable'
import { text } from '../text'
import { inputClass, labelClass, primaryButton, secondaryButton } from './styles'

const t = text.timetable.form
const kinds: SlotKind[] = ['self_study', 'tuition', 'past_paper', 'break']

const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
const timeField = z.string().regex(/^\d{2}:\d{2}/, t.timeRequired)

const schema = z
  .object({
    weekday: z.string(),
    start_time: timeField,
    end_time: timeField,
    kind: z.enum(['self_study', 'tuition', 'past_paper', 'break']),
    subject_id: z.string(),
    title: z.string().trim().max(60, t.titleTooLong),
    note: z.string().trim().max(120, t.noteTooLong),
  })
  .superRefine((values, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    const startOk = /^\d{2}:\d{2}/.test(values.start_time)
    const endOk = /^\d{2}:\d{2}/.test(values.end_time)
    if (startOk && Number(values.start_time.slice(3, 5)) % 5 !== 0) fail('start_time', t.fiveMinutes)
    if (endOk && Number(values.end_time.slice(3, 5)) % 5 !== 0) fail('end_time', t.fiveMinutes)
    if (startOk && endOk && toMinutes(values.end_time) <= toMinutes(values.start_time)) fail('end_time', t.endAfterStart)
    if (values.kind === 'break') {
      if (values.title.length === 0) fail('title', t.titleRequired)
    } else if (values.subject_id === '') {
      fail('subject_id', t.subjectRequired)
    }
  })

type FormValues = z.infer<typeof schema>

export type SlotInitial = Partial<Pick<NewSlot, 'subject_id' | 'weekday' | 'start_time' | 'end_time' | 'kind'>>

type Props = {
  slot?: Slot
  initial?: SlotInitial
  defaultWeekday: number
  onDone: () => void
  onCancel: () => void
  onDelete?: () => void
}

export default function SlotForm({ slot, initial, defaultWeekday, onDone, onCancel, onDelete }: Props) {
  const subjects = useSubjects()
  const create = useCreateSlot()
  const update = useUpdateSlot()
  const save = slot ? update : create
  const source = slot ?? initial
  const { register, handleSubmit, control, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      weekday: String(source?.weekday ?? defaultWeekday),
      start_time: source?.start_time ?? '',
      end_time: source?.end_time ?? '',
      kind: source?.kind ?? 'self_study',
      subject_id: source?.subject_id ? String(source.subject_id) : '',
      title: slot?.title ?? '',
      note: slot?.note ?? '',
    },
  })
  const { errors } = formState
  const kind = useWatch({ control, name: 'kind' })
  const isBreak = kind === 'break'
  const list = Array.isArray(subjects.data) ? subjects.data : []

  const onSubmit = handleSubmit((values) => {
    const body: NewSlot = {
      weekday: Number(values.weekday),
      start_time: values.start_time.slice(0, 5),
      end_time: values.end_time.slice(0, 5),
      kind: values.kind,
      subject_id: isBreak ? null : Number(values.subject_id),
      title: isBreak ? values.title : '',
      note: values.note,
    }
    if (slot) update.mutate({ id: slot.id, changes: body }, { onSuccess: onDone })
    else create.mutate(body, { onSuccess: onDone })
  })

  const message = save.error instanceof ApiError && save.error.message ? save.error.message : text.subjectDetail.saveFailed

  const fieldError = (name: keyof FormValues) =>
    errors[name] && (
      <p id={`slot-${name}-error`} role="alert" className="mt-1 text-sm text-ink">
        {errors[name]?.message}
      </p>
    )
  const aria = (name: keyof FormValues) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `slot-${name}-error` : undefined,
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="slot-weekday" className={labelClass}>
          {t.day}
        </label>
        <select id="slot-weekday" className={inputClass} {...register('weekday')}>
          {text.timetable.dayNames.map((name, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="slot-start_time" className={labelClass}>
            {t.start}
          </label>
          <input id="slot-start_time" type="time" step="300" className={inputClass} {...aria('start_time')} {...register('start_time')} />
          {fieldError('start_time')}
        </div>
        <div className="min-w-0">
          <label htmlFor="slot-end_time" className={labelClass}>
            {t.end}
          </label>
          <input id="slot-end_time" type="time" step="300" className={inputClass} {...aria('end_time')} {...register('end_time')} />
          {fieldError('end_time')}
        </div>
      </div>
      <p className="-mt-2 text-sm text-muted">{t.noCross}</p>
      <div>
        <label htmlFor="slot-kind" className={labelClass}>
          {t.kind}
        </label>
        <select id="slot-kind" className={inputClass} {...register('kind')}>
          {kinds.map((value) => (
            <option key={value} value={value}>
              {text.timetable.kinds[value]}
            </option>
          ))}
        </select>
      </div>
      {!isBreak && (
        <div>
          <label htmlFor="slot-subject_id" className={labelClass}>
            {t.subject}
          </label>
          <select id="slot-subject_id" className={inputClass} {...aria('subject_id')} {...register('subject_id')}>
            <option value="">{t.chooseSubject}</option>
            {list.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
          {fieldError('subject_id')}
          {list.length === 0 && <p className="mt-1 text-sm text-ink">{t.noSubjects}</p>}
        </div>
      )}
      {isBreak && (
        <div>
          <label htmlFor="slot-title" className={labelClass}>
            {t.title}
          </label>
          <input id="slot-title" type="text" autoComplete="off" className={inputClass} {...aria('title')} {...register('title')} />
          {fieldError('title')}
        </div>
      )}
      <div>
        <label htmlFor="slot-note" className={labelClass}>
          {t.note}
        </label>
        <input id="slot-note" type="text" autoComplete="off" className={inputClass} {...aria('note')} {...register('note')} />
        {fieldError('note')}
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
