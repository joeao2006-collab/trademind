import type { Rule } from '../domain/types'
import type { AccountRow, BenchmarkRow, ProfileRow, RuleRow, TagRow } from './schema'
import type { TradeMindDB } from './db'

const now = () => new Date().toISOString()

export const DEFAULT_PROFILE: ProfileRow = {
  id: 'default',
  displayName: null,
  displayCurrency: 'CNY',
  inceptionDate: '2026-01-01',
  locale: 'zh-Hant',
  weekStartsOn: 1,
  backfillGraceHours: 24,
  freezeAfterHours: 72,
}

export const DEFAULT_ACCOUNTS: AccountRow[] = [
  { id: 'cn', name: 'accounts.cn', market: 'CN', currency: 'CNY', initialCapital: 0, active: true },
  { id: 'us', name: 'accounts.us', market: 'US', currency: 'USD', initialCapital: 0, active: true },
]

export const DEFAULT_BENCHMARKS: BenchmarkRow[] = [
  { id: 'csi300', name: 'benchmarks.csi300', currency: 'CNY', market: 'CN', primaryFor: 'CN', kind: 'price' },
  { id: 'szse', name: 'benchmarks.szse', currency: 'CNY', market: 'CN', primaryFor: null, kind: 'price' },
  { id: 'nasdaq', name: 'benchmarks.nasdaq', currency: 'USD', market: 'US', primaryFor: 'US', kind: 'price' },
  { id: 'sp500', name: 'benchmarks.sp500', currency: 'USD', market: 'US', primaryFor: null, kind: 'price' },
]

export const DEFAULT_TAGS: TagRow[] = [
  { id: 'chase-high', label: { zhHant: '追高', en: 'Chased a high' }, color: null, builtin: true },
  { id: 'buy-dip', label: { zhHant: '抄底', en: 'Bought the dip' }, color: null, builtin: true },
  { id: 'revenge', label: { zhHant: '報復單', en: 'Revenge trade' }, color: null, builtin: true },
  { id: 'oversize', label: { zhHant: '超倉', en: 'Oversized position' }, color: null, builtin: true },
  {
    id: 'stop-loss-violation',
    label: { zhHant: '違反止損', en: 'Broke stop-loss' },
    color: null,
    builtin: true,
  },
  { id: 'rumor', label: { zhHant: '聽消息', en: 'Acted on a rumor' }, color: null, builtin: true },
  { id: 'emotional', label: { zhHant: '情緒化', en: 'Emotional' }, color: null, builtin: true },
  { id: 'other', label: { zhHant: '其他', en: 'Other' }, color: null, builtin: true },
]

type TemplateRule = Omit<Rule, 'id'>

export const RULE_TEMPLATES: Record<string, { name: string; description: string; rules: TemplateRule[] }> = {
  momentum: {
    name: 'templates.momentum.name',
    description: 'templates.momentum.description',
    rules: [
      { text: 'VIX ≤ 25', order: 1, active: true, type: 'gate', market: 'US', check: { kind: 'numeric', metric: 'vix', op: '<=', threshold: 25 } },
      { text: '入場日量比 ≥ 1.2', order: 2, active: true, type: 'gate', market: 'any', check: { kind: 'numeric', metric: 'volumeRatio', op: '>=', threshold: 1.2 } },
      { text: '個股均線多頭排列', order: 3, active: true, type: 'gate', market: 'any', check: { kind: 'flag', expected: true } },
      { text: '大盤均線多頭排列', order: 4, active: true, type: 'gate', market: 'any', check: { kind: 'flag', expected: true } },
      { text: '股價 ≥ MA250', order: 5, active: true, type: 'gate', market: 'any', check: { kind: 'numeric', metric: 'priceOverMa250', op: '>=', threshold: 1 } },
      { text: '目前有持倉跌破止損？', order: 6, active: true, type: 'continuous', market: 'any', when: 'holding' },
      { text: '目前有持倉超過倉位上限？', order: 7, active: true, type: 'continuous', market: 'any', when: 'holding' },
    ],
  },
  'value-hold': {
    name: 'templates.valueHold.name',
    description: 'templates.valueHold.description',
    rules: [
      { text: '目前有持倉超過倉位上限？', order: 1, active: true, type: 'continuous', market: 'any', when: 'holding' },
      { text: '目前有持倉跌破止損？', order: 2, active: true, type: 'continuous', market: 'any', when: 'holding' },
      { text: '今天有賣出只因短期波動？', order: 3, active: true, type: 'continuous', market: 'any', when: 'holding' },
    ],
  },
  'index-etf': {
    name: 'templates.indexEtf.name',
    description: 'templates.indexEtf.description',
    rules: [
      { text: '今天有偏離定期定額計畫？', order: 1, active: true, type: 'continuous', market: 'any', when: 'always' },
    ],
  },
}

/**
 * Seed a fresh database with defaults. Idempotent: only writes rows that are
 * missing, so it is safe to call on every app start.
 */
export async function seedDefaults(database: TradeMindDB, templateId = 'momentum'): Promise<void> {
  await database.transaction(
    'rw',
    [database.profile, database.accounts, database.benchmarks, database.tags, database.rules, database.appMeta],
    async () => {
      if (!(await database.profile.get('default'))) {
        await database.profile.put(DEFAULT_PROFILE)
      }
      for (const account of DEFAULT_ACCOUNTS) {
        if (!(await database.accounts.get(account.id))) await database.accounts.put(account)
      }
      for (const bench of DEFAULT_BENCHMARKS) {
        if (!(await database.benchmarks.get(bench.id))) await database.benchmarks.put(bench)
      }
      for (const tag of DEFAULT_TAGS) {
        if (!(await database.tags.get(tag.id))) await database.tags.put(tag)
      }

      const seeded = await database.appMeta.get('rulesSeeded')
      if (!seeded) {
        const template = RULE_TEMPLATES[templateId] ?? RULE_TEMPLATES.momentum
        const rows: RuleRow[] = template.rules.map((rule, i) => ({
          ...rule,
          id: `${templateId}-${i + 1}`,
          templateId,
          createdAt: now(),
        }))
        await database.rules.bulkPut(rows)
        await database.appMeta.put({ key: 'rulesSeeded', value: templateId })
      }
    },
  )
}
