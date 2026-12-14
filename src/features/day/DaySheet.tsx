import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import {
  getEventsForDate,
  getNetWorthOnDate,
  getRevisionHistory,
  overrideColor,
} from '../../core/db/days'
import { appDateTimeString } from '../../core/domain/dates'
import type { DayColor, Market } from '../../core/domain/types'
import type { DayCell } from '../../core/calendar/dayCell'

/**
 * Day detail. Shows the day's conduct, events, that day's return and any
 * revisions. Changing the color is a small, secondary action at the bottom —
 * and it is disabled for past days (see `isEditable`).
 */
export function DaySheet({ cell, onClose }: { cell: DayCell; onClose: () => void }) {
  const { t } = useTranslation()
  const [override, setOverride] = useState<DayColor | null>(null)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  const market: Market = cell.markets[0] ?? 'US'
  const isNeutral = cell.state === 'nonTrading' || cell.state === 'preTracking'

  const events = useLiveQuery(() => getEventsForDate(market, cell.date), [market, cell.date])
  const revisions = useLiveQuery(() => getRevisionHistory(market, cell.date), [market, cell.date])
  const returns = useLiveQuery(async () => {
    const accounts = await db.accounts.filter((a) => a.active).toArray()
    const rows = await Promise.all(accounts.map((a) => getNetWorthOnDate(a.id, cell.date)))
    return rows.filter((r): r is NonNullable<typeof r> => r !== null)
  }, [cell.date])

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
            <p className="text-xs text-slate-500">{t(`market.${market}`)} · {cell.date}</p>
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
          <div className="space-y-5">
            <section>
              <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">{t('day.returnTitle')}</p>
              {!returns ? (
                <p className="text-sm text-slate-500">…</p>
              ) : returns.length === 0 ? (
                <p className="text-sm text-slate-500">{t('day.noNetWorth')}</p>
              ) : (
                <div className="space-y-2">
                  {returns.map((r) => (
                    <div key={r.accountId} className="text-sm">
                      <div className="flex items-baseline justify-between">
                        <span className="text-slate-400">{t(`market.${accountOf(r.accountId)}`)}</span>
                        <span className="text-slate-200">
                          {(r.value / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-slate-600">
                          {r.carried ? t('day.carriedFrom', { date: r.asOf }) : t('day.recordedToday')}
                        </span>
                        <span
                          className={
                            r.change === null
                              ? 'text-slate-600'
                              : r.change >= 0
                                ? 'text-emerald-400'
                                : 'text-red-400'
                          }
                        >
                          {r.change === null
                            ? t('day.noPrevious')
                            : `${r.change >= 0 ? '+' : ''}${(r.change / 100).toLocaleString(undefined, {
                                maximumFractionDigits: 2,
                              })}${r.changePct !== null ? ` (${(r.changePct * 100).toFixed(2)}%)` : ''}`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">{t('day.events')}</p>
              {events && events.length > 0 ? (
                <div className="space-y-2">
                  {events.map((e) => (
                    <div key={e.id} className="rounded-lg bg-slate-900 px-3 py-2 text-sm">
                      <span className={e.kind === 'red' ? 'text-red-400' : 'text-yellow-400'}>
                        {t(`day.${e.kind}`)}
                      </span>
                      {e.reasonCode && <span className="ml-2 text-xs text-slate-500">{e.reasonCode}</span>}
                      {e.severity !== null && <span className="ml-2 text-xs text-slate-500">★{e.severity}</span>}
                      {e.description && <p className="mt-1 text-xs text-slate-400">{e.description}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-amber-400">{t('day.unexplainedTag')}</p>
              )}
            </section>

            {revisions && revisions.length > 0 && (
              <section>
                <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">{t('day.history')}</p>
                <div className="space-y-1 text-xs text-slate-500">
                  {revisions.map((r) => (
                    <div key={r.id}>
                      {appDateTimeString(new Date(r.at))} · {t('day.revised')}
                      {r.reason ? ` — ${r.reason}` : ''}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {cell.editable ? (
              <section className="border-t border-slate-800 pt-4">
                <details>
                  <summary className="cursor-pointer text-sm text-slate-400 hover:text-slate-300">
                    {t('day.changeColor')}
                  </summary>
                  <div className="mt-3 space-y-2">
                    <p className="text-xs text-slate-500">{t('day.overrideHint')}</p>
                    <div className="grid grid-cols-3 gap-2">
                      {(['green', 'yellow', 'red'] as DayColor[]).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setOverride(c)}
                          aria-pressed={override === c}
                          className={`touch-target rounded-lg py-2.5 text-sm text-white ${
                            c === 'green' ? 'bg-day-green' : c === 'yellow' ? 'bg-day-yellow' : 'bg-day-red'
                          } ${override === c ? 'ring-2 ring-white' : 'opacity-60'}`}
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
                      className="touch-target w-full rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
                    >
                      {t('actions.save')}
                    </button>
                  </div>
                </details>
              </section>
            ) : (
              <p className="border-t border-slate-800 pt-4 text-xs text-slate-500">{t('day.pastLocked')}</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function accountOf(accountId: string): string {
  return accountId === 'cn' ? 'CN' : accountId === 'us' ? 'US' : accountId
}
