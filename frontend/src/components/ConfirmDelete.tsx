import { text } from '../text'
import { focusClass, secondaryButton } from './styles'

type Props = { question: string; pending: boolean; failed: boolean; onConfirm: () => void; onCancel: () => void }

export default function ConfirmDelete({ question, pending, failed, onConfirm, onCancel }: Props) {
  const t = text.subjectDetail
  return (
    <div className="flex flex-col gap-4">
      <p className="font-semibold text-ink">{question}</p>
      {failed && (
        <p role="alert" className="rounded-xl bg-pale p-3 text-ink">
          {t.saveFailed}
        </p>
      )}
      <div className="flex gap-3">
        <button type="button" autoFocus onClick={onCancel} className={`${secondaryButton} flex-1`}>
          {t.cancel}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onConfirm}
          className={`min-h-11 flex-1 rounded-[14px] bg-ink px-4 font-semibold text-white disabled:opacity-60 ${focusClass}`}
        >
          {pending ? t.deleting : t.delete}
        </button>
      </div>
    </div>
  )
}
