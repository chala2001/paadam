import { useState } from 'react'
import { CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import type { Mark, SubjectMarks } from '../api/progress'
import { Tabs, TabPanel } from './Tabs'
import { focusClass, primaryButton } from './styles'
import { text } from '../text'
import { formatDate } from '../time'

type Props = {
  subjects: SubjectMarks[]
  onAdd: (subjectId?: number) => void
  onSelectMark: (mark: Mark) => void
}

const NAME = 'marks'

function MarksChart({ subject }: { subject: SubjectMarks }) {
  const data = subject.marks.map((mark) => ({ name: mark.exam_name, mark: mark.mark }))
  return (
    <div role="img" aria-label={text.progress.chartLabel(subject.name)} className="h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 256 }}>
        <LineChart data={data} margin={{ top: 20, right: 24, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="#D5E0F2" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#56607F' }} interval="preserveStartEnd" />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={32} tick={{ fontSize: 12, fill: '#56607F' }} />
          <ReferenceLine
            y={subject.target_mark}
            stroke="#16245C"
            strokeDasharray="6 4"
            label={{
              value: text.progress.targetLabel(subject.target_mark, subject.target_grade),
              position: 'insideBottomRight',
              fontSize: 12,
              fill: '#16245C',
            }}
          />
          <Line type="monotone" dataKey="mark" stroke="#2F4BB8" strokeWidth={3} dot={{ r: 4, fill: '#2F4BB8' }} isAnimationActive={false}>
            <LabelList dataKey="mark" position="top" fontSize={12} fill="#16245C" />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function MarkList({ subject, onSelectMark }: { subject: SubjectMarks; onSelectMark: (mark: Mark) => void }) {
  return (
    <ul aria-label={text.progress.listLabel(subject.name)} className="mt-3 flex flex-col divide-y divide-line">
      {subject.marks.map((mark) => (
        <li key={mark.id}>
          <button
            type="button"
            onClick={() => onSelectMark(mark)}
            aria-label={text.progress.rowLabel(mark.exam_name, formatDate(mark.taken_on), mark.mark)}
            className={`flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left ${focusClass}`}
          >
            <span className="min-w-0 break-words font-semibold text-ink">{mark.exam_name}</span>
            <span className="shrink-0 text-sm text-muted">{formatDate(mark.taken_on)}</span>
            <span className="w-10 shrink-0 text-right font-bold text-ink">{mark.mark}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export default function MarksPanel({ subjects, onAdd, onSelectMark }: Props) {
  const [selected, setSelected] = useState<number | null>(null)
  const subject = subjects.find((entry) => entry.id === selected) ?? subjects[0]

  return (
    <section aria-labelledby="marks-heading" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-white p-4">
      <h2 id="marks-heading" className="text-lg font-bold text-ink">
        {text.progress.marksHeading}
      </h2>
      {subject && (
        <>
          <Tabs
            label={text.progress.subjectsLabel}
            name={NAME}
            tabs={subjects.map((entry) => ({ id: String(entry.id), label: entry.name }))}
            active={String(subject.id)}
            onChange={(id) => setSelected(Number(id))}
          />
          <TabPanel name={NAME} id={String(subject.id)}>
            {subject.marks.length === 0 && (
              <div className="flex flex-col items-start gap-3 py-2">
                <p className="text-text">{text.progress.noMarks}</p>
                <button type="button" onClick={() => onAdd(subject.id)} className={primaryButton}>
                  {text.progress.add}
                </button>
              </div>
            )}
            {subject.marks.length === 1 && (
              <div className="flex flex-col gap-1 py-2">
                <p className="text-5xl font-bold text-ink">{subject.marks[0].mark}</p>
                <p className="text-text">{text.progress.oneMark}</p>
              </div>
            )}
            {subject.marks.length >= 2 && <MarksChart subject={subject} />}
            {subject.marks.length >= 1 && <MarkList subject={subject} onSelectMark={onSelectMark} />}
          </TabPanel>
        </>
      )}
    </section>
  )
}
