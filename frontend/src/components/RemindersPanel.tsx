import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useConfig, useUpdateMe, type Me } from '../api/auth'
import { ApiError } from '../api/client'
import { disablePush, enablePush, getPushState, sendTestPush } from '../push'
import { text } from '../text'
import Panel from './Panel'
import { focusClass, primaryButton, secondaryButton } from './styles'

const t = text.reminders

const kinds = ['push_slots', 'push_morning', 'push_evening', 'push_phone'] as const

const errorText = (error: Error, fallback: string) => (error instanceof ApiError && error.message) || fallback

export default function RemindersPanel({ me }: { me: Me }) {
  const pushKey = useConfig().data?.push_key
  const queryClient = useQueryClient()
  const state = useQuery({ queryKey: ['push-state'], queryFn: getPushState, enabled: !!pushKey, retry: false })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['push-state'] })
  const test = useMutation({ mutationFn: sendTestPush })
  const enable = useMutation({ mutationFn: enablePush, onMutate: () => test.reset(), onSettled: refresh })
  const disable = useMutation({ mutationFn: disablePush, onMutate: () => test.reset(), onSettled: refresh })
  const update = useUpdateMe()

  if (!pushKey) return null

  const busy = enable.isPending || disable.isPending
  const failed = enable.error ?? disable.error ?? (state.isError ? state.error : null)

  return (
    <Panel>
      <h2 className="text-lg font-bold text-ink">{t.heading}</h2>

      {state.data === 'unsupported' && <p className="mt-2 text-text">{t.unsupported}</p>}
      {state.data === 'ios' && <p className="mt-2 text-text">{t.addToHome}</p>}
      {state.data === 'blocked' && <p className="mt-2 text-text">{t.blocked}</p>}
      {state.data === 'off' && (
        <>
          <p className="mt-2 text-text">{t.off}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              disable.reset()
              enable.mutate(pushKey)
            }}
            className={`${primaryButton} mt-3 h-12 w-full sm:w-auto`}
          >
            {t.turnOn}
          </button>
        </>
      )}
      {state.data === 'on' && (
        <>
          <p className="mt-2 text-text">{t.on}</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                enable.reset()
                disable.mutate()
              }}
              className={`${secondaryButton} h-12`}
            >
              {t.turnOff}
            </button>
            <button
              type="button"
              disabled={test.isPending}
              onClick={() => test.mutate()}
              className={`${secondaryButton} h-12`}
            >
              {t.sendTest}
            </button>
          </div>
        </>
      )}

      {failed && (
        <p role="alert" className="mt-3 rounded-xl bg-pale p-3 text-ink">
          {errorText(failed, t.failed)}
        </p>
      )}
      {test.isError && (
        <p role="alert" className="mt-3 rounded-xl bg-pale p-3 text-ink">
          {errorText(test.error, t.testFailed)}
        </p>
      )}
      {test.isSuccess && (
        <p role={test.data.sent > 0 ? 'status' : 'alert'} className="mt-3 text-ink">
          {test.data.sent > 0 ? t.testSent : t.testFailed}
        </p>
      )}

      <div className="mt-4 flex flex-col">
        {kinds.map((kind) => (
          <label key={kind} className="flex min-h-11 items-center justify-between gap-3 text-text">
            {t.kinds[kind]}
            <input
              type="checkbox"
              role="switch"
              checked={(update.isPending ? update.variables[kind] : undefined) ?? me[kind]}
              disabled={update.isPending}
              onChange={(event) => update.mutate({ [kind]: event.target.checked })}
              className={`size-5 shrink-0 accent-ink ${focusClass}`}
            />
          </label>
        ))}
      </div>
      {update.isError && (
        <p role="alert" className="mt-3 rounded-xl bg-pale p-3 text-ink">
          {errorText(update.error, t.saveFailed)}
        </p>
      )}
    </Panel>
  )
}
