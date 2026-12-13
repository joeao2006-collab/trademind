import { describe, expect, it } from 'vitest'
import {
  EMPTY_ANSWERS,
  deriveQuestionnaireOutcome,
  rulesForMarket,
  type QuestionnaireAnswers,
} from './questionnaire'
import type { Rule } from './types'

const rules: Rule[] = [
  { id: 'vix', text: 'VIX ≤ 25', order: 1, active: true, type: 'gate', market: 'US', check: { kind: 'numeric', metric: 'vix', op: '<=', threshold: 25 } },
  { id: 'vol', text: '量比 ≥ 1.2', order: 2, active: true, type: 'gate', market: 'any', check: { kind: 'numeric', metric: 'vol', op: '>=', threshold: 1.2 } },
  { id: 'size', text: '單一持股 ≤ 20%', order: 3, active: true, type: 'continuous', market: 'any' },
]

const answers = (patch: Partial<QuestionnaireAnswers>): QuestionnaireAnswers => ({
  ...EMPTY_ANSWERS,
  ...patch,
})

describe('deriveQuestionnaireOutcome', () => {
  it('returns null until the first question is answered', () => {
    expect(deriveQuestionnaireOutcome(EMPTY_ANSWERS, rules, 'US')).toBeNull()
  })

  it('returns null when traded=false but urge is unanswered', () => {
    expect(deriveQuestionnaireOutcome(answers({ traded: false }), rules, 'US')).toBeNull()
  })

  it('green when no trade and no urge', () => {
    expect(deriveQuestionnaireOutcome(answers({ traded: false, urge: 'none' }), rules, 'US')).toEqual({
      color: 'green',
      events: [],
    })
  })

  it('yellow when an urge was held back', () => {
    const out = deriveQuestionnaireOutcome(answers({ traded: false, urge: 'held' }), rules, 'US')
    expect(out?.color).toBe('yellow')
    expect(out?.events[0].reason).toBe('urge-held')
  })

  it('yellow when an order was placed then cancelled', () => {
    const out = deriveQuestionnaireOutcome(answers({ traded: false, urge: 'cancelled' }), rules, 'US')
    expect(out?.color).toBe('yellow')
    expect(out?.events[0].reason).toBe('urge-cancelled')
  })

  it('returns null when traded=true but the plan question is unanswered', () => {
    expect(deriveQuestionnaireOutcome(answers({ traded: true }), rules, 'US')).toBeNull()
  })

  it('red when no plan was written', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ traded: true, wrotePlan: false, sizeOk: true }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
    expect(out?.events.some((e) => e.reason === 'unplanned')).toBe(true)
  })

  it('green when planned, all gates pass, nothing violated', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: true,
        wrotePlan: true,
        gateValues: { vix: true, vol: true },
        constraintViolations: { size: false },
        sizeOk: true,
      }),
      rules,
      'US',
    )
    expect(out).toEqual({ color: 'green', events: [] })
  })

  it('red when a gate fails', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: true,
        wrotePlan: true,
        gateValues: { vix: false, vol: true },
        sizeOk: true,
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
    expect(out?.events[0]).toMatchObject({ reason: 'gate-failed', ruleId: 'vix' })
  })

  it('treats an unanswered gate as failed, not skipped', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: true,
        wrotePlan: true,
        gateValues: {},
        sizeOk: true,
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
    expect(out?.events.filter((e) => e.reason === 'gate-failed')).toHaveLength(2)
  })

  it('ignores gates scoped to another market', () => {
    // A CN trade must not be judged against the US-only VIX gate.
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: true,
        wrotePlan: true,
        gateValues: { vix: false, vol: true },
        sizeOk: true,
      }),
      rules,
      'CN',
    )
    expect(out?.color).toBe('green')
  })

  it('red when a continuous constraint is violated', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: true,
        wrotePlan: true,
        gateValues: { vix: true, vol: true },
        constraintViolations: { size: true },
        sizeOk: true,
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
    expect(out?.events[0]).toMatchObject({ reason: 'constraint-violated', ruleId: 'size' })
  })

  it('red when size or stop-loss was not respected', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: true,
        wrotePlan: true,
        gateValues: { vix: true, vol: true },
        sizeOk: false,
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
    expect(out?.events.some((e) => e.reason === 'size-violated')).toBe(true)
  })

  it('collects multiple red reasons', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: true,
        wrotePlan: false,
        gateValues: { vix: false, vol: false },
        constraintViolations: { size: true },
        sizeOk: false,
      }),
      rules,
      'US',
    )
    expect(out?.events).toHaveLength(5)
  })
})

describe('rulesForMarket', () => {
  it('splits gates and constraints and filters by market', () => {
    const { gates, constraints } = rulesForMarket(rules, 'CN')
    expect(gates.map((r) => r.id)).toEqual(['vol'])
    expect(constraints.map((r) => r.id)).toEqual(['size'])
  })

  it('excludes inactive rules and sorts by order', () => {
    const mixed: Rule[] = [
      { ...rules[1], active: false },
      { ...rules[0], order: 9 },
      { ...rules[2], order: 0 },
    ]
    const { gates, constraints } = rulesForMarket(mixed, 'US')
    expect(gates.map((r) => r.id)).toEqual(['vix'])
    expect(constraints.map((r) => r.id)).toEqual(['size'])
  })
})
