import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { getEventsForDate, overrideColor } from '../../core/db/days'
import type { DayColor, Market } from '../../core/domain/types'
import type { DayCell } from '../../core/calendar/dayCell'
import { useState } from 'react'

/**
 * Read-only day detail. Recording happens on the Today card; from here the user
 * may override the color (with a mandatory reason, appended as a revision) or
 * add a reflection. This sheet never deletes events.
 */
export function DaySheet({ cell, onClose }: { cell: DayCell; onClose: () => void }) {
  const { t } = useTranslation()
  const [override, setOverride] = useState<DayColor | null>(null)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  const events = useLiveQuery(
    async () => {
      const [cn, us] = await Promise.all([
        getEventsForDate('CN', cell.date),
        getEventsForDate('US', cell.date),
      ])
      return [...cn, ...us]
    },
    [cell.date],
  )

  const isNeutral = cell.state === 'nonTrading' || cell.state === 'preTracking'
  const market: Market = cell.markets[0] ?? 'US'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={cell.date}
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-slate-950 p-5 ring-1 ring-slate-800 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <p className="text-xs text-slate-500">{cell.date}</p>
            <h2 className="text-lg font-semibold">{t(`day.${cell.state}`)}</h2>
            {cell.backfilled && <p className="mt-1 text-[11px] text-sky-400">{t('day.backfilledTag')}</p>}
          </div>
          <button type="button" onClick={onClose} className="touch-target rounded-lg px-3 text-slate-400 hover:text-white">
            ✕
          </button>
        </div>

        {isNeutral ? (
          <p className="text-sm text-slate-400">{t('day.neutralHint')}</p>
        ) : (
          <div className="space-y-4">
            {events && events.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-wide text-slate-500">{t('day.events')}</p>
                {events.map((e) => (
                  <div key={e.id} className="rounded-lg bg-slate-900 px-3 py-2 text-sm">
                    <span className={e.kind === 'red' ? 'text-red-400' : 'text-yellow-400'}>{t(`day.${e.kind}`)}</span>
                    {e.reasonCode && <span className="ml-2 text-xs text-slate-500">{e.reasonCode}</span>}
                    {e.severity !== null && <span className="ml-2 text-xs text-slate-500">★{e.severity}</span>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-amber-400">{t('day.unexplainedTag')}</p>
            )}

            <div className="space-y-2">
              <p className="text-sm text-slate-300">{t('day.overrideHint')}</p>
              <div className="grid grid-cols-3 gap-2">
                {(['green', 'yellow', 'red'] as DayColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setOverride(c)}
                    aria-pressed={override === c}
                    className={`touch-target rounded-lg py-3 text-sm text-white ${
                      c === 'green' ? 'bg-day-green' : c === 'yellow' ? 'bg-day-yellow' : 'bg-day-red'
                    } ${override === c ? 'ring-2 ring-white' : 'opacity-70'}`}
                  >
                    {t(`day.${c}`)}
                  </button>
                ))}
              </div>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                className="w-full rounded-lg bg-slate-900 p-3 text-sm"
                placeholder={t('day.overrideReasonPlaceholder')}
              />
              <button
                type="button"
                disabled={!override || reason.trim().length === 0 || saving}
                onClick={async () => {
                  if (!override) return
                  setSaving(true)
                  try {
                    await overrideColor(market, cell.date, override, reason)
                    onClose()
                  } finally {
                    setSaving(false)
                  }
                }}
                className="touch-target w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
              >
                {t('actions.save')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
