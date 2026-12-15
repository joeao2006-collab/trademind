import type { Transaction } from 'dexie'
import type { Market } from '../domain/types'
import type { MarketDayRow } from './schema'

/**
 * v1 → v2 migration: single-day records become per-market records.
 *
 * A v1 row had ONE worst-wins color for the whole date, with no record of which
 * market produced it. We must not invent a per-market history: assigning a v1
 * red day to both markets would re-create the cross-market contamination the
 * redesign exists to remove, now baked into the analysis record.
 *
 * Rows whose market is known (a single event market) are migrated normally;
 * ambiguous rows are marked `colorSource: 'migrated-ambiguous'` and excluded
 * from per-market attribution. **No day is ever dropped**: when the market
 * cannot be determined at all, the row falls back to US and is flagged
 * ambiguous. Losing a record on upgrade is never an acceptable trade-off.
 */

interface LegacyDayRow {
  date: string
  isTradingDay?: boolean
  marketsOpen?: Market[]
  status?: string
  autoColor?: string | null
  finalColor?: string | null
  overridden?: boolean
  overrideReason?: string | null
  directColor?: string | null
  unexplained?: boolean
  lockedAt?: string | null
  lateEntry?: boolean
  backfilled?: boolean
  note?: string | null
  reflection?: string | null
  updatedAt?: string
}

interface LegacyEventRow {
  id: string
  date: string
  market?: Market
  kind: 'yellow' | 'red'
  severity?: number | null
  tags?: string[]
  description?: string | null
  plannedIntent?: string | null
  gateResults?: unknown
  createdAt?: string
}

/** System reason codes that v1 stored inside the user tag list. */
const LEGACY_REASON_TAGS = new Set([
  'gate-failed',
  'constraint-violated',
  'unplanned',
  'urge-held',
  'urge-cancelled',
  'size-violated',
  'gate',
])

export async function migrateV1toV2(tx: Transaction): Promise<void> {
  const legacyDays = (await tx.table('days').toArray()) as LegacyDayRow[]
  const legacyEvents = (await tx.table('events').toArray()) as LegacyEventRow[]

  const eventsByDate = new Map<string, LegacyEventRow[]>()
  for (const e of legacyEvents) {
    const list = eventsByDate.get(e.date) ?? []
    list.push(e)
    eventsByDate.set(e.date, list)
  }

  const marketDays: MarketDayRow[] = []
  const events: Record<string, unknown>[] = []

  for (const day of legacyDays) {
    const dayEvents = eventsByDate.get(day.date) ?? []
    const markets = new Set<Market>()
    for (const e of dayEvents) if (e.market) markets.add(e.market)
    // Ambiguous if the color could have come from either market.
    const ambiguous = markets.size !== 1

    // Decide which market(s) this v1 row becomes. A v1 row never carried a
    // per-market color, so we cannot always know — but we must NEVER silently
    // drop a day (that is how a user's record disappears on upgrade).
    //
    //   1. events name exactly one market  → that market, unambiguous
    //   2. events name several markets     → keep one row per market, ambiguous
    //   3. no events, but marketsOpen set  → one row per open market, ambiguous
    //   4. nothing at all                  → fall back to US, flagged ambiguous
    //
    // Case 4 used to `continue`, losing the day. Falling back to US keeps the
    // record visible; it is marked ambiguous so it is still excluded from
    // per-market attribution.
    const eventMarkets: Market[] = [...markets]
    const targets: Market[] =
      eventMarkets.length > 0 ? eventMarkets : (day.marketsOpen?.length ? day.marketsOpen : ['US'])
    const recordAmbiguous = ambiguous || eventMarkets.length === 0

    for (const market of targets) {
      marketDays.push({
        market,
        date: day.date,
        answered: Boolean(day.autoColor || day.directColor),
        state: null,
        autoColor: (day.autoColor as MarketDayRow['autoColor']) ?? null,
        finalColor: (day.finalColor as MarketDayRow['finalColor']) ?? null,
        overridden: day.overridden ?? false,
        overrideReason: day.overrideReason ?? null,
        directColor: (day.directColor as MarketDayRow['directColor']) ?? null,
        unexplained: day.unexplained ?? false,
        firstSubmittedAt: day.updatedAt ?? null,
        revisionCount: 0,
        backfilled: day.backfilled ?? false,
        frozenAt: day.lockedAt ?? null,
        note: day.note ?? null,
        reflection: day.reflection ?? null,
        submitDurationMs: null,
        updatedAt: day.updatedAt ?? new Date().toISOString(),
        // @ts-expect-error extra field carried on migrated rows only
        colorSource: recordAmbiguous ? 'migrated-ambiguous' : 'migrated',
      })
    }

    for (const e of dayEvents) {
      const market = e.market ?? targets[0]
      const rawTags = e.tags ?? []
      const reasonTags = rawTags.filter((t) => LEGACY_REASON_TAGS.has(t))
      const userTags = rawTags.filter((t) => !LEGACY_REASON_TAGS.has(t))
      events.push({
        id: e.id,
        market,
        date: e.date,
        kind: e.kind,
        reasonCode: reasonTags[0] ?? null,
        ruleId: null,
        severity: e.severity ?? null,
        tags: userTags,
        description: e.description ?? null,
        plannedIntent: e.plannedIntent ?? null,
        gateResults: e.gateResults ?? null,
        createdAt: e.createdAt ?? new Date().toISOString(),
        colorSource: ambiguous ? 'migrated-ambiguous' : 'migrated',
      })
    }
  }

  // Events whose date has no `days` row would become orphans: kept in `events`
  // but with no market-day to attach to, so they never appear in the heatmap or
  // attribution. Create a minimal market-day for each such date so the event
  // stays visible and its color is preserved. This walks `legacyEvents`
  // directly, because the `events` array above is only filled for dates that
  // had a `days` row.
  const covered = new Set(marketDays.map((d) => `${d.market}:${d.date}`))
  const orphanEvents: Record<string, unknown>[] = []
  for (const e of legacyEvents) {
    const market = (e.market ?? 'US') as Market
    const key = `${market}:${e.date}`
    if (covered.has(key)) continue
    const kind = e.kind
    marketDays.push({
      market,
      date: e.date,
      answered: true,
      state: null,
      autoColor: kind,
      finalColor: kind,
      overridden: false,
      overrideReason: null,
      directColor: null,
      unexplained: false,
      firstSubmittedAt: e.createdAt ?? null,
      revisionCount: 0,
      backfilled: true,
      frozenAt: null,
      note: null,
      reflection: null,
      submitDurationMs: null,
      updatedAt: e.createdAt ?? new Date().toISOString(),
      // @ts-expect-error extra field carried on migrated rows only
      colorSource: 'migrated-orphan-event',
    })
    covered.add(key)
    const rawTags = e.tags ?? []
    orphanEvents.push({
      id: e.id,
      market,
      date: e.date,
      kind,
      reasonCode: rawTags.find((t) => LEGACY_REASON_TAGS.has(t)) ?? null,
      ruleId: null,
      severity: e.severity ?? null,
      tags: rawTags.filter((t) => !LEGACY_REASON_TAGS.has(t)),
      description: e.description ?? null,
      plannedIntent: e.plannedIntent ?? null,
      gateResults: e.gateResults ?? null,
      createdAt: e.createdAt ?? new Date().toISOString(),
      colorSource: 'migrated-orphan-event',
    })
  }
  events.push(...orphanEvents)

  if (marketDays.length > 0) await tx.table('marketDays').bulkPut(marketDays)
  if (events.length > 0) await tx.table('events').bulkPut(events)
}
