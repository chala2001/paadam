import { useState } from 'react'
import type { Note } from '../api/subjects'
import { text } from '../text'
import NoteSheet from './NoteSheet'
import { focusClass, primaryButton } from './styles'

type Props = { subjectId: number; notes: Note[] }

export default function NoteList({ subjectId, notes }: Props) {
  const t = text.subjectDetail.notes
  const [writing, setWriting] = useState(false)
  const [editing, setEditing] = useState<Note | null>(null)

  return (
    <div className="flex flex-col gap-3">
      {notes.length === 0 && <p className="font-semibold text-ink">{t.empty}</p>}
      <ul className="flex flex-col gap-3">
        {notes.map((note) => (
          <li key={note.id}>
            <button
              type="button"
              onClick={() => setEditing(note)}
              className={`block min-h-11 w-full rounded-2xl border border-line bg-white p-3 text-left ${focusClass}`}
            >
              <span className="block text-xs font-semibold uppercase text-muted">{t.kinds[note.kind]}</span>
              <span className="block break-words font-bold text-ink">{note.title}</span>
              {note.body && <span className="mt-1 block whitespace-pre-wrap break-words text-sm text-text">{note.body}</span>}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setWriting(true)} className={primaryButton}>
        {t.write}
      </button>
      {writing && <NoteSheet subjectId={subjectId} onClose={() => setWriting(false)} />}
      {editing && <NoteSheet subjectId={subjectId} note={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
