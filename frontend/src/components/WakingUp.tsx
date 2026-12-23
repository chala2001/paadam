import { useIsFetching } from '@tanstack/react-query'
import { useDelayedFlag } from '../hooks/useDelayedFlag'
import { text } from '../text'

export default function WakingUp() {
  const loading = useIsFetching() > 0
  const slow = useDelayedFlag(loading, 3000)
  if (!slow) return null
  return (
    <p role="status" className="mb-4 rounded-xl bg-nav px-4 py-2 text-ink">
      {text.wakingUp}
    </p>
  )
}
