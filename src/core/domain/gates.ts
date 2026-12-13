import type { GateCheck, GateResult } from './types'

/**
 * Evaluate a gate against an entered value.
 *
 * Numeric gates: the condition describes the *desired* state, so `vix <= 25`
 * passes when the value is 25 or below.
 * Flag gates: passes when the observed boolean equals the expected one.
 */
export function evaluateGate(check: GateCheck, value: number | boolean): boolean {
  if (check.kind === 'flag') {
    return typeof value === 'boolean' && value === check.expected
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return false
  switch (check.op) {
    case '>':
      return value > check.threshold
    case '>=':
      return value >= check.threshold
    case '<':
      return value < check.threshold
    case '<=':
      return value <= check.threshold
  }
}

export interface GateEvaluation {
  results: GateResult[]
  passed: boolean
  failedRuleIds: string[]
}

/** Evaluate every gate rule for a market. Non-gate rules are ignored. */
export function evaluateGates(
  rules: { id: string; type: 'gate' | 'continuous'; market: string; check?: GateCheck }[],
  market: string,
  values: Record<string, number | boolean>,
): GateEvaluation {
  const results: GateResult[] = []
  for (const rule of rules) {
    if (rule.type !== 'gate' || !rule.check) continue
    if (rule.market !== 'any' && rule.market !== market) continue
    const value = values[rule.id]
    if (value === undefined) continue
    results.push({ ruleId: rule.id, value, passed: evaluateGate(rule.check, value) })
  }
  const failedRuleIds = results.filter((r) => !r.passed).map((r) => r.ruleId)
  return { results, passed: failedRuleIds.length === 0, failedRuleIds }
}

/** Describe a gate in words, e.g. "vix <= 25" or "均線多頭排列 = true". */
export function describeGate(check: GateCheck): string {
  if (check.kind === 'flag') return `= ${check.expected}`
  return `${check.op} ${check.threshold}`
}
