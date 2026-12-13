import { describe, expect, it } from 'vitest'
import {
  computePromptness,
  isSessionClosed,
  resolveTargetSession,
  zonedParts,
  zonedWallTimeToInstant,
  type MarketId,
} from './markets'
import { datesOfYear, daysBetween, monthDates, addDays, lockStatus } from '../domain/calendar'

/** Beijing wall-clock instant. */
const bj = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(Date.UTC(y, m - 1, d, h - 8, min))

const weekdaysOnly = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay()
  return d !== 0 && d !== 6
}

describe('leap year 2028', () => {
  it('datesOfYear returns 366 dates', () => {
    expect(datesOfYear(2028)).toHaveLength(366)
  })

  it('includes 2028-02-29', () => {
    expect(datesOfYear(2028)).toContain('2028-02-29')
  })

  it('February has 29 days', () => {
    expect(monthDates(2028, 2)).toHaveLength(29)
  })

  it('daysBetween crosses the leap day correctly', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
  })

  it('addDays from Feb 28 in a leap year lands on Feb 29', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('addDays from Feb 28 in a common year lands on Mar 1', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
  })
})

describe('year boundaries', () => {
  it('addDays crosses into the next year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('addDays crosses back into the previous year', () => {
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('resolveTargetSession works across New Year', () => {
    // Fri 2027-01-01 10:00 Beijing → previous trading day is 2026-12-31 (Thu).
    const r = resolveTargetSession('CN', bj(2027, 1, 1, 10, 0), weekdaysOnly)
    expect(r.date).toBe('2026-12-31')
  })
})

describe('DST — US spring forward (2026-03-08)', () => {
  it('session close is still 16:00 local the day after', () => {
    const instant = zonedWallTimeToInstant('America/New_York', 2026, 3, 9, 16 * 60)
    expect(zonedParts(instant, 'America/New_York')).toMatchObject({ day: 9, hour: 16 })
  })

  it('the session is closed just after 16:00 local', () => {
    const after = zonedWallTimeToInstant('America/New_York', 2026, 3, 9, 16 * 60 + 1)
    expect(isSessionClosed('US', '2026-03-09', after)).toBe(true)
  })

  it('the session is not closed just before 16:00 local', () => {
    const before = zonedWallTimeToInstant('America/New_York', 2026, 3, 9, 16 * 60 - 1)
    expect(isSessionClosed('US', '2026-03-09', before)).toBe(false)
  })
})

describe('DST — US fall back (2026-11-01)', () => {
  it('the 16:00 close still resolves correctly', () => {
    const at = zonedWallTimeToInstant('America/New_York', 2026, 11, 2, 16 * 60)
    expect(isSessionClosed('US', '2026-11-02', at)).toBe(true)
  })

  it('a morning recording is not closed yet', () => {
    const at = zonedWallTimeToInstant('America/New_York', 2026, 11, 2, 10 * 60)
    expect(isSessionClosed('US', '2026-11-02', at)).toBe(false)
  })
})

describe('session boundaries — exact minutes', () => {
  const close = (market: MarketId) =>
    market === 'CN' ? 15 * 60 : 16 * 60

  it('CN is open one minute before close and closed at close', () => {
    const oneBefore = zonedWallTimeToInstant('Asia/Shanghai', 2026, 3, 10, close('CN') - 1)
    const atClose = zonedWallTimeToInstant('Asia/Shanghai', 2026, 3, 10, close('CN'))
    expect(isSessionClosed('CN', '2026-03-10', oneBefore)).toBe(false)
    expect(isSessionClosed('CN', '2026-03-10', atClose)).toBe(true)
  })

  it('US is open one minute before close and closed at close', () => {
    const oneBefore = zonedWallTimeToInstant('America/New_York', 2026, 3, 10, close('US') - 1)
    const atClose = zonedWallTimeToInstant('America/New_York', 2026, 3, 10, close('US'))
    expect(isSessionClosed('US', '2026-03-10', oneBefore)).toBe(false)
    expect(isSessionClosed('US', '2026-03-10', atClose)).toBe(true)
  })

  it('a date far in the past is always closed', () => {
    expect(isSessionClosed('US', '2020-01-02', bj(2026, 3, 10, 12, 0))).toBe(true)
  })
})

describe('computePromptness — boundaries', () => {
  it('is exactly on time at the grace limit', () => {
    const closed = bj(2026, 3, 10, 15, 0)
    const recorded = new Date(closed.getTime() + 24 * 3_600_000)
    expect(computePromptness(recorded, closed, 24).backfilled).toBe(false)
  })

  it('is backfilled one millisecond past the limit', () => {
    const closed = bj(2026, 3, 10, 15, 0)
    const recorded = new Date(closed.getTime() + 24 * 3_600_000 + 1)
    expect(computePromptness(recorded, closed, 24).backfilled).toBe(true)
  })

  it('handles a recording before the close as not backfilled', () => {
    const closed = bj(2026, 3, 10, 15, 0)
    const recorded = bj(2026, 3, 10, 14, 0)
    const p = computePromptness(recorded, closed, 24)
    expect(p.backfilled).toBe(false)
    expect(p.hoursSinceClose).toBeLessThan(0)
  })
})

describe('resolveTargetSession — holiday and weekend chains', () => {
  it('skips a long holiday run', () => {
    const isTrading = (date: string) =>
      weekdaysOnly(date) && !['2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07'].includes(date)
    // 2026-10-08 (Thu) 10:00 → previous trading day is 2026-09-30 (Wed).
    const r = resolveTargetSession('CN', bj(2026, 10, 8, 10, 0), isTrading)
    expect(r.date).toBe('2026-09-30')
  })

  it('skips a weekend plus a Monday holiday', () => {
    const isTrading = (date: string) => weekdaysOnly(date) && date !== '2026-03-09'
    // Tue 2026-03-10 10:00 → previous trading day is Fri 2026-03-06.
    const r = resolveTargetSession('CN', bj(2026, 3, 10, 10, 0), isTrading)
    expect(r.date).toBe('2026-03-06')
  })
})

describe('lockStatus — boundaries', () => {
  it('is editable exactly at the boundary end', () => {
    const now = new Date(2026, 2, 11, 5, 0)
    expect(lockStatus('2026-03-10', now, 5).editable).toBe(true)
  })

  it('is locked exactly at the grace limit', () => {
    const now = new Date(2026, 2, 13, 5, 0)
    expect(lockStatus('2026-03-10', now, 5).locked).toBe(true)
  })

  it('is backfilled inside the grace window', () => {
    const now = new Date(2026, 2, 12, 5, 0)
    expect(lockStatus('2026-03-10', now, 5)).toMatchObject({ editable: true, backfilled: true })
  })
})
