/**
 * Date helpers for user-facing date inputs.
 *
 * These use the **device's local calendar**, which is what a `<input type=date>`
 * and a person looking at a calendar expect. Do not reuse the market-session
 * helpers here: those are for deciding which trading session to record, which
 * is a different question.
 */

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** Local calendar date of an instant, e.g. `2026-12-14`. */
export function localDateString(instant: Date): string {
  return `${instant.getFullYear()}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}`
}

/** Shift a `YYYY-MM-DD` string by whole calendar days. */
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() + days)
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`
}

/** Shift a `YYYY-MM-DD` string by whole calendar years (clamping day-of-month). */
export function shiftYear(date: string, years: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const target = new Date(Date.UTC(y + years, m - 1, 1))
  const daysInMonth = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, daysInMonth))
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(target.getUTCDate())}`
}

export interface DateWindow {
  min: string
  max: string
}

/**
 * The window a net-worth backfill date may fall in: from one year ago through
 * today, in the device's local calendar.
 *
 * `max` is the local "today" rather than a server date, so the picker is never
 * locked out when the device clock is ahead of the machine that computed it.
 */
export function netWorthDateWindow(now: Date, yearsBack = 1): DateWindow {
  const today = localDateString(now)
  return { min: shiftYear(today, -yearsBack), max: today }
}

/** Clamp a date string into a window; returns the window bound when out of range. */
export function clampDate(date: string, window: DateWindow): string {
  if (date < window.min) return window.min
  if (date > window.max) return window.max
  return date
}
