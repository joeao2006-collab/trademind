import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { getDatabaseStatus } from '../../core/db/persistence'

/**
 * A small, always-visible strip that says which store this tab is reading and
 * how many records it holds.
 *
 * IndexedDB is isolated per origin and per browser. Without this, a user who
 * opens the app from a different browser or URL sees an empty journal and
 * reasonably concludes their data was deleted. Making the origin and counts
 * visible turns a silent, alarming blank into an obvious "wrong store".
 */
export function StoreStatus() {
  const { t } = useTranslation()
  const status = useLiveQuery(() => getDatabaseStatus(), [])
  if (!status) return null

  const empty = status.marketDays === 0 && status.netWorthEntries === 0

  if (empty) {
    return (
      <div
        role="status"
        className="mb-4 rounded-lg border border-amber-900 bg-amber-950/40 p-3 text-xs text-amber-200"
      >
        <p className="font-medium">{t('store.emptyTitle')}</p>
        <p className="mt-1 text-amber-300/80">{t('store.emptyHint')}</p>
        <p className="mt-1 text-amber-500/80">{t('store.origin', { origin: status.origin || status.dbName })}</p>
      </div>
    )
  }

  return (
    <div className="mb-3 space-y-0.5 text-[11px] text-slate-600">
      <p>
        {t('store.label')}：{t('store.counts', { marketDays: status.marketDays, netWorth: status.netWorthEntries })}
      </p>
      <p>{t('store.origin', { origin: status.origin || status.dbName })}</p>
      {status.neverExported && <p className="text-amber-500/80">{t('store.neverExported')}</p>}
    </div>
  )
}
