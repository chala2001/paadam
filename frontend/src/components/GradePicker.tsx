import { text } from '../text'

const GRADES = [10, 11, 12, 13]

type Props = { value: number; onChange: (grade: number) => void; describedBy?: string }

export default function GradePicker({ value, onChange, describedBy }: Props) {
  return (
    <div role="group" aria-labelledby="grade-label" aria-describedby={describedBy} className="grid grid-cols-2 gap-2">
      {GRADES.map((grade) => (
        <button
          key={grade}
          type="button"
          aria-pressed={value === grade}
          onClick={() => onChange(grade)}
          className={`min-h-12 rounded-xl border px-2 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue ${
            value === grade ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink'
          }`}
        >
          {text.setup.grades[grade]}
        </button>
      ))}
    </div>
  )
}
