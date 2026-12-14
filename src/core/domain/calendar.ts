/**
 * Calendar helpers: trading-day checks and date arithmetic.
 * Pure functions; the market holiday data is injected so this stays testable.
 *
 * Calendar arithmetic is done in **UTC**, which makes these functions
 * independent of the host time zone. An instant whose calendar date matters
 * (e.g. "today") is converted to the app's fixed UTC+8 date first, via
 * `localDateString` from `dates.ts`.
 */

export function toDateString(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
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
  const d = new Date(`${date}T12:00:00Z`)
  const dow = d.getUTCDay()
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
  const d = new Date(Date.UTC(year, 0, 1))
  while (d.getUTCFullYear() === year) {
    out.push(toDateString(d))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return toDateString(d)
}

export function daysBetween(a: string, b: string): number {
  const da = new Date(`${a}T12:00:00Z`).getTime()
  const db = new Date(`${b}T12:00:00Z`).getTime()
  return Math.round((db - da) / 86_400_000)
}

/** Number of days in a month. `month` is 1–12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** All dates of one month, in order. `month` is 1–12. */
export function monthDates(year: number, month: number): string[] {
  const total = daysInMonth(year, month)
  return Array.from({ length: total }, (_, i) => toDateString(new Date(Date.UTC(year, month - 1, i + 1))))
}

/** Weekday of the first day of a month: 0 = Sunday … 6 = Saturday. */
export function firstWeekdayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
}

/** Day-of-month number for a `YYYY-MM-DD` date. */
export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10))
}
