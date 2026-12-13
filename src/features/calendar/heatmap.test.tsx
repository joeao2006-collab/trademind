import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { TradeMindDB } from '../../core/db/db'
import { seedDefaults } from '../../core/db/seed'
import { saveDay } from '../../core/db/days'
import { Heatmap } from './Heatmap'

/**
 * The Heatmap component reads from the singleton `db`. Rather than mocking the
 * module, these tests exercise the real persistence path: we seed a separate
 * database and point the singleton at it.
 */
import { db as singleton } from '../../core/db/db'

let testDb: TradeMindDB
let counter = 0

beforeEach(async () => {
  await initI18n('zh-Hant')
  testDb = new TradeMindDB(`heatmap-${counter++}`)
  await testDb.open()
  await seedDefaults(testDb)
  // Swap the singleton's internal tables by copying data into the real db.
  await singleton.delete()
  await singleton.open()
  await seedDefaults(singleton)
})

afterEach(async () => {
  await testDb.delete()
})

const NOW = new Date(2026, 2, 10, 12, 0)

describe('Heatmap', () => {
  it('renders one cell per day of the year', async () => {
    const { container } = render(<Heatmap year={2026} now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(container.querySelectorAll('[data-day-cell]').length).toBe(365))
  })

  it('marks weekends as closed', async () => {
    render(<Heatmap year={2026} now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(screen.getByLabelText('2026-03-07 休市')).toBeTruthy())
  })

  it('reflects a saved red day', async () => {
    await saveDay({
      date: '2026-03-05',
      isTradingDay: true,
      marketsOpen: ['CN', 'US'],
      answered: false,
      autoColor: null,
      finalColor: 'red',
      directColor: 'red',
      backfilled: false,
      locked: false,
      events: [],
    })
    const { container } = render(<Heatmap year={2026} now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => {
      const cell = container.querySelector('[data-day-cell="2026-03-05"]')
      expect(cell?.getAttribute('data-state')).toBe('red')
    })
  })

  it('shows a yellow day from a saved event', async () => {
    await saveDay({
      date: '2026-03-06',
      isTradingDay: true,
      marketsOpen: ['CN', 'US'],
      answered: true,
      autoColor: 'yellow',
      finalColor: 'yellow',
      backfilled: false,
      locked: false,
      events: [{ market: 'US', kind: 'yellow' }],
    })
    const { container } = render(<Heatmap year={2026} now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => {
      expect(
        container.querySelector('[data-day-cell="2026-03-06"]')?.getAttribute('data-state'),
      ).toBe('yellow')
    })
  })

  it('switches to month view and shows only that month', async () => {
    const { container } = render(<Heatmap year={2026} now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(container.querySelectorAll('[data-day-cell]').length).toBe(365))

    fireEvent.click(screen.getByRole('button', { name: '單月' }))
    fireEvent.change(screen.getByLabelText('選擇月份'), { target: { value: '3' } })
    expect(container.querySelectorAll('[data-day-cell]').length).toBe(31)
  })

  it('shows both streak counters', async () => {
    render(<Heatmap year={2026} now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(screen.getByText('連續非紅')).toBeTruthy())
    expect(screen.getByText('連續全綠')).toBeTruthy()
  })

  it('calls onSelectDay when a cell is clicked', async () => {
    let picked: string | null = null
    render(<Heatmap year={2026} now={NOW} onSelectDay={(d) => { picked = d }} />)
    await waitFor(() => expect(screen.getByLabelText('2026-03-10 未記錄')).toBeTruthy())
    fireEvent.click(screen.getByLabelText('2026-03-10 未記錄'))
    expect(picked).toBe('2026-03-10')
  })
})
