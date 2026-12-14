import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { seedDefaults } from '../../core/db/seed'
import { saveMarketDay } from '../../core/db/days'
import { zonedWallTimeToInstant } from '../../core/calendar/markets'
import { Heatmap } from './Heatmap'

import { db as singleton } from '../../core/db/db'

beforeEach(async () => {
  await initI18n('zh-Hant')
  await singleton.delete()
  await singleton.open()
  await seedDefaults(singleton)
})

// 12:00 Beijing on 2026-03-10 — an absolute instant, independent of the host zone.
const NOW = zonedWallTimeToInstant('Asia/Shanghai', 2026, 3, 10, 12 * 60)

describe('Heatmap', () => {
  it('renders a cell per day of the year for the default market', async () => {
    const { container } = render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(container.querySelectorAll('[data-day-cell]').length).toBe(365))
  })

  it('shows the market switcher with three views', async () => {
    render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'A 股' })).toBeTruthy())
    expect(screen.getByRole('button', { name: '美股' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '總覽' })).toBeTruthy()
  })

  it('reflects a recorded CN day, not a US day', async () => {
    await saveMarketDay({
      market: 'CN',
      date: '2026-03-05',
      answered: true,
      state: 'flat',
      autoColor: 'red',
      finalColor: 'red',
      backfilled: false,
      frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated' }],
    })
    const { container } = render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => {
      expect(container.querySelector('[data-day-cell="2026-03-05"]')?.getAttribute('data-state')).toBe('red')
    })

    // Switching to US must show that date as unrecorded (separate record).
    fireEvent.click(screen.getByRole('button', { name: '美股' }))
    await waitFor(() => {
      expect(container.querySelector('[data-day-cell="2026-03-05"]')?.getAttribute('data-state')).not.toBe('red')
    })
  })

  it('overview takes the worse of the two markets', async () => {
    await saveMarketDay({
      market: 'CN',
      date: '2026-03-04',
      answered: true,
      state: 'flat',
      autoColor: 'green',
      finalColor: 'green',
      backfilled: false,
      frozen: false,
      events: [],
    })
    await saveMarketDay({
      market: 'US',
      date: '2026-03-04',
      answered: true,
      state: 'holding',
      autoColor: 'red',
      finalColor: 'red',
      backfilled: false,
      frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated' }],
    })
    const { container } = render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: '總覽' }))
    await waitFor(() => {
      expect(container.querySelector('[data-day-cell="2026-03-04"]')?.getAttribute('data-state')).toBe('red')
    })
  })

  it('shows the recorded streak and coverage', async () => {
    render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(screen.getByText('連續記錄')).toBeTruthy())
    expect(screen.getByText('記錄覆蓋')).toBeTruthy()
  })

  it('switches to month view', async () => {
    const { container } = render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(container.querySelectorAll('[data-day-cell]').length).toBe(365))
    fireEvent.click(screen.getByRole('button', { name: '單月' }))
    fireEvent.change(screen.getByLabelText('選擇月份'), { target: { value: '3' } })
    expect(container.querySelectorAll('[data-day-cell]').length).toBe(31)
  })

  it('calls onSelectDay when a cell is clicked', async () => {
    let picked: string | null = null
    render(<Heatmap now={NOW} onSelectDay={(d) => { picked = d }} />)
    // 2026-03-09 is a closed, unrecorded trading day at NOW (03-10 12:00).
    await waitFor(() => expect(screen.getByLabelText('2026-03-09 未記錄')).toBeTruthy())
    fireEvent.click(screen.getByLabelText('2026-03-09 未記錄'))
    expect(picked).toBe('2026-03-09')
  })

  it('marks today as pending when its session has not closed', async () => {
    const { container } = render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => {
      expect(container.querySelector('[data-day-cell="2026-03-10"]')?.getAttribute('data-state')).toBe('pending')
    })
  })
})

describe('year selector', () => {
  it('offers a year picker and switches years', async () => {
    const { container } = render(<Heatmap now={NOW} onSelectDay={() => {}} />)
    await waitFor(() => expect(container.querySelectorAll('[data-day-cell]').length).toBe(365))
    const select = screen.getByLabelText('選擇年份') as HTMLSelectElement
    expect(select.value).toBe('2026')
    fireEvent.change(select, { target: { value: '2025' } })
    await waitFor(() => expect(screen.getByLabelText('選擇年份')).toBeTruthy())
    expect((screen.getByLabelText('選擇年份') as HTMLSelectElement).value).toBe('2025')
  })
})
