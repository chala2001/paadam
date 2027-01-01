import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'

const focusable = 'input, textarea, select, button, a[href], [tabindex]:not([tabindex="-1"])'

type Props = { title: string; onClose: () => void; children: ReactNode }

// iOS resizes the viewport once the keyboard has closed, which can move the page again
function restoreScrollAfterKeyboard(y: number) {
  const viewport = window.visualViewport
  if (!viewport) return
  const restore = () => {
    stop()
    window.scrollTo(0, y)
  }
  const stop = () => {
    clearTimeout(timer)
    viewport.removeEventListener('resize', restore)
  }
  const timer = setTimeout(stop, 1000)
  viewport.addEventListener('resize', restore)
}

export default function Sheet({ title, onClose, children }: Props) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)

  // A layout effect, so the dialog is still in the document when the cleanup blurs it
  useLayoutEffect(() => {
    const dialog = dialogRef.current!
    const previous = document.activeElement as HTMLElement | null
    const y = window.scrollY
    const { style } = document.body
    const saved = {
      position: style.position,
      top: style.top,
      left: style.left,
      right: style.right,
      width: style.width,
      overflow: style.overflow,
    }
    Object.assign(style, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' })

    const touch = window.matchMedia?.('(pointer: coarse)').matches === true
    const first = touch ? null : dialog.querySelector<HTMLElement>(focusable)
    ;(first ?? dialog).focus({ preventScroll: true })

    return () => {
      const active = document.activeElement
      if (active instanceof HTMLElement && dialog.contains(active)) active.blur()
      Object.assign(style, saved)
      previous?.focus({ preventScroll: true })
      window.scrollTo(0, y)
      restoreScrollAfterKeyboard(y)
    }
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
        className="max-h-[90dvh] w-full max-w-[640px] overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 focus:outline-none lg:max-w-[480px] lg:rounded-3xl"
      >
        <h2 id={titleId} className="mb-4 text-2xl font-bold text-ink">
          {title}
        </h2>
        {children}
      </div>
    </div>
  )
}
