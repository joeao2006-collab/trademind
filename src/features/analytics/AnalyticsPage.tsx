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
import type { MarketId } from '../../core/calendar/markets'
import { MIN_SAMPLE_N, aggregateAttribution, type Horizon } from '../../core/domain/attribution'
import { carryForward, coverageRatio, periodReturns, type Granularity } from '../../core/domain/series'
import {
  benchmarkTwrAligned,
  splitPrincipalAndGains,
  twrSeries,
} from '../../core/domain/principal'
import type { DayColor } from '../../core/domain/types'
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
    if (firstKept === -1) {
      return { ...base, dates: [], account: [], benchmark: [], colors: [] }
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
  const attribution = aggregateAttribution({
    tradingDates: analytics.dates,
    account: analytics.account,
    benchmark: analytics.benchmark,
    colors: analytics.colors,
    horizon,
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

            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-500">
                  <th className="py-1 text-left font-normal">{t('analytics.bucket')}</th>
                  <th className="py-1 text-right font-normal">{t('analytics.n')}</th>
                  <th className="py-1 text-right font-normal">{t('analytics.nEff')}</th>
                  <th className="py-1 text-right font-normal">{t('analytics.median')}</th>
                </tr>
              </thead>
              <tbody>
                {(['green', 'yellow', 'red'] as DayColor[]).map((color) => {
                  const b = attribution.buckets[color]
                  return (
                    <tr key={color} className="border-t border-slate-800">
                      <td className="py-1">
                        <span className={color === 'green' ? 'text-emerald-400' : color === 'yellow' ? 'text-yellow-400' : 'text-red-400'}>
                          {t(`day.${color}`)}
                        </span>
                      </td>
                      <td className="py-1 text-right text-slate-400">{b?.n ?? 0}</td>
                      <td className="py-1 text-right text-slate-500">{b?.nEff ?? 0}</td>
                      <td className="py-1 text-right text-slate-300">
                        {b && b.median !== null
                          ? `${(b.median * 100).toFixed(2)}%`
                          : b
                            ? '—'
                            : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <p className="mt-2 text-[11px] text-slate-500">
              {t('analytics.suppressed', { min: attribution.minSampleN })}
              {attribution.skipped > 0 ? ` ${t('analytics.skipped', { n: attribution.skipped })}` : ''}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{t('analytics.notCausation')}</p>
          </>
        )}
      </section>
    </div>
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
