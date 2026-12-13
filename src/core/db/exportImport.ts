import { SCHEMA_VERSION, type TradeMindDB } from './db'

export interface ExportDocument {
  format: 'trademind'
  schemaVersion: number
  exportedAt: string
  data: Record<string, unknown[]>
}

/**
 * Source-of-truth tables only. Derived data (trading-day status, colors,
 * streaks, merged series) and bundled reference data are excluded and rebuilt
 * on load, so an old backup can never overwrite a newer built-in calendar.
 */
const TABLES = [
  'profile',
  'accounts',
  'rules',
  'marketDays',
  'revisions',
  'events',
  'tags',
  'netWorthEntries',
  'fxRates',
  'cashFlows',
  'holdingsSnapshots',
  'benchmarks',
  'benchmarkValues',
  'appMeta',
] as const

export async function exportDatabase(
  database: TradeMindDB,
  exportedAt = new Date().toISOString(),
): Promise<ExportDocument> {
  const data: Record<string, unknown[]> = {}
  for (const name of TABLES) {
    data[name] = await database.table(name).toArray()
  }
  return { format: 'trademind', schemaVersion: SCHEMA_VERSION, exportedAt, data }
}

export interface ImportResult {
  ok: boolean
  error?: 'bad-format' | 'bad-version' | 'missing-table'
  tables: number
}

/**
 * Replace the database contents with an exported document.
 * Refuses a future schema version (downgrade) and validates the table set.
 */
export async function importDatabase(database: TradeMindDB, doc: unknown): Promise<ImportResult> {
  if (!isExportDocument(doc)) return { ok: false, error: 'bad-format', tables: 0 }
  if (doc.schemaVersion > SCHEMA_VERSION) return { ok: false, error: 'bad-version', tables: 0 }
  for (const name of TABLES) {
    if (!(name in doc.data)) return { ok: false, error: 'missing-table', tables: 0 }
  }

  await database.transaction('rw', database.tables, async () => {
    for (const name of TABLES) {
      const table = database.table(name)
      await table.clear()
      const rows = doc.data[name]
      if (rows.length > 0) await table.bulkPut(rows)
    }
  })

  return { ok: true, tables: TABLES.length }
}

function isExportDocument(value: unknown): value is ExportDocument {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Partial<ExportDocument>
  return (
    v.format === 'trademind' &&
    typeof v.schemaVersion === 'number' &&
    typeof v.data === 'object' &&
    v.data !== null
  )
}
