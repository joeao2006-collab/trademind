import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../../core/db/db'
import { buildDayCell, type DayCell } from '../../core/calendar/dayCell'
import { HOLIDAY_CONFIG } from '../../core/calendar/holidays'
import {
  datesOfYear,
  isTradingDay,
  lockStatus,
  marketsOpenOn,
} from '../../core/domain/calendar'
import { deriveStreaks } from '../../core/domain/streaks'
import type { DayColor, Market } from '../../core/domain/types'
import type { EventRow } from '../../core/db/schema'

export interface CalendarData {
  cells: Map<string, DayCell>
  streak: { nonRed: number; allGreen: number }
  inceptionDate: string
  dayBoundaryHour: number
}

interface StoredDay {
  date: string
  status?: string
  autoColor?: DayColor | null
  finalColor?: DayColor | null
  directColor?: DayColor | null
  unexplained?: boolean
  backfilled?: boolean
  lockedAt?: string | null
  reflection?: string | null
}

/**
 * Live view of one year's calendar: cells composed from records + events,
 * plus streaks and the profile settings that affect the day boundary.
 */
export function useCalendar(year: number, now: Date): CalendarData | undefined {
  const profile = useLiveQuery(() => db.profile.get('default'), [])
  const days = useLiveQuery(() => db.days.toArray(), [])
  const events = useLiveQuery(() => db.events.toArray(), [])

  return useMemo(() => {
    if (!profile || !days || !events) return undefined

    const daysByDate = new Map<string, StoredDay>(days.map((d) => [d.date, d]))
    const eventsByDate = new Map<string, Pick<EventRow, 'kind'>[]>()
    for (const e of events) {
      const list = eventsByDate.get(e.date) ?? []
      list.push({ kind: e.kind })
      eventsByDate.set(e.date, list)
    }

    const cells = new Map<string, DayCell>()
    const streakInput: { date: string; isTradingDay: boolean; state: DayCell['state']; backfilled: boolean }[] = []

    for (const date of datesOfYear(year)) {
      const markets = marketsOpenOn(date, HOLIDAY_CONFIG) as Market[]
      const trading = markets.length > 0
      const record = daysByDate.get(date) ?? null
      const dayEvents = eventsByDate.get(date) ?? []

      const cell = buildDayCell({
        date,
        isTradingDay: trading,
        markets,
        inceptionDate: profile.inceptionDate,
        record,
        events: dayEvents,
        lock: lockStatus(date, now, profile.dayBoundaryHour),
      })

      cells.set(date, cell)
      if (trading) {
        streakInput.push({
          date,
          isTradingDay: trading,
          state: cell.state,
          backfilled: cell.backfilled,
        })
      }
    }

    return {
      cells,
      streak: deriveStreaks(streakInput),
      inceptionDate: profile.inceptionDate,
      dayBoundaryHour: profile.dayBoundaryHour,
    }
  }, [profile, days, events, year, now])
}

/** A single day's cell, for the detail sheet. */
export function useDayCell(date: string, now: Date): DayCell | undefined {
  const profile = useLiveQuery(() => db.profile.get('default'), [])
  const day = useLiveQuery(() => db.days.get(date), [date])
  const events = useLiveQuery(() => db.events.where('date').equals(date).toArray(), [date])

  return useMemo(() => {
    if (!profile || !events) return undefined
    const markets = marketsOpenOn(date, HOLIDAY_CONFIG) as Market[]
    return buildDayCell({
      date,
      isTradingDay: isTradingDay(date, HOLIDAY_CONFIG),
      markets,
      inceptionDate: profile.inceptionDate,
      record: day ?? null,
      events,
      lock: lockStatus(date, now, profile.dayBoundaryHour),
    })
  }, [profile, day, events, date, now])
}
