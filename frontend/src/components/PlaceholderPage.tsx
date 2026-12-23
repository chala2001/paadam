import Panel from './Panel'

export default function PlaceholderPage({ title, line }: { title: string; line: string }) {
  return (
    <Panel>
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      <p className="mt-2 text-muted">{line}</p>
    </Panel>
  )
}
