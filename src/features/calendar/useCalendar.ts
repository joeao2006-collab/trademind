import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../../core/db/db'
import { buildDayCell, type DayCell } from '../../core/calendar/dayCell'
import { HOLIDAY_CONFIG } from '../../core/calendar/holidays'
import { isTradingDay, marketsOpenOn, datesOfYear } from '../../core/domain/calendar'
import { deriveStreaks } from '../../core/domain/streaks'
import type { DayColor, Market } from '../../core/domain/types'
import type { MarketDayRow } from '../../core/db/schema'
import type { MarketId } from '../../core/calendar/markets'

export type CalendarView = MarketId | 'overview'

export interface MarketCalendarData {
  cells: Map<string, DayCell>
  streak: { recorded: number; allGreen: number; elapsed: number; recordedTotal: number }
}

/**
 * Live per-market calendar. `overview` is worst-wins across markets and is
 * display-only; it never feeds analytics.
 */
export function useCalendar(view: CalendarView, year: number): MarketCalendarData | undefined {
  const profile = useLiveQuery(() => db.profile.get('default'), [])
  const marketDays = useLiveQuery(() => db.marketDays.toArray(), [])
  const events = useLiveQuery(() => db.events.toArray(), [])

  return useMemo(() => {
    if (!profile || !marketDays || !events) return undefined

    const daysByKey = new Map<string, MarketDayRow>(
      marketDays.map((d) => [`${d.market}:${d.date}`, d]),
    )
    const eventsByKey = new Map<string, { kind: 'yellow' | 'red' }[]>()
    for (const e of events) {
      const key = `${e.market}:${e.date}`
      const list = eventsByKey.get(key) ?? []
      list.push({ kind: e.kind })
      eventsByKey.set(key, list)
    }

    const markets: MarketId[] = view === 'overview' ? ['CN', 'US'] : [view]
    const cells = new Map<string, DayCell>()
    const streakInput: { date: string; state: DayCell['state']; backfilled: boolean }[] = []

    for (const date of datesOfYear(year)) {
      const open = marketsOpenOn(date, HOLIDAY_CONFIG) as Market[]
      let merged: DayCell | null = null

      for (const market of markets) {
        const trading = open.includes(market)
        const record = daysByKey.get(`${market}:${date}`) ?? null
        const dayEvents = eventsByKey.get(`${market}:${date}`) ?? []
        const cell = buildDayCell({
          date,
          isTradingDay: trading,
          markets: open,
          inceptionDate: profile.inceptionDate,
          record,
          events: dayEvents,
          lock: { editable: true, backfilled: false, locked: false },
        })
        merged = merged ? worstWins(merged, cell) : cell

        if (view !== 'overview' && trading) {
          streakInput.push({ date, state: cell.state, backfilled: cell.backfilled })
        }
      }

      if (merged) cells.set(date, merged)
    }

    return {
      cells,
      streak: deriveStreaks(streakInput),
    }
  }, [profile, marketDays, events, view, year])
}

const RANK: Record<DayCell['state'], number> = {
  red: 6,
  yellow: 5,
  green: 4,
  missing: 3,
  nonTrading: 2,
  preTracking: 1,
}

/** Overview cell: the more serious of the two markets. */
function worstWins(a: DayCell, b: DayCell): DayCell {
  return RANK[b.state] > RANK[a.state] ? b : a
}

/** Single day across all markets, for the day detail sheet. */
export function useDayCell(date: string): DayCell | undefined {
  const profile = useLiveQuery(() => db.profile.get('default'), [])
  const cn = useLiveQuery(() => db.marketDays.get(['CN', date]), [date])
  const us = useLiveQuery(() => db.marketDays.get(['US', date]), [date])
  const events = useLiveQuery(() => db.events.where('date').equals(date).toArray(), [date])

  return useMemo(() => {
    if (!profile || !events) return undefined
    const open = marketsOpenOn(date, HOLIDAY_CONFIG) as Market[]
    const build = (market: MarketId) => {
      const record = (market === 'CN' ? cn : us) ?? null
      return buildDayCell({
        date,
        isTradingDay: open.includes(market),
        markets: open,
        inceptionDate: profile.inceptionDate,
        record,
        events: events.filter((e) => e.market === market),
        lock: { editable: true, backfilled: false, locked: false },
      })
    }
    const a = build('CN')
    const b = build('US')
    return worstWins(a, b)
  }, [profile, cn, us, events, date])
}

export { isTradingDay }
export type { DayColor }
