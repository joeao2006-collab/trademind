import { db } from './db'
import type { EventRow, MarketDayRow, NetWorthRow, RevisionRow } from './schema'
import type { DayColor, Market } from '../domain/types'
import { isUnexplained } from '../domain/color'
import { daysBetween, toDateString } from '../domain/calendar'

const nowIso = () => new Date().toISOString()

/** A unique event id, independent of position in the array. */
function newEventId(market: Market, date: string): string {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.floor(Math.random() * 1e9)}`
  return `${market}:${date}:${uuid}`
}

export interface EventInput {
  id?: string
  kind: 'yellow' | 'red'
  /** System reason (gate-failed, constraint-violated, …). Never a user tag. */
  reasonCode?: string | null
  ruleId?: string | null
  severity?: number | null
  tags?: string[]
  description?: string | null
  plannedIntent?: string | null
}

export interface SaveMarketDayInput {
  market: Market
  date: string
  answered: boolean
  state: 'flat' | 'holding' | null
  autoColor: DayColor | null
  finalColor: DayColor | null
  overrideReason?: string | null
  directColor?: DayColor | null
  note?: string | null
  backfilled: boolean
  frozen: boolean
  submitDurationMs?: number | null
  events: EventInput[]
}

/**
 * Persist a market-day.
 *
 * Two rules that the v1 code violated:
 *  1. **Never destructive on re-answer.** If a record already exists, the edit
 *     is appended to `revisions` and `firstSubmittedAt` is preserved.
 *  2. **Override does not delete events.** Events are replaced only by the
 *     events passed in; an override passes the existing events through.
 *
 * `unexplained` is computed, not passed in.
 */
export async function saveMarketDay(input: SaveMarketDayInput): Promise<void> {
  await db.transaction('rw', [db.marketDays, db.events, db.revisions], async () => {
    const existing = await db.marketDays.get([input.market, input.date])
    const at = nowIso()

    const next: MarketDayRow = {
      market: input.market,
      date: input.date,
      answered: input.answered,
      state: input.state,
      autoColor: input.autoColor,
      finalColor: input.finalColor,
      overridden:
        input.finalColor !== null &&
        input.autoColor !== null &&
        input.finalColor !== input.autoColor,
      overrideReason: input.overrideReason ?? null,
      directColor: input.directColor ?? null,
      unexplained: isUnexplained(input.finalColor, input.events.length),
      firstSubmittedAt: existing?.firstSubmittedAt ?? (input.answered ? at : null),
      revisionCount: existing ? (existing.revisionCount ?? 0) + 1 : 0,
      backfilled: input.backfilled,
      frozenAt: input.frozen ? existing?.frozenAt ?? at : null,
      note: input.note ?? null,
      reflection: existing?.reflection ?? null,
      submitDurationMs: input.submitDurationMs ?? existing?.submitDurationMs ?? null,
      updatedAt: at,
    }

    if (existing) {
      const revision: RevisionRow = {
        id: `${input.market}-${input.date}-${at}`,
        market: input.market,
        date: input.date,
        at,
        before: {
          autoColor: existing.autoColor,
          finalColor: existing.finalColor,
          state: existing.state,
          note: existing.note,
        },
        after: {
          autoColor: next.autoColor,
          finalColor: next.finalColor,
          state: next.state,
          note: next.note,
        },
        reason: input.overrideReason ?? null,
      }
      await db.revisions.put(revision)
    }

    await db.marketDays.put(next)

    // Scoped to this market's day: saving CN must never touch US events.
    await db.events.where('[market+date]').equals([input.market, input.date]).delete()
    if (input.events.length > 0) {
      const rows: EventRow[] = input.events.map((e) => ({
        // A stable unique id, never derived from array position, so reordering
        // events cannot silently overwrite a different row.
        id: e.id ?? newEventId(input.market, input.date),
        market: input.market,
        date: input.date,
        kind: e.kind,
        reasonCode: e.reasonCode ?? null,
        ruleId: e.ruleId ?? null,
        severity: e.severity ?? null,
        tags: e.tags ?? [],
        description: e.description ?? null,
        plannedIntent: e.plannedIntent ?? null,
        gateResults: null,
        createdAt: at,
      }))
      await db.events.bulkPut(rows)
    }
  })
}

/**
 * Change only the color, keeping existing events intact.
 * This is what an override must call — never `saveMarketDay` with `events: []`.
 */
export async function overrideColor(
  market: Market,
  date: string,
  finalColor: DayColor,
  reason: string,
): Promise<void> {
  const existing = await db.marketDays.get([market, date])
  const events = await getEventsForDate(market, date)
  await saveMarketDay({
    market,
    date,
    answered: existing?.answered ?? true,
    state: existing?.state ?? null,
    autoColor: existing?.autoColor ?? null,
    finalColor,
    overrideReason: reason,
    directColor: existing?.directColor ?? null,
    note: existing?.note ?? null,
    backfilled: existing?.backfilled ?? false,
    frozen: false,
    events: events.map((e) => ({
      id: e.id,
      kind: e.kind,
      reasonCode: e.reasonCode,
      ruleId: e.ruleId,
      severity: e.severity,
      tags: e.tags,
      description: e.description,
      plannedIntent: e.plannedIntent,
    })),
  })
}

export async function getEventsForDate(market: Market, date: string): Promise<EventRow[]> {
  return db.events.where('[market+date]').equals([market, date]).toArray()
}

/** Only a reflection line may be added once a day is frozen. */
export async function setReflection(market: Market, date: string, reflection: string): Promise<void> {
  const existing = await db.marketDays.get([market, date])
  if (existing) {
    await db.marketDays.update([market, date], { reflection, updatedAt: nowIso() })
  } else {
    await db.marketDays.put({
      market,
      date,
      answered: false,
      state: null,
      autoColor: null,
      finalColor: null,
      overridden: false,
      overrideReason: null,
      directColor: null,
      unexplained: false,
      firstSubmittedAt: null,
      revisionCount: 0,
      backfilled: false,
      frozenAt: nowIso(),
      note: null,
      reflection,
      submitDurationMs: null,
      updatedAt: nowIso(),
    })
  }
}

/** Net worth may be backfilled this far back; it is a real amount, not a judgement. */
export const NET_WORTH_BACKFILL_DAYS = 365

export interface SaveNetWorthInput {
  perAccount: { accountId: string; value: number }[]
  /**
   * Optional. When omitted, `backfilled` is derived from the date: anything
   * other than today counts as backfilled. Callers should not have to remember.
   */
  backfilled?: boolean
  /** Injectable clock, for tests. */
  now?: Date
}

export interface SaveNetWorthResult {
  ok: boolean
  error?: 'too-old' | 'future-date' | 'empty'
  written: number
}

export async function saveNetWorth(
  date: string,
  input: SaveNetWorthInput,
): Promise<SaveNetWorthResult> {
  if (input.perAccount.length === 0) return { ok: false, error: 'empty', written: 0 }

  const now = input.now ?? new Date()
  const today = toDateString(now)
  if (date > today) return { ok: false, error: 'future-date', written: 0 }
  if (daysBetween(date, today) > NET_WORTH_BACKFILL_DAYS) {
    return { ok: false, error: 'too-old', written: 0 }
  }

  const backfilled = input.backfilled ?? date !== today
  const rows: NetWorthRow[] = input.perAccount.map((entry) => ({
    accountId: entry.accountId,
    date,
    value: entry.value,
    source: 'manual',
    backfilled,
    updatedAt: nowIso(),
  }))
  await db.netWorthEntries.bulkPut(rows)
  return { ok: true, written: rows.length }
}

export async function getMarketDay(market: Market, date: string): Promise<MarketDayRow | undefined> {
  return db.marketDays.get([market, date])
}

export async function getRevisions(market: Market, date: string): Promise<RevisionRow[]> {
  return db.revisions.where('[market+date]').equals([market, date]).sortBy('at')
}

export async function getNetWorthForDate(date: string): Promise<NetWorthRow[]> {
  return db.netWorthEntries.where('date').equals(date).toArray()
}

export interface NetWorthOnDate {
  accountId: string
  value: number
  carried: boolean
  asOf: string
  /** Value on the previous recorded date, if any. */
  prevValue: number | null
  prevDate: string | null
  change: number | null
  changePct: number | null
}

/**
 * The value to show for an account on `date`: its own record if present,
 * otherwise the last recorded value carried forward. This is why a day with no
 * entry still shows a net worth instead of a blank.
 */
export async function getNetWorthOnDate(
  accountId: string,
  date: string,
): Promise<NetWorthOnDate | null> {
  const rows = await db.netWorthEntries.where('accountId').equals(accountId).sortBy('date')
  if (rows.length === 0) return null

  const own = rows.find((r) => r.date === date)
  const source = own ?? [...rows].reverse().find((r) => r.date < date)
  if (!source) return null

  const index = rows.findIndex((r) => r.date === source.date)
  const prev = index > 0 ? rows[index - 1] : null

  return {
    accountId,
    value: source.value,
    carried: !own,
    asOf: source.date,
    prevValue: prev ? prev.value : null,
    prevDate: prev ? prev.date : null,
    change: prev ? source.value - prev.value : null,
    changePct: prev && prev.value > 0 ? (source.value - prev.value) / prev.value : null,
  }
}

/** All revisions for a market day, newest first. */
export async function getRevisionHistory(market: Market, date: string): Promise<RevisionRow[]> {
  const rows = await db.revisions.where('[market+date]').equals([market, date]).sortBy('at')
  return rows.reverse()
}
