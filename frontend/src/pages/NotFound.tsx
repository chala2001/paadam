import { Link } from 'react-router'
import Panel from '../components/Panel'
import { text } from '../text'

export default function NotFound() {
  const page = text.pages.notFound
  return (
    <Panel>
      <h1 className="text-2xl font-bold text-ink">{page.title}</h1>
      <p className="mt-2 text-muted">{page.line}</p>
      <Link
        to="/"
        className="mt-4 inline-block font-semibold text-blue underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
      >
        {page.home}
      </Link>
    </Panel>
  )
}
