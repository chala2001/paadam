import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useCreateNote, useUpdateNote, type Note } from '../api/subjects'
import { text } from '../text'
import { focusClass, inputClass, labelClass, primaryButton, secondaryButton } from './styles'

const t = text.subjectDetail

const schema = z.object({
  kind: z.enum(['note', 'mistake', 'plan']),
  title: z.string().trim().min(1, t.notes.titleRequired).max(100, t.notes.titleTooLong),
  body: z.string().max(5000, t.notes.bodyTooLong),
})

type FormValues = z.infer<typeof schema>

type Props = { subjectId: number; note?: Note; onDone: () => void; onCancel: () => void; onDelete?: () => void }

export default function NoteForm({ subjectId, note, onDone, onCancel, onDelete }: Props) {
  const create = useCreateNote(subjectId)
  const update = useUpdateNote(subjectId)
  const save = note ? update : create
  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { kind: note?.kind ?? 'note', title: note?.title ?? '', body: note?.body ?? '' },
  })
  const { errors } = formState

  const onSubmit = handleSubmit((values) => {
    if (note) update.mutate({ id: note.id, changes: values }, { onSuccess: onDone })
    else create.mutate(values, { onSuccess: onDone })
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <fieldset>
        <legend className={labelClass}>{t.notes.kind}</legend>
        <div className="flex gap-2">
          {(['note', 'mistake', 'plan'] as const).map((kind) => (
            <label
              key={kind}
              className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-line px-2 text-sm font-semibold text-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue"
            >
              <input type="radio" value={kind} className="sr-only" {...register('kind')} />
              {t.notes.kinds[kind]}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="note-title" className={labelClass}>
          {t.notes.title}
        </label>
        <input
          id="note-title"
          type="text"
          autoComplete="off"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? 'note-title-error' : undefined}
          className={inputClass}
          {...register('title')}
        />
        {errors.title && (
          <p id="note-title-error" role="alert" className="mt-1 text-sm text-ink">
            {errors.title.message}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="note-body" className={labelClass}>
          {t.notes.body}
        </label>
        <textarea
          id="note-body"
          rows={5}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={errors.body ? 'note-body-error' : undefined}
          className={`${inputClass} py-2 ${focusClass}`}
          {...register('body')}
        />
        {errors.body && (
          <p id="note-body-error" role="alert" className="mt-1 text-sm text-ink">
            {errors.body.message}
          </p>
        )}
      </div>
      {save.isError && (
        <p role="alert" className="rounded-xl bg-pale p-3 text-ink">
          {t.saveFailed}
        </p>
      )}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className={`${secondaryButton} flex-1`}>
          {t.cancel}
        </button>
        <button type="submit" disabled={save.isPending} className={`${primaryButton} flex-1`}>
          {save.isPending ? t.saving : t.save}
        </button>
      </div>
      {onDelete && (
        <button type="button" onClick={onDelete} className={secondaryButton}>
          {t.delete}
        </button>
      )}
    </form>
  )
}
