import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  dayOfMonth,
  datesOfYear,
  firstWeekdayOfMonth,
  monthDates,
} from '../../core/domain/calendar'
import type { DayState } from '../../core/domain/types'
import type { DayCell } from '../../core/calendar/dayCell'
import { useCalendar } from './useCalendar'

const STATE_CLASS: Record<DayState, string> = {
  green: 'bg-day-green',
  yellow: 'bg-day-yellow',
  red: 'bg-day-red',
  nonTrading: 'bg-day-nonTrading',
  missing: 'bg-day-missing',
  preTracking: 'bg-day-preTracking',
}

const STATE_LABEL_KEY: Record<DayState, string> = {
  green: 'day.green',
  yellow: 'day.yellow',
  red: 'day.red',
  nonTrading: 'day.nonTrading',
  missing: 'day.missing',
  preTracking: 'day.preTracking',
}

const MONTH_KEYS = [
  'month.jan', 'month.feb', 'month.mar', 'month.apr', 'month.may', 'month.jun',
  'month.jul', 'month.aug', 'month.sep', 'month.oct', 'month.nov', 'month.dec',
] as const

type ViewMode = 'year' | 'month'

interface HeatmapProps {
  year: number
  now: Date
  onSelectDay: (date: string) => void
}

export function Heatmap({ year, now, onSelectDay }: HeatmapProps) {
  const { t } = useTranslation()
  const data = useCalendar(year, now)
  const [mode, setMode] = useState<ViewMode>('year')
  const [month, setMonth] = useState(() => now.getMonth() + 1)

  if (!data) {
    return <p className="text-sm text-slate-500">…</p>
  }

  const cellsFor = (dates: string[]) =>
    dates.map((date) => data.cells.get(date)).filter((c): c is DayCell => Boolean(c))

  return (
    <section aria-label={t('nav.calendar')}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t('calendar.viewMode')} className="flex rounded-lg bg-slate-900 p-1">
          <ModeButton active={mode === 'year'} onClick={() => setMode('year')}>
            {t('calendar.yearView')}
          </ModeButton>
          <ModeButton active={mode === 'month'} onClick={() => setMode('month')}>
            {t('calendar.monthView')}
          </ModeButton>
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

      <StreakBar streak={data.streak} />

      <div className="mt-4">
        {mode === 'year' ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(14px,1fr))] gap-1">
            {cellsFor(datesOfYear(year)).map((cell) => (
              <CellBox key={cell.date} cell={cell} onSelect={onSelectDay} />
            ))}
          </div>
        ) : (
          <MonthGrid year={year} month={month} cells={cellsFor(monthDates(year, month))} onSelect={onSelectDay} />
        )}
      </div>

      <Legend />
    </section>
  )
}

function StreakBar({ streak }: { streak: { nonRed: number; allGreen: number } }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      <span className="rounded-full bg-slate-900 px-3 py-1.5">
        <span className="text-slate-400">{t('streaks.nonRed')} </span>
        <strong className="text-emerald-400">
          {streak.nonRed} {t('streaks.days')}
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

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`touch-target rounded-md px-3 text-sm transition ${
        active ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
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
            cell.state === 'nonTrading' || cell.state === 'preTracking'
              ? 'text-slate-500'
              : 'text-white/90'
          }`}
        >
          {dayOfMonth(cell.date)}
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
  cells: DayCell[]
  onSelect: (date: string) => void
}) {
  const { t } = useTranslation()
  const leading = firstWeekdayOfMonth(year, month)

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
        {cells.map((cell) => (
          <CellBox key={cell.date} cell={cell} onSelect={onSelect} showNumber />
        ))}
      </div>
    </div>
  )
}

function Legend() {
  const { t } = useTranslation()
  const states: DayState[] = ['green', 'yellow', 'red', 'nonTrading', 'missing', 'preTracking']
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

export { STATE_CLASS, STATE_LABEL_KEY }
export type { DayCell }
