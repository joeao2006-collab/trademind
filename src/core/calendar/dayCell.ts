import { deriveDayState, stateToColor } from '../domain/color'
import type { DayColor, DayState } from '../domain/types'
import type { EventRow } from '../db/schema'

export interface DayCell {
  date: string
  state: DayState
  color: DayColor | null
  markets: ('CN' | 'US')[]
  /** True when the day can still be edited (same day or inside the grace window). */
  editable: boolean
  backfilled: boolean
  locked: boolean
  hasEvents: boolean
  unexplained: boolean
}

export interface DayCellInput {
  date: string
  isTradingDay: boolean
  markets: ('CN' | 'US')[]
  inceptionDate: string
  /**
   * True when this market's session has not closed yet (or is a future date).
   * A pending day is neutral: it is not "missing" and never breaks a streak.
   */
  pending?: boolean
  record?: {
    answered?: boolean
    autoColor?: DayColor | null
    finalColor?: DayColor | null
    directColor?: DayColor | null
    unexplained?: boolean
    backfilled?: boolean
    frozenAt?: string | null
    lockedAt?: string | null
    status?: string
  } | null
  events: Pick<EventRow, 'kind'>[]
  lock: { editable: boolean; backfilled: boolean; locked: boolean }
}

/**
 * Compose one heatmap cell from the calendar, the stored record (if any), and
 * the events that belong to the day.
 */
export function buildDayCell(input: DayCellInput): DayCell {
  const record = input.record ?? null
  const answered = record?.answered ?? false
  const directColor = record?.directColor ?? null

  const derived = deriveDayState({
    date: input.date,
    inceptionDate: input.inceptionDate,
    isTradingDay: input.isTradingDay,
    answered,
    directColor,
    events: input.events,
  })

  // A manual override replaces the derived color but never the neutral states.
  const color =
    record?.finalColor && derived !== 'preTracking' && derived !== 'nonTrading'
      ? record.finalColor
      : stateToColor(derived)

  // A recorded day keeps its color even if the session has not technically
  // closed (e.g. the user recorded during the session); otherwise a day whose
  // session is still open or in the future is pending, not missing.
  const state: DayState =
    color ?? (derived === 'missing' && input.pending ? 'pending' : derived)

  return {
    date: input.date,
    state,
    color,
    markets: input.markets,
    editable: input.lock.editable,
    backfilled: record?.backfilled ?? input.lock.backfilled,
    locked: input.lock.locked,
    hasEvents: input.events.length > 0,
    unexplained: record?.unexplained ?? false,
  }
}
