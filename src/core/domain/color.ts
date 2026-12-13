import type { DayColor, DayState, EventKind } from './types'

export interface DayColorInput {
  /** Calendar date `YYYY-MM-DD`, already adjusted for the day boundary. */
  date: string
  /** First day of tracking; earlier dates are `preTracking`. */
  inceptionDate: string
  isTradingDay: boolean
  /** Did the user submit the questionnaire? */
  answered: boolean
  /** Direct red/yellow selection (§3.4 escape hatch). Never green. */
  directColor?: DayColor | null
  events: { kind: EventKind }[]
}

/**
 * Derive the state of a day. Worst-wins over events.
 *
 * Order of precedence:
 *  1. before inception            → preTracking
 *  2. no tracked market open      → nonTrading
 *  3. no answers, no direct color,
 *     no events                    → missing
 *  4. any red (direct or event)   → red
 *  5. any yellow (direct or event)→ yellow
 *  6. otherwise                   → green (answered, nothing negative)
 */
export function deriveDayState(input: DayColorInput): DayState {
  if (input.date < input.inceptionDate) return 'preTracking'
  if (!input.isTradingDay) return 'nonTrading'

  const direct = input.directColor ?? null
  if (!input.answered && !direct && input.events.length === 0) return 'missing'

  if (direct === 'red' || input.events.some((e) => e.kind === 'red')) return 'red'
  if (direct === 'yellow' || input.events.some((e) => e.kind === 'yellow')) return 'yellow'
  return 'green'
}

/** The color part of a state, or null when the day has no color. */
export function stateToColor(state: DayState): DayColor | null {
  return state === 'green' || state === 'yellow' || state === 'red' ? state : null
}

/**
 * `unexplained` means the day was colored yellow/red but carries no events —
 * the user admitted something went wrong but would not say what. It is a
 * diagnostic signal, not a failure.
 */
export function isUnexplained(color: DayColor | null, eventCount: number): boolean {
  return (color === 'yellow' || color === 'red') && eventCount === 0
}

export interface OverrideInput {
  autoColor: DayColor | null
  finalColor: DayColor | null
  reason: string
}

export interface OverrideResult {
  ok: boolean
  overridden: boolean
  error?: 'reason-required' | 'not-a-color'
}

/**
 * A manual color change is allowed only with a non-empty reason.
 * Setting the same color is not an override.
 */
export function applyOverride(input: OverrideInput): OverrideResult {
  const { autoColor, finalColor, reason } = input
  if (finalColor !== null && !isColor(finalColor)) {
    return { ok: false, overridden: false, error: 'not-a-color' }
  }
  const changed = finalColor !== autoColor
  if (!changed) return { ok: true, overridden: false }
  if (reason.trim().length === 0) {
    return { ok: false, overridden: true, error: 'reason-required' }
  }
  return { ok: true, overridden: true }
}

export function isColor(value: string): value is DayColor {
  return value === 'green' || value === 'yellow' || value === 'red'
}
