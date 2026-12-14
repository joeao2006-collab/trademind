/**
 * Date helpers for user-facing date inputs.
 *
 * The app has **one fixed calendar: UTC+8** (Asia/Shanghai), regardless of the
 * device's time zone. "Today", the date pickers, the week start, the analytics
 * range and every displayed timestamp all use it, so two people in different
 * zones (or a CI runner in UTC) see the same day. Do not use the device zone
 * here. Market *sessions* are a separate question and keep their own zones
 * (`core/calendar/markets.ts`).
 */

/** The app's single calendar zone. Fixed; never the device's. */
export const APP_ZONE = 'Asia/Shanghai'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>()
const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>()

function formatter(zone: string): Intl.DateTimeFormat {
  let fmt = dateFormatters.get(zone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    dateFormatters.set(zone, fmt)
  }
  return fmt
}

function withTimeFormatter(zone: string): Intl.DateTimeFormat {
  let fmt = dateTimeFormatters.get(zone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    dateTimeFormatters.set(zone, fmt)
  }
  return fmt
}

function partsOf(fmt: Intl.DateTimeFormat, instant: Date): Record<string, string> {
  const out: Record<string, string> = {}
  for (const p of fmt.formatToParts(instant)) out[p.type] = p.value
  return out
}

/** Calendar date (`YYYY-MM-DD`) of an instant in `zone` (default: the app zone). */
export function zonedDateString(instant: Date, zone = APP_ZONE): string {
  const p = partsOf(formatter(zone), instant)
  return `${p.year}-${p.month}-${p.day}`
}

/** Date and minute (`YYYY-MM-DD HH:mm`) of an instant in `zone`. */
export function zonedDateTimeString(instant: Date, zone = APP_ZONE): string {
  const p = partsOf(withTimeFormatter(zone), instant)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`
}

/**
 * Calendar date of an instant in the app's fixed UTC+8 zone, e.g. `2026-12-14`.
 *
 * Named `localDateString` for historical reasons; "local" now means the app's
 * zone, not the device's.
 */
export function localDateString(instant: Date): string {
  return zonedDateString(instant, APP_ZONE)
}

/** Date + minute of an instant in the app's fixed UTC+8 zone. */
export function appDateTimeString(instant: Date): string {
  return zonedDateTimeString(instant, APP_ZONE)
}

/** Year of an instant in the app's fixed UTC+8 zone. */
export function appYear(instant: Date): number {
  return Number(zonedDateString(instant, APP_ZONE).slice(0, 4))
}

/** Month (1–12) of an instant in the app's fixed UTC+8 zone. */
export function appMonth(instant: Date): number {
  return Number(zonedDateString(instant, APP_ZONE).slice(5, 7))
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
 * today, in the app's fixed UTC+8 calendar.
 *
 * `max` is the UTC+8 "today" rather than a server date, so the picker is never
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
