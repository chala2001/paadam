import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { usePhone, useSetPhone, type PhoneApp, type PhoneDay } from '../api/phone'
import { text } from '../text'
import Sheet from './Sheet'
import { focusClass, inputClass, labelClass, primaryButton, secondaryButton } from './styles'

const MAX_MINUTES = 1440
const STEP = 5

function mergeApps(data: PhoneDay, extra: string[]): PhoneApp[] {
  const known = new Set(data.apps.map((item) => item.app.toLowerCase()))
  const added = extra.filter((name) => !known.has(name.toLowerCase())).map((app) => ({ app, minutes: 0 }))
  return [...data.apps, ...added]
}

function EditSheet({
  data,
  apps,
  onAddApp,
  onClose,
}: {
  data: PhoneDay
  apps: PhoneApp[]
  onAddApp: (name: string) => void
  onClose: () => void
}) {
  const t = text.phone
  const save = useSetPhone()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('')
  const [invalid, setInvalid] = useState(false)

  const valueOf = (item: PhoneApp) => drafts[item.app] ?? String(item.minutes)

  function addApp() {
    const trimmed = name.trim()
    if (!trimmed) return setNameError(t.appEmpty)
    if (trimmed.length > 30) return setNameError(t.appTooLong)
    if (apps.some((item) => item.app.toLowerCase() === trimmed.toLowerCase())) return setNameError(t.appDuplicate)
    onAddApp(trimmed)
    setName('')
    setNameError('')
  }

  async function saveAll() {
    const changes: { app: string; minutes: number }[] = []
    for (const item of apps) {
      const raw = valueOf(item).trim()
      if (raw === String(item.minutes)) continue
      const minutes = Number(raw)
      if (raw === '' || !Number.isInteger(minutes) || minutes < 0 || minutes > MAX_MINUTES) {
        setInvalid(true)
        return
      }
      changes.push({ app: item.app, minutes })
    }
    setInvalid(false)
    try {
      for (const change of changes) await save.mutateAsync({ day: data.day, ...change })
      onClose()
    } catch {
      return
    }
  }

  return (
    <Sheet title={t.editTitle} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {apps.map((item, index) => (
          <div key={item.app}>
            <label htmlFor={`phone-app-${index}`} className={labelClass}>
              {t.appMinutes(item.app)}
            </label>
            <input
              id={`phone-app-${index}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_MINUTES}
              value={valueOf(item)}
              onChange={(event) => setDrafts({ ...drafts, [item.app]: event.target.value })}
              className={inputClass}
            />
          </div>
        ))}
        {invalid && <p className="text-sm text-text">{t.minutesInvalid}</p>}

        <div className="border-t border-line pt-3">
          <label htmlFor="phone-new-app" className={labelClass}>
            {t.newAppLabel}
          </label>
          <div className="flex gap-2">
            <input
              id="phone-new-app"
              type="text"
              value={name}
              maxLength={60}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
            <button type="button" onClick={addApp} className={secondaryButton}>
              {t.newAppAdd}
            </button>
          </div>
          {nameError && <p className="mt-2 text-sm text-text">{nameError}</p>}
        </div>

        {save.isError && (
          <p role="alert" className="text-sm font-semibold text-ink">
            {t.saveFailed}
          </p>
        )}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${secondaryButton} flex-1`}>
            {t.cancel}
          </button>
          <button type="button" onClick={saveAll} disabled={save.isPending} className={`${primaryButton} flex-1`}>
            {save.isPending ? t.saving : t.save}
          </button>
        </div>
      </div>
    </Sheet>
  )
}

export default function PhonePanel() {
  const t = text.phone
  const phone = usePhone()
  const setPhone = useSetPhone()
  const client = useQueryClient()
  const [extra, setExtra] = useState<string[]>([])
  const [editing, setEditing] = useState(false)

  if (phone.isPending) return <div className="h-48 rounded-3xl bg-white/10" aria-hidden="true" />
  if (phone.isError || !phone.data) {
    return (
      <div className="rounded-3xl bg-white p-5 text-ink">
        <p role="alert">{t.loadFailed}</p>
        <button type="button" onClick={() => phone.refetch()} className={`${secondaryButton} mt-3`}>
          {t.retry}
        </button>
      </div>
    )
  }

  const data = phone.data
  const apps = mergeApps(data, extra)
  const left = data.limit - data.total

  function tap(item: PhoneApp) {
    const latest = client.getQueryData<PhoneDay>(['phone'])?.apps.find((other) => other.app === item.app)
    const minutes = Math.min(MAX_MINUTES, (latest ?? item).minutes + STEP)
    setPhone.mutate({ day: data.day, app: item.app, minutes })
  }

  return (
    <div className="rounded-3xl bg-white p-5 text-ink">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-heading text-xl font-bold">{t.heading}</h2>
        <p className="text-sm font-semibold">{t.limit(data.limit)}</p>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline gap-x-3">
        <p className="font-heading text-4xl font-bold tabular-nums">{t.minutes(data.total)}</p>
        <p className="font-semibold">{left >= 0 ? t.left(left) : t.over(-left)}</p>
      </div>

      <p className="mt-3 text-sm">{t.explain}</p>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {apps.map((item) => (
          <button
            key={item.app}
            type="button"
            aria-label={t.addFive(item.app, item.minutes)}
            onClick={() => tap(item)}
            className={`flex min-h-16 min-w-0 flex-col items-start justify-center rounded-2xl border border-line bg-white px-3 py-2 text-left ${focusClass}`}
          >
            <span className="w-full truncate font-semibold">{item.app}</span>
            <span className="tabular-nums">{t.minutes(item.minutes)}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">{t.tapHint}</p>
        <button type="button" onClick={() => setEditing(true)} className={`${secondaryButton} text-sm`}>
          {t.edit}
        </button>
      </div>

      {setPhone.isError && !editing && (
        <p role="alert" className="mt-3 text-sm font-semibold">
          {t.saveFailed}
        </p>
      )}

      {editing && (
        <EditSheet
          data={data}
          apps={apps}
          onAddApp={(name) => setExtra([...extra, name])}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  )
}
