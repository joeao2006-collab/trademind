import type { DayColor, Rule } from './types'

export type PositionState = 'flat' | 'holding'

/** Answers collected by the ordered questionnaire (QUESTIONNAIRE.md §3). */
export interface QuestionnaireAnswers {
  traded: boolean | null
  /**
   * Asked only on a no-trade day: are you flat or holding? On a trade day the
   * state is implicitly `holding` and the question is skipped.
   */
  state: PositionState | null
  /** Only asked when `traded === false`. */
  urge: 'none' | 'held' | 'cancelled' | null
  /** Only asked when `traded === true`. */
  wrotePlan: boolean | null
  /** gate ruleId → true when the condition held at the time of the trade. */
  gateValues: Record<string, boolean>
  /**
   * continuous ruleId → true when the constraint was violated today.
   * Asked in BOTH traded and non-traded days, filtered by `when` vs `state`,
   * so a passive violation (holding a position that broke a rule) is recorded.
   */
  constraintViolations: Record<string, boolean>
  /** Only asked when `traded === true`. */
  sizeOk: boolean | null
}

export const EMPTY_ANSWERS: QuestionnaireAnswers = {
  traded: null,
  state: null,
  urge: null,
  wrotePlan: null,
  gateValues: {},
  constraintViolations: {},
  sizeOk: null,
}

export type ReasonCode =
  | 'urge-held'
  | 'urge-cancelled'
  | 'unplanned'
  | 'gate-failed'
  | 'constraint-violated'
  | 'size-violated'

export interface SuggestedEvent {
  kind: 'yellow' | 'red'
  reason: ReasonCode
  ruleId?: string
}

export interface QuestionnaireOutcome {
  color: DayColor
  events: SuggestedEvent[]
}

/**
 * Derive the color and events implied by a completed questionnaire.
 *
 * Design rules:
 *  - The state (flat/holding) is always asked; it decides which continuous
 *    constraints apply.
 *  - Continuous constraints are evaluated on **every** day, not only trade days.
 *    A flat day cannot breach a stop-loss, but a holding day with no trade can
 *    still be a passive violation — that must turn the day red.
 *  - Gates are a positive claim; an unchecked gate is a failure.
 */
export function deriveQuestionnaireOutcome(
  answers: QuestionnaireAnswers,
  rules: Pick<Rule, 'id' | 'type' | 'market' | 'when'>[],
  market: string,
): QuestionnaireOutcome | null {
  if (answers.traded === null) return null
  // The flat/holding question is only meaningful on a no-trade day. If you
  // traded, you were holding, so we never ask it.
  if (!answers.traded && answers.state === null) return null

  const events: SuggestedEvent[] = []

  // Constraints are filtered by state. A trade day is implicitly `holding`.
  const state: PositionState = answers.traded ? 'holding' : (answers.state as PositionState)
  const constraints = rules.filter((r) => {
    if (r.type !== 'continuous') return false
    const when = r.when ?? 'always'
    return when === 'always' || when === state
  })
  for (const rule of constraints) {
    if (answers.constraintViolations[rule.id] === true) {
      events.push({ kind: 'red', reason: 'constraint-violated', ruleId: rule.id })
    }
  }

  if (!answers.traded) {
    if (answers.urge === null) return null
    if (answers.urge !== 'none') {
      events.push({
        kind: 'yellow',
        reason: answers.urge === 'held' ? 'urge-held' : 'urge-cancelled',
      })
    }
  } else {
    if (answers.wrotePlan === null) return null
    if (!answers.wrotePlan) {
      events.push({ kind: 'red', reason: 'unplanned' })
    }
    for (const rule of rules) {
      if (rule.type !== 'gate') continue
      if (rule.market !== 'any' && rule.market !== market) continue
      if (answers.gateValues[rule.id] !== true) {
        events.push({ kind: 'red', reason: 'gate-failed', ruleId: rule.id })
      }
    }
    if (answers.sizeOk === false) {
      events.push({ kind: 'red', reason: 'size-violated' })
    }
  }

  const color: DayColor = events.some((e) => e.kind === 'red')
    ? 'red'
    : events.some((e) => e.kind === 'yellow')
      ? 'yellow'
      : 'green'
  return { color, events }
}

/** Rules that should be asked for a given market, in order. */
export function rulesForMarket(
  rules: Rule[],
  market: string,
): { gates: Rule[]; constraints: Rule[] } {
  const active = rules.filter((r) => r.active).sort((a, b) => a.order - b.order)
  return {
    gates: active.filter((r) => r.type === 'gate' && (r.market === 'any' || r.market === market)),
    constraints: active.filter((r) => r.type === 'continuous'),
  }
}

/**
 * Continuous constraints applicable to a position state.
 * A constraint with `when: 'holding'` is not asked on a flat day, and vice
 * versa. `always` (the default) is asked in both states.
 */
export function constraintsForState(rules: Rule[], state: PositionState | null): Rule[] {
  if (state === null) return []
  const constraints = rulesForMarket(rules, 'any').constraints
  return constraints.filter((r) => {
    const when = r.when ?? 'always'
    return when === 'always' || when === state
  })
}
