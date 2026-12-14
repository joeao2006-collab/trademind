import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { coverage } from '../../core/domain/streaks'
import { appMonth, appYear } from '../../core/domain/dates'
import { firstWeekdayOfMonth } from '../../core/domain/calendar'
import type { DayState } from '../../core/domain/types'
import type { DayCell } from '../../core/calendar/dayCell'
import { useCalendar, type CalendarView } from './useCalendar'

const STATE_CLASS: Record<DayState, string> = {
  green: 'bg-day-green',
  yellow: 'bg-day-yellow',
  red: 'bg-day-red',
  nonTrading: 'bg-day-nonTrading',
  missing: 'bg-day-missing',
  pending: 'bg-day-nonTrading/40',
  preTracking: 'bg-day-preTracking',
}

const STATE_LABEL_KEY: Record<DayState, string> = {
  green: 'day.green',
  yellow: 'day.yellow',
  red: 'day.red',
  nonTrading: 'day.nonTrading',
  missing: 'day.missing',
  pending: 'day.pending',
  preTracking: 'day.preTracking',
}

const MONTH_KEYS = [
  'month.jan', 'month.feb', 'month.mar', 'month.apr', 'month.may', 'month.jun',
  'month.jul', 'month.aug', 'month.sep', 'month.oct', 'month.nov', 'month.dec',
] as const

type ViewMode = 'year' | 'month'

const VIEWS: { id: CalendarView; labelKey: string }[] = [
  { id: 'CN', labelKey: 'market.CN' },
  { id: 'US', labelKey: 'market.US' },
  { id: 'overview', labelKey: 'market.overview' },
]

/**
 * Read-only per-market heatmap. It is a drill-down, not a second place to fill:
 * the only way to record is the Today card.
 */
export function Heatmap({
  now,
  onSelectDay,
}: {
  now: Date
  onSelectDay: (date: string) => void
}) {
  const { t } = useTranslation()
  const [view, setView] = useState<CalendarView>('CN')
  const [mode, setMode] = useState<ViewMode>('year')
  const [month, setMonth] = useState(() => appMonth(now))
  const [year, setYear] = useState(() => appYear(now))
  const data = useCalendar(view, year, now)

  // Years from the first tracked year through this year, plus one ahead.
  const thisYear = appYear(now)
  const years = Array.from({ length: thisYear + 1 - 2025 + 1 }, (_, i) => 2025 + i)

  return (
    <section aria-label={t('nav.calendar')}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t('calendar.market')} className="flex rounded-lg bg-slate-900 p-1">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setView(v.id)}
              aria-pressed={view === v.id}
              className={`touch-target rounded-md px-3 text-sm transition ${
                view === v.id ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t(v.labelKey)}
            </button>
          ))}
        </div>
        <select
          aria-label={t('calendar.chooseYear')}
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="touch-target rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <div role="group" aria-label={t('calendar.viewMode')} className="flex rounded-lg bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setMode('year')}
            aria-pressed={mode === 'year'}
            className={`touch-target rounded-md px-3 text-sm ${mode === 'year' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
          >
            {t('calendar.yearView')}
          </button>
          <button
            type="button"
            onClick={() => setMode('month')}
            aria-pressed={mode === 'month'}
            className={`touch-target rounded-md px-3 text-sm ${mode === 'month' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
          >
            {t('calendar.monthView')}
          </button>
        </div>
        {mode === 'month' && (
          <select
            aria-label={t('calendar.chooseMonth')}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="touch-target rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm"
          >
            {MONTH_KEYS.map((key, i) => (
              <option key={key} value={i + 1}>
                {t(key)}
              </option>
            ))}
          </select>
        )}
      </div>

      {view === 'overview' && <p className="mb-3 text-xs text-slate-500">{t('calendar.overviewNote')}</p>}

      {data && view !== 'overview' && <StreakBar streak={data.streak} />}

      {!data ? (
        <p className="mt-4 text-sm text-slate-500">…</p>
      ) : mode === 'year' ? (
        <YearGrid cells={data.cells} onSelect={onSelectDay} />
      ) : (
        <MonthGrid year={year} month={month} cells={data.cells} onSelect={onSelectDay} />
      )}

      <Legend />
    </section>
  )
}

function StreakBar({
  streak,
}: {
  streak: { recorded: number; allGreen: number; elapsed: number; recordedTotal: number }
}) {
  const { t } = useTranslation()
  const pct = Math.round(coverage(streak) * 100)
  return (
    <div className="mb-3 flex flex-wrap gap-2 text-xs">
      <span className="rounded-full bg-slate-900 px-3 py-1.5">
        <span className="text-slate-400">{t('streaks.recorded')} </span>
        <strong className="text-emerald-400">
          {streak.recorded} {t('streaks.days')}
        </strong>
      </span>
      <span className="rounded-full bg-slate-900 px-3 py-1.5">
        <span className="text-slate-400">{t('streaks.coverage')} </span>
        <strong className="text-slate-200">
          {streak.recordedTotal}/{streak.elapsed} ({pct}%)
        </strong>
      </span>
      <span className="rounded-full bg-slate-900 px-3 py-1.5">
        <span className="text-slate-400">{t('streaks.allGreen')} </span>
        <strong className="text-emerald-400">
          {streak.allGreen} {t('streaks.days')}
        </strong>
      </span>
    </div>
  )
}

function YearGrid({
  cells,
  onSelect,
}: {
  cells: Map<string, DayCell>
  onSelect: (date: string) => void
}) {
  const list = [...cells.values()].sort((a, b) => a.date.localeCompare(b.date))
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(14px,1fr))] gap-1">
      {list.map((cell) => (
        <CellBox key={cell.date} cell={cell} onSelect={onSelect} />
      ))}
    </div>
  )
}

function CellBox({
  cell,
  onSelect,
  showNumber = false,
}: {
  cell: DayCell
  onSelect: (date: string) => void
  showNumber?: boolean
}) {
  const { t } = useTranslation()
  const label = `${cell.date} ${t(STATE_LABEL_KEY[cell.state])}`
  return (
    <button
      type="button"
      onClick={() => onSelect(cell.date)}
      title={label}
      aria-label={label}
      data-day-cell={cell.date}
      data-state={cell.state}
      className={`relative aspect-square w-full rounded-[2px] transition hover:ring-1 hover:ring-slate-400 ${STATE_CLASS[cell.state]} ${
        cell.backfilled ? 'ring-1 ring-inset ring-sky-500' : ''
      }`}
    >
      {showNumber && (
        <span
          className={`absolute inset-0 flex items-center justify-center text-[11px] ${
            cell.state === 'nonTrading' || cell.state === 'preTracking' ? 'text-slate-500' : 'text-white/90'
          }`}
        >
          {Number(cell.date.slice(8, 10))}
        </span>
      )}
    </button>
  )
}

function MonthGrid({
  year,
  month,
  cells,
  onSelect,
}: {
  year: number
  month: number
  cells: Map<string, DayCell>
  onSelect: (date: string) => void
}) {
  const { t } = useTranslation()
  const leading = firstWeekdayOfMonth(year, month)
  const list = [...cells.values()]
    .filter((c) => c.date.startsWith(`${year}-${String(month).padStart(2, '0')}`))
    .sort((a, b) => a.date.localeCompare(b.date))

  return (
    <div className="max-w-md">
      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] text-slate-500">
        {['weekday.sun', 'weekday.mon', 'weekday.tue', 'weekday.wed', 'weekday.thu', 'weekday.fri', 'weekday.sat'].map(
          (key) => (
            <div key={key}>{t(key)}</div>
          ),
        )}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: leading }, (_, i) => (
          <div key={`blank-${i}`} />
        ))}
        {list.map((cell) => (
          <CellBox key={cell.date} cell={cell} onSelect={onSelect} showNumber />
        ))}
      </div>
    </div>
  )
}

function Legend() {
  const { t } = useTranslation()
  const states: DayState[] = ['green', 'yellow', 'red', 'nonTrading', 'missing', 'pending', 'preTracking']
  return (
    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-400">
      {states.map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <span className={`inline-block h-3 w-3 rounded-[2px] ${STATE_CLASS[state]}`} />
          {t(STATE_LABEL_KEY[state])}
        </li>
      ))}
    </ul>
  )
}
