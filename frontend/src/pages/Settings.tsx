import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { useDeleteMe, useLogout, useMe, useUpdateMe, type Me, type MeChanges } from '../api/auth'
import GradePicker from '../components/GradePicker'
import Panel from '../components/Panel'
import RemindersPanel from '../components/RemindersPanel'
import { focusClass, inputClass, labelClass, primaryButton, secondaryButton } from '../components/styles'
import { text } from '../text'
import { formatDate, formatHours } from '../time'
import { settingsSchema, type SettingsForm } from './settingsSchema'

const t = text.settings

function SettingsFormPanel({ me }: { me: Me }) {
  const update = useUpdateMe()
  const { register, handleSubmit, setValue, watch, formState } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      grade: me.grade ?? 0,
      exam_date: me.exam_date ?? '',
      my_words: me.my_words,
      daily_study_minutes: me.daily_study_minutes,
      daily_phone_minutes: me.daily_phone_minutes,
    },
  })
  const errors = formState.errors
  const grade = watch('grade')
  const words = watch('my_words') ?? ''
  const study = watch('daily_study_minutes')

  const onSubmit = handleSubmit((values) => {
    const changes: MeChanges = {}
    if (values.grade !== me.grade) changes.grade = values.grade
    if ((values.exam_date || null) !== me.exam_date) changes.exam_date = values.exam_date || null
    if (values.my_words.trim() !== me.my_words) changes.my_words = values.my_words
    if (values.daily_study_minutes !== me.daily_study_minutes) changes.daily_study_minutes = values.daily_study_minutes
    if (values.daily_phone_minutes !== me.daily_phone_minutes) changes.daily_phone_minutes = values.daily_phone_minutes
    update.mutate(changes)
  })

  return (
    <Panel>
      <h2 className="mb-4 text-lg font-bold text-ink">{t.details}</h2>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <section>
          <p id="grade-label" className={labelClass}>
            {t.grade}
          </p>
          <GradePicker
            value={grade}
            onChange={(value) => setValue('grade', value, { shouldDirty: true })}
            describedBy={errors.grade ? 'grade-error' : undefined}
          />
          {errors.grade && (
            <p id="grade-error" role="alert" className="mt-1 text-sm text-ink">
              {errors.grade.message}
            </p>
          )}
        </section>

        <div>
          <label htmlFor="exam-date" className={labelClass}>
            {t.examDate}
          </label>
          <input
            id="exam-date"
            type="date"
            aria-invalid={errors.exam_date ? true : undefined}
            className={inputClass}
            {...register('exam_date')}
          />
          {errors.exam_date && (
            <p role="alert" className="mt-1 text-sm text-ink">
              {errors.exam_date.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="my-words" className={labelClass}>
            {t.words}
          </label>
          <input
            id="my-words"
            type="text"
            aria-invalid={errors.my_words ? true : undefined}
            className={inputClass}
            {...register('my_words')}
          />
          <p className="mt-1 text-sm text-muted">{t.wordsCount(words.length)}</p>
          {errors.my_words && (
            <p role="alert" className="mt-1 text-sm text-ink">
              {errors.my_words.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="study-minutes" className={labelClass}>
            {t.studyMinutes}
          </label>
          <input
            id="study-minutes"
            type="number"
            inputMode="numeric"
            aria-invalid={errors.daily_study_minutes ? true : undefined}
            className={inputClass}
            {...register('daily_study_minutes', { valueAsNumber: true })}
          />
          {Number.isFinite(study) && (
            <p className="mt-1 text-sm text-muted">{t.studyShown(study, formatHours(study))}</p>
          )}
          {errors.daily_study_minutes && (
            <p role="alert" className="mt-1 text-sm text-ink">
              {errors.daily_study_minutes.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="phone-minutes" className={labelClass}>
            {t.phoneMinutes}
          </label>
          <input
            id="phone-minutes"
            type="number"
            inputMode="numeric"
            aria-invalid={errors.daily_phone_minutes ? true : undefined}
            className={inputClass}
            {...register('daily_phone_minutes', { valueAsNumber: true })}
          />
          {errors.daily_phone_minutes && (
            <p role="alert" className="mt-1 text-sm text-ink">
              {errors.daily_phone_minutes.message}
            </p>
          )}
        </div>

        {update.isError && (
          <p role="alert" className="rounded-xl bg-pale p-3 text-ink">
            {update.error.message || t.saveFailed}
          </p>
        )}
        {update.isSuccess && !formState.isDirty && (
          <p role="status" className="text-ink">
            {t.saved}
          </p>
        )}
        <button type="submit" disabled={update.isPending} className={`${primaryButton} h-12`}>
          {update.isPending ? t.saving : t.save}
        </button>
      </form>
    </Panel>
  )
}

function DeletePanel() {
  const [typed, setTyped] = useState('')
  const remove = useDeleteMe()
  const navigate = useNavigate()

  return (
    <Panel>
      <h2 className="text-lg font-bold text-ink">{t.deleteHeading}</h2>
      <p className="mt-2 text-text">{t.deleteText}</p>
      <label htmlFor="delete-confirm" className={`${labelClass} mt-4`}>
        {t.deleteLabel}
      </label>
      <input
        id="delete-confirm"
        type="text"
        autoComplete="off"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        className={inputClass}
      />
      {remove.isError && (
        <p role="alert" className="mt-3 rounded-xl bg-pale p-3 text-ink">
          {remove.error.message || t.deleteFailed}
        </p>
      )}
      <button
        type="button"
        disabled={typed !== 'DELETE' || remove.isPending}
        onClick={() => remove.mutate(undefined, { onSuccess: () => navigate('/login') })}
        className={`${primaryButton} mt-4 h-12 w-full sm:w-auto`}
      >
        {remove.isPending ? t.deleting : t.deleteButton}
      </button>
    </Panel>
  )
}

export default function Settings() {
  const me = useMe().data
  const logout = useLogout()
  const navigate = useNavigate()

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold text-ink">{t.title}</h1>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {me && <SettingsFormPanel key={me.id} me={me} />}
        <div className="flex flex-col gap-4">
          {me && <RemindersPanel me={me} />}
          <Panel>
            <h2 className="text-lg font-bold text-ink">{t.access}</h2>
            <p className="mt-2 text-text">
              {me?.access_ends_on ? `${t.accessEnds} ${formatDate(me.access_ends_on)}` : t.noEndDate}
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link to="/privacy" className={`font-semibold text-ink underline ${focusClass}`}>
                {t.privacy}
              </Link>
              <button
                type="button"
                className={`${secondaryButton} h-12 w-full sm:ml-auto sm:w-48`}
                onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/login') })}
              >
                {t.logout}
              </button>
            </div>
          </Panel>
          <DeletePanel />
        </div>
      </div>
    </div>
  )
}
