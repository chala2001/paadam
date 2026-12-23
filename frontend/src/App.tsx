import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import AppLayout from './components/AppLayout'
import RequireAuth from './components/RequireAuth'
import PlainLayout from './components/PlainLayout'
import Focus from './pages/Focus'
import Login from './pages/Login'
import Privacy from './pages/Privacy'
import NotFound from './pages/NotFound'
import Settings from './pages/Settings'
import Setup from './pages/Setup'
import SubjectDetail from './pages/SubjectDetail'
import Subjects from './pages/Subjects'
import Timetable from './pages/Timetable'
import Today from './pages/Today'

const Progress = lazy(() => import('./pages/Progress'))

export default function App() {
  return (
    <Routes>
      <Route element={<PlainLayout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/privacy" element={<Privacy />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<PlainLayout />}>
          <Route path="/setup" element={<Setup />} />
        </Route>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Today />} />
          <Route path="/focus" element={<Focus />} />
          <Route path="/timetable" element={<Timetable />} />
          <Route path="/subjects" element={<Subjects />} />
          <Route path="/subjects/:id" element={<SubjectDetail />} />
          <Route path="/progress" element={
              <Suspense fallback={null}>
                <Progress />
              </Suspense>
            } />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  )
}
