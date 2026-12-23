import type { ReactNode } from 'react'

export default function Panel({ children }: { children: ReactNode }) {
  return <section className="rounded-2xl border border-line bg-white p-4">{children}</section>
}
