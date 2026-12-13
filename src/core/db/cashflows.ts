import { db } from './db'
import type { CashFlowRow } from './schema'

export type CashFlowKind = 'deposit' | 'withdrawal' | 'transfer-out' | 'transfer-in'

export interface CashFlowInput {
  accountId: string
  date: string
  /** Positive deposit / negative withdrawal, in minor units. */
  amount: number
  note?: string | null
  transferGroupId?: string | null
}

export interface SaveCashFlowResult {
  ok: boolean
  error?: 'empty' | 'future-date' | 'zero'
  id?: string
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.floor(Math.random() * 1e9)}`
}

/**
 * Record one cash flow. A deposit is a positive amount, a withdrawal negative.
 * Transfers between accounts are recorded as a linked pair by `saveTransfer`.
 */
export async function saveCashFlow(
  input: CashFlowInput,
  now = new Date(),
): Promise<SaveCashFlowResult> {
  if (input.amount === 0) return { ok: false, error: 'zero' }
  if (!input.accountId) return { ok: false, error: 'empty' }
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  if (input.date > today) return { ok: false, error: 'future-date' }

  const id = newId()
  const row: CashFlowRow = {
    id,
    accountId: input.accountId,
    date: input.date,
    amount: input.amount,
    transferGroupId: input.transferGroupId ?? null,
    note: input.note ?? null,
  }
  await db.cashFlows.put(row)
  return { ok: true, id }
}

/**
 * Record an inter-account transfer as two linked legs. The out-leg is negative
 * on the source account, the in-leg positive on the destination. Both share a
 * `transferGroupId`, so a merged view can treat it as a move, not a flow.
 */
export async function saveTransfer(
  input: {
    fromAccountId: string
    toAccountId: string
    date: string
    /** Positive amount in the source account's currency. */
    amount: number
    note?: string | null
  },
  now = new Date(),
): Promise<SaveCashFlowResult> {
  if (input.amount <= 0) return { ok: false, error: 'zero' }
  if (!input.fromAccountId || !input.toAccountId || input.fromAccountId === input.toAccountId) {
    return { ok: false, error: 'empty' }
  }
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  if (input.date > today) return { ok: false, error: 'future-date' }

  const groupId = newId()
  await db.cashFlows.bulkPut([
    {
      id: newId(),
      accountId: input.fromAccountId,
      date: input.date,
      amount: -input.amount,
      transferGroupId: groupId,
      note: input.note ?? null,
    },
    {
      id: newId(),
      accountId: input.toAccountId,
      date: input.date,
      amount: input.amount,
      transferGroupId: groupId,
      note: input.note ?? null,
    },
  ])
  return { ok: true, id: groupId }
}

export async function getCashFlows(accountId?: string): Promise<CashFlowRow[]> {
  const rows = accountId
    ? await db.cashFlows.where('accountId').equals(accountId).toArray()
    : await db.cashFlows.toArray()
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}

export async function deleteCashFlow(id: string): Promise<void> {
  await db.cashFlows.delete(id)
}

/** Delete both legs of a transfer. */
export async function deleteTransferGroup(groupId: string): Promise<void> {
  await db.cashFlows.where('transferGroupId').equals(groupId).delete()
}
