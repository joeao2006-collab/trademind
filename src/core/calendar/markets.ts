/**
 * Market registry: fixed time zones and session windows.
 *
 * A session is expressed in the market's own wall clock. Because the zone is an
 * IANA name, daylight-saving transitions are handled by the platform, never by a
 * hand-maintained offset or a configurable "day boundary".
 */

export type MarketId = 'CN' | 'US'

export interface MarketSession {
  /** Minutes from midnight, local wall clock. */
  openMinute: number
  /** Minutes from midnight, local wall clock. */
  closeMinute: number
}

export interface MarketDef {
  id: MarketId
  /** IANA time zone, never the device's. */
  zone: string
  currency: 'CNY' | 'USD'
  session: MarketSession
}

export const MARKETS: Record<MarketId, MarketDef> = {
  CN: {
    id: 'CN',
    zone: 'Asia/Shanghai',
    currency: 'CNY',
    // 09:30–11:30, 13:00–15:00; the lunch break does not affect close/date logic.
    session: { openMinute: 9 * 60 + 30, closeMinute: 15 * 60 },
  },
  US: {
    id: 'US',
    zone: 'America/New_York',
    currency: 'USD',
    session: { openMinute: 9 * 60 + 30, closeMinute: 16 * 60 },
  },
}

export const MARKET_IDS: MarketId[] = ['CN', 'US']

export interface ZonedParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  weekday: number // 0 = Sunday … 6 = Saturday
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(zone: string): Intl.DateTimeFormat {
  let fmt = formatters.get(zone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    })
    formatters.set(zone, fmt)
  }
  return fmt
}

const WEEKDAYS: Record<string, number> = {
  Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
}

/** Wall-clock parts of `instant` in `zone`. */
export function zonedParts(instant: Date, zone: string): ZonedParts {
  const parts = formatter(zone).formatToParts(instant)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekday: WEEKDAYS[get('weekday')] ?? 0,
  }
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function partsToDateString(p: ZonedParts): string {
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** Minutes from midnight for a zoned instant. */
export function minutesOfDay(p: ZonedParts): number {
  return p.hour * 60 + p.minute
}

/**
 * Convert a wall-clock time in `zone` to a UTC instant.
 *
 * The wall time is first treated as UTC, then corrected by the zone's actual
 * offset at that instant. Two iterations are enough to land correctly even when
 * the guess straddles a DST transition.
 */
export function zonedWallTimeToInstant(
  zone: string,
  year: number,
  month: number,
  day: number,
  minuteOfDay: number,
): Date {
  const hh = Math.floor(minuteOfDay / 60)
  const mm = minuteOfDay % 60
  const targetWall = Date.UTC(year, month - 1, day, hh, mm)

  let ts = targetWall
  for (let i = 0; i < 2; i++) {
    const shown = zonedParts(new Date(ts), zone)
    const shownWall = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute)
    ts += targetWall - shownWall
  }
  return new Date(ts)
}

export function addDaysToParts(
  p: { year: number; month: number; day: number },
  delta: number,
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day))
  d.setUTCDate(d.getUTCDate() + delta)
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}

export interface SessionResolution {
  market: MarketId
  /** The exchange trading date the user should record. */
  date: string
  /** UTC instant when that session closed. */
  closedAt: Date
  /** True when a session is open right now (so we point at the previous close). */
  live: boolean
}

/**
 * Resolve the market's **most recently closed** session at `instant`.
 *
 * - If the market is open right now, the session has not closed, so we point at
 *   the previous trading day's session.
 * - If the local time is before today's close, point at the previous trading day.
 * - Otherwise point at today (if today trades).
 *
 * Weekends and holidays are skipped by walking backward with `isTradingDay`.
 * At 21:00 Beijing this yields CN = today and US = yesterday, with no clock
 * setting and no DST special-casing.
 */
export function resolveTargetSession(
  market: MarketId,
  instant: Date,
  isTradingDay: (date: string) => boolean,
): SessionResolution {
  const def = MARKETS[market]
  const now = zonedParts(instant, def.zone)
  const nowMinute = minutesOfDay(now)

  const today = partsToDateString(now)
  const todayTrades = isTradingDay(today)

  // Is a session live right now?
  const live =
    todayTrades && nowMinute >= def.session.openMinute && nowMinute < def.session.closeMinute

  // Does today's close already exist?
  const todayClosed = todayTrades && nowMinute >= def.session.closeMinute

  let candidate = today
  if (!todayClosed) {
    const prev = addDaysToParts(now, -1)
    candidate = `${prev.year}-${pad(prev.month)}-${pad(prev.day)}`
  }

  // Walk backward to the most recent trading day.
  let guard = 0
  while (!isTradingDay(candidate) && guard < 30) {
    const p = parseDate(candidate)
    const prev = addDaysToParts(p, -1)
    candidate = `${prev.year}-${pad(prev.month)}-${pad(prev.day)}`
    guard++
  }

  const cp = parseDate(candidate)
  const closedAt = zonedWallTimeToInstant(def.zone, cp.year, cp.month, cp.day, def.session.closeMinute)

  return { market, date: candidate, closedAt, live }
}

export function parseDate(date: string): { year: number; month: number; day: number } {
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    day: Number(date.slice(8, 10)),
  }
}

/**
 * Has this market's session for `date` closed at `instant`?
 *
 * Anchored on the **market's own local date**, never on Beijing time. This
 * matters for the US: at 01:00 Beijing on D+1 it is 12:00 New York on D, so the
 * US session of D is still live and must not be treated as closed (otherwise
 * its heatmap cell would read "missing" instead of "pending").
 */
export function isSessionClosed(market: MarketId, date: string, instant: Date): boolean {
  const def = MARKETS[market]
  const p = zonedParts(instant, def.zone)
  const marketToday = partsToDateString(p)
  if (date > marketToday) return false
  if (date < marketToday) return true
  return minutesOfDay(p) >= def.session.closeMinute
}

export interface Promptness {
  backfilled: boolean
  /** Hours between the session close and the moment of recording. */
  hoursSinceClose: number
}

/**
 * Promptness is measured from the **market close**, never from a day boundary.
 * Recording A-shares at 21:00 (≈6h after close) and US the next morning (≈5h
 * after close) are both on time.
 */
export function computePromptness(
  recordedAt: Date,
  sessionClosedAt: Date,
  graceHours: number,
): Promptness {
  const hoursSinceClose = (recordedAt.getTime() - sessionClosedAt.getTime()) / 3_600_000
  return { backfilled: hoursSinceClose > graceHours, hoursSinceClose }
}
