import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Outlet, useLocation } from 'react-router'
import { saveSession } from '../api/sessions'
import { flushPending } from '../pendingSessions'
import HelpAssistant from './HelpAssistant'
import NavBar from './NavBar'
import SideNav from './SideNav'
import WakingUp from './WakingUp'

export default function AppLayout() {
  const dark = useLocation().pathname === '/focus'
  const queryClient = useQueryClient()

  useEffect(() => {
    const flush = () => {
      void flushPending(saveSession).then((sent) => {
        if (sent) void queryClient.invalidateQueries({ queryKey: ['today'] })
      })
    }
    flush()
    window.addEventListener('online', flush)
    return () => window.removeEventListener('online', flush)
  }, [queryClient])

  return (
    <div className={`flex min-h-dvh overflow-x-clip ${dark ? 'bg-ink' : ''}`}>
      <SideNav />
      <main className="mx-auto w-full max-w-[640px] min-w-0 p-4 pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(10.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] lg:max-w-[1200px] lg:px-4 lg:pb-4">
        <WakingUp />
        <Outlet />
      </main>
      <NavBar />
      <HelpAssistant raised />
    </div>
  )
}
