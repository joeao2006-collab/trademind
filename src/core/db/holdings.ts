import { db } from './db'
import type { HoldingsSnapshotRow } from './schema'

/** Monday of the week containing `date`. */
export function weekStartOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() - (day - 1))
  return d.toISOString().slice(0, 10)
}

export async function getHoldingsSnapshot(
  accountId: string,
  weekStart: string,
): Promise<HoldingsSnapshotRow | undefined> {
  return db.holdingsSnapshots.get([accountId, weekStart])
}

export async function getLatestHoldings(accountId: string): Promise<HoldingsSnapshotRow | undefined> {
  const rows = await db.holdingsSnapshots.where('accountId').equals(accountId).toArray()
  if (rows.length === 0) return undefined
  return rows.sort((a, b) => b.weekStart.localeCompare(a.weekStart))[0]
}

export interface SaveHoldingsInput {
  accountId: string
  weekStart: string
  items: { name: string; weightPct: number }[]
  cashPct: number | null
  note: string | null
}

export async function saveHoldingsSnapshot(input: SaveHoldingsInput): Promise<void> {
  await db.holdingsSnapshots.put({
    ...input,
    updatedAt: new Date().toISOString(),
  })
}

/** Normalize pasted holdings text into items. One per line: `name,weight`. */
export function parseHoldings(text: string): { name: string; weightPct: number }[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, weight] = line.split(/[,\t]+/)
      const weightPct = Number(weight)
      return { name: name.trim(), weightPct: Number.isFinite(weightPct) ? weightPct : 0 }
    })
    .filter((i) => i.name.length > 0)
}

/** Sum of weights; used to warn when a snapshot exceeds 100%. */
export function totalWeight(items: { weightPct: number }[]): number {
  return items.reduce((s, i) => s + i.weightPct, 0)
}
