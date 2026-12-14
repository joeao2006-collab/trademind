import { describe, expect, it } from 'vitest'
import {
  addDays,
  datesOfYear,
  dayOfMonth,
  daysBetween,
  daysInMonth,
  firstWeekdayOfMonth,
  isTradingDay,
  marketsOpenOn,
  monthDates,
  toDateString,
  type CalendarConfig,
} from './calendar'

describe('toDateString', () => {
  it('reads the UTC calendar date, so it is host-zone independent', () => {
    expect(toDateString(new Date('2026-01-05T12:00:00Z'))).toBe('2026-01-05')
  })

  it('zero-pads month and day', () => {
    expect(toDateString(new Date('2026-01-05T00:00:00Z'))).toBe('2026-01-05')
  })
})

describe('marketsOpenOn', () => {
  const config: CalendarConfig = {
    holidays: {
      CN: new Set(['2026-10-01']),
      US: new Set(['2026-07-03']),
    },
  }

  it('closes on weekends', () => {
    expect(marketsOpenOn('2026-03-07', config)).toEqual([]) // Saturday
    expect(marketsOpenOn('2026-03-08', config)).toEqual([]) // Sunday
  })

  it('opens both markets on a normal weekday', () => {
    expect(marketsOpenOn('2026-03-10', config)).toEqual(['CN', 'US'])
  })

  it('respects CN holidays', () => {
    expect(marketsOpenOn('2026-10-01', config)).toEqual(['US'])
  })

  it('respects US holidays', () => {
    expect(marketsOpenOn('2026-07-03', config)).toEqual(['CN'])
  })
})

describe('isTradingDay', () => {
  const config: CalendarConfig = { holidays: { CN: new Set(), US: new Set() } }

  it('is true if either market is open', () => {
    expect(isTradingDay('2026-03-10', config)).toBe(true)
    expect(isTradingDay('2026-03-07', config)).toBe(false)
  })
})

describe('datesOfYear', () => {
  it('returns 365 dates for a common year', () => {
    expect(datesOfYear(2026)).toHaveLength(365)
  })

  it('returns 366 dates for a leap year', () => {
    expect(datesOfYear(2028)).toHaveLength(366)
  })

  it('starts on Jan 1 and ends on Dec 31', () => {
    const dates = datesOfYear(2026)
    expect(dates[0]).toBe('2026-01-01')
    expect(dates[dates.length - 1]).toBe('2026-12-31')
  })
})

describe('addDays / daysBetween', () => {
  it('adds across month boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('counts days between dates', () => {
    expect(daysBetween('2026-01-01', '2026-01-10')).toBe(9)
    expect(daysBetween('2026-01-10', '2026-01-01')).toBe(-9)
  })
})

describe('month helpers', () => {
  it('counts days in a month, including leap February', () => {
    expect(daysInMonth(2026, 1)).toBe(31)
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2028, 2)).toBe(29)
    expect(daysInMonth(2026, 4)).toBe(30)
    expect(daysInMonth(2026, 12)).toBe(31)
  })

  it('lists all dates of a month', () => {
    const dates = monthDates(2026, 3)
    expect(dates).toHaveLength(31)
    expect(dates[0]).toBe('2026-03-01')
    expect(dates[30]).toBe('2026-03-31')
  })

  it('handles a short month', () => {
    expect(monthDates(2026, 2)).toHaveLength(28)
    expect(monthDates(2028, 2)).toHaveLength(29)
  })

  it('finds the first weekday of a month (0 = Sunday)', () => {
    // 2026-03-01 is a Sunday.
    expect(firstWeekdayOfMonth(2026, 3)).toBe(0)
    // 2026-02-01 is a Sunday; 2026-01-01 is a Thursday.
    expect(firstWeekdayOfMonth(2026, 1)).toBe(4)
  })

  it('extracts the day of month', () => {
    expect(dayOfMonth('2026-03-01')).toBe(1)
    expect(dayOfMonth('2026-03-31')).toBe(31)
  })
})

