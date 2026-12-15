import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'

/**
 * Starting capital per account.
 *
 * Without a recorded baseline, the principal/gains split has nothing to compare
 * against; it falls back to treating the first observed balance as principal.
 * Setting it explicitly makes the split exact from day one.
 */
export function InitialCapitalPanel() {
  const { t } = useTranslation()
  const accounts = useLiveQuery(() => db.accounts.filter((a) => a.active).toArray(), [])
  const [values, setValues] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  // Seed the inputs from the database exactly once. Re-seeding on every live
  // update would wipe whatever the user has typed if the query resolves after
  // they start typing (a real race, not just a test artefact).
  const seeded = useRef(false)

  useEffect(() => {
    if (!accounts || seeded.current) return
    seeded.current = true
    setValues(Object.fromEntries(accounts.map((a) => [a.id, String((a.initialCapital ?? 0) / 100)])))
  }, [accounts])

  if (!accounts) return null

  return (
    <section className="space-y-3 rounded-lg bg-slate-900 p-4">
      <h3 className="text-sm font-medium text-slate-200">{t('settings.initialCapital')}</h3>
      <p className="text-xs text-slate-500">{t('settings.initialCapitalHint')}</p>

      {accounts.map((acc) => (
        <label key={acc.id} className="block">
          <span className="text-xs text-slate-500">{t(acc.name)}</span>
          <input
            type="number"
            inputMode="decimal"
            value={values[acc.id] ?? ''}
            onChange={(e) => {
              setValues({ ...values, [acc.id]: e.target.value })
              setSaved(false)
            }}
            className="mt-1 w-full rounded-lg bg-slate-950 px-3 py-2 text-sm"
            placeholder="0"
          />
        </label>
      ))}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={async () => {
            for (const acc of accounts) {
              const raw = values[acc.id]
              if (raw === undefined || raw === '') continue
              await db.accounts.update(acc.id, { initialCapital: Math.round(Number(raw) * 100) })
            }
            setSaved(true)
          }}
          className="touch-target rounded-lg bg-slate-700 px-4 py-2 text-sm text-white hover:bg-slate-600"
        >
          {t('actions.save')}
        </button>
        {saved && <span className="text-xs text-emerald-400">{t('settings.saved')}</span>}
      </div>
    </section>
  )
}
