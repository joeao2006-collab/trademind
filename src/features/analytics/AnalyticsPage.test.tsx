import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { seedDefaults } from '../../core/db/seed'
import { db } from '../../core/db/db'
import { zonedWallTimeToInstant } from '../../core/calendar/markets'
import { AnalyticsPage } from './AnalyticsPage'

// 12:00 Beijing on 2026-03-10 — absolute, so CI (UTC) matches a dev machine.
const NOW = zonedWallTimeToInstant('Asia/Shanghai', 2026, 3, 10, 12 * 60)

beforeEach(async () => {
  await initI18n('zh-Hant')
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

describe('AnalyticsPage', () => {
  it('asks for data when there is nothing recorded', async () => {
    render(<AnalyticsPage now={NOW} />)
    await waitFor(() => expect(screen.getByText(/還沒有資料/)).toBeTruthy())
  })

  it('shows the curve and warns when the benchmark is missing', async () => {
    await db.netWorthEntries.bulkPut([
      { accountId: 'cn', date: '2026-03-06', value: 100000, source: 'manual', backfilled: false, updatedAt: '' },
      { accountId: 'cn', date: '2026-03-10', value: 105000, source: 'manual', backfilled: false, updatedAt: '' },
    ])
    render(<AnalyticsPage now={NOW} />)
    await waitFor(() => expect(screen.getAllByText('收益曲線').length).toBeGreaterThan(0))
    expect(screen.getByText(/尚未匯入基準資料/)).toBeTruthy()
  })

  it('reports no profit when a single balance was entered with no initial capital', async () => {
    // Regression: the first observed balance used to be shown as pure gain.
    await db.netWorthEntries.bulkPut([
      { accountId: 'cn', date: '2026-03-06', value: 100_000_00, source: 'manual', backfilled: false, updatedAt: '' },
    ])
    render(<AnalyticsPage now={NOW} />)
    await waitFor(() => expect(screen.getByText(/本金與收益/)).toBeTruthy())
    // Principal equals the balance; gains are 0, not the whole balance.
    expect(screen.queryByText(/\+100,000/)).toBeNull()
    expect(screen.getByText(/本金\s*100,000/)).toBeTruthy()
  })

  it('renders attribution with sample counts once a benchmark exists', async () => {
    await db.netWorthEntries.bulkPut([
      { accountId: 'cn', date: '2026-03-06', value: 100000, source: 'manual', backfilled: false, updatedAt: '' },
      { accountId: 'cn', date: '2026-03-10', value: 105000, source: 'manual', backfilled: false, updatedAt: '' },
    ])
    await db.benchmarkValues.bulkPut([
      { benchmarkId: 'csi300', date: '2026-03-06', close: 3000, changePct: null },
      { benchmarkId: 'csi300', date: '2026-03-10', close: 3030, changePct: null },
    ])
    await db.marketDays.put({
      market: 'CN', date: '2026-03-09', answered: true, state: 'flat',
      autoColor: 'red', finalColor: 'red', overridden: false, overrideReason: null,
      directColor: null, unexplained: false, firstSubmittedAt: '', revisionCount: 0,
      backfilled: false, frozenAt: null, note: null, reflection: null,
      submitDurationMs: null, updatedAt: '',
    })
    render(<AnalyticsPage now={NOW} />)
    await waitFor(() => expect(screen.getByText('紀律歸因')).toBeTruthy())
    // Counts are shown; the sample-size guard is always stated.
    expect(screen.getByText(/樣本不足/)).toBeTruthy()
    expect(screen.getByText(/這是關聯，不是因果/)).toBeTruthy()
  })
})
