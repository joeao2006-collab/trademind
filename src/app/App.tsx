import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { seedDefaults } from '../core/db/seed'
import { db } from '../core/db/db'
import { Heatmap } from '../features/calendar/Heatmap'
import { useDayCell } from '../features/calendar/useCalendar'
import { DaySheet } from '../features/day/DaySheet'

type Status = 'loading' | 'ready' | 'error'

export default function App() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  // A stable "now" per render session keeps live queries from thrashing.
  const now = useMemo(() => new Date(), [])
  const year = now.getFullYear()

  useEffect(() => {
    let cancelled = false
    seedDefaults(db)
      .then(() => {
        if (!cancelled) setStatus('ready')
      })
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
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">{t('app.name')}</h1>
        <p className="mt-1 text-sm text-slate-400">{t('app.tagline')}</p>
      </header>

      {status === 'loading' && <p className="text-sm text-slate-400">…</p>}

      {status === 'error' && (
        <div className="rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {status === 'ready' && <Heatmap year={year} now={now} onSelectDay={setSelected} />}

      {selected && <DaySheetContainer date={selected} now={now} onClose={() => setSelected(null)} />}
    </main>
  )
}

function DaySheetContainer({ date, now, onClose }: { date: string; now: Date; onClose: () => void }) {
  const cell = useDayCell(date, now)
  if (!cell) return null
  return <DaySheet cell={cell} now={now} onClose={onClose} />
}
