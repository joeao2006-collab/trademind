import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import { saveNetWorth } from '../../core/db/days'

/**
 * Per-account net worth entry for one date. Values are entered in each
 * account's own currency and stored as integer minor units.
 */
export function NetWorthEntry({
  date,
  onDone,
}: {
  date: string
  onDone: () => void
}) {
  const { t } = useTranslation()
  const accounts = useLiveQuery(() => db.accounts.filter((a) => a.active).toArray(), [])
  const existing = useLiveQuery(() => db.netWorthEntries.where('date').equals(date).toArray(), [date])
  const [values, setValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (existing) {
      setValues(Object.fromEntries(existing.map((n) => [n.accountId, String(n.value / 100)])))
    }
  }, [existing])

  if (!accounts) return null

  return (
    <div className="space-y-3 rounded-lg bg-slate-900 p-4">
      <p className="text-sm text-slate-300">{t('day.netWorthHint')}</p>
      {accounts.map((acc) => (
        <label key={acc.id} className="block">
          <span className="text-xs text-slate-500">
            {t(acc.name)} ({acc.currency})
          </span>
          <input
            type="number"
            inputMode="decimal"
            value={values[acc.id] ?? ''}
            onChange={(e) => setValues({ ...values, [acc.id]: e.target.value })}
            className="mt-1 w-full rounded-lg bg-slate-950 px-3 py-2 text-sm"
            placeholder="0"
          />
        </label>
      ))}
      <div className="flex gap-2">
        <button type="button" onClick={onDone} className="touch-target rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-300">
          {t('actions.cancel')}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true)
            try {
              const perAccount = accounts
                .filter((a) => values[a.id] !== undefined && values[a.id] !== '')
                .map((a) => ({ accountId: a.id, value: Math.round(Number(values[a.id]) * 100) }))
              // `backfilled` is derived from the date by saveNetWorth itself.
              await saveNetWorth(date, { perAccount })
              onDone()
            } finally {
              setSaving(false)
            }
          }}
          className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {t('actions.save')}
        </button>
      </div>
    </div>
  )
}
