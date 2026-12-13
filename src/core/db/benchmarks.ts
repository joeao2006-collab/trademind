import { db } from './db'
import type { BenchmarkRow, BenchmarkValueRow } from './schema'
import type { Market } from '../domain/types'

export async function getBenchmarks(): Promise<BenchmarkRow[]> {
  return db.benchmarks.toArray()
}

/** The primary benchmark for a market, if one is configured. */
export async function getPrimaryBenchmark(market: Market): Promise<BenchmarkRow | undefined> {
  return db.benchmarks.where('market').equals(market).filter((b) => b.primaryFor === market).first()
}

export async function setPrimaryBenchmark(market: Market, benchmarkId: string): Promise<void> {
  await db.transaction('rw', db.benchmarks, async () => {
    const all = await db.benchmarks.where('market').equals(market).toArray()
    for (const b of all) {
      await db.benchmarks.update(b.id, { primaryFor: b.id === benchmarkId ? market : null })
    }
  })
}

export interface BenchmarkPasteResult {
  parsed: number
  written: number
  skipped: number
}

/**
 * Import benchmark values from pasted CSV text.
 *
 * Accepted row shapes (comma or tab separated, header optional):
 *   `YYYY-MM-DD,close`  or  `YYYY-MM-DD,close,changePct`
 * Dates that are not `YYYY-MM-DD` are skipped; a duplicate date overwrites.
 */
export async function importBenchmarkCsv(
  benchmarkId: string,
  text: string,
): Promise<BenchmarkPasteResult> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const rows: BenchmarkValueRow[] = []
  let skipped = 0
  for (const line of lines) {
    const parts = line.split(/[,\t;]+/).map((p) => p.trim())
    const date = parts[0]
    const close = Number(parts[1])
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(close)) {
      skipped++
      continue
    }
    const changePct = parts[2] !== undefined ? Number(parts[2]) : null
    rows.push({
      benchmarkId,
      date,
      close,
      changePct: Number.isFinite(changePct as number) ? (changePct as number) : null,
    })
  }

  if (rows.length > 0) await db.benchmarkValues.bulkPut(rows)
  return { parsed: lines.length, written: rows.length, skipped }
}

/** All values for a benchmark, ascending by date. */
export async function getBenchmarkValues(benchmarkId: string): Promise<BenchmarkValueRow[]> {
  const rows = await db.benchmarkValues.where('benchmarkId').equals(benchmarkId).toArray()
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}
