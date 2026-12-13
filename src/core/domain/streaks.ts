import type { DayState } from './types'

export interface DayForStreak {
  date: string
  isTradingDay: boolean
  state: DayState
  backfilled: boolean
}

export interface StreakResult {
  /** Consecutive trading days that are not red or missing (yellow continues). */
  nonRed: number
  /** Consecutive trading days that are strictly green. */
  allGreen: number
}

export interface StreakOptions {
  /** Count backfilled green days toward the all-green streak. Default false. */
  countBackfilledGreen?: boolean
}

/**
 * Compute both streak counters, walking backward from the most recent trading
 * day. Neutral states (`nonTrading`, `preTracking`) are filtered out: they
 * neither extend nor break a streak.
 *
 * - `nonRed`  continues on green/yellow; breaks on red/missing.
 * - `allGreen` continues only on green; breaks on anything else.
 *
 * `backfilled` days continue the non-red streak, but are excluded from the
 * strict all-green streak unless `countBackfilledGreen` is set — a backfilled
 * record cannot be trusted as evidence of real-time discipline.
 */
export function deriveStreaks(days: DayForStreak[], opts: StreakOptions = {}): StreakResult {
  const countBackfilledGreen = opts.countBackfilledGreen ?? false
  const trading = [...days]
    .filter((d) => d.isTradingDay && d.state !== 'preTracking')
    .sort((a, b) => a.date.localeCompare(b.date))

  let nonRed = 0
  let allGreen = 0
  let nonRedDone = false
  let allGreenDone = false

  for (let i = trading.length - 1; i >= 0 && !(nonRedDone && allGreenDone); i--) {
    const day = trading[i]

    if (!nonRedDone) {
      if (day.state === 'red' || day.state === 'missing') {
        nonRedDone = true
      } else if (day.state === 'green' || day.state === 'yellow') {
        nonRed++
      }
    }

    if (!allGreenDone) {
      if (day.state === 'green' && (countBackfilledGreen || !day.backfilled)) {
        allGreen++
      } else {
        allGreenDone = true
      }
    }
  }

  return { nonRed, allGreen }
}
