import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../src/core/i18n'
import { seedDefaults } from '../src/core/db/seed'
import { db } from '../src/core/db/db'
import { saveMarketDay } from '../src/core/db/days'
import { WeeklyReview } from '../src/features/review/WeeklyReview'
import { DaySheet } from '../src/features/day/DaySheet'
import { useDayCell } from '../src/features/calendar/useCalendar'

beforeEach(async () => {
  await initI18n('zh-Hant')
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

const NOW = new Date(2026, 2, 10, 12, 0)

describe('GridEditor initial load', () => {
  it('shows existing benchmark values after async load', async () => {
    await db.benchmarkValues.bulkPut([
      { benchmarkId: 'csi300', date: '2026-03-02', close: 3450.1, changePct: null },
      { benchmarkId: 'csi300', date: '2026-03-03', close: 3470.55, changePct: null },
    ])
    const { container } = render(<WeeklyReview now={NOW} />)
    await waitFor(() => expect(screen.getByText('淨值日誌')).toBeTruthy())
    await new Promise((r) => setTimeout(r, 150))
    const inputs = [...container.querySelectorAll('input[type="date"]')] as HTMLInputElement[]
    const dates = inputs.map((i) => i.value)
    console.log('DATE INPUTS:', JSON.stringify(dates))
  })
})

describe('DaySheet', () => {
  it('green day unexplained warning?', async () => {
    await saveMarketDay({
      market: 'CN', date: '2026-03-10', answered: true, state: 'flat',
      autoColor: 'green', finalColor: 'green', backfilled: false, frozen: false, events: [],
    })
    function H() {
      const cell = useDayCell('2026-03-10', NOW)
      if (!cell) return <p>loading</p>
      return <DaySheet cell={cell} onClose={() => {}} />
    }
    render(<H />)
    await waitFor(() => expect(screen.getByText('當日收益')).toBeTruthy())
    console.log('UNEXPLAINED SHOWN on green:', !!screen.queryByText('不願說明（沒有填事件）'))
  })

  it('future day is editable and shows color control', async () => {
    function H() {
      const cell = useDayCell('2026-03-20', NOW)
      if (!cell) return <p>loading</p>
      return <DaySheet cell={cell} onClose={() => {}} />
    }
    render(<H />)
    await new Promise((r) => setTimeout(r, 150))
    console.log('FUTURE has changeColor:', !!screen.queryByText('改顏色（次要）'))
    console.log('FUTURE has pastLocked:', !!screen.queryByText(/過去的日子已鎖定/))
  })

  it('US-red / CN-green: sheet picks which market?', async () => {
    await saveMarketDay({
      market: 'CN', date: '2026-03-09', answered: true, state: 'flat',
      autoColor: 'green', finalColor: 'green', backfilled: false, frozen: false, events: [],
    })
    await saveMarketDay({
      market: 'US', date: '2026-03-09', answered: true, state: 'holding',
      autoColor: 'red', finalColor: 'red', backfilled: false, frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated', description: 'US-EVENT' }],
    })
    function H() {
      const cell = useDayCell('2026-03-09', NOW)
      if (!cell) return <p>loading</p>
      return <DaySheet cell={cell} onClose={() => {}} />
    }
    render(<H />)
    await new Promise((r) => setTimeout(r, 150))
    console.log('SHEET HEADER:', document.body.textContent?.slice(0, 80))
    console.log('US EVENT SHOWN:', !!screen.queryByText('US-EVENT'))
  })
})
