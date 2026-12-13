import { SCHEMA_VERSION, type TradeMindDB } from './db'

export interface ExportDocument {
  format: 'trademind'
  schemaVersion: number
  exportedAt: string
  data: Record<string, unknown[]>
}

const TABLES = [
  'profile',
  'accounts',
  'rules',
  'days',
  'events',
  'tags',
  'netWorthEntries',
  'fxRates',
  'cashFlows',
  'holdingsSnapshots',
  'benchmarks',
  'benchmarkValues',
  'marketCalendar',
  'appMeta',
] as const

/** Serialize the whole database to a versioned document. */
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
 * Validates the format and schema version; refuses silently-lossy merges.
 */
export async function importDatabase(
  database: TradeMindDB,
  doc: unknown,
): Promise<ImportResult> {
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
