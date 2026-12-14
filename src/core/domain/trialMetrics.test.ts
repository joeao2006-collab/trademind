import { describe, expect, it } from 'vitest'
import { computeTrialMetrics, medianOf } from './trialMetrics'
import type { MarketDayRow } from '../../core/db/schema'

function row(over: Partial<MarketDayRow> & { date: string }): MarketDayRow {
  return {
    market: 'CN',
    answered: true,
    state: 'flat',
    autoColor: 'green',
    finalColor: 'green',
    overridden: false,
    overrideReason: null,
    directColor: null,
    unexplained: false,
    firstSubmittedAt: '2026-12-01T00:00:00.000Z',
    revisionCount: 0,
    backfilled: false,
    frozenAt: null,
    note: null,
    reflection: null,
    submitDurationMs: null,
    updatedAt: '',
    ...over,
  }
}

describe('medianOf', () => {
  it('returns null for no values', () => {
    expect(medianOf([])).toBeNull()
  })

  it('averages the middle pair for even lengths', () => {
    expect(medianOf([1, 2, 3, 4])).toBe(2.5)
  })

  it('takes the middle for odd lengths, regardless of order', () => {
    expect(medianOf([30, 10, 20])).toBe(20)
  })
})

describe('computeTrialMetrics', () => {
  const tradingDates = ['d1', 'd2', 'd3', 'd4']

  it('counts completion against trading days', () => {
    const m = computeTrialMetrics({
      tradingDates,
      rows: [row({ date: 'd1' }), row({ date: 'd2' })],
    })
    expect(m.tradingDays).toBe(4)
    expect(m.recorded).toBe(2)
    expect(m.completionRate).toBe(0.5)
    expect(m.missing).toBe(2)
    expect(m.missingRate).toBe(0.5)
  })

  it('ignores rows outside the range and unanswered rows', () => {
    const m = computeTrialMetrics({
      tradingDates: ['d1'],
      rows: [row({ date: 'd9' }), row({ date: 'd1', answered: false })],
    })
    expect(m.recorded).toBe(0)
    expect(m.completionRate).toBe(0)
    expect(m.missing).toBe(1)
  })

  it('takes the median of first-submission durations only', () => {
    const m = computeTrialMetrics({
      tradingDates,
      rows: [
        row({ date: 'd1', submitDurationMs: 10_000 }),
        row({ date: 'd2', submitDurationMs: 30_000 }),
        row({ date: 'd3', submitDurationMs: 20_000 }),
        row({ date: 'd4', submitDurationMs: null }),
      ],
    })
    expect(m.medianSubmitMs).toBe(20_000)
  })

  it('reports null median when no duration was recorded', () => {
    const m = computeTrialMetrics({ tradingDates, rows: [row({ date: 'd1' })] })
    expect(m.medianSubmitMs).toBeNull()
  })

  it('ignores negative or non-finite durations', () => {
    const m = computeTrialMetrics({
      tradingDates,
      rows: [
        row({ date: 'd1', submitDurationMs: -5 }),
        row({ date: 'd2', submitDurationMs: Number.POSITIVE_INFINITY }),
        row({ date: 'd3', submitDurationMs: 4_000 }),
      ],
    })
    expect(m.medianSubmitMs).toBe(4_000)
  })

  it('computes backfilled and unexplained shares over recorded days', () => {
    const m = computeTrialMetrics({
      tradingDates,
      rows: [
        row({ date: 'd1', backfilled: true }),
        row({ date: 'd2', unexplained: true, finalColor: 'red' }),
        row({ date: 'd3' }),
      ],
    })
    expect(m.recorded).toBe(3)
    expect(m.backfilled).toBe(1)
    expect(m.backfilledRate).toBeCloseTo(1 / 3, 10)
    expect(m.unexplained).toBe(1)
    expect(m.unexplainedRate).toBeCloseTo(1 / 3, 10)
  })

  it('returns null rates when there are no trading days', () => {
    const m = computeTrialMetrics({ tradingDates: [], rows: [] })
    expect(m.completionRate).toBeNull()
    expect(m.missingRate).toBeNull()
    expect(m.backfilledRate).toBeNull()
  })
})
