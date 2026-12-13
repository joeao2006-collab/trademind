import { describe, expect, it } from 'vitest'
import {
  EMPTY_ANSWERS,
  constraintsForState,
  deriveQuestionnaireOutcome,
  rulesForMarket,
  type QuestionnaireAnswers,
} from './questionnaire'
import type { Rule } from './types'

const rules: Rule[] = [
  { id: 'vix', text: 'VIX ≤ 25', order: 1, active: true, type: 'gate', market: 'US', check: { kind: 'numeric', metric: 'vix', op: '<=', threshold: 25 } },
  { id: 'vol', text: '量比 ≥ 1.2', order: 2, active: true, type: 'gate', market: 'any', check: { kind: 'numeric', metric: 'vol', op: '>=', threshold: 1.2 } },
  { id: 'stop', text: '有持倉跌破止損？', order: 3, active: true, type: 'continuous', market: 'any', when: 'holding' },
  { id: 'flat-entry', text: '該進場沒進？', order: 4, active: true, type: 'continuous', market: 'any', when: 'flat' },
  { id: 'rumor', text: '今天聽消息交易？', order: 5, active: true, type: 'continuous', market: 'any', when: 'always' },
]

const answers = (patch: Partial<QuestionnaireAnswers>): QuestionnaireAnswers => ({
  ...EMPTY_ANSWERS,
  ...patch,
})

describe('deriveQuestionnaireOutcome — required answers', () => {
  it('returns null until traded is answered', () => {
    expect(deriveQuestionnaireOutcome(answers({}), rules, 'US')).toBeNull()
  })

  it('returns null on a no-trade day until state is answered', () => {
    expect(deriveQuestionnaireOutcome(answers({ traded: false }), rules, 'US')).toBeNull()
  })

  it('does NOT require state on a trade day (trading implies holding)', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ traded: true, state: null, wrotePlan: true, gateValues: { vix: true, vol: true }, sizeOk: true }),
      rules,
      'US',
    )
    expect(out).toEqual({ color: 'green', events: [] })
  })

  it('a trade day uses holding-scoped constraints even if state is null', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: true,
        state: null,
        wrotePlan: true,
        gateValues: { vix: true, vol: true },
        constraintViolations: { stop: true },
        sizeOk: true,
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
  })
})

describe('deriveQuestionnaireOutcome — no trade days (D2 fix)', () => {
  it('flat + no violation + no urge → green', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ traded: false, state: 'flat', urge: 'none' }),
      rules,
      'US',
    )
    expect(out).toEqual({ color: 'green', events: [] })
  })

  it('flat + urge held back → yellow', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ traded: false, state: 'flat', urge: 'held' }),
      rules,
      'US',
    )
    expect(out?.color).toBe('yellow')
  })

  it('HOLDING + passive violation with zero trades → red', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: false,
        state: 'holding',
        urge: 'none',
        constraintViolations: { stop: true },
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
    expect(out?.events[0]).toMatchObject({ reason: 'constraint-violated', ruleId: 'stop' })
  })

  it('flat + a flat-scoped violation → red', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: false,
        state: 'flat',
        urge: 'none',
        constraintViolations: { 'flat-entry': true },
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
  })

  it('a holding-only constraint is ignored on a flat day', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        traded: false,
        state: 'flat',
        urge: 'none',
        // Should not apply: a flat account cannot breach a stop-loss.
        constraintViolations: { stop: true },
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('green')
  })

  it('an always constraint applies in both states', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ traded: false, state: 'flat', urge: 'none', constraintViolations: { rumor: true } }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
  })

  it('returns null when urge is unanswered', () => {
    expect(
      deriveQuestionnaireOutcome(answers({ traded: false, state: 'flat' }), rules, 'US'),
    ).toBeNull()
  })
})

describe('deriveQuestionnaireOutcome — trade days', () => {
  const tradedBase = { traded: true as const, state: 'holding' as const }

  it('red when no plan was written', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ ...tradedBase, wrotePlan: false, sizeOk: true }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
  })

  it('green when planned, gates checked, nothing violated', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        ...tradedBase,
        wrotePlan: true,
        gateValues: { vix: true, vol: true },
        sizeOk: true,
      }),
      rules,
      'US',
    )
    expect(out).toEqual({ color: 'green', events: [] })
  })

  it('an unchecked gate fails', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ ...tradedBase, wrotePlan: true, gateValues: { vol: true }, sizeOk: true }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
    expect(out?.events[0]).toMatchObject({ reason: 'gate-failed', ruleId: 'vix' })
  })

  it('ignores gates scoped to another market', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ ...tradedBase, wrotePlan: true, gateValues: { vol: true }, sizeOk: true }),
      rules,
      'CN',
    )
    expect(out?.color).toBe('green')
  })

  it('red when a holding constraint is violated on a trade day', () => {
    const out = deriveQuestionnaireOutcome(
      answers({
        ...tradedBase,
        wrotePlan: true,
        gateValues: { vix: true, vol: true },
        constraintViolations: { stop: true },
        sizeOk: true,
      }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
  })

  it('red when size or stop-loss was not respected', () => {
    const out = deriveQuestionnaireOutcome(
      answers({ ...tradedBase, wrotePlan: true, gateValues: { vix: true, vol: true }, sizeOk: false }),
      rules,
      'US',
    )
    expect(out?.color).toBe('red')
  })
})

describe('constraintsForState', () => {
  it('filters by state', () => {
    expect(constraintsForState(rules, 'holding').map((r) => r.id)).toEqual(['stop', 'rumor'])
    expect(constraintsForState(rules, 'flat').map((r) => r.id)).toEqual(['flat-entry', 'rumor'])
  })

  it('returns nothing for an unknown state', () => {
    expect(constraintsForState(rules, null)).toEqual([])
  })
})

describe('rulesForMarket', () => {
  it('splits gates and constraints and filters by market', () => {
    const { gates } = rulesForMarket(rules, 'CN')
    expect(gates.map((r) => r.id)).toEqual(['vol'])
  })

  it('excludes inactive rules', () => {
    const mixed: Rule[] = [{ ...rules[0], active: false }, rules[1]]
    expect(rulesForMarket(mixed, 'US').gates.map((r) => r.id)).toEqual(['vol'])
  })
})
