import { db } from './db'
import type { DayRow, EventRow, NetWorthRow } from './schema'
import type { DayColor, EventKind, Market } from '../domain/types'
import { isUnexplained } from '../domain/color'

const nowIso = () => new Date().toISOString()

export interface SaveDayInput {
  date: string
  isTradingDay: boolean
  marketsOpen: Market[]
  answered: boolean
  autoColor: DayColor | null
  finalColor: DayColor | null
  overrideReason?: string | null
  directColor?: DayColor | null
  note?: string | null
  backfilled: boolean
  locked: boolean
  events: {
    id?: string
    market: Market
    kind: EventKind
    severity?: number | null
    tags?: string[]
    description?: string | null
    plannedIntent?: string | null
  }[]
}

/**
 * Persist a day and replace its events in one transaction.
 *
 * `unexplained` is computed, not passed in: a colored day with no events is
 * unexplained by definition.
 */
export async function saveDay(input: SaveDayInput): Promise<void> {
  await db.transaction('rw', [db.days, db.events], async () => {
    const existing = await db.days.get(input.date)

    const day: DayRow = {
      date: input.date,
      isTradingDay: input.isTradingDay,
      marketsOpen: input.marketsOpen,
      status: input.autoColor || input.directColor ? 'recorded' : existing?.status ?? 'missing',
      autoColor: input.autoColor,
      finalColor: input.finalColor,
      overridden:
        input.finalColor !== null &&
        input.autoColor !== null &&
        input.finalColor !== input.autoColor,
      overrideReason: input.overrideReason ?? null,
      directColor: input.directColor ?? null,
      unexplained: isUnexplained(input.finalColor, input.events.length),
      lockedAt: input.locked ? existing?.lockedAt ?? nowIso() : null,
      lateEntry: existing?.lateEntry ?? false,
      backfilled: input.backfilled,
      note: input.note ?? null,
      reflection: existing?.reflection ?? null,
      updatedAt: nowIso(),
    }

    await db.days.put(day)

    await db.events.where('date').equals(input.date).delete()
    if (input.events.length > 0) {
      const rows: EventRow[] = input.events.map((e, i) => ({
        id: e.id ?? `${input.date}-${i}-${e.kind}`,
        date: input.date,
        market: e.market,
        kind: e.kind,
        severity: e.severity ?? null,
        tags: e.tags ?? [],
        description: e.description ?? null,
        plannedIntent: e.plannedIntent ?? null,
        gateResults: null,
        createdAt: nowIso(),
      }))
      await db.events.bulkPut(rows)
    }
  })
}

export async function getEventsForDate(date: string): Promise<EventRow[]> {
  return db.events.where('date').equals(date).toArray()
}

/** Only a reflection line can be added once a day is locked. */
export async function setReflection(date: string, reflection: string): Promise<void> {
  const existing = await db.days.get(date)
  if (existing) {
    await db.days.update(date, { reflection, updatedAt: nowIso() })
  } else {
    await db.days.put({
      date,
      isTradingDay: true,
      marketsOpen: [],
      status: 'missing',
      autoColor: null,
      finalColor: null,
      overridden: false,
      overrideReason: null,
      directColor: null,
      unexplained: false,
      lockedAt: nowIso(),
      lateEntry: true,
      backfilled: false,
      note: null,
      reflection,
      updatedAt: nowIso(),
    })
  }
}

export interface SaveNetWorthInput {
  /** Per-account values; omit an account to leave it unchanged. */
  perAccount?: { accountId: string; value: number }[]
  backfilled: boolean
}

export async function saveNetWorth(date: string, input: SaveNetWorthInput): Promise<void> {
  const rows: NetWorthRow[] = (input.perAccount ?? []).map((entry) => ({
    accountId: entry.accountId,
    date,
    value: entry.value,
    source: 'manual',
    backfilled: input.backfilled,
    updatedAt: nowIso(),
  }))
  if (rows.length > 0) await db.netWorthEntries.bulkPut(rows)
}

export async function getDay(date: string): Promise<DayRow | undefined> {
  return db.days.get(date)
}

export async function getNetWorthForDate(date: string): Promise<NetWorthRow[]> {
  return db.netWorthEntries.where('date').equals(date).toArray()
}
