import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { focusClass } from './styles'

export type TabItem<Id extends string> = { id: Id; label: string }

type Props<Id extends string> = {
  label: string
  tabs: TabItem<Id>[]
  active: Id
  onChange: (id: Id) => void
  name: string
}

export const tabId = (name: string, id: string) => `${name}-tab-${id}`
export const panelId = (name: string, id: string) => `${name}-panel-${id}`

export function Tabs<Id extends string>({ label, tabs, active, onChange, name }: Props<Id>) {
  const listRef = useRef<HTMLDivElement>(null)

  const onKeyDown = (event: KeyboardEvent) => {
    const index = tabs.findIndex((tab) => tab.id === active)
    const target: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }
    if (!(event.key in target)) return
    event.preventDefault()
    const next = tabs[target[event.key]]
    onChange(next.id)
    listRef.current?.querySelector<HTMLElement>(`#${tabId(name, next.id)}`)?.focus()
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white p-1"
    >
      {tabs.map((tab) => {
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            id={tabId(name, tab.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(name, tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={`min-h-11 flex-1 rounded-xl px-2 text-sm font-semibold ${focusClass} ${
              selected ? 'bg-ink text-white' : 'text-ink'
            }`}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

type PanelProps = { name: string; id: string; children: ReactNode }

export function TabPanel({ name, id, children }: PanelProps) {
  return (
    <div role="tabpanel" id={panelId(name, id)} aria-labelledby={tabId(name, id)}>
      {children}
    </div>
  )
}
