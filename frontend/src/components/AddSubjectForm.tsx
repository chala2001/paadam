import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError } from '../api/client'
import { useCreateSubject } from '../api/subjects'
import { text } from '../text'

const t = text.subjects.form

const schema = z.object({
  name: z.string().trim().min(1, t.nameRequired).max(60, t.nameTooLong),
  target_grade: z.string().trim().min(1, t.gradeRequired).max(10, t.gradeTooLong),
  target_mark: z.number(t.markInvalid).int(t.markInvalid).min(0, t.markInvalid).max(100, t.markInvalid),
})

type FormValues = z.infer<typeof schema>

const focusClass = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue'
const inputClass = `h-12 w-full rounded-xl border border-line bg-white px-3 text-text ${focusClass}`
const labelClass = 'mb-2 block text-sm font-semibold text-ink'

type Props = { onDone: () => void; onCancel: () => void }

export default function AddSubjectForm({ onDone, onCancel }: Props) {
  const create = useCreateSubject()
  const { register, handleSubmit, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', target_grade: 'A', target_mark: 75 },
  })
  const { errors } = formState
  const duplicate = create.error instanceof ApiError && create.error.code === 'DUPLICATE_NAME'
  const failed = create.isError && !duplicate

  const onSubmit = handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: onDone,
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'DUPLICATE_NAME') {
          setError('name', { message: error.message || t.duplicate })
        }
      },
    }),
  )

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="subject-name" className={labelClass}>
          {t.name}
        </label>
        <input
          id="subject-name"
          type="text"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'subject-name-error' : undefined}
          className={inputClass}
          {...register('name')}
        />
        {errors.name && (
          <p id="subject-name-error" role="alert" className="mt-1 text-sm text-ink">
            {errors.name.message}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="subject-grade" className={labelClass}>
          {t.grade}
        </label>
        <input
          id="subject-grade"
          type="text"
          aria-invalid={errors.target_grade ? true : undefined}
          aria-describedby={errors.target_grade ? 'subject-grade-error' : undefined}
          className={inputClass}
          {...register('target_grade')}
        />
        {errors.target_grade && (
          <p id="subject-grade-error" role="alert" className="mt-1 text-sm text-ink">
            {errors.target_grade.message}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="subject-mark" className={labelClass}>
          {t.mark}
        </label>
        <input
          id="subject-mark"
          type="number"
          inputMode="numeric"
          aria-invalid={errors.target_mark ? true : undefined}
          aria-describedby={errors.target_mark ? 'subject-mark-error' : undefined}
          className={inputClass}
          {...register('target_mark', { valueAsNumber: true })}
        />
        {errors.target_mark && (
          <p id="subject-mark-error" role="alert" className="mt-1 text-sm text-ink">
            {errors.target_mark.message}
          </p>
        )}
      </div>
      {failed && (
        <p role="alert" className="rounded-xl bg-pale p-3 text-ink">
          {t.failed}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          className={`h-12 flex-1 rounded-[14px] border border-line bg-white px-4 font-semibold text-ink ${focusClass}`}
        >
          {t.cancel}
        </button>
        <button
          type="submit"
          disabled={create.isPending}
          className={`h-12 flex-1 rounded-[14px] bg-ink px-4 font-semibold text-white disabled:opacity-60 ${focusClass}`}
        >
          {create.isPending ? t.saving : t.save}
        </button>
      </div>
    </form>
  )
}
