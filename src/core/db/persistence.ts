import { db } from './db'

/**
 * Ask the browser to keep IndexedDB storage from being evicted.
 * Best-effort: unsupported browsers (and denied requests) simply return false.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export interface ExportStatus {
  lastExportAt: string | null
  daysSince: number | null
  stale: boolean
}

const STALE_DAYS = 7

/** How long since the user last exported a backup. */
export async function getExportStatus(now = new Date()): Promise<ExportStatus> {
  const meta = await db.appMeta.get('lastExportAt')
  const lastExportAt = typeof meta?.value === 'string' ? meta.value : null
  if (!lastExportAt) return { lastExportAt: null, daysSince: null, stale: true }
  const daysSince = (now.getTime() - new Date(lastExportAt).getTime()) / 86_400_000
  return { lastExportAt, daysSince, stale: daysSince > STALE_DAYS }
}

export async function markExported(at = new Date()): Promise<void> {
  await db.appMeta.put({ key: 'lastExportAt', value: at.toISOString() })
}

export interface DatabaseStatus {
  /** IndexedDB database name this tab is reading. */
  dbName: string
  /** The page origin. IndexedDB is isolated per origin. */
  origin: string
  /** Number of recorded market-days. Zero means this is an empty store. */
  marketDays: number
  /** Number of net-worth rows (a second signal that data exists). */
  netWorthEntries: number
  /** True when the store has never been exported. */
  neverExported: boolean
}

/**
 * What this tab is actually looking at.
 *
 * IndexedDB is isolated per origin, and the app is served from several
 * (localhost, the dev server, GitHub Pages) in several browsers. A user who
 * switches one of those sees an empty app and assumes their records were
 * deleted. Surfacing the origin and row counts makes "wrong store" visible
 * instead of silent.
 */
export async function getDatabaseStatus(): Promise<DatabaseStatus> {
  const [marketDays, netWorthEntries, lastExport] = await Promise.all([
    db.marketDays.count(),
    db.netWorthEntries.count(),
    db.appMeta.get('lastExportAt'),
  ])
  return {
    dbName: db.name,
    origin: typeof location !== 'undefined' ? location.origin : '',
    marketDays,
    netWorthEntries,
    neverExported: typeof lastExport?.value !== 'string',
  }
}
