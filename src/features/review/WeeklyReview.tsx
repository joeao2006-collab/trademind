import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import { saveNetWorth } from '../../core/db/days'
import { importBenchmarkCsv, setPrimaryBenchmark } from '../../core/db/benchmarks'
import {
  getLatestHoldings,
  parseHoldings,
  saveHoldingsSnapshot,
  totalWeight,
  weekStartOf,
} from '../../core/db/holdings'
import type { MarketId } from '../../core/calendar/markets'

/** The weekly review: fill gaps, import a benchmark, record holdings. */
export function WeeklyReview({ now }: { now: Date }) {
  const { t } = useTranslation()
  const accounts = useLiveQuery(() => db.accounts.filter((a) => a.active).toArray(), [])
  const benchmarks = useLiveQuery(() => db.benchmarks.toArray(), [])
  const [notice, setNotice] = useState<string | null>(null)

  const weekStart = weekStartOf(now.toISOString().slice(0, 10))

  // Last 7 calendar days, newest first, for net-worth backfill.
  const recentDates = useMemo(() => {
    const out: string[] = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getTime())
      d.setDate(d.getDate() - i)
      out.push(d.toISOString().slice(0, 10))
    }
    return out
  }, [now])

  if (!accounts || !benchmarks) return <p className="text-sm text-slate-500">…</p>

  return (
    <div className="space-y-8">
      <NetWorthBackfill accounts={accounts} dates={recentDates} onNotice={setNotice} />

      <section className="space-y-3 rounded-lg bg-slate-900 p-4">
        <h3 className="text-sm font-medium text-slate-200">{t('review.benchmark')}</h3>
        <p className="text-xs text-slate-500">{t('review.benchmarkHint')}</p>
        <BenchmarkPicker benchmarks={benchmarks} />
        <BenchmarkImporter benchmarks={benchmarks} onNotice={setNotice} />
      </section>

      <HoldingsEditor accounts={accounts} weekStart={weekStart} onNotice={setNotice} />

      {notice && <p className="text-xs text-emerald-400">{notice}</p>}
    </div>
  )
}

function NetWorthBackfill({
  accounts,
  dates,
  onNotice,
}: {
  accounts: { id: string; name: string; currency: string }[]
  dates: string[]
  onNotice: (s: string) => void
}) {
  const { t } = useTranslation()
  const [date, setDate] = useState(dates[0])
  const [values, setValues] = useState<Record<string, string>>({})

  return (
    <section className="space-y-3 rounded-lg bg-slate-900 p-4">
      <h3 className="text-sm font-medium text-slate-200">{t('review.netWorth')}</h3>
      <label className="block">
        <span className="text-xs text-slate-500">{t('review.date')}</span>
        <select
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 w-full rounded-lg bg-slate-950 px-3 py-2 text-sm"
        >
          {dates.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>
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
      <button
        type="button"
        onClick={async () => {
          const perAccount = accounts
            .filter((a) => values[a.id])
            .map((a) => ({ accountId: a.id, value: Math.round(Number(values[a.id]) * 100) }))
          if (perAccount.length === 0) return
          await saveNetWorth(date, { perAccount, backfilled: true })
          setValues({})
          onNotice(t('review.saved'))
        }}
        className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
      >
        {t('actions.save')}
      </button>
    </section>
  )
}

function BenchmarkPicker({ benchmarks }: { benchmarks: { id: string; name: string; market: MarketId; primaryFor: MarketId | null }[] }) {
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

function BenchmarkImporter({
  benchmarks,
  onNotice,
}: {
  benchmarks: { id: string; name: string }[]
  onNotice: (s: string) => void
}) {
  const { t } = useTranslation()
  const [benchmarkId, setBenchmarkId] = useState(benchmarks[0]?.id ?? '')
  const [text, setText] = useState('')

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
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        placeholder={'2026-03-02,3450.12\n2026-03-03,3470.55'}
        className="w-full rounded-lg bg-slate-950 p-3 font-mono text-xs"
      />
      <button
        type="button"
        onClick={async () => {
          if (!benchmarkId || !text.trim()) return
          const r = await importBenchmarkCsv(benchmarkId, text)
          setText('')
          onNotice(t('review.importedRows', { written: r.written, skipped: r.skipped }))
        }}
        className="touch-target rounded-lg bg-slate-700 px-4 py-2 text-sm text-white"
      >
        {t('review.importBenchmark')}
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
  const [text, setText] = useState('')

  const items = parseHoldings(text)
  const weight = totalWeight(items)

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
        <p className="text-[11px] text-slate-500">
          {t('review.lastSnapshot', { week: latest.weekStart })}
        </p>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder={'台積電, 30\n現金, 40'}
        className="w-full rounded-lg bg-slate-950 p-3 font-mono text-xs"
      />
      {items.length > 0 && (
        <p className={`text-[11px] ${weight > 100 ? 'text-red-400' : 'text-slate-500'}`}>
          {t('review.totalWeight', { total: weight.toFixed(1) })}
        </p>
      )}
      <button
        type="button"
        onClick={async () => {
          if (items.length === 0) return
          await saveHoldingsSnapshot({
            accountId,
            weekStart,
            items,
            cashPct: weight < 100 ? 100 - weight : null,
            note: null,
          })
          setText('')
          onNotice(t('review.saved'))
        }}
        className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
      >
        {t('actions.save')}
      </button>
    </section>
  )
}
