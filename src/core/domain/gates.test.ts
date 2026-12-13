import { describe, expect, it } from 'vitest'
import { describeGate, evaluateGate, evaluateGates } from './gates'
import type { GateCheck, Rule } from './types'

type NumericOp = Extract<GateCheck, { kind: 'numeric' }>['op']

const numeric = (op: NumericOp, threshold: number): GateCheck => ({
  kind: 'numeric',
  metric: 'x',
  op,
  threshold,
})

describe('evaluateGate — numeric', () => {
  it('passes when the condition holds', () => {
    expect(evaluateGate(numeric('<=', 25), 20)).toBe(true)
    expect(evaluateGate(numeric('<=', 25), 25)).toBe(true)
    expect(evaluateGate(numeric('>=', 1.2), 1.5)).toBe(true)
    expect(evaluateGate(numeric('>', 1.2), 1.3)).toBe(true)
    expect(evaluateGate(numeric('<', 1.2), 1.1)).toBe(true)
  })

  it('fails when the condition does not hold', () => {
    expect(evaluateGate(numeric('<=', 25), 26)).toBe(false)
    expect(evaluateGate(numeric('>=', 1.2), 1.1)).toBe(false)
    expect(evaluateGate(numeric('>', 1.2), 1.2)).toBe(false)
  })

  it('fails on non-finite input', () => {
    expect(evaluateGate(numeric('<=', 25), Number.NaN)).toBe(false)
    expect(evaluateGate(numeric('<=', 25), Infinity)).toBe(false)
  })

  it('fails when given a boolean', () => {
    expect(evaluateGate(numeric('<=', 25), true)).toBe(false)
  })
})

describe('evaluateGate — flag', () => {
  it('passes when the observation matches the expectation', () => {
    expect(evaluateGate({ kind: 'flag', expected: true }, true)).toBe(true)
    expect(evaluateGate({ kind: 'flag', expected: false }, false)).toBe(true)
  })

  it('fails on mismatch', () => {
    expect(evaluateGate({ kind: 'flag', expected: true }, false)).toBe(false)
  })

  it('fails when given a number', () => {
    expect(evaluateGate({ kind: 'flag', expected: true }, 1)).toBe(false)
  })
})

describe('evaluateGates', () => {
  const rules: Pick<Rule, 'id' | 'type' | 'market' | 'check'>[] = [
    { id: 'vix', type: 'gate', market: 'US', check: numeric('<=', 25) },
    { id: 'vol', type: 'gate', market: 'any', check: numeric('>=', 1.2) },
    { id: 'ma', type: 'gate', market: 'US', check: { kind: 'flag', expected: true } },
    { id: 'size', type: 'continuous', market: 'any' },
  ]

  it('evaluates gates for the matching market only', () => {
    const result = evaluateGates(rules, 'US', { vix: 20, vol: 1.5, ma: true })
    expect(result.passed).toBe(true)
    expect(result.results).toHaveLength(3)
  })

  it('excludes other markets but keeps `any`', () => {
    const result = evaluateGates(rules, 'CN', { vix: 20, vol: 1.5, ma: true })
    expect(result.results.map((r) => r.ruleId)).toEqual(['vol'])
  })

  it('reports failed rule ids', () => {
    const result = evaluateGates(rules, 'US', { vix: 30, vol: 1.5, ma: true })
    expect(result.passed).toBe(false)
    expect(result.failedRuleIds).toEqual(['vix'])
  })

  it('ignores rules without a value', () => {
    const result = evaluateGates(rules, 'US', { vix: 20 })
    expect(result.results.map((r) => r.ruleId)).toEqual(['vix'])
  })

  it('ignores continuous rules', () => {
    const result = evaluateGates(rules, 'US', { size: 1 })
    expect(result.results).toHaveLength(0)
    expect(result.passed).toBe(true)
  })
})

describe('describeGate', () => {
  it('renders numeric checks', () => {
    expect(describeGate(numeric('<=', 25))).toBe('<= 25')
  })

  it('renders flag checks', () => {
    expect(describeGate({ kind: 'flag', expected: true })).toBe('= true')
  })
})
