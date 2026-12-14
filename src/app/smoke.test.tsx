import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../core/i18n'
import { seedDefaults } from '../core/db/seed'
import { db } from '../core/db/db'
import { saveMarketDay, saveNetWorth } from '../core/db/days'
import { AnalyticsPage } from '../features/analytics/AnalyticsPage'
import { WeeklyReview } from '../features/review/WeeklyReview'
import { Heatmap } from '../features/calendar/Heatmap'
import { NetWorthLog } from '../features/ledger/NetWorthLog'
import { zonedWallTimeToInstant } from '../core/calendar/markets'

// 12:00 Beijing on 2026-12-14 — absolute, independent of the host time zone.
const NOW = zonedWallTimeToInstant('Asia/Shanghai', 2026, 12, 14, 12 * 60)

beforeEach(async () => {
  await initI18n('zh-Hant')
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

/**
 * End-to-end smoke test: seed realistic data through the real persistence
 * layer, then render each page and assert it shows the data without crashing.
 */
describe('smoke: seeded data flows through every page', () => {
  beforeEach(async () => {
    const now = new Date('2026-12-14T12:00:00Z')
    // Three CN market-days of different colors.
    for (const [date, color, kind] of [
      ['2026-12-08', 'green', null],
      ['2026-12-09', 'red', 'red'],
      ['2026-12-10', 'yellow', 'yellow'],
    ] as const) {
      await saveMarketDay({
        market: 'CN',
        date,
        answered: true,
        state: 'holding',
        autoColor: color,
        finalColor: color,
        backfilled: false,
        frozen: false,
        events: kind ? [{ kind, reasonCode: 'constraint-violated' }] : [],
      })
    }
    // Two net-worth points and a benchmark.
    await saveNetWorth('2026-12-08', { perAccount: [{ accountId: 'cn', value: 100000 }], now })
    await saveNetWorth('2026-12-10', { perAccount: [{ accountId: 'cn', value: 103000 }], now })
    await db.benchmarkValues.bulkPut([
      { benchmarkId: 'csi300', date: '2026-12-08', close: 3000, changePct: null },
      { benchmarkId: 'csi300', date: '2026-12-09', close: 3010, changePct: null },
      { benchmarkId: 'csi300', date: '2026-12-10', close: 3020, changePct: null },
    ])
  })

  it('the heatmap renders recorded colors', async () => {
    const { container } = render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => {
      expect(container.querySelector('[data-day-cell="2026-12-09"]')?.getAttribute('data-state')).toBe('red')
    })
  })

  it('the analytics page renders a curve and attribution', async () => {
    render(<AnalyticsPage now={NOW} />)
    await waitFor(() => expect(screen.getAllByText('收益曲線').length).toBeGreaterThan(0))
    expect(screen.getByText('紀律歸因')).toBeTruthy()
  })

  it('the weekly review renders and shows the net-worth log', async () => {
    render(<WeeklyReview now={NOW} />)
    await waitFor(() => expect(screen.getByText('淨值日誌')).toBeTruthy())
    // The two net-worth records appear in the log.
    await waitFor(() => expect(screen.getAllByText('2026-12-10').length).toBeGreaterThan(0))
  })

  it('the net-worth log shows a computed change', async () => {
    render(<NetWorthLog />)
    // Stored as minor units: 100000 → 1,000; 103000 → 1,030; change +30.
    await waitFor(() => expect(screen.getByText(/\+30/)).toBeTruthy())
    expect(screen.getByText('第一筆')).toBeTruthy()
  })
})
