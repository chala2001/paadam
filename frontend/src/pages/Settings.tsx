import { useNavigate } from 'react-router'
import { useLogout } from '../api/auth'
import PlaceholderPage from '../components/PlaceholderPage'
import { text } from '../text'

export default function Settings() {
  const logout = useLogout()
  const navigate = useNavigate()

  return (
    <div className="flex flex-col gap-4">
      <PlaceholderPage title={text.pages.settings.title} line={text.pages.settings.line} />
      <button
        type="button"
        className="h-12 w-full rounded-xl border border-ink bg-white px-4 font-semibold text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue sm:w-48"
        onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/login') })}
      >
        {text.settings.logout}
      </button>
    </div>
  )
}
