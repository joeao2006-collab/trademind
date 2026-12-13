import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import { netWorthChanges } from '../../core/domain/series'

/**
 * A log of net-worth changes: every recorded value, its previous value, the
 * absolute and percentage change, and whether the record was a backfill.
 */
export function NetWorthLog({ limit = 50 }: { limit?: number }) {
  const { t } = useTranslation()
  const entries = useLiveQuery(() => db.netWorthEntries.toArray(), [])

  const rows = useMemo(() => {
    if (!entries) return undefined
    const changes = netWorthChanges(
      entries.map((e) => ({ accountId: e.accountId, date: e.date, value: e.value })),
    )
    const backfilled = new Map(entries.map((e) => [`${e.accountId}:${e.date}`, e.backfilled]))
    return changes.slice(0, limit).map((c) => ({
      ...c,
      backfilled: backfilled.get(`${c.accountId}:${c.date}`) ?? false,
    }))
  }, [entries, limit])

  if (!rows) return <p className="text-sm text-slate-500">…</p>
  if (rows.length === 0) return <p className="text-sm text-slate-400">{t('log.empty')}</p>

  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-slate-500">
          <th className="py-1 text-left font-normal">{t('review.date')}</th>
          <th className="py-1 text-left font-normal">{t('log.account')}</th>
          <th className="py-1 text-right font-normal">{t('log.value')}</th>
          <th className="py-1 text-right font-normal">{t('log.change')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.accountId}:${r.date}`} className="border-t border-slate-800">
            <td className="py-1.5 text-slate-400">
              {r.date}
              {r.backfilled && <span className="ml-1 text-[10px] text-sky-500">{t('day.backfilledTag')}</span>}
            </td>
            <td className="py-1.5 text-slate-500">
              {r.accountId === 'cn' ? t('market.CN') : r.accountId === 'us' ? t('market.US') : r.accountId}
            </td>
            <td className="py-1.5 text-right text-slate-200">
              {(r.to / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </td>
            <td
              className={`py-1.5 text-right ${
                r.delta === null ? 'text-slate-600' : r.delta >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {r.delta === null
                ? t('log.first')
                : `${r.delta >= 0 ? '+' : ''}${(r.delta / 100).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}${r.deltaPct !== null ? ` (${(r.deltaPct * 100).toFixed(2)}%)` : ''}`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
