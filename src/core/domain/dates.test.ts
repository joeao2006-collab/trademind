import { describe, expect, it } from 'vitest'
import {
  APP_ZONE,
  appDateTimeString,
  appMonth,
  appYear,
  clampDate,
  localDateString,
  netWorthDateWindow,
  shiftDate,
  shiftYear,
  zonedDateString,
} from './dates'

// All instants below are built with `new Date('…Z')` so they are absolute and
// mean the same thing in every host time zone. Assertions are in UTC+8.

describe('localDateString (app calendar = UTC+8)', () => {
  it('is pinned to UTC+8 regardless of the device zone', () => {
    // 16:30 UTC = 00:30 on the 14th in UTC+8.
    expect(localDateString(new Date('2026-12-13T16:30:00Z'))).toBe('2026-12-14')
    // 15:59 UTC = 23:59 on the 13th in UTC+8.
    expect(localDateString(new Date('2026-12-13T15:59:00Z'))).toBe('2026-12-13')
    // 16:00 UTC = 00:00 on the 14th in UTC+8.
    expect(localDateString(new Date('2026-12-13T16:00:00Z'))).toBe('2026-12-14')
  })

  it('zero-pads', () => {
    expect(localDateString(new Date('2026-01-05T04:00:00Z'))).toBe('2026-01-05')
  })

  it('APP_ZONE is Asia/Shanghai', () => {
    expect(APP_ZONE).toBe('Asia/Shanghai')
    expect(zonedDateString(new Date('2026-12-13T16:30:00Z'), APP_ZONE)).toBe('2026-12-14')
  })

  it('caches per zone, so two zones never share a formatter', () => {
    // 16:30 UTC is the 14th in Shanghai but still the 13th in New York.
    const d = new Date('2026-12-13T16:30:00Z')
    expect(zonedDateString(d, 'Asia/Shanghai')).toBe('2026-12-14')
    expect(zonedDateString(d, 'America/New_York')).toBe('2026-12-13')
    expect(zonedDateString(d, 'Asia/Shanghai')).toBe('2026-12-14')
  })
})

describe('appYear / appMonth', () => {
  it('uses the UTC+8 year and month at the boundary', () => {
    // 16:30 UTC on Dec 31 = 00:30 Jan 1 in UTC+8.
    const d = new Date('2026-12-31T16:30:00Z')
    expect(appYear(d)).toBe(2027)
    expect(appMonth(d)).toBe(1)
  })
})

describe('appDateTimeString', () => {
  it('formats in UTC+8 as YYYY-MM-DD HH:mm', () => {
    expect(appDateTimeString(new Date('2026-12-13T16:30:00Z'))).toBe('2026-12-14 00:30')
  })
})

describe('shiftDate', () => {
  it('crosses month and year boundaries', () => {
    expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31')
    expect(shiftDate('2026-02-28', 1)).toBe('2026-03-01')
  })
})

describe('shiftYear', () => {
  it('shifts by whole years', () => {
    expect(shiftYear('2026-12-14', -1)).toBe('2025-12-14')
  })

  it('clamps a leap day', () => {
    expect(shiftYear('2028-02-29', -1)).toBe('2027-02-28')
  })
})

describe('netWorthDateWindow', () => {
  it('runs from one year ago through UTC+8 today', () => {
    const w = netWorthDateWindow(new Date('2026-12-14T04:00:00Z')) // 12:00 UTC+8
    expect(w).toEqual({ min: '2025-12-14', max: '2026-12-14' })
  })

  it('max follows the app clock, so a picker is never locked out', () => {
    // 16:30 UTC on the 13th is already the 14th in UTC+8.
    const w = netWorthDateWindow(new Date('2026-12-13T16:30:00Z'))
    expect(w.max).toBe('2026-12-14')
  })
})

describe('clampDate', () => {
  const w = { min: '2025-12-14', max: '2026-12-14' }

  it('leaves in-range dates alone', () => {
    expect(clampDate('2026-06-01', w)).toBe('2026-06-01')
  })

  it('clamps out-of-range dates', () => {
    expect(clampDate('2020-01-01', w)).toBe('2025-12-14')
    expect(clampDate('2030-01-01', w)).toBe('2026-12-14')
  })
})
