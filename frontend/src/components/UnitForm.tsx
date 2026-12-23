import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useCreateUnit, useUpdateUnit, type Unit } from '../api/subjects'
import { text } from '../text'
import { inputClass, labelClass, primaryButton, secondaryButton } from './styles'

const t = text.subjectDetail

const schema = z.object({
  name: z.string().trim().min(1, t.units.nameRequired).max(120, t.units.nameTooLong),
})

type FormValues = z.infer<typeof schema>

type Props = { subjectId: number; unit?: Unit; onDone: () => void; onCancel: () => void; onDelete?: () => void }

export default function UnitForm({ subjectId, unit, onDone, onCancel, onDelete }: Props) {
  const create = useCreateUnit(subjectId)
  const update = useUpdateUnit(subjectId)
  const save = unit ? update : create
  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: unit?.name ?? '' },
  })
  const { errors } = formState

  const onSubmit = handleSubmit(({ name }) => {
    if (unit) update.mutate({ id: unit.id, changes: { name } }, { onSuccess: onDone })
    else create.mutate({ name }, { onSuccess: onDone })
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="unit-name" className={labelClass}>
          {t.units.name}
        </label>
        <input
          id="unit-name"
          type="text"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'unit-name-error' : undefined}
          className={inputClass}
          {...register('name')}
        />
        {errors.name && (
          <p id="unit-name-error" role="alert" className="mt-1 text-sm text-ink">
            {errors.name.message}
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
