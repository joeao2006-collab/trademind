import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import { saveNetWorth } from '../../core/db/days'
import { getBenchmarkValues, setPrimaryBenchmark } from '../../core/db/benchmarks'
import { getLatestHoldings, saveHoldingsSnapshot, weekStartOf } from '../../core/db/holdings'
import type { MarketId } from '../../core/calendar/markets'
import { clampDate, localDateString, netWorthDateWindow, shiftYear } from '../../core/domain/dates'
import { DateField } from '../../components/DateField'
import { GridEditor, type GridColumn } from './GridEditor'
import { NetWorthLog } from '../ledger/NetWorthLog'
import { CashFlowPanel } from '../ledger/CashFlowPanel'

/** The weekly review: fill gaps, import a benchmark, record holdings. */
export function WeeklyReview({ now }: { now: Date }) {
  const { t } = useTranslation()
  const accounts = useLiveQuery(() => db.accounts.filter((a) => a.active).toArray(), [])
  const benchmarks = useLiveQuery(() => db.benchmarks.toArray(), [])
  const [notice, setNotice] = useState<string | null>(null)

  const weekStart = weekStartOf(localDateString(now))

  if (!accounts || !benchmarks) return <p className="text-sm text-slate-500">…</p>

  return (
    <div className="space-y-8">
      <NetWorthBackfill accounts={accounts} now={now} onNotice={setNotice} />

      <section className="space-y-3 rounded-lg bg-slate-900 p-4">
        <h3 className="text-sm font-medium text-slate-200">{t('review.benchmark')}</h3>
        <p className="text-xs text-slate-500">{t('review.benchmarkHint')}</p>
        <BenchmarkPicker benchmarks={benchmarks} />
        <BenchmarkGrid benchmarks={benchmarks} now={now} onNotice={setNotice} />
      </section>

      <CashFlowPanel now={now} />

      <HoldingsEditor accounts={accounts} weekStart={weekStart} onNotice={setNotice} />

      <section className="space-y-3 rounded-lg bg-slate-900 p-4">
        <h3 className="text-sm font-medium text-slate-200">{t('log.title')}</h3>
        <NetWorthLog />
      </section>

      {notice && <p className="text-xs text-emerald-400">{notice}</p>}
    </div>
  )
}

function NetWorthBackfill({
  accounts,
  now,
  onNotice,
}: {
  accounts: { id: string; name: string; currency: string }[]
  now: Date
  onNotice: (s: string) => void
}) {
  const { t } = useTranslation()
  const window = netWorthDateWindow(now)
  const [date, setDate] = useState(window.max)
  const [values, setValues] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  return (
    <section className="space-y-3 rounded-lg bg-slate-900 p-4">
      <h3 className="text-sm font-medium text-slate-200">{t('review.netWorth')}</h3>
      <p className="text-xs text-slate-500">{t('review.netWorthBackfillHint')}</p>

      <div className="block">
        <span className="text-xs text-slate-500">{t('review.date')}</span>
        <DateField
          ariaLabel={t('review.date')}
          value={date}
          min={window.min}
          max={window.max}
          className="mt-1"
          onChange={(next) => {
            // An empty value can happen when the native picker is cleared;
            // keep the last valid date rather than rendering a blank input.
            setDate(next ? clampDate(next, window) : window.max)
            setError(null)
          }}
        />
        <span className="mt-1 block text-[11px] text-slate-600">
          {window.min} — {window.max}
        </span>
      </div>

      {date !== window.max && <p className="text-[11px] text-sky-400">{t('review.willBeBackfilled')}</p>}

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

      {error && <p className="text-xs text-red-400">{error}</p>}

      <button
        type="button"
        onClick={async () => {
          const perAccount = accounts
            .filter((a) => values[a.id])
            .map((a) => ({ accountId: a.id, value: Math.round(Number(values[a.id]) * 100) }))
          const result = await saveNetWorth(date, { perAccount })
          if (!result.ok) {
            setError(
              result.error === 'too-old'
                ? t('review.netWorthTooOld')
                : result.error === 'future-date'
                  ? t('review.netWorthFuture')
                  : t('review.nothingToSave'),
            )
            return
          }
          setValues({})
          setError(null)
          onNotice(t('review.saved'))
        }}
        className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
      >
        {t('actions.save')}
      </button>
    </section>
  )
}

function BenchmarkPicker({
  benchmarks,
}: {
  benchmarks: { id: string; name: string; market: MarketId; primaryFor: MarketId | null }[]
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-2">
      {(['CN', 'US'] as MarketId[]).map((market) => (
        <label key={market} className="flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">{t(`market.${market}`)}</span>
          <select
            aria-label={`${t('review.primary')} ${t(`market.${market}`)}`}
            value={benchmarks.find((b) => b.primaryFor === market)?.id ?? ''}
            onChange={(e) => void setPrimaryBenchmark(market, e.target.value)}
            className="rounded-lg bg-slate-950 px-2 py-1.5 text-xs"
          >
            <option value="" disabled>
              —
            </option>
            {benchmarks
              .filter((b) => b.market === market)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {t(b.name)}
                </option>
              ))}
          </select>
        </label>
      ))}
    </div>
  )
}

const benchmarkColumns: GridColumn[] = [
  { key: 'date', label: '日期', type: 'date', flex: 1.3 },
  { key: 'close', label: '收盤', placeholder: '3450.12', type: 'number', flex: 1 },
]

/**
 * Grid-based benchmark entry. Existing rows are loaded newest-first so a user
 * can append a few days at a time.
 */
function BenchmarkGrid({
  benchmarks,
  now,
  onNotice,
}: {
  benchmarks: { id: string; name: string }[]
  now: Date
  onNotice: (s: string) => void
}) {
  const { t } = useTranslation()
  const [benchmarkId, setBenchmarkId] = useState(benchmarks[0]?.id ?? '')
  const [rows, setRows] = useState<string[][]>([])
  const today = localDateString(now)
  const columns = benchmarkColumns.map((c) =>
    c.type === 'date' ? { ...c, min: shiftYear(today, -5), max: today } : c,
  )

  const existing = useLiveQuery(() => getBenchmarkValues(benchmarkId), [benchmarkId])

  useEffect(() => {
    if (!existing) return
    setRows(existing.slice(-5).map((r) => [r.date, String(r.close)]))
  }, [existing])

  return (
    <div className="space-y-2">
      <select
        aria-label={t('review.importTarget')}
        value={benchmarkId}
        onChange={(e) => setBenchmarkId(e.target.value)}
        className="w-full rounded-lg bg-slate-950 px-2 py-1.5 text-xs"
      >
        {benchmarks.map((b) => (
          <option key={b.id} value={b.id}>
            {t(b.name)}
          </option>
        ))}
      </select>

      <GridEditor
        columns={columns}
        initial={rows}
        onChange={setRows}
        addLabel={t('review.addRow')}
      />

      <button
        type="button"
        onClick={async () => {
          const valid = rows
            .map(([date, close]) => ({ date: date?.trim(), close: Number(close) }))
            .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(r.close))
          if (valid.length === 0) {
            onNotice(t('review.nothingToSave'))
            return
          }
          await db.benchmarkValues.bulkPut(
            valid.map((r) => ({ benchmarkId, date: r.date, close: r.close, changePct: null })),
          )
          onNotice(t('review.savedRows', { n: valid.length }))
        }}
        className="touch-target rounded-lg bg-slate-700 px-4 py-2 text-sm text-white"
      >
        {t('actions.save')}
      </button>
    </div>
  )
}

function HoldingsEditor({
  accounts,
  weekStart,
  onNotice,
}: {
  accounts: { id: string; name: string }[]
  weekStart: string
  onNotice: (s: string) => void
}) {
  const { t } = useTranslation()
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const latest = useLiveQuery(() => getLatestHoldings(accountId), [accountId])
  const [rows, setRows] = useState<string[][]>([])

  useEffect(() => {
    if (latest) setRows(latest.items.map((i) => [i.name, String(i.weightPct)]))
  }, [latest])

  const items = rows
    .map(([name, weight]) => ({ name: (name ?? '').trim(), weightPct: Number(weight) || 0 }))
    .filter((i) => i.name.length > 0)
  const weight = items.reduce((s, i) => s + i.weightPct, 0)

  return (
    <section className="space-y-3 rounded-lg bg-slate-900 p-4">
      <h3 className="text-sm font-medium text-slate-200">{t('review.holdings')}</h3>
      <p className="text-xs text-slate-500">{t('review.holdingsHint')}</p>
      <select
        aria-label={t('review.account')}
        value={accountId}
        onChange={(e) => setAccountId(e.target.value)}
        className="w-full rounded-lg bg-slate-950 px-2 py-1.5 text-xs"
      >
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {t(a.name)}
          </option>
        ))}
      </select>
      {latest && latest.weekStart !== weekStart && (
        <p className="text-[11px] text-slate-500">{t('review.lastSnapshot', { week: latest.weekStart })}</p>
      )}

      <GridEditor
        columns={[
          { key: 'name', label: '名稱', placeholder: '台積電', flex: 2 },
          { key: 'weight', label: '權重 %', placeholder: '30', type: 'number', flex: 1 },
        ]}
        initial={rows}
        onChange={setRows}
        addLabel={t('review.addRow')}
      />

      {items.length > 0 && (
        <p className={`text-[11px] ${weight > 100 ? 'text-red-400' : 'text-slate-500'}`}>
          {t('review.totalWeight', { total: weight.toFixed(1) })}
        </p>
      )}

      <button
        type="button"
        onClick={async () => {
          if (items.length === 0) {
            onNotice(t('review.nothingToSave'))
            return
          }
          await saveHoldingsSnapshot({
            accountId,
            weekStart,
            items,
            cashPct: weight < 100 ? 100 - weight : null,
            note: null,
          })
          onNotice(t('review.saved'))
        }}
        className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
      >
        {t('actions.save')}
      </button>
    </section>
  )
}
