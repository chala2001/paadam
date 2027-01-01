import { useEffect, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useFieldArray, useForm } from 'react-hook-form'
import { usePresets, useSetup, type PresetSubject, type Presets } from '../api/setup'
import GradePicker from '../components/GradePicker'
import SubjectEditor from '../components/SubjectEditor'
import { APP_NAME } from '../config'
import { text } from '../text'
import { sameName, setupSchema, type SetupForm } from './setupSchema'

const focusClass = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue'
const inputClass = `h-12 w-full min-w-0 appearance-none rounded-xl border border-line bg-white px-3 text-text ${focusClass}`
const labelClass = 'mb-2 block text-sm font-semibold text-ink'

function suggestionsFor(presets: Presets | undefined, groupName: string | null): PresetSubject[] {
  if (!presets) return []
  if (presets.level === 'ol') return presets.options
  const others = presets.groups.filter((group) => group.name !== groupName).flatMap((group) => group.subjects)
  return others.filter((subject, index) => others.findIndex((other) => sameName(other.name, subject.name)) === index)
}

function mergeUnique(subjects: PresetSubject[]) {
  return subjects.filter((subject, index) => subjects.findIndex((other) => sameName(other.name, subject.name)) === index)
}

export default function Setup() {
  const form = useForm<SetupForm>({
    resolver: zodResolver(setupSchema),
    defaultValues: { grade: 0, exam_date: '', my_words: '', subjects: [] },
  })
  const { register, handleSubmit, setValue, watch, formState } = form
  const { fields, replace, append, remove } = useFieldArray({ control: form.control, name: 'subjects' })
  const [editing, setEditing] = useState(false)
  const [group, setGroup] = useState<string | null>(null)
  const filledLevel = useRef<string | null>(null)
  const save = useSetup()

  const grade = watch('grade')
  const presets = usePresets(grade || null)
  const data = presets.data
  const errors = formState.errors
  const subjectsError = errors.subjects?.root?.message ?? errors.subjects?.message

  useEffect(() => {
    if (!data || filledLevel.current === data.level) return
    filledLevel.current = data.level
    setGroup(null)
    replace(data.level === 'ol' ? data.core : [])
  }, [data, replace])

  function chooseGroup(name: string) {
    if (data?.level !== 'al') return
    const chosen = data.groups.find((item) => item.name === name)
    if (!chosen) return
    setGroup(name)
    replace(mergeUnique([...chosen.subjects, ...data.common]))
  }

  function chooseGrade(value: number) {
    setValue('grade', value, { shouldValidate: formState.isSubmitted })
  }

  const onSubmit = handleSubmit((values) =>
    save.mutate({
      grade: values.grade,
      exam_date: values.exam_date || null,
      my_words: values.my_words,
      subjects: values.subjects,
    }),
  )

  const subjects = watch('subjects')
  const count = subjects.length

  return (
    <div className="mx-auto w-full max-w-[480px] overflow-hidden rounded-3xl border border-line bg-white">
      <header className="bg-marigold px-5 pt-5 pb-6">
        <p className="text-sm font-semibold text-ink">{APP_NAME}</p>
        <h1 className="mt-6 text-4xl leading-tight font-bold text-ink">{text.login.heading}</h1>
      </header>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 p-5">
        <section>
          <p id="grade-label" className={labelClass}>
            {text.setup.studyingFor}
          </p>
          <GradePicker value={grade} onChange={chooseGrade} describedBy={errors.grade ? 'grade-error' : undefined} />
          {errors.grade && (
            <p id="grade-error" role="alert" className="mt-1 text-sm text-ink">
              {errors.grade.message}
            </p>
          )}
        </section>

        {grade !== 0 && (
          <section aria-labelledby="subjects-label">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 id="subjects-label" className="text-sm font-semibold text-ink">
                {text.setup.mySubjects}
              </h2>
              <span className="text-xs text-muted" aria-live="polite">
                {text.setup.chosen(count)}
              </span>
            </div>
            {presets.isPending && <p className="text-muted">{text.setup.loadingPresets}</p>}
            {presets.isError && <p role="alert">{text.setup.presetsFailed}</p>}
            {data?.level === 'al' && (
              <div className="mb-3">
                <p className="mb-2 text-sm text-muted">{text.setup.streams}</p>
                <div className="flex flex-wrap gap-2">
                  {data.groups.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      aria-pressed={group === item.name}
                      onClick={() => chooseGroup(item.name)}
                      className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${focusClass} ${
                        group === item.name ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink'
                      }`}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {data && (
              <>
                {!editing && (
                  <ul className="flex flex-wrap gap-2">
                    {subjects.map((subject, index) => (
                      <li key={fields[index]?.id ?? index} className="rounded-lg bg-pale px-3 py-2 text-sm font-semibold text-ink">
                        {subject.name}
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        onClick={() => setEditing(true)}
                        className={`rounded-lg border border-dashed border-ink px-3 py-2 text-sm font-semibold text-ink ${focusClass}`}
                      >
                        {text.setup.change}
                      </button>
                    </li>
                  </ul>
                )}
                {editing && (
                  <>
                    <SubjectEditor
                      fields={fields}
                      subjects={subjects}
                      register={register}
                      errors={errors}
                      suggestions={suggestionsFor(data, group)}
                      onRemove={remove}
                      onAdd={append}
                    />
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className={`mt-3 min-h-11 rounded-xl border border-line px-4 text-sm font-semibold text-ink ${focusClass}`}
                    >
                      {text.setup.done}
                    </button>
                  </>
                )}
              </>
            )}
            {subjectsError && (
              <p role="alert" className="mt-2 text-sm text-ink">
                {subjectsError}
              </p>
            )}
            {!editing && errors.subjects?.some?.((item) => item?.name) && (
              <p role="alert" className="mt-2 text-sm text-ink">
                {text.setup.subjectDuplicate}
              </p>
            )}
          </section>
        )}

        <div>
          <label htmlFor="my-words" className={labelClass}>
            {text.setup.words}
          </label>
          <input
            id="my-words"
            type="text"
            maxLength={160}
            placeholder={text.setup.wordsPlaceholder}
            aria-invalid={errors.my_words ? true : undefined}
            aria-describedby={errors.my_words ? 'my-words-error' : undefined}
            className={inputClass}
            {...register('my_words')}
          />
          {errors.my_words && (
            <p id="my-words-error" role="alert" className="mt-1 text-sm text-ink">
              {errors.my_words.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="exam-date" className={labelClass}>
            {text.setup.examDate}
          </label>
          <input
            id="exam-date"
            type="date"
            aria-describedby={errors.exam_date ? 'exam-date-error' : 'exam-date-hint'}
            aria-invalid={errors.exam_date ? true : undefined}
            className={inputClass}
            {...register('exam_date')}
          />
          <p id="exam-date-hint" className="mt-1 text-sm text-muted">
            {text.setup.examDateHint}
          </p>
          {errors.exam_date && (
            <p id="exam-date-error" role="alert" className="mt-1 text-sm text-ink">
              {errors.exam_date.message}
            </p>
          )}
        </div>

        {save.isError && (
          <p role="alert" className="rounded-xl bg-pale p-3 text-ink">
            {save.error.message || text.setup.failed}
          </p>
        )}
        <button
          type="submit"
          disabled={save.isPending}
          className={`h-[52px] w-full rounded-[14px] bg-ink px-4 font-semibold text-white disabled:opacity-60 ${focusClass}`}
        >
          {save.isPending ? text.setup.saving : text.setup.save}
        </button>
      </form>
    </div>
  )
}
