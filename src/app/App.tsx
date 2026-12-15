import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { seedDefaults } from '../core/db/seed'
import { db } from '../core/db/db'
import { requestPersistentStorage } from '../core/db/persistence'
import { Heatmap } from '../features/calendar/Heatmap'
import { useDayCell } from '../features/calendar/useCalendar'
import { TodayCard } from '../features/today/TodayCard'
import { DaySheet } from '../features/day/DaySheet'
import { BackupPanel } from '../features/settings/BackupPanel'
import { StoreStatus } from '../features/settings/StoreStatus'
import { InitialCapitalPanel } from '../features/settings/InitialCapitalPanel'
import { AnalyticsPage } from '../features/analytics/AnalyticsPage'
import { WeeklyReview } from '../features/review/WeeklyReview'

type Status = 'loading' | 'ready' | 'error'
type Tab = 'today' | 'calendar' | 'review' | 'analytics' | 'settings'

export default function App() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('today')
  const [selected, setSelected] = useState<string | null>(null)

  // Stable "now" per session so live queries do not thrash.
  const now = useMemo(() => new Date(), [])

  useEffect(() => {
    let cancelled = false
    void requestPersistentStorage()
    seedDefaults(db)
      .then(() => !cancelled && setStatus('ready'))
      .catch((e: unknown) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : String(e))
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('app.name')}</h1>
        <p className="mt-1 text-sm text-slate-400">{t('app.tagline')}</p>
      </header>

      {status === 'ready' && <StoreStatus />}

      {status === 'loading' && <p className="text-sm text-slate-400">…</p>}

      {status === 'error' && (
        <div className="rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-200">{error}</div>
      )}

      {status === 'ready' && (
        <>
          <nav className="mb-5 flex gap-1 rounded-lg bg-slate-900 p-1" role="tablist">
            <TabButton active={tab === 'today'} onClick={() => setTab('today')}>
              {t('today.title')}
            </TabButton>
            <TabButton active={tab === 'calendar'} onClick={() => setTab('calendar')}>
              {t('nav.calendar')}
            </TabButton>
            <TabButton active={tab === 'review'} onClick={() => setTab('review')}>
              {t('nav.review')}
            </TabButton>
            <TabButton active={tab === 'analytics'} onClick={() => setTab('analytics')}>
              {t('nav.analytics')}
            </TabButton>
            <TabButton active={tab === 'settings'} onClick={() => setTab('settings')}>
              {t('nav.settings')}
            </TabButton>
          </nav>

          {tab === 'today' && (
            <TodayCard
              now={now}
              onOpenCalendar={() => setTab('calendar')}
              onOpenSettings={() => setTab('settings')}
            />
          )}
          {tab === 'calendar' && <Heatmap now={now} onSelectDay={setSelected} />}
          {tab === 'review' && <WeeklyReview now={now} />}
          {tab === 'analytics' && <AnalyticsPage now={now} />}
          {tab === 'settings' && (
            <div className="space-y-4">
              <InitialCapitalPanel />
              <BackupPanel />
            </div>
          )}
        </>
      )}

      {selected && (
        <DaySheetContainer date={selected} now={now} onClose={() => setSelected(null)} />
      )}
    </main>
  )
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`touch-target flex-1 rounded-md px-3 text-sm transition ${
        active ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  )
}

function DaySheetContainer({ date, now, onClose }: { date: string; now: Date; onClose: () => void }) {
  const cell = useDayCell(date, now)
  if (!cell) return null
  return <DaySheet cell={cell} onClose={onClose} />
}
