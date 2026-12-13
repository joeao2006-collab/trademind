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
