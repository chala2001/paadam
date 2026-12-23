import { useState } from 'react'
import { useSubjects } from '../api/subjects'
import AddSubjectForm from '../components/AddSubjectForm'
import Sheet from '../components/Sheet'
import SubjectRow from '../components/SubjectRow'
import { text } from '../text'

const focusClass = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue'
const buttonClass = `min-h-11 rounded-[14px] bg-ink px-4 font-semibold text-white ${focusClass}`

function Skeleton() {
  return (
    <ul aria-hidden="true" className="grid gap-x-6 lg:grid-cols-2">
      {[0, 1, 2, 3, 4].map((key) => (
        <li key={key} className="px-2 py-3">
          <div className="h-5 w-2/3 rounded bg-pale" />
          <div className="mt-2 h-2 rounded-full bg-pale" />
        </li>
      ))}
    </ul>
  )
}

export default function Subjects() {
  const subjects = useSubjects()
  const [adding, setAdding] = useState(false)
  const list = subjects.data

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">{text.subjects.heading}</h1>
        <button type="button" onClick={() => setAdding(true)} className={buttonClass}>
          {text.subjects.add}
        </button>
      </div>
      <section aria-label={text.subjects.heading} className="rounded-2xl border border-line bg-white p-3">
        {subjects.isPending && (
          <div role="status" aria-label={text.auth.loading}>
            <Skeleton />
          </div>
        )}
        {subjects.isError && (
          <div role="alert" className="flex flex-col items-start gap-3 p-2">
            <p>{text.subjects.loadFailed}</p>
            <button type="button" onClick={() => subjects.refetch()} className={buttonClass}>
              {text.subjects.retry}
            </button>
          </div>
        )}
        {list && list.length === 0 && (
          <div className="flex flex-col items-start gap-3 p-2">
            <p className="font-semibold text-ink">{text.subjects.empty}</p>
            <button type="button" onClick={() => setAdding(true)} className={buttonClass}>
              {text.subjects.add}
            </button>
          </div>
        )}
        {list && list.length > 0 && (
          <ul className="grid gap-x-6 lg:grid-cols-2">
            {list.map((subject) => (
              <SubjectRow key={subject.id} subject={subject} />
            ))}
          </ul>
        )}
      </section>
      {adding && (
        <Sheet title={text.subjects.add} onClose={() => setAdding(false)}>
          <AddSubjectForm onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
        </Sheet>
      )}
    </div>
  )
}
