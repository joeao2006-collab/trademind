import { describe, expect, it } from 'vitest'
import { analyticsRange, buildMarketAnalytics, tradingDays } from './buildAnalytics'
import type { BenchmarkValueRow, MarketDayRow, NetWorthRow } from '../../core/db/schema'

const nw = (date: string, value: number, accountId = 'cn'): NetWorthRow => ({
  accountId,
  date,
  value,
  source: 'manual',
  backfilled: false,
  updatedAt: '',
})

const bv = (date: string, close: number, benchmarkId = 'csi300'): BenchmarkValueRow => ({
  benchmarkId,
  date,
  close,
  changePct: null,
})

const md = (date: string, color: 'green' | 'yellow' | 'red', market: 'CN' | 'US' = 'CN'): MarketDayRow => ({
  market,
  date,
  answered: true,
  state: 'flat',
  autoColor: color,
  finalColor: color,
  overridden: false,
  overrideReason: null,
  directColor: null,
  unexplained: false,
  firstSubmittedAt: '',
  revisionCount: 0,
  backfilled: false,
  frozenAt: null,
  note: null,
  reflection: null,
  submitDurationMs: null,
  updatedAt: '',
})

describe('tradingDays', () => {
  it('excludes weekends and market holidays', () => {
    const days = tradingDays('CN', '2026-03-06', '2026-03-10')
    expect(days).toEqual(['2026-03-06', '2026-03-09', '2026-03-10'])
  })

  it('excludes CN holidays', () => {
    const days = tradingDays('CN', '2026-10-01', '2026-10-02')
    expect(days).toEqual([])
  })
})

describe('analyticsRange', () => {
  it('ends on the device local date, not the UTC date', () => {
    // The instant is built from local components, so its local date is always
    // the 14th. It must be read back the same way: in any zone east of UTC,
    // slicing the UTC date at 00:30 local would return the 13th.
    const now = new Date(2026, 11, 14, 0, 30)
    expect(analyticsRange([], [], now).to).toBe('2026-12-14')
  })

  it('starts at the earliest record', () => {
    const now = new Date(2026, 11, 14, 12, 0)
    expect(analyticsRange([nw('2026-03-06', 100)], [], now).from).toBe('2026-03-06')
  })

  it('falls back to today when there are no records', () => {
    const now = new Date(2026, 11, 14, 12, 0)
    expect(analyticsRange([], [], now)).toEqual({ from: '2026-12-14', to: '2026-12-14' })
  })
})

describe('buildMarketAnalytics', () => {
  const days = ['2026-03-06', '2026-03-09', '2026-03-10']

  it('projects account, benchmark and colors onto the calendar', () => {
    const a = buildMarketAnalytics({
      market: 'CN',
      accountId: 'cn',
      days,
      netWorth: [nw('2026-03-06', 100), nw('2026-03-10', 110)],
      benchmark: [bv('2026-03-06', 200), bv('2026-03-10', 210)],
      marketDays: [md('2026-03-09', 'red')],
    })
    expect(a.account).toEqual([100, null, 110])
    expect(a.benchmark).toEqual([200, null, 210])
    expect(a.colors).toEqual([null, 'red', null])
    expect(a.hasBenchmark).toBe(true)
    expect(a.hasColors).toBe(true)
  })

  it('flags a missing benchmark', () => {
    const a = buildMarketAnalytics({
      market: 'CN',
      accountId: 'cn',
      days,
      netWorth: [nw('2026-03-06', 100)],
      benchmark: [],
      marketDays: [],
    })
    expect(a.hasBenchmark).toBe(false)
    expect(a.hasColors).toBe(false)
  })

  it('ignores other markets’ records', () => {
    const a = buildMarketAnalytics({
      market: 'CN',
      accountId: 'cn',
      days,
      netWorth: [nw('2026-03-06', 100)],
      benchmark: [],
      marketDays: [md('2026-03-09', 'red', 'US')],
    })
    expect(a.colors).toEqual([null, null, null])
  })
})
