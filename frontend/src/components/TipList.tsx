import { text } from '../text'

export default function TipList({ name, tips }: { name: string; tips: string[] }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4">
      <h2 className="mb-3 text-lg font-bold text-ink">{text.subjectDetail.tips.heading(name)}</h2>
      <ol className="list-decimal space-y-2 pl-5 text-text">
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ol>
    </section>
  )
}
