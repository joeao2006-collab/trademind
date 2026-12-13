import { describe, expect, it } from 'vitest'
import {
  computePromptness,
  isSessionClosed,
  minutesOfDay,
  resolveTargetSession,
  zonedParts,
  zonedWallTimeToInstant,
  type MarketId,
} from './markets'

/** Only Mon–Fri trade. */
const weekdaysOnly = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay()
  return d !== 0 && d !== 6
}

/** A Beijing wall-clock instant, as a UTC Date. */
const bj = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(Date.UTC(y, m - 1, d, h - 8, min))

describe('zonedParts', () => {
  it('reads Beijing wall time', () => {
    const p = zonedParts(bj(2026, 3, 10, 21, 0), 'Asia/Shanghai')
    expect(p).toMatchObject({ year: 2026, month: 3, day: 10, hour: 21, minute: 0 })
  })

  it('reads New York wall time in summer (EDT)', () => {
    // 2026-07-01 21:00 Beijing = 09:00 New York (EDT, UTC-4)
    const p = zonedParts(bj(2026, 7, 1, 21, 0), 'America/New_York')
    expect(p).toMatchObject({ year: 2026, month: 7, day: 1, hour: 9, minute: 0 })
  })

  it('reads New York wall time in winter (EST)', () => {
    // 2026-01-15 21:00 Beijing = 08:00 New York (EST, UTC-5)
    const p = zonedParts(bj(2026, 1, 15, 21, 0), 'America/New_York')
    expect(p).toMatchObject({ year: 2026, month: 1, day: 15, hour: 8, minute: 0 })
  })

  it('reports the weekday', () => {
    // 2026-03-10 is a Tuesday.
    expect(zonedParts(bj(2026, 3, 10, 12, 0), 'Asia/Shanghai').weekday).toBe(2)
  })
})

describe('minutesOfDay', () => {
  it('is minutes since local midnight', () => {
    expect(minutesOfDay({ year: 2026, month: 1, day: 1, hour: 9, minute: 30, weekday: 1 })).toBe(570)
  })
})

describe('zonedWallTimeToInstant', () => {
  it('round-trips a summer Beijing time', () => {
    const instant = zonedWallTimeToInstant('Asia/Shanghai', 2026, 7, 1, 15 * 60)
    const p = zonedParts(instant, 'Asia/Shanghai')
    expect(p).toMatchObject({ day: 1, hour: 15, minute: 0 })
  })

  it('round-trips a winter New York time', () => {
    const instant = zonedWallTimeToInstant('America/New_York', 2026, 1, 15, 16 * 60)
    const p = zonedParts(instant, 'America/New_York')
    expect(p).toMatchObject({ day: 15, hour: 16, minute: 0 })
  })

  it('round-trips a summer New York time', () => {
    const instant = zonedWallTimeToInstant('America/New_York', 2026, 7, 1, 16 * 60)
    const p = zonedParts(instant, 'America/New_York')
    expect(p).toMatchObject({ day: 1, hour: 16, minute: 0 })
  })

  it('handles the day after a DST spring-forward', () => {
    // US DST begins 2026-03-08. The day after, 16:00 EDT must still be 16:00.
    const instant = zonedWallTimeToInstant('America/New_York', 2026, 3, 9, 16 * 60)
    expect(zonedParts(instant, 'America/New_York')).toMatchObject({ day: 9, hour: 16 })
  })

  it('handles the day after a DST fall-back', () => {
    // US DST ends 2026-11-01.
    const instant = zonedWallTimeToInstant('America/New_York', 2026, 11, 2, 16 * 60)
    expect(zonedParts(instant, 'America/New_York')).toMatchObject({ day: 2, hour: 16 })
  })
})

describe('resolveTargetSession — CN', () => {
  const resolve = (d: Date, market: MarketId = 'CN') =>
    resolveTargetSession(market, d, weekdaysOnly)

  it('points at today after the close', () => {
    const r = resolve(bj(2026, 3, 10, 21, 0))
    expect(r.date).toBe('2026-03-10')
    expect(r.live).toBe(false)
  })

  it('points at yesterday before the close', () => {
    const r = resolve(bj(2026, 3, 10, 10, 0))
    expect(r.date).toBe('2026-03-09')
  })

  it('marks a session live during trading hours', () => {
    const r = resolve(bj(2026, 3, 10, 11, 0))
    expect(r.live).toBe(true)
    expect(r.date).toBe('2026-03-09')
  })

  it('skips the weekend', () => {
    // Monday 2026-03-09 10:00 → previous trading day is Friday 03-06.
    const r = resolve(bj(2026, 3, 9, 10, 0))
    expect(r.date).toBe('2026-03-06')
  })

  it('lands on today once closed, even on a Monday', () => {
    const r = resolve(bj(2026, 3, 9, 20, 0))
    expect(r.date).toBe('2026-03-09')
  })

  it('skips holidays via the injected predicate', () => {
    const isTrading = (date: string) => weekdaysOnly(date) && date !== '2026-03-10'
    const r = resolveTargetSession('CN', bj(2026, 3, 10, 21, 0), isTrading)
    expect(r.date).toBe('2026-03-09')
  })
})

describe('resolveTargetSession — US', () => {
  const resolve = (d: Date) => resolveTargetSession('US', d, weekdaysOnly)

  it('points at yesterday at 21:00 Beijing (session has not opened)', () => {
    // Tue 2026-03-10 21:00 Beijing; US Tue session opens 21:30.
    const r = resolve(bj(2026, 3, 10, 21, 0))
    expect(r.date).toBe('2026-03-09')
    expect(r.live).toBe(false)
  })

  it('is live during the US session', () => {
    // 23:00 Beijing on Tue = 11:00 New York Tue.
    const r = resolve(bj(2026, 3, 10, 23, 0))
    expect(r.live).toBe(true)
    expect(r.date).toBe('2026-03-09')
  })

  it('points at the session that just closed, next morning', () => {
    // Wed 2026-03-11 05:00 Beijing; US Tue closed at 04:00 Beijing.
    const r = resolve(bj(2026, 3, 11, 5, 0))
    expect(r.date).toBe('2026-03-10')
  })

  it('skips a US weekend correctly', () => {
    // Monday 2026-03-09 21:00 Beijing → most recent close is Friday 03-06.
    const r = resolve(bj(2026, 3, 9, 21, 0))
    expect(r.date).toBe('2026-03-06')
  })

  it('resolves the same date in winter when EST shifts the clock', () => {
    // Fri 2026-01-16 21:00 Beijing; US Fri session opens 22:30 (EST).
    const r = resolve(bj(2026, 1, 16, 21, 0))
    expect(r.date).toBe('2026-01-15')
  })
})

describe('computePromptness', () => {
  it('is on time within the grace window', () => {
    const closed = bj(2026, 3, 10, 15, 0)
    const recorded = bj(2026, 3, 10, 21, 0)
    const p = computePromptness(recorded, closed, 24)
    expect(p.backfilled).toBe(false)
    expect(p.hoursSinceClose).toBeCloseTo(6, 5)
  })

  it('is backfilled beyond the grace window', () => {
    const closed = bj(2026, 3, 10, 15, 0)
    const recorded = bj(2026, 3, 11, 20, 0)
    expect(computePromptness(recorded, closed, 24).backfilled).toBe(true)
  })

  it('treats a next-morning US recording as on time', () => {
    // US Tue closed 04:00 Beijing Wed; recorded 09:00 Wed = 5h.
    const closed = zonedWallTimeToInstant('America/New_York', 2026, 3, 10, 16 * 60)
    const recorded = bj(2026, 3, 11, 9, 0)
    expect(computePromptness(recorded, closed, 24).backfilled).toBe(false)
  })
})

describe('isSessionClosed', () => {
  it('US at 01:00 Beijing is still live (12:00 New York)', () => {
    expect(isSessionClosed('US', '2026-03-10', bj(2026, 3, 11, 1, 0))).toBe(false)
  })

  it('US at 05:00 Beijing has closed', () => {
    expect(isSessionClosed('US', '2026-03-10', bj(2026, 3, 11, 5, 0))).toBe(true)
  })

  it('US at 21:00 Beijing on 3/10: the 3/10 session has not opened', () => {
    expect(isSessionClosed('US', '2026-03-10', bj(2026, 3, 10, 21, 0))).toBe(false)
    expect(isSessionClosed('US', '2026-03-09', bj(2026, 3, 10, 21, 0))).toBe(true)
  })

  it('CN is closed after 15:00 Beijing and live before', () => {
    expect(isSessionClosed('CN', '2026-03-10', bj(2026, 3, 10, 21, 0))).toBe(true)
    expect(isSessionClosed('CN', '2026-03-10', bj(2026, 3, 10, 10, 0))).toBe(false)
  })

  it('a future date is never closed', () => {
    expect(isSessionClosed('CN', '2026-12-31', bj(2026, 3, 10, 21, 0))).toBe(false)
  })
})
