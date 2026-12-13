import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { seedDefaults } from '../../core/db/seed'
import { saveMarketDay } from '../../core/db/days'
import { db } from '../../core/db/db'
import { HOLIDAY_CONFIG } from '../../core/calendar/holidays'
import { datesOfYear, isTradingDay } from '../../core/domain/calendar'
import { buildDayCell } from '../../core/calendar/dayCell'
import { deriveStreaks } from '../../core/domain/streaks'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

/** Rebuild the streak input the way useCalendar does, with a fixed "today". */
async function streakAsOf(today: string) {
  const rows = await db.marketDays.toArray()
  const byKey = new Map(rows.map((r) => [`${r.market}:${r.date}`, r]))
  const input: { date: string; state: ReturnType<typeof buildDayCell>['state']; backfilled: boolean }[] = []
  for (const date of datesOfYear(2026)) {
    if (!isTradingDay(date, HOLIDAY_CONFIG)) continue
    const cell = buildDayCell({
      date,
      isTradingDay: true,
      markets: ['CN'],
      inceptionDate: '2026-01-01',
      pending: date > today,
      record: byKey.get(`CN:${date}`) ?? null,
      events: [],
      lock: { editable: true, backfilled: false, locked: false },
    })
    if (cell.state !== 'pending') input.push({ date, state: cell.state, backfilled: cell.backfilled })
  }
  return deriveStreaks(input)
}

describe('pending days and streaks', () => {
  it('future dates are pending, not missing, and are excluded from elapsed', async () => {
    const s = await streakAsOf('2026-03-10')
    // Elapsed stops at today (3/10), not at 12/31.
    expect(s.elapsed).toBeLessThan(60)
  })

  it('counts a real streak ending on the latest closed day', async () => {
    for (const d of ['2026-03-06', '2026-03-09', '2026-03-10']) {
      await saveMarketDay({
        market: 'CN',
        date: d,
        answered: true,
        state: 'flat',
        autoColor: 'green',
        finalColor: 'green',
        backfilled: false,
        frozen: false,
        events: [],
      })
    }
    const s = await streakAsOf('2026-03-10')
    expect(s.recorded).toBe(3)
    expect(s.allGreen).toBe(3)
  })

  it('an unrecorded latest day correctly breaks the current streak', async () => {
    for (const d of ['2026-03-06', '2026-03-09']) {
      await saveMarketDay({
        market: 'CN',
        date: d,
        answered: true,
        state: 'flat',
        autoColor: 'green',
        finalColor: 'green',
        backfilled: false,
        frozen: false,
        events: [],
      })
    }
    // 3/10 is closed but unrecorded → current streak is 0.
    const s = await streakAsOf('2026-03-10')
    expect(s.recorded).toBe(0)
  })
})
