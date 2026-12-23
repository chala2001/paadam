import MarksPanel from '../components/MarksPanel'
import { primaryButton } from '../components/styles'
import { useProgress, type Mark } from '../api/progress'
import { text } from '../text'

type Props = {
  onAdd?: (subjectId?: number) => void
  onSelectMark?: (mark: Mark) => void
}

export default function Progress({ onAdd = () => {}, onSelectMark = () => {} }: Props) {
  const progress = useProgress()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">{text.progress.heading}</h1>
        <button type="button" onClick={() => onAdd()} className={primaryButton}>
          {text.progress.add}
        </button>
      </div>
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
          <MarksPanel subjects={progress.data.subjects} onAdd={onAdd} onSelectMark={onSelectMark} />
          <section aria-label={text.progress.thisWeek} className="flex min-w-0 flex-col gap-4" />
        </div>
      )}
    </div>
  )
}
