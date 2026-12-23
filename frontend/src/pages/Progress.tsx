import { useState } from 'react'
import MarkSheet from '../components/MarkSheet'
import WeekPanels from '../components/WeekPanels'
import MarksPanel from '../components/MarksPanel'
import { primaryButton } from '../components/styles'
import { useProgress, type Mark } from '../api/progress'
import { text } from '../text'

type SheetState = { mark?: Mark; subjectId?: number }

export default function Progress() {
  const progress = useProgress()
  const [selected, setSelected] = useState<number | null>(null)
  const [sheet, setSheet] = useState<SheetState | null>(null)
  const [needSubject, setNeedSubject] = useState(false)
  const subjects = progress.data?.subjects

  const openAdd = (subjectId?: number) => {
    if (!subjects) return
    if (subjects.length === 0) {
      setNeedSubject(true)
      return
    }
    const known = subjects.find((entry) => entry.id === (subjectId ?? selected))
    setSheet({ subjectId: (known ?? subjects[0]).id })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">{text.progress.heading}</h1>
        <button type="button" onClick={() => openAdd()} className={primaryButton}>
          {text.progress.add}
        </button>
      </div>
      {needSubject && <p className="text-text">{text.progress.needSubject}</p>}
      {progress.isPending && (
        <div role="status" aria-label={text.auth.loading}>
          <div aria-hidden="true" className="h-64 rounded-2xl bg-pale" />
        </div>
      )}
      {progress.isError && (
        <div role="alert" className="flex flex-col items-start gap-3 p-2">
          <p>{text.progress.loadFailed}</p>
          <button type="button" onClick={() => progress.refetch()} className={primaryButton}>
            {text.progress.retry}
          </button>
        </div>
      )}
      {progress.data && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <MarksPanel
            subjects={progress.data.subjects}
            selected={selected}
            onSelect={setSelected}
            onAdd={openAdd}
            onSelectMark={(mark) => setSheet({ mark })}
          />
          <section aria-label={text.progress.thisWeek} className="flex min-w-0 flex-col gap-4">
            <WeekPanels hours={progress.data.hours} phone={progress.data.phone} studyMore={progress.data.study_more} />
          </section>
        </div>
      )}
      {sheet && subjects && (
        <MarkSheet subjects={subjects} mark={sheet.mark} subjectId={sheet.subjectId} onClose={() => setSheet(null)} />
      )}
    </div>
  )
}
