import { useState } from 'react'
import type { FieldErrors, UseFieldArrayReturn, UseFormRegister } from 'react-hook-form'
import type { PresetSubject } from '../api/setup'
import { MAX_SUBJECTS, sameName, subjectNameSchema, type SetupForm } from '../pages/setupSchema'
import { text } from '../text'

const focusClass = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue'
const inputClass = `h-11 w-full rounded-xl border border-line bg-white px-3 text-text ${focusClass}`

type Props = {
  fields: UseFieldArrayReturn<SetupForm, 'subjects'>['fields']
  subjects: PresetSubject[]
  register: UseFormRegister<SetupForm>
  errors: FieldErrors<SetupForm>
  suggestions: PresetSubject[]
  onRemove: (index: number) => void
  onAdd: (subject: PresetSubject) => void
}

export default function SubjectEditor({ fields, subjects, register, errors, suggestions, onRemove, onAdd }: Props) {
  const [newName, setNewName] = useState('')
  const [addError, setAddError] = useState('')
  const names = subjects.map((subject) => subject.name)
  const available = suggestions.filter((suggestion) => !names.some((name) => sameName(name, suggestion.name)))

  function addCustom() {
    const parsed = subjectNameSchema.safeParse(newName)
    if (!parsed.success) return setAddError(parsed.error.issues[0].message)
    if (names.some((name) => sameName(name, parsed.data))) return setAddError(text.setup.subjectDuplicate)
    if (names.length >= MAX_SUBJECTS) return setAddError(text.setup.subjectsMax)
    onAdd({ name: parsed.data, tips_key: 'general' })
    setNewName('')
    setAddError('')
  }

  return (
    <div className="mt-3 flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {fields.map((field, index) => {
          const error = errors.subjects?.[index]?.name?.message
          const errorId = `subject-error-${index}`
          return (
            <li key={field.id}>
              <div className="flex gap-2">
                <input
                  aria-label={text.setup.rename(subjects[index]?.name ?? field.name)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  className={inputClass}
                  {...register(`subjects.${index}.name`)}
                />
                <button
                  type="button"
                  aria-label={text.setup.remove(subjects[index]?.name ?? field.name)}
                  onClick={() => onRemove(index)}
                  className={`h-11 w-11 shrink-0 rounded-xl border border-line bg-white font-semibold text-ink ${focusClass}`}
                >
                  <span aria-hidden="true">x</span>
                </button>
              </div>
              {error && (
                <p id={errorId} role="alert" className="mt-1 text-sm text-ink">
                  {error}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      {available.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-muted">{text.setup.suggested}</p>
          <div className="flex flex-wrap gap-2">
            {available.map((suggestion) => (
              <button
                key={suggestion.name}
                type="button"
                aria-label={text.setup.add(suggestion.name)}
                onClick={() => onAdd(suggestion)}
                className={`min-h-9 rounded-lg border border-dashed border-sky px-3 text-sm font-semibold text-ink ${focusClass}`}
              >
                + {suggestion.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <div className="flex gap-2">
          <input
            aria-label={text.setup.newSubject}
            aria-invalid={addError ? true : undefined}
            aria-describedby={addError ? 'add-subject-error' : undefined}
            className={inputClass}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addCustom()
              }
            }}
          />
          <button
            type="button"
            onClick={addCustom}
            className={`h-11 shrink-0 rounded-xl bg-ink px-3 text-sm font-semibold text-white ${focusClass}`}
          >
            {text.setup.addSubject}
          </button>
        </div>
        {addError && (
          <p id="add-subject-error" role="alert" className="mt-1 text-sm text-ink">
            {addError}
          </p>
        )}
      </div>
    </div>
  )
}
