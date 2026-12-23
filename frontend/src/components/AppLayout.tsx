import { Outlet } from 'react-router'
import NavBar from './NavBar'
import SideNav from './SideNav'
import WakingUp from './WakingUp'

export default function AppLayout() {
  return (
    <div className="flex min-h-screen overflow-x-hidden">
      <SideNav />
      <main className="mx-auto w-full max-w-[640px] min-w-0 p-4 pb-24 lg:max-w-[1200px] lg:pb-4">
        <WakingUp />
        <Outlet />
      </main>
      <NavBar />
    </div>
  )
}
