import { describe, expect, it } from 'vitest'
import {
  applyOverride,
  deriveDayState,
  isUnexplained,
  stateToColor,
  type DayColorInput,
} from './color'

const base: DayColorInput = {
  date: '2026-03-10',
  inceptionDate: '2026-03-01',
  isTradingDay: true,
  answered: false,
  directColor: null,
  events: [],
}

describe('deriveDayState', () => {
  it('returns preTracking before inception, even on trading days', () => {
    expect(deriveDayState({ ...base, date: '2026-02-28' })).toBe('preTracking')
  })

  it('returns nonTrading when no market is open', () => {
    expect(deriveDayState({ ...base, isTradingDay: false })).toBe('nonTrading')
  })

  it('returns missing when unanswered with no events', () => {
    expect(deriveDayState(base)).toBe('missing')
  })

  it('returns green when answered with no negative outcome', () => {
    expect(deriveDayState({ ...base, answered: true })).toBe('green')
  })

  it('worst-wins: red beats yellow', () => {
    expect(
      deriveDayState({
        ...base,
        answered: true,
        events: [{ kind: 'yellow' }, { kind: 'red' }],
      }),
    ).toBe('red')
  })

  it('returns yellow for a yellow-only day', () => {
    expect(deriveDayState({ ...base, answered: true, events: [{ kind: 'yellow' }] })).toBe(
      'yellow',
    )
  })

  it('direct red with zero events is red', () => {
    expect(deriveDayState({ ...base, directColor: 'red' })).toBe('red')
  })

  it('direct yellow with zero events is yellow', () => {
    expect(deriveDayState({ ...base, directColor: 'yellow' })).toBe('yellow')
  })

  it('a direct color counts even when the questionnaire was not answered', () => {
    expect(deriveDayState({ ...base, answered: false, directColor: 'red' })).toBe('red')
  })
})

describe('stateToColor', () => {
  it('maps color states to colors', () => {
    expect(stateToColor('green')).toBe('green')
    expect(stateToColor('yellow')).toBe('yellow')
    expect(stateToColor('red')).toBe('red')
  })

  it('maps neutral states to null', () => {
    expect(stateToColor('missing')).toBeNull()
    expect(stateToColor('nonTrading')).toBeNull()
    expect(stateToColor('preTracking')).toBeNull()
  })
})

describe('isUnexplained', () => {
  it('is true for colored days with no events', () => {
    expect(isUnexplained('red', 0)).toBe(true)
    expect(isUnexplained('yellow', 0)).toBe(true)
  })

  it('is false when events exist or the day is green', () => {
    expect(isUnexplained('red', 1)).toBe(false)
    expect(isUnexplained('green', 0)).toBe(false)
    expect(isUnexplained(null, 0)).toBe(false)
  })
})

describe('applyOverride', () => {
  it('allows the same color without a reason', () => {
    expect(applyOverride({ autoColor: 'green', finalColor: 'green', reason: '' })).toEqual({
      ok: true,
      overridden: false,
    })
  })

  it('rejects a change without a reason', () => {
    const result = applyOverride({ autoColor: 'green', finalColor: 'red', reason: '   ' })
    expect(result.ok).toBe(false)
    expect(result.overridden).toBe(true)
    expect(result.error).toBe('reason-required')
  })

  it('accepts a change with a reason', () => {
    expect(applyOverride({ autoColor: 'green', finalColor: 'red', reason: 'broke stop-loss' })).toEqual(
      { ok: true, overridden: true },
    )
  })

  it('rejects a non-color value', () => {
    const result = applyOverride({
      autoColor: 'green',
      // @ts-expect-error deliberately invalid
      finalColor: 'blue',
      reason: 'x',
    })
    expect(result.ok).toBe(false)
    expect(result.error).toBe('not-a-color')
  })
})
