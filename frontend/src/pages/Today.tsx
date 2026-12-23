import { useHealth } from '../api/health'
import Panel from '../components/Panel'
import PlaceholderPage from '../components/PlaceholderPage'
import { text } from '../text'

export default function Today() {
  const health = useHealth()

  return (
    <div className="flex flex-col gap-4">
      <PlaceholderPage title={text.pages.today.title} line={text.pages.today.line} />
      <Panel>
        {health.isPending && <p>{text.health.checking}</p>}
        {health.data?.ok && <p>{text.health.ok}</p>}
        {health.isError && <p role="alert">{text.health.error}</p>}
      </Panel>
    </div>
  )
}
