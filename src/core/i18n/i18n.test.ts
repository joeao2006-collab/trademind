import { describe, expect, it } from 'vitest'
import en from './en'
import zhHant from './zh-Hant'

/** Flatten a nested object into dot-separated key paths. */
function flatten(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'object' && value !== null) {
      return flatten(value as Record<string, unknown>, path)
    }
    return [path]
  })
}

describe('i18n resources', () => {
  it('zh-Hant and en expose the same keys', () => {
    const zh = flatten(zhHant).sort()
    const english = flatten(en).sort()
    expect(zh).toEqual(english)
  })

  it('has no empty strings', () => {
    const walk = (obj: Record<string, unknown>): string[] =>
      Object.values(obj).flatMap((v) =>
        typeof v === 'object' && v !== null ? walk(v as Record<string, unknown>) : [String(v)],
      )
    expect(walk(zhHant).every((s) => s.trim().length > 0)).toBe(true)
    expect(walk(en).every((s) => s.trim().length > 0)).toBe(true)
  })
})
