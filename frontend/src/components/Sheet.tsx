import { useEffect, useId, useRef, type ReactNode } from 'react'

const focusable = 'input, textarea, select, button, a[href], [tabindex]:not([tabindex="-1"])'

type Props = { title: string; onClose: () => void; children: ReactNode }

export default function Sheet({ title, onClose, children }: Props) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const first = dialogRef.current?.querySelector<HTMLElement>(focusable)
    ;(first ?? dialogRef.current)?.focus()
    return () => previous?.focus()
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 lg:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
          if (event.key !== 'Tab') return
          const items = Array.from(dialogRef.current!.querySelectorAll<HTMLElement>(focusable)).filter(
            (item) => !item.hasAttribute('disabled'),
          )
          if (items.length === 0) return
          const first = items[0]
          const last = items[items.length - 1]
          const active = document.activeElement
          if (event.shiftKey && (active === first || active === dialogRef.current)) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }}
        className="max-h-full w-full max-w-[640px] overflow-y-auto rounded-t-3xl bg-white p-5 focus:outline-none lg:max-w-[480px] lg:rounded-3xl"
      >
        <h2 id={titleId} className="mb-4 text-2xl font-bold text-ink">
          {title}
        </h2>
        {children}
      </div>
    </div>
  )
}
