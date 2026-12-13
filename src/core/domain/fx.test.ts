import { describe, expect, it } from 'vitest'
import { mergeAccounts, sumFlowsByDate } from './fx'

describe('mergeAccounts', () => {
  it('converts the US series and adds the CN series', () => {
    const merged = mergeAccounts(
      [{ date: 'd1', value: 1000 }],
      [{ date: 'd1', value: 100 }],
      [{ date: 'd1', rate: 7 }],
    )
    expect(merged).toEqual([{ date: 'd1', value: 1700 }])
  })

  it('carries the last known rate forward', () => {
    const merged = mergeAccounts(
      [
        { date: 'd1', value: 1000 },
        { date: 'd3', value: 1000 },
      ],
      [
        { date: 'd1', value: 100 },
        { date: 'd3', value: 100 },
      ],
      [{ date: 'd1', rate: 7 }],
    )
    expect(merged[1].value).toBe(1700)
  })

  it('applies a newer rate once it arrives', () => {
    const merged = mergeAccounts(
      [
        { date: 'd1', value: 1000 },
        { date: 'd3', value: 1000 },
      ],
      [
        { date: 'd1', value: 100 },
        { date: 'd3', value: 100 },
      ],
      [
        { date: 'd1', rate: 7 },
        { date: 'd2', rate: 8 },
      ],
    )
    expect(merged[0].value).toBe(1700)
    expect(merged[1].value).toBe(1800)
  })

  it('carries forward a missing account value', () => {
    const merged = mergeAccounts(
      [
        { date: 'd1', value: 1000 },
        { date: 'd2', value: 1100 },
      ],
      [{ date: 'd1', value: 100 }],
      [{ date: 'd1', rate: 7 }],
    )
    expect(merged[1]).toEqual({ date: 'd2', value: 1800 })
  })

  it('uses rate 1 when no FX is provided', () => {
    const merged = mergeAccounts([], [{ date: 'd1', value: 100 }], [])
    expect(merged).toEqual([{ date: 'd1', value: 100 }])
  })

  it('does not mutate inputs', () => {
    const cn = [{ date: 'd1', value: 1000 }]
    const us = [{ date: 'd1', value: 100 }]
    const fx = [{ date: 'd1', rate: 7 }]
    mergeAccounts(cn, us, fx)
    expect(cn).toEqual([{ date: 'd1', value: 1000 }])
    expect(us).toEqual([{ date: 'd1', value: 100 }])
    expect(fx).toEqual([{ date: 'd1', rate: 7 }])
  })
})

describe('sumFlowsByDate', () => {
  it('aggregates flows on the same date', () => {
    expect(
      sumFlowsByDate([
        { date: 'd1', amount: 100 },
        { date: 'd1', amount: -30 },
        { date: 'd2', amount: 50 },
      ]),
    ).toEqual([
      { date: 'd1', amount: 70 },
      { date: 'd2', amount: 50 },
    ])
  })
})
