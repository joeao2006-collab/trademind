import { describe, expect, it } from 'vitest'
import {
  clampDate,
  localDateString,
  netWorthDateWindow,
  shiftDate,
  shiftYear,
} from './dates'

describe('localDateString', () => {
  it('uses the local calendar date, not UTC', () => {
    // 00:30 local on the 14th must be the 14th, even if UTC is still the 13th.
    const d = new Date(2026, 11, 14, 0, 30)
    expect(localDateString(d)).toBe('2026-12-14')
  })

  it('zero-pads', () => {
    expect(localDateString(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05')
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
  it('runs from one year ago through local today', () => {
    const w = netWorthDateWindow(new Date(2026, 11, 14, 23, 0))
    expect(w).toEqual({ min: '2025-12-14', max: '2026-12-14' })
  })

  it('max follows the device clock, so a picker is never locked out', () => {
    // A device one day ahead must still be able to pick its own "today".
    const w = netWorthDateWindow(new Date(2026, 11, 15, 1, 0))
    expect(w.max).toBe('2026-12-15')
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
