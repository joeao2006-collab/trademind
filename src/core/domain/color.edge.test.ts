import { describe, expect, it } from 'vitest'
import { deriveDayState, applyOverride, isUnexplained } from './color'
import type { DayColorInput } from './color'

const base: DayColorInput = {
  date: '2026-03-10',
  inceptionDate: '2026-03-01',
  isTradingDay: true,
  answered: false,
  directColor: null,
  events: [],
}

describe('deriveDayState — boundaries', () => {
  it('date equal to inception is tracked, not preTracking', () => {
    expect(deriveDayState({ ...base, date: '2026-03-01', answered: true })).toBe('green')
  })

  it('one day before inception is preTracking even on a trading day', () => {
    expect(deriveDayState({ ...base, date: '2026-02-28', answered: true })).toBe('preTracking')
  })

  it('preTracking wins over nonTrading', () => {
    expect(
      deriveDayState({ ...base, date: '2026-02-28', isTradingDay: false }),
    ).toBe('preTracking')
  })

  it('nonTrading wins over a direct color', () => {
    expect(
      deriveDayState({ ...base, isTradingDay: false, directColor: 'red' }),
    ).toBe('nonTrading')
  })

  it('many events still collapse to worst-wins', () => {
    expect(
      deriveDayState({
        ...base,
        answered: true,
        events: [
          { kind: 'yellow' },
          { kind: 'yellow' },
          { kind: 'red' },
          { kind: 'yellow' },
        ],
      }),
    ).toBe('red')
  })

  it('direct yellow plus a yellow event is yellow', () => {
    expect(
      deriveDayState({ ...base, directColor: 'yellow', events: [{ kind: 'yellow' }] }),
    ).toBe('yellow')
  })

  it('answered with an empty event list is green', () => {
    expect(deriveDayState({ ...base, answered: true, events: [] })).toBe('green')
  })
})

describe('applyOverride — boundaries', () => {
  it('rejects a change with only whitespace', () => {
    expect(applyOverride({ autoColor: 'green', finalColor: 'red', reason: ' \n\t ' }).ok).toBe(false)
  })

  it('accepts a single-character reason', () => {
    expect(applyOverride({ autoColor: 'green', finalColor: 'red', reason: 'x' }).ok).toBe(true)
  })

  it('treats null auto and null final as no change', () => {
    expect(applyOverride({ autoColor: null, finalColor: null, reason: '' })).toEqual({
      ok: true,
      overridden: false,
    })
  })

  it('allows setting a color where there was none, with a reason', () => {
    expect(applyOverride({ autoColor: null, finalColor: 'red', reason: 'late' }).overridden).toBe(true)
  })

  it('requires a reason when setting a color where there was none', () => {
    expect(applyOverride({ autoColor: null, finalColor: 'red', reason: '' }).ok).toBe(false)
  })
})

describe('isUnexplained — boundaries', () => {
  it('is false for a null color', () => {
    expect(isUnexplained(null, 0)).toBe(false)
  })

  it('is false for green with no events', () => {
    expect(isUnexplained('green', 0)).toBe(false)
  })

  it('is true for red with no events', () => {
    expect(isUnexplained('red', 0)).toBe(true)
  })
})
