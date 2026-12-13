/**
 * Calendar helpers: day boundary resolution and trading-day checks.
 * Pure functions; the market holiday data is injected so this stays testable.
 */

/**
 * Resolve which calendar date "now" belongs to, given a day boundary hour.
 *
 * With boundary = 5, a timestamp at 03:00 on Jan 2 belongs to Jan 1 — the
 * trading day that was still open when the US market closed. This lets a
 * US-close-aligned user record a day after midnight without the color landing
 * on the wrong cell.
 */
export function resolveTradingDate(now: Date, boundaryHour: number): string {
  const shifted = new Date(now.getTime())
  if (now.getHours() < boundaryHour) {
    shifted.setDate(shifted.getDate() - 1)
  }
  return toDateString(shifted)
}

export function toDateString(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** A set of `YYYY-MM-DD` holiday dates for one market. */
export type HolidaySet = Set<string>

export interface CalendarConfig {
  /** Holidays for each market. A date absent here is assumed open (weekdays). */
  holidays: Record<'CN' | 'US', HolidaySet>
}

/**
 * Which markets are open on a given date.
 * Weekends are closed everywhere; holidays come from the injected config.
 */
export function marketsOpenOn(date: string, config: CalendarConfig): ('CN' | 'US')[] {
  const d = new Date(`${date}T12:00:00`)
  const dow = d.getDay()
  if (dow === 0 || dow === 6) return []
  const open: ('CN' | 'US')[] = []
  if (!config.holidays.CN.has(date)) open.push('CN')
  if (!config.holidays.US.has(date)) open.push('US')
  return open
}

export function isTradingDay(date: string, config: CalendarConfig): boolean {
  return marketsOpenOn(date, config).length > 0
}

/** All dates of a natural year, Jan 1 – Dec 31. */
export function datesOfYear(year: number): string[] {
  const out: string[] = []
  const d = new Date(year, 0, 1)
  while (d.getFullYear() === year) {
    out.push(toDateString(d))
    d.setDate(d.getDate() + 1)
  }
  return out
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + n)
  return toDateString(d)
}

export function daysBetween(a: string, b: string): number {
  const da = new Date(`${a}T12:00:00`).getTime()
  const db = new Date(`${b}T12:00:00`).getTime()
  return Math.round((db - da) / 86_400_000)
}

/** Number of days in a month. `month` is 1–12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

/** All dates of one month, in order. `month` is 1–12. */
export function monthDates(year: number, month: number): string[] {
  const total = daysInMonth(year, month)
  return Array.from({ length: total }, (_, i) => toDateString(new Date(year, month - 1, i + 1)))
}

/** Weekday of the first day of a month: 0 = Sunday … 6 = Saturday. */
export function firstWeekdayOfMonth(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay()
}

/** Day-of-month number for a `YYYY-MM-DD` date. */
export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10))
}

export interface LockStatus {
  editable: boolean
  backfilled: boolean
  locked: boolean
}

/**
 * Whether a day's color can still be edited.
 *
 * - within the day (relative to its boundary): fully editable
 * - within 48h after the boundary: editable but flagged `backfilled`
 * - beyond 48h: locked
 */
export function lockStatus(
  date: string,
  now: Date,
  boundaryHour: number,
  graceHours = 48,
): LockStatus {
  const boundaryEnd = new Date(`${date}T00:00:00`)
  boundaryEnd.setDate(boundaryEnd.getDate() + 1)
  boundaryEnd.setHours(boundaryHour, 0, 0, 0)

  const ms = now.getTime() - boundaryEnd.getTime()
  if (ms < 0) return { editable: true, backfilled: false, locked: false }
  if (ms < graceHours * 3_600_000) return { editable: true, backfilled: true, locked: false }
  return { editable: false, backfilled: false, locked: true }
}
