import { describe, expect, it } from 'vitest'
import { coverage, deriveStreaks, type DayForStreak } from './streaks'

const day = (
  date: string,
  state: DayForStreak['state'],
  extra: Partial<DayForStreak> = {},
): DayForStreak => ({ date, state, backfilled: false, ...extra })

describe('deriveStreaks — recorded (primary)', () => {
  it('counts consecutive recorded days', () => {
    const days = [day('d1', 'green'), day('d2', 'green'), day('d3', 'yellow')]
    expect(deriveStreaks(days).recorded).toBe(3)
  })

  it('red does NOT break the recorded streak', () => {
    const days = [day('d1', 'green'), day('d2', 'red'), day('d3', 'green')]
    expect(deriveStreaks(days).recorded).toBe(3)
  })

  it('missing breaks the recorded streak', () => {
    const days = [day('d1', 'green'), day('d2', 'missing'), day('d3', 'green')]
    expect(deriveStreaks(days).recorded).toBe(1)
  })

  it('paused days neither extend nor break', () => {
    const days = [
      day('d1', 'green'),
      day('d2', 'missing', { paused: true }),
      day('d3', 'green'),
    ]
    expect(deriveStreaks(days).recorded).toBe(2)
  })

  it('ignores non-trading and pre-tracking days', () => {
    const days = [
      day('d1', 'green'),
      day('d2', 'nonTrading'),
      day('d3', 'green'),
      day('d4', 'preTracking'),
    ]
    expect(deriveStreaks(days).recorded).toBe(2)
  })
})

describe('deriveStreaks — allGreen (secondary)', () => {
  it('breaks on red', () => {
    const days = [day('d1', 'green'), day('d2', 'red'), day('d3', 'green')]
    expect(deriveStreaks(days).allGreen).toBe(1)
  })

  it('breaks on yellow', () => {
    const days = [day('d1', 'green'), day('d2', 'yellow')]
    expect(deriveStreaks(days).allGreen).toBe(0)
  })

  it('excludes backfilled green by default', () => {
    const days = [day('d1', 'green'), day('d2', 'green', { backfilled: true })]
    expect(deriveStreaks(days).allGreen).toBe(0)
  })

  it('includes backfilled green when opted in', () => {
    const days = [day('d1', 'green'), day('d2', 'green', { backfilled: true })]
    expect(deriveStreaks(days, { countBackfilledGreen: true }).allGreen).toBe(2)
  })
})

describe('deriveStreaks — coverage', () => {
  it('reports elapsed and recorded totals', () => {
    const days = [
      day('d1', 'green'),
      day('d2', 'missing'),
      day('d3', 'red'),
      day('d4', 'nonTrading'),
    ]
    const s = deriveStreaks(days)
    expect(s.elapsed).toBe(3)
    expect(s.recordedTotal).toBe(2)
  })

  it('coverage is a ratio that a pause cannot inflate', () => {
    const days = [day('d1', 'green'), day('d2', 'missing', { paused: true })]
    const s = deriveStreaks(days)
    // Paused day is excluded from elapsed, so coverage reflects real recording.
    expect(coverage(s)).toBeCloseTo(1, 10)
  })

  it('coverage is 0 with nothing elapsed', () => {
    expect(coverage(deriveStreaks([]))).toBe(0)
  })
})
