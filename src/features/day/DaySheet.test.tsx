import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { seedDefaults } from '../../core/db/seed'
import { saveMarketDay } from '../../core/db/days'
import { db } from '../../core/db/db'
import { useDayCell } from '../calendar/useCalendar'
import { zonedWallTimeToInstant } from '../../core/calendar/markets'
import { DaySheet } from './DaySheet'

function Harness({ date, now }: { date: string; now: Date }) {
  const cell = useDayCell(date, now)
  if (!cell) return <p>loading</p>
  return <DaySheet cell={cell} onClose={() => {}} />
}

// An absolute instant: 12:00 Beijing on 2026-03-10. Built from the market zone,
// not the machine's local time, so the test behaves identically in CI (UTC).
const NOW = zonedWallTimeToInstant('Asia/Shanghai', 2026, 3, 10, 12 * 60)

beforeEach(async () => {
  await initI18n('zh-Hant')
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

describe('DaySheet', () => {
  it('shows the day return section, not a color picker, as the primary content', async () => {
    // Use the current session so the secondary color control is available.
    render(<Harness date="2026-03-10" now={NOW} />)
    await waitFor(() => expect(screen.getByText('當日收益')).toBeTruthy())
    // Color change is a collapsed, secondary control.
    expect(screen.getByText('改顏色（次要）')).toBeTruthy()
  })

  it('locks past days: no color-change control', async () => {
    render(<Harness date="2026-03-05" now={NOW} />)
    await waitFor(() => expect(screen.getByText(/過去的日子已鎖定/)).toBeTruthy())
    expect(screen.queryByText('改顏色（次要）')).toBeNull()
  })

  it('allows changing the color on the current session', async () => {
    await saveMarketDay({
      market: 'CN', date: '2026-03-10', answered: true, state: 'flat',
      autoColor: 'green', finalColor: 'green', backfilled: false, frozen: false, events: [],
    })
    render(<Harness date="2026-03-10" now={NOW} />)
    await waitFor(() => expect(screen.getByText('改顏色（次要）')).toBeTruthy())
  })

  it('shows events when present', async () => {
    await saveMarketDay({
      market: 'CN', date: '2026-03-09', answered: true, state: 'holding',
      autoColor: 'red', finalColor: 'red', backfilled: false, frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated', description: '跌破止損沒砍' }],
    })
    render(<Harness date="2026-03-09" now={NOW} />)
    await waitFor(() => expect(screen.getByText('跌破止損沒砍')).toBeTruthy())
  })
})
