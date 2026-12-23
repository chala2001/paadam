import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { useSubject, type SubjectDetail as Detail } from '../api/subjects'
import NoteList from '../components/NoteList'
import { focusClass, primaryButton } from '../components/styles'
import { TabPanel, Tabs } from '../components/Tabs'
import TipList from '../components/TipList'
import UnitList from '../components/UnitList'
import { text } from '../text'

const t = text.subjectDetail
type TabId = 'units' | 'notes' | 'tips'
const allTabs = (['units', 'notes', 'tips'] as const).map((id) => ({ id, label: t.tabs[id] }))
const sideTabs = allTabs.filter((tab) => tab.id !== 'units')
const wideQuery = '(min-width: 1024px)'

function useIsWide() {
  const [wide, setWide] = useState(() => window.matchMedia?.(wideQuery).matches ?? false)
  useEffect(() => {
    const query = window.matchMedia?.(wideQuery)
    if (!query) return
    const update = () => setWide(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return wide
}

function Header({ detail }: { detail: Detail }) {
  const { subject, last_mark, week_minutes } = detail
  return (
    <header className="rounded-2xl bg-marigold p-4">
      <Link to="/subjects" className={`inline-block min-h-11 py-2 text-sm font-semibold text-ink ${focusClass}`}>
        <span aria-hidden="true">&lsaquo; </span>
        {t.back}
      </Link>
      <h1 className="break-words text-2xl font-bold text-ink">{subject.name}</h1>
      <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-ink">
        <span>
          {t.target} <strong>{subject.target_grade}</strong>
        </span>
        {last_mark !== null && (
          <span>
            {t.lastMark} <strong>{last_mark}</strong>
          </span>
        )}
        <span>
          {t.thisWeek} <strong>{t.minutes(week_minutes)}</strong>
        </span>
      </p>
    </header>
  )
}

function Skeleton() {
  return (
    <div role="status" aria-label={text.auth.loading} className="flex flex-col gap-4">
      <div className="h-28 rounded-2xl bg-pale" />
      <div className="h-12 rounded-2xl bg-pale" />
      <div className="h-64 rounded-2xl bg-pale" />
    </div>
  )
}

function Panel({ detail, tab }: { detail: Detail; tab: TabId }) {
  const { subject, units, notes, tips } = detail
  return (
    <TabPanel name="subject" id={tab}>
      {tab === 'units' && <UnitList subjectId={subject.id} units={units} />}
      {tab === 'notes' && <NoteList subjectId={subject.id} notes={notes} />}
      {tab === 'tips' && <TipList name={subject.name} tips={tips} />}
    </TabPanel>
  )
}

function Content({ detail }: { detail: Detail }) {
  const wide = useIsWide()
  const [tab, setTab] = useState<TabId>('units')
  const { subject } = detail
  const sideTab = tab === 'units' ? 'notes' : tab

  return (
    <div className="flex flex-col gap-4">
      <Header detail={detail} />
      {wide ? (
        <div className="grid grid-cols-2 items-start gap-6">
          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-bold text-ink">{t.tabs.units}</h2>
            <Panel detail={detail} tab="units" />
          </div>
          <div className="flex flex-col gap-3">
            <Tabs name="subject" label={t.tabsLabel} tabs={sideTabs} active={sideTab} onChange={setTab} />
            <Panel detail={detail} tab={sideTab} />
          </div>
        </div>
      ) : (
        <>
          <Tabs name="subject" label={t.tabsLabel} tabs={allTabs} active={tab} onChange={setTab} />
          <Panel detail={detail} tab={tab} />
        </>
      )}
      <Link to={`/focus?subject=${subject.id}`} className={`${primaryButton} flex items-center justify-center text-center`}>
        {t.studyNow(subject.name)}
      </Link>
    </div>
  )
}

export default function SubjectDetail() {
  const id = Number(useParams().id)
  const subject = useSubject(id)

  if (subject.isPending) return <Skeleton />

  if (subject.isError) {
    const missing = subject.error instanceof ApiError && subject.error.status === 404
    return (
      <div role="alert" className="flex flex-col items-start gap-3 p-2">
        <p>{missing ? t.notFound : t.loadFailed}</p>
        {missing ? (
          <Link to="/subjects" className={`${primaryButton} flex items-center`}>
            {t.back}
          </Link>
        ) : (
          <button type="button" onClick={() => subject.refetch()} className={primaryButton}>
            {t.retry}
          </button>
        )}
      </div>
    )
  }

  return <Content detail={subject.data} />
}
