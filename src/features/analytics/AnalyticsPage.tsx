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
import type { MarketId } from '../../core/calendar/markets'
import { MIN_SAMPLE_N, aggregateAttribution, type Horizon } from '../../core/domain/attribution'
import {
  alignedCumulative,
  coverageRatio,
  cumulativeSeries,
  periodReturns,
  type Granularity,
} from '../../core/domain/series'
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

  const netWorth = useLiveQuery(() => db.netWorthEntries.toArray(), [])
  const marketDays = useLiveQuery(() => db.marketDays.toArray(), [])
  const benchmarks = useLiveQuery(() => db.benchmarks.toArray(), [])
  const benchmarkValues = useLiveQuery(() => db.benchmarkValues.toArray(), [])

  const primary = benchmarks?.find((b) => b.primaryFor === market)
  const accountId = market === 'CN' ? 'cn' : 'us'

  const analytics = useMemo(() => {
    if (!netWorth || !marketDays || !benchmarkValues) return undefined
    const { from, to } = analyticsRange(netWorth, marketDays, now)
    const days = tradingDays(market, from, to)
    return buildMarketAnalytics({
      market,
      accountId,
      days,
      netWorth,
      benchmark: primary ? benchmarkValues.filter((v) => v.benchmarkId === primary.id) : [],
      marketDays: marketDays.filter((d) => d.market === market),
    })
  }, [netWorth, marketDays, benchmarkValues, primary, market, accountId, now])

  if (!analytics) return <p className="text-sm text-slate-500">…</p>

  const hasAccount = analytics.account.some((v) => v !== null)
  if (!hasAccount) {
    return <p className="text-sm text-slate-400">{t('analytics.noData')}</p>
  }

  const accountCumulative = cumulativeSeries(analytics.dates, analytics.account)
  const benchmarkCumulative = analytics.hasBenchmark
    ? cumulativeSeries(analytics.dates, analytics.benchmark)
    : []
  const aligned = analytics.hasBenchmark
    ? alignedCumulative(analytics.dates, analytics.account, analytics.benchmark)
    : []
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
            <LineChart data={accountCumulative} margin={{ top: 4, right: 8, bottom: 4, left: -20 }}>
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
              <Line type="monotone" dataKey="ret" stroke="#34d399" dot={false} strokeWidth={2} name={t('analytics.account')} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {benchmarkCumulative.length > 0 && (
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
                <Line type="monotone" dataKey="account" stroke="#34d399" dot={false} strokeWidth={2} name={t('analytics.account')} />
                <Line type="monotone" dataKey="benchmark" stroke="#60a5fa" dot={false} strokeWidth={2} name={t('analytics.benchmark')} />
              </LineChart>
            </ResponsiveContainer>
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
