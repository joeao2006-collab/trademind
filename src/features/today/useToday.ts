import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../../core/db/db'
import { HOLIDAY_CONFIG } from '../../core/calendar/holidays'
import { isTradingDay } from '../../core/domain/calendar'
import {
  computePromptness,
  resolveTargetSession,
  type SessionResolution,
} from '../../core/calendar/markets'
import type { MarketId } from '../../core/calendar/markets'
import type { MarketDayRow } from '../../core/db/schema'

export interface TodayMarket {
  market: MarketId
  session: SessionResolution
  record: MarketDayRow | null
  /** Hours since the session closed at the time of render. */
  hoursSinceClose: number
  /** Would recording now count as backfilled? */
  willBeBackfilled: boolean
}

export interface TodayData {
  markets: TodayMarket[]
  backfillGraceHours: number
  /** Markets whose most-recent session is not yet recorded. */
  pending: MarketId[]
}

/**
 * The single entry surface: for each market, the session to record is the
 * market's most recently closed one. No clock setting; no per-market forms.
 */
export function useToday(now: Date): TodayData | undefined {
  const profile = useLiveQuery(() => db.profile.get('default'), [])
  const accounts = useLiveQuery(() => db.accounts.toArray(), [])

  const sessions = useMemo(() => {
    const isTrading = (date: string) => isTradingDay(date, HOLIDAY_CONFIG)
    const markets: MarketId[] = (accounts ?? []).filter((a) => a.active).map((a) => a.market)
    const unique = [...new Set(markets)]
    return unique.map((market) => ({
      market,
      session: resolveTargetSession(market, now, isTrading),
    }))
  }, [accounts, now])

  const keys = sessions.map((s) => [s.market, s.session.date] as [string, string])
  const records = useLiveQuery(async () => {
    if (keys.length === 0) return []
    return Promise.all(keys.map(([market, date]) => db.marketDays.get([market, date])))
  }, [keys.map((k) => k.join(':')).join('|')])

  return useMemo(() => {
    if (!profile || !accounts || !records) return undefined
    const graceHours = profile.backfillGraceHours

    const markets: TodayMarket[] = sessions.map((s, i) => {
      const promptness = computePromptness(now, s.session.closedAt, graceHours)
      return {
        market: s.market,
        session: s.session,
        record: records[i] ?? null,
        hoursSinceClose: promptness.hoursSinceClose,
        willBeBackfilled: promptness.backfilled,
      }
    })

    return {
      markets,
      backfillGraceHours: graceHours,
      pending: markets.filter((m) => !m.record || !m.record.answered).map((m) => m.market),
    }
  }, [profile, accounts, records, sessions, now])
}
