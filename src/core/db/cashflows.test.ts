import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { seedDefaults } from './seed'
import { getCashFlows, saveCashFlow, saveTransfer } from './cashflows'

const NOW = new Date('2026-12-14T12:00:00Z')

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

describe('saveCashFlow', () => {
  it('records a deposit', async () => {
    const r = await saveCashFlow({ accountId: 'cn', date: '2026-12-10', amount: 100000 }, NOW)
    expect(r.ok).toBe(true)
    const flows = await getCashFlows('cn')
    expect(flows).toHaveLength(1)
    expect(flows[0].amount).toBe(100000)
  })

  it('records a withdrawal as a negative amount', async () => {
    await saveCashFlow({ accountId: 'cn', date: '2026-12-10', amount: -50000 }, NOW)
    expect((await getCashFlows('cn'))[0].amount).toBe(-50000)
  })

  it('rejects a zero amount', async () => {
    expect((await saveCashFlow({ accountId: 'cn', date: '2026-12-10', amount: 0 }, NOW)).error).toBe('zero')
  })

  it('rejects a future date', async () => {
    expect((await saveCashFlow({ accountId: 'cn', date: '2027-01-01', amount: 100 }, NOW)).error).toBe(
      'future-date',
    )
  })
})

describe('saveTransfer', () => {
  it('creates two linked legs', async () => {
    const r = await saveTransfer(
      { fromAccountId: 'cn', toAccountId: 'us', date: '2026-12-10', amount: 50000 },
      NOW,
    )
    expect(r.ok).toBe(true)
    const flows = await getCashFlows()
    expect(flows).toHaveLength(2)
    const out = flows.find((f) => f.accountId === 'cn')
    const inn = flows.find((f) => f.accountId === 'us')
    expect(out?.amount).toBe(-50000)
    expect(inn?.amount).toBe(50000)
    expect(out?.transferGroupId).toBe(inn?.transferGroupId)
    expect(out?.transferGroupId).toBeTruthy()
  })

  it('rejects a transfer to the same account', async () => {
    const r = await saveTransfer(
      { fromAccountId: 'cn', toAccountId: 'cn', date: '2026-12-10', amount: 100 },
      NOW,
    )
    expect(r.error).toBe('empty')
  })

  it('rejects a non-positive amount', async () => {
    const r = await saveTransfer(
      { fromAccountId: 'cn', toAccountId: 'us', date: '2026-12-10', amount: 0 },
      NOW,
    )
    expect(r.error).toBe('zero')
  })
})

describe('getCashFlows', () => {
  it('returns flows sorted by date', async () => {
    await saveCashFlow({ accountId: 'cn', date: '2026-12-10', amount: 100 }, NOW)
    await saveCashFlow({ accountId: 'cn', date: '2026-12-08', amount: 200 }, NOW)
    const flows = await getCashFlows('cn')
    expect(flows.map((f) => f.date)).toEqual(['2026-12-08', '2026-12-10'])
  })

  it('returns all accounts when no account is given', async () => {
    await saveCashFlow({ accountId: 'cn', date: '2026-12-10', amount: 100 }, NOW)
    await saveCashFlow({ accountId: 'us', date: '2026-12-10', amount: 200 }, NOW)
    expect(await getCashFlows()).toHaveLength(2)
  })
})
