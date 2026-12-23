import { Outlet } from 'react-router'
import WakingUp from './WakingUp'

export default function PlainLayout() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[640px] flex-col justify-center p-4">
      <WakingUp />
      <Outlet />
    </main>
  )
}
