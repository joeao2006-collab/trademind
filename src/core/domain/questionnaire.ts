import type { DayColor, Rule } from './types'

/** Answers collected by the ordered questionnaire (QUESTIONNAIRE.md §3). */
export interface QuestionnaireAnswers {
  traded: boolean | null
  /** Only asked when `traded === false`. */
  urge: 'none' | 'held' | 'cancelled' | null
  /** Only asked when `traded === true`. */
  wrotePlan: boolean | null
  /** gate ruleId → true when the condition held at the time of the trade. */
  gateValues: Record<string, boolean>
  /** continuous ruleId → true when the user violated it. */
  constraintViolations: Record<string, boolean>
  /** Only asked when `traded === true`. */
  sizeOk: boolean | null
}

export const EMPTY_ANSWERS: QuestionnaireAnswers = {
  traded: null,
  urge: null,
  wrotePlan: null,
  gateValues: {},
  constraintViolations: {},
  sizeOk: null,
}

export interface SuggestedEvent {
  kind: 'yellow' | 'red'
  reason: 'urge-held' | 'urge-cancelled' | 'unplanned' | 'gate-failed' | 'constraint-violated' | 'size-violated'
  ruleId?: string
}

export interface QuestionnaireOutcome {
  color: DayColor
  events: SuggestedEvent[]
}

/**
 * Derive the color and the events implied by a completed questionnaire.
 *
 * The questionnaire never asks "did you follow your system?" as a single
 * question: entry gates are answered one by one, so a failure is surfaced
 * rather than summarized away.
 */
export function deriveQuestionnaireOutcome(
  answers: QuestionnaireAnswers,
  rules: Pick<Rule, 'id' | 'type' | 'market'>[],
  market: string,
): QuestionnaireOutcome | null {
  if (answers.traded === null) return null

  if (!answers.traded) {
    if (answers.urge === null) return null
    if (answers.urge === 'none') return { color: 'green', events: [] }
    return {
      color: 'yellow',
      events: [
        {
          kind: 'yellow',
          reason: answers.urge === 'held' ? 'urge-held' : 'urge-cancelled',
        },
      ],
    }
  }

  if (answers.wrotePlan === null) return null

  const events: SuggestedEvent[] = []

  if (!answers.wrotePlan) {
    events.push({ kind: 'red', reason: 'unplanned' })
  }

  for (const rule of rules) {
    if (rule.type !== 'gate') continue
    if (rule.market !== 'any' && rule.market !== market) continue
    // A gate is a positive claim ("this was true when I entered"). An unchecked
    // box means the claim was not made, so it counts as failed — otherwise
    // skipping the whole gate step would produce a green day.
    if (answers.gateValues[rule.id] !== true) {
      events.push({ kind: 'red', reason: 'gate-failed', ruleId: rule.id })
    }
  }

  for (const rule of rules) {
    if (rule.type !== 'continuous') continue
    if (answers.constraintViolations[rule.id] === true) {
      events.push({ kind: 'red', reason: 'constraint-violated', ruleId: rule.id })
    }
  }

  if (answers.sizeOk === false) {
    events.push({ kind: 'red', reason: 'size-violated' })
  }

  const color: DayColor = events.some((e) => e.kind === 'red') ? 'red' : 'green'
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
