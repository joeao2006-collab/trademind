import type { DayState } from './types'

export interface DayForStreak {
  date: string
  state: DayState
  backfilled: boolean
  /** Explicit pause (travel/illness): neither extends nor breaks. */
  paused?: boolean
}

export interface StreakResult {
  /**
   * Consecutive **recorded** trading days (any color, red included).
   * Rewards honesty, not compliance: reporting a red day does not break it.
   */
  recorded: number
  /** Consecutive strictly-green trading days. Secondary achievement metric. */
  allGreen: number
  /** Trading days elapsed in the window (the ratio denominator). */
  elapsed: number
  /** Recorded trading days in the window (the ratio numerator). */
  recordedTotal: number
}

export interface StreakOptions {
  /** Count backfilled green days toward the all-green streak. Default false. */
  countBackfilledGreen?: boolean
}

/**
 * Compute streaks over a set of market trading days.
 *
 * - `recorded` (primary): a day counts if it has a color (green/yellow/red).
 *   Red **does not** break it. Missing breaks it. Paused days are skipped.
 * - `allGreen` (secondary): only green counts; anything else ends the current
 *   run.
 *
 * Also returns a coverage ratio (recorded / elapsed) which, unlike a raw count,
 * cannot be inflated by a self-granted pause.
 */
export function deriveStreaks(days: DayForStreak[], opts: StreakOptions = {}): StreakResult {
  const countBackfilledGreen = opts.countBackfilledGreen ?? false
  const trading = [...days].sort((a, b) => a.date.localeCompare(b.date))

  let recorded = 0
  let allGreen = 0
  let recordedDone = false
  let allGreenDone = false
  let elapsed = 0
  let recordedTotal = 0

  for (const day of trading) {
    if (day.paused) continue
    if (day.state === 'nonTrading' || day.state === 'preTracking' || day.state === 'pending') continue
    elapsed++
    const isRecorded =
      day.state === 'green' || day.state === 'yellow' || day.state === 'red'
    if (isRecorded) recordedTotal++
  }

  for (let i = trading.length - 1; i >= 0 && !(recordedDone && allGreenDone); i--) {
    const day = trading[i]
    if (day.paused) continue
    if (day.state === 'nonTrading' || day.state === 'preTracking' || day.state === 'pending') continue

    const isRecorded =
      day.state === 'green' || day.state === 'yellow' || day.state === 'red'

    if (!recordedDone) {
      if (isRecorded) recorded++
      else recordedDone = true
    }

    if (!allGreenDone) {
      if (day.state === 'green' && (countBackfilledGreen || !day.backfilled)) allGreen++
      else allGreenDone = true
    }
  }

  return { recorded, allGreen, elapsed, recordedTotal }
}

/** Coverage as a 0–1 ratio; 0 when nothing has elapsed. */
export function coverage(streak: StreakResult): number {
  if (streak.elapsed === 0) return 0
  return streak.recordedTotal / streak.elapsed
}
