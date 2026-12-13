import { describe, expect, it } from 'vitest'
import { buildDayCell, type DayCellInput } from './dayCell'

const base: DayCellInput = {
  date: '2026-03-10',
  isTradingDay: true,
  markets: ['CN', 'US'],
  inceptionDate: '2026-03-01',
  record: null,
  events: [],
  lock: { editable: true, backfilled: false, locked: false },
}

describe('buildDayCell', () => {
  it('is missing when there is no record', () => {
    expect(buildDayCell(base).state).toBe('missing')
  })

  it('is nonTrading when no market is open', () => {
    expect(buildDayCell({ ...base, isTradingDay: false, markets: [] }).state).toBe('nonTrading')
  })

  it('is preTracking before inception', () => {
    expect(buildDayCell({ ...base, date: '2026-02-01' }).state).toBe('preTracking')
  })

  it('derives green from a recorded answer with no events', () => {
    const cell = buildDayCell({ ...base, record: { answered: true } })
    expect(cell.state).toBe('green')
    expect(cell.color).toBe('green')
  })

  it('derives red from a red event', () => {
    const cell = buildDayCell({ ...base, record: { answered: true }, events: [{ kind: 'red' }] })
    expect(cell.state).toBe('red')
    expect(cell.hasEvents).toBe(true)
  })

  it('honours a manual override', () => {
    const cell = buildDayCell({
      ...base,
      record: { answered: true, finalColor: 'red' },
    })
    expect(cell.state).toBe('red')
  })

  it('does not let an override paint a non-trading day', () => {
    const cell = buildDayCell({
      ...base,
      isTradingDay: false,
      markets: [],
      record: { answered: true, finalColor: 'red' },
    })
    expect(cell.state).toBe('nonTrading')
    expect(cell.color).toBeNull()
  })

  it('carries lock and backfill flags through', () => {
    const cell = buildDayCell({
      ...base,
      record: { answered: true, backfilled: true },
      lock: { editable: false, backfilled: false, locked: true },
    })
    expect(cell.locked).toBe(true)
    expect(cell.backfilled).toBe(true)
    expect(cell.editable).toBe(false)
  })

  it('passes markets through', () => {
    expect(buildDayCell(base).markets).toEqual(['CN', 'US'])
  })
})
