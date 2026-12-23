import { Link } from 'react-router'
import { useMe } from '../api/auth'
import { useHealth } from '../api/health'
import Panel from '../components/Panel'
import PlaceholderPage from '../components/PlaceholderPage'
import { text } from '../text'

export default function Today() {
  const health = useHealth()
  const me = useMe()

  return (
    <div className="flex flex-col gap-4">
      {me.data && (
        <Link
          to="/settings"
          className="self-start rounded-lg font-semibold text-ink underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue"
        >
          {me.data.name}
        </Link>
      )}
      <PlaceholderPage title={text.pages.today.title} line={text.pages.today.line} />
      <Panel>
        {health.isPending && <p>{text.health.checking}</p>}
        {health.data?.ok && <p>{text.health.ok}</p>}
        {health.isError && <p role="alert">{text.health.error}</p>}
      </Panel>
    </div>
  )
}
