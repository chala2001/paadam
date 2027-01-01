import { render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Sheet from './Sheet'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('locks the page while open and returns to the same scroll position', () => {
  const scrollTo = vi.fn()
  vi.stubGlobal('scrollY', 320)
  vi.stubGlobal('scrollTo', scrollTo)

  const { unmount } = render(
    <Sheet title="Add" onClose={() => {}}>
      <input />
    </Sheet>,
  )

  expect(document.body.style.position).toBe('fixed')
  expect(document.body.style.top).toBe('-320px')

  unmount()

  expect(document.body.style.position).toBe('')
  expect(document.body.style.top).toBe('')
  expect(scrollTo).toHaveBeenCalledWith(0, 320)
})
