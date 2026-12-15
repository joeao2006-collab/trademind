import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { db } from '../../core/db/db'
import { appYear } from '../../core/domain/dates'
import { computeTrialMetrics } from '../../core/domain/trialMetrics'
import type { MarketId } from '../../core/calendar/markets'
import {
  MIN_SAMPLE_N,
  aggregateAttribution,
  type Cohort,
  type Horizon,
} from '../../core/domain/attribution'
import { carryForward, coverageRatio, periodReturns, type Granularity } from '../../core/domain/series'
import {
  benchmarkTwrAligned,
  splitPrincipalAndGains,
  twrSeries,
} from '../../core/domain/principal'
import type { BucketStats, DayColor } from '../../core/domain/types'
import { analyticsRange, buildMarketAnalytics, tradingDays } from './buildAnalytics'

const MARKETS: MarketId[] = ['CN', 'US']
const HORIZONS: Horizon[] = [1, 5, 20]
const GRANULARITIES: Granularity[] = ['week', 'month', 'year']

export function AnalyticsPage({ now }: { now: Date }) {
  const { t } = useTranslation()
  const [market, setMarket] = useState<MarketId>('CN')
  const [granularity, setGranularity] = useState<Granularity>('month')
  const [horizon, setHorizon] = useState<Horizon>(5)
  const [year, setYear] = useState(() => appYear(now))
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all')

  const netWorth = useLiveQuery(() => db.netWorthEntries.toArray(), [])
  const marketDays = useLiveQuery(() => db.marketDays.toArray(), [])
  const benchmarks = useLiveQuery(() => db.benchmarks.toArray(), [])
  const benchmarkValues = useLiveQuery(() => db.benchmarkValues.toArray(), [])
  const cashFlows = useLiveQuery(() => db.cashFlows.toArray(), [])
  const accounts = useLiveQuery(() => db.accounts.toArray(), [])

  const primary = benchmarks?.find((b) => b.primaryFor === market)
  const accountId = market === 'CN' ? 'cn' : 'us'

  const analytics = useMemo(() => {
    if (!netWorth || !marketDays || !benchmarkValues) return undefined
    const { from, to } = analyticsRange(netWorth, marketDays, now)
    // Extend the window back far enough that carry-forward has a base, then
    // narrow it to the selected year/month.
    const days = tradingDays(market, from, to)
    const base = buildMarketAnalytics({
      market,
      accountId,
      days,
      netWorth,
      benchmark: primary ? benchmarkValues.filter((v) => v.benchmarkId === primary.id) : [],
      marketDays: marketDays.filter((d) => d.market === market),
    })

    const inRange = (date: string) =>
      date.startsWith(`${year}-`) && (monthFilter === 'all' || date.slice(5, 7) === String(monthFilter).padStart(2, '0'))
    const keep = base.dates.map(inRange)
    const firstKept = keep.indexOf(true)
    const emptyCohorts = { overridden: [], unexplained: [], revised: [] }
    if (firstKept === -1) {
      return { ...base, dates: [], account: [], benchmark: [], colors: [], cohorts: emptyCohorts }
    }
    // Keep one prior point so the first visible day still has a base value.
    const start = Math.max(0, firstKept - 1)
    const slice = <T,>(arr: T[]) => arr.filter((_, i) => i >= start && keep[i])
    return {
      ...base,
      dates: slice(base.dates),
      account: slice(base.account),
      benchmark: slice(base.benchmark),
      colors: slice(base.colors),
      cohorts: {
        overridden: slice(base.cohorts.overridden),
        unexplained: slice(base.cohorts.unexplained),
        revised: slice(base.cohorts.revised),
      },
    }
  }, [netWorth, marketDays, benchmarkValues, primary, market, accountId, now, year, monthFilter])

  const years = useMemo(() => {
    if (!netWorth) return [appYear(now)]
    const ys = new Set(netWorth.map((n) => Number(n.date.slice(0, 4))))
    ys.add(appYear(now))
    return [...ys].sort()
  }, [netWorth, now])

  if (!analytics) return <p className="text-sm text-slate-500">…</p>

  const hasAccount = analytics.account.some((v) => v !== null)
  if (!hasAccount) {
    return <p className="text-sm text-slate-400">{t('analytics.noData')}</p>
  }

  // Charts use a carried-forward series so the line is flat between records
  // instead of jumping only on the days a value was entered.
  const accountCarried = carryForward(
    analytics.dates,
    analytics.dates.flatMap((date, i) =>
      analytics.account[i] !== null ? [{ date, value: analytics.account[i] as number }] : [],
    ),
  ).map((p) => p.value)
  const benchmarkCarried = analytics.hasBenchmark
    ? carryForward(
        analytics.dates,
        analytics.dates.flatMap((date, i) =>
          analytics.benchmark[i] !== null ? [{ date, value: analytics.benchmark[i] as number }] : [],
        ),
      ).map((p) => p.value)
    : []

  // Cash flows for this account only; transfers out are withdrawals for it.
  const accountFlows = (cashFlows ?? [])
    .filter((f) => f.accountId === accountId)
    .map((f) => ({ date: f.date, amount: f.amount }))
  const initialCapital = (accounts ?? []).find((a) => a.id === accountId)?.initialCapital ?? 0

  // The curve is time-weighted so a deposit does not read as profit.
  const twr = twrSeries(analytics.dates, accountCarried, accountFlows)
  const aligned = benchmarkTwrAligned(twr, benchmarkCarried, analytics.dates)
  const principalSplit = splitPrincipalAndGains(
    analytics.dates,
    accountCarried,
    accountFlows,
    initialCapital,
  )
  const latestSplit = principalSplit[principalSplit.length - 1]
  const periods = periodReturns(analytics.dates, analytics.account, granularity)

  // A fixed, sensible axis: pad the real range, and never collapse to an
  // arbitrary 0–400% when every value is zero (or there is only one point).
  const yDomain: [number, number] = (() => {
    const vals = aligned.flatMap((p) => [p.twr, p.benchmark]).filter((v): v is number => v !== null && Number.isFinite(v))
    if (vals.length === 0) return [-0.01, 0.01]
    const min = Math.min(0, ...vals)
    const max = Math.max(0, ...vals)
    const span = max - min
    if (span < 0.005) return [-0.005, 0.005]
    const pad = span * 0.1
    return [min - pad, max + pad]
  })()
  const attribution = aggregateAttribution({
    tradingDates: analytics.dates,
    account: analytics.account,
    benchmark: analytics.benchmark,
    colors: analytics.colors,
    cohorts: analytics.cohorts,
    horizon,
  })

  // Trial metrics over the selected range, for this market. `analytics.dates`
  // carries one extra pre-range day for chart continuity, so filter it out
  // before counting trading days.
  const trial = computeTrialMetrics({
    tradingDates: analytics.dates.filter(
      (d) => d.startsWith(`${year}-`) && (monthFilter === 'all' || d.slice(5, 7) === String(monthFilter).padStart(2, '0')),
    ),
    rows: (marketDays ?? []).filter((d) => d.market === market),
  })

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2">
        <Segmented
          label={t('calendar.market')}
          options={MARKETS.map((m) => ({ value: m, label: t(`market.${m}`) }))}
          value={market}
          onChange={setMarket}
        />
        <select
          aria-label={t('calendar.chooseYear')}
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="touch-target rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select
          aria-label={t('calendar.chooseMonth')}
          value={String(monthFilter)}
          onChange={(e) => setMonthFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="touch-target rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm"
        >
          <option value="all">{t('analytics.allMonths')}</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-300">{t('analytics.curve')}</h3>
          <Segmented
            label={t('analytics.granularity')}
            options={GRANULARITIES.map((g) => ({ value: g, label: t(`analytics.${g}`) }))}
            value={granularity}
            onChange={setGranularity}
          />
        </div>

        <div className="mb-2 text-xs text-slate-500">
          {t('analytics.coverage')}: {Math.round(coverageRatio(analytics.account) * 100)}%
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={aligned} margin={{ top: 4, right: 8, bottom: 4, left: -20 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
              <YAxis
                tick={{ fontSize: 10, fill: '#64748b' }}
                tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
                // All-zero data would otherwise auto-scale to a 0–400% axis,
                // which reads as wild performance when nothing has moved yet.
                domain={yDomain}
                allowDecimals
              />
              <Tooltip
                contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', fontSize: 12 }}
                formatter={(v: number) => `${(v * 100).toFixed(2)}%`}
              />
              <Line
                type="monotone"
                dataKey="twr"
                stroke="#34d399"
                dot={false}
                strokeWidth={2}
                name={t('analytics.twr')}
              />
              {analytics.hasBenchmark && (
                <Line
                  type="monotone"
                  dataKey="benchmark"
                  stroke="#60a5fa"
                  dot={false}
                  strokeWidth={2}
                  name={t('analytics.benchmark')}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {latestSplit && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="text-slate-500">
              {t('analytics.principalSplit')}：
            </span>
            <span className="text-slate-300">
              {t('analytics.principal')}{' '}
              {(latestSplit.principal / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
            <span className={latestSplit.gains >= 0 ? 'text-emerald-400' : 'text-red-400'}>
              {t('analytics.gains')}{' '}
              {latestSplit.gains >= 0 ? '+' : ''}
              {(latestSplit.gains / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
          </div>
        )}

        <table className="mt-3 w-full text-xs">
          <thead>
            <tr className="text-slate-500">
              <th className="py-1 text-left font-normal">{t('analytics.granularity')}</th>
              <th className="py-1 text-right font-normal">{t('analytics.curve')}</th>
            </tr>
          </thead>
          <tbody>
            {periods.slice(-12).map((p) => (
              <tr key={p.period} className="border-t border-slate-800">
                <td className="py-1 text-slate-400">{p.period}</td>
                <td className={`py-1 text-right ${p.ret === null ? 'text-slate-600' : p.ret >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {p.ret === null ? '—' : `${(p.ret * 100).toFixed(2)}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-medium text-slate-300">{t('analytics.attribution')}</h3>

        {!analytics.hasBenchmark ? (
          <p className="text-sm text-slate-400">{t('analytics.noBenchmark')}</p>
        ) : !analytics.hasColors ? (
          <p className="text-sm text-slate-400">{t('analytics.insufficient')}</p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Segmented
                label={t('analytics.horizon')}
                options={HORIZONS.map((h) => ({ value: h, label: `${h} ${t('analytics.days')}` }))}
                value={horizon}
                onChange={setHorizon}
              />
            </div>

            <AttributionTable
              rows={(['green', 'yellow', 'red'] as DayColor[]).map((color) => ({
                key: color,
                label: t(`day.${color}`),
                className:
                  color === 'green' ? 'text-emerald-400' : color === 'yellow' ? 'text-yellow-400' : 'text-red-400',
                stats: attribution.buckets[color],
              }))}
              nHeader={t('analytics.n')}
              nEffHeader={t('analytics.nEff')}
              medianHeader={t('analytics.median')}
            />

            {(['overridden', 'unexplained', 'revised'] as Cohort[]).some((c) => attribution.cohorts[c]) && (
              <>
                <h4 className="mt-4 mb-1 text-xs font-medium text-slate-400">{t('analytics.cohorts')}</h4>
                <AttributionTable
                  rows={(['overridden', 'unexplained', 'revised'] as Cohort[]).map((cohort) => ({
                    key: cohort,
                    label: t(`analytics.cohort.${cohort}`),
                    className: 'text-slate-300',
                    stats: attribution.cohorts[cohort],
                  }))}
                  nHeader={t('analytics.n')}
                  nEffHeader={t('analytics.nEff')}
                  medianHeader={t('analytics.median')}
                />
              </>
            )}

            <p className="mt-2 text-[11px] text-slate-500">
              {t('analytics.suppressed', { min: attribution.minSampleN })}
              {attribution.skipped > 0 ? ` ${t('analytics.skipped', { n: attribution.skipped })}` : ''}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{t('analytics.notCausation')}</p>
          </>
        )}
      </section>

      <TrialPanel trial={trial} />
    </div>
  )
}

function TrialPanel({ trial }: { trial: ReturnType<typeof computeTrialMetrics> }) {
  const { t } = useTranslation()
  if (trial.tradingDays === 0) return null

  const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`)
  const seconds = (ms: number | null) => (ms === null ? '—' : `${(ms / 1000).toFixed(1)}`)

  return (
    <section>
      <h3 className="mb-1 text-sm font-medium text-slate-300">{t('analytics.trial.title')}</h3>
      <p className="mb-2 text-[11px] text-slate-500">{t('analytics.trial.hint')}</p>
      <table className="w-full text-xs">
        <tbody>
          <TrialRow
            label={t('analytics.trial.completion')}
            value={pct(trial.completionRate)}
            note={t('analytics.trial.recordedOf', { recorded: trial.recorded, total: trial.tradingDays })}
          />
          <TrialRow
            label={t('analytics.trial.medianSubmit')}
            value={
              trial.medianSubmitMs === null
                ? '—'
                : t('analytics.trial.seconds', { n: seconds(trial.medianSubmitMs) })
            }
          />
          <TrialRow label={t('analytics.trial.backfilled')} value={pct(trial.backfilledRate)} />
          <TrialRow label={t('analytics.trial.unexplained')} value={pct(trial.unexplainedRate)} />
          <TrialRow label={t('analytics.trial.missing')} value={pct(trial.missingRate)} />
        </tbody>
      </table>
    </section>
  )
}

function TrialRow({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <tr className="border-t border-slate-800">
      <td className="py-1 text-slate-400">
        {label}
        {note && <span className="ml-2 text-[10px] text-slate-600">{note}</span>}
      </td>
      <td className="py-1 text-right text-slate-300">{value}</td>
    </tr>
  )
}

function AttributionTable({
  rows,
  nHeader,
  nEffHeader,
  medianHeader,
}: {
  rows: { key: string; label: string; className: string; stats: BucketStats | undefined }[]
  nHeader: string
  nEffHeader: string
  medianHeader: string
}) {
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-slate-500">
          <th className="py-1 text-left font-normal">{''}</th>
          <th className="py-1 text-right font-normal">{nHeader}</th>
          <th className="py-1 text-right font-normal">{nEffHeader}</th>
          <th className="py-1 text-right font-normal">{medianHeader}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-t border-slate-800">
            <td className={`py-1 ${row.className}`}>{row.label}</td>
            <td className="py-1 text-right text-slate-400">{row.stats?.n ?? 0}</td>
            <td className="py-1 text-right text-slate-500">{row.stats?.nEff ?? 0}</td>
            <td className="py-1 text-right text-slate-300">
              {row.stats && row.stats.median !== null ? `${(row.stats.median * 100).toFixed(2)}%` : '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-slate-900 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`touch-target rounded-md px-2.5 text-xs transition ${
            value === o.value ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export { MIN_SAMPLE_N }
