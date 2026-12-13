import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import {
  deleteCashFlow,
  deleteTransferGroup,
  getCashFlows,
  saveCashFlow,
  saveTransfer,
} from '../../core/db/cashflows'
import { DateField } from '../../components/DateField'
import { localDateString } from '../../core/domain/dates'

type Mode = 'deposit' | 'withdrawal' | 'transfer'

/** Record deposits, withdrawals and inter-account transfers. */
export function CashFlowPanel({ now }: { now: Date }) {
  const { t } = useTranslation()
  const accounts = useLiveQuery(() => db.accounts.filter((a) => a.active).toArray(), [])
  const flows = useLiveQuery(() => getCashFlows(), [])
  const [mode, setMode] = useState<Mode>('deposit')
  const [accountId, setAccountId] = useState('cn')
  const [toAccountId, setToAccountId] = useState('us')
  const [date, setDate] = useState(() => localDateString(now))
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!accounts || !flows) return <p className="text-sm text-slate-500">…</p>

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? id

  const submit = async () => {
    const value = Math.round(Number(amount) * 100)
    if (!Number.isFinite(value) || value === 0) {
      setError(t('cashFlow.invalidAmount'))
      return
    }
    let result
    if (mode === 'transfer') {
      result = await saveTransfer({ fromAccountId: accountId, toAccountId, date, amount: Math.abs(value) }, now)
    } else {
      result = await saveCashFlow(
        { accountId, date, amount: mode === 'deposit' ? Math.abs(value) : -Math.abs(value), note: note || null },
        now,
      )
    }
    if (!result.ok) {
      setError(result.error === 'future-date' ? t('review.netWorthFuture') : t('cashFlow.invalidAmount'))
      return
    }
    setAmount('')
    setNote('')
    setError(null)
  }

  return (
    <section className="space-y-3 rounded-lg bg-slate-900 p-4">
      <h3 className="text-sm font-medium text-slate-200">{t('cashFlow.title')}</h3>
      <p className="text-xs text-slate-500">{t('cashFlow.hint')}</p>

      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-950 p-1" role="group" aria-label={t('cashFlow.type')}>
        {(['deposit', 'withdrawal', 'transfer'] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => { setMode(m); setError(null) }}
            className={`touch-target rounded-md px-3 text-xs ${
              mode === m ? 'bg-slate-700 text-white' : 'text-slate-400'
            }`}
          >
            {t(`cashFlow.${m}`)}
          </button>
        ))}
      </div>

      <label className="block">
        <span className="text-xs text-slate-500">{t('cashFlow.account')}</span>
        <select
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          className="mt-1 w-full rounded-lg bg-slate-950 px-2 py-2 text-sm"
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {t(a.name)}
            </option>
          ))}
        </select>
      </label>

      {mode === 'transfer' && (
        <label className="block">
          <span className="text-xs text-slate-500">{t('cashFlow.to')}</span>
          <select
            value={toAccountId}
            onChange={(e) => setToAccountId(e.target.value)}
            className="mt-1 w-full rounded-lg bg-slate-950 px-2 py-2 text-sm"
          >
            {accounts
              .filter((a) => a.id !== accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {t(a.name)}
                </option>
              ))}
          </select>
        </label>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-xs text-slate-500">{t('review.date')}</span>
          <DateField
            ariaLabel={t('review.date')}
            value={date}
            max={localDateString(now)}
            className="mt-1"
            onChange={setDate}
          />
        </label>
        <label className="block">
          <span className="text-xs text-slate-500">{t('cashFlow.amount')}</span>
          <input
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 w-full rounded-lg bg-slate-950 px-2 py-2 text-sm"
            placeholder="0"
          />
        </label>
      </div>

      {mode !== 'transfer' && (
        <label className="block">
          <span className="text-xs text-slate-500">{t('cashFlow.note')}</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full rounded-lg bg-slate-950 px-2 py-2 text-sm"
            placeholder={t('cashFlow.notePlaceholder')}
          />
        </label>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}

      <button
        type="button"
        onClick={submit}
        className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
      >
        {t('actions.save')}
      </button>

      {flows.length > 0 && (
        <div className="space-y-1 border-t border-slate-800 pt-3">
          <p className="text-xs uppercase tracking-wide text-slate-500">{t('cashFlow.history')}</p>
          {[...flows].reverse().slice(0, 20).map((f) => (
            <div key={f.id} className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                {f.date} · {t(accountName(f.accountId))}
                {f.note ? ` · ${f.note}` : ''}
              </span>
              <span className="flex items-center gap-2">
                <span className={f.amount >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                  {f.amount >= 0 ? '+' : ''}
                  {(f.amount / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </span>
                <button
                  type="button"
                  aria-label={t('actions.remove')}
                  onClick={() =>
                    void (f.transferGroupId ? deleteTransferGroup(f.transferGroupId) : deleteCashFlow(f.id))
                  }
                  className="text-slate-600 hover:text-red-400"
                >
                  ×
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
