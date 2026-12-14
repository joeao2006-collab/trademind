import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { seedDefaults } from '../../core/db/seed'
import { db } from '../../core/db/db'
import { WeeklyReview } from './WeeklyReview'

beforeEach(async () => {
  await initI18n('zh-Hant')
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

// 09:40 in the app's fixed UTC+8 calendar (01:40 UTC), so the date input reads
// 2026-12-14 in every host zone.
const NOW = new Date('2026-12-14T01:40:00Z')

describe('WeeklyReview net worth date input', () => {
  it('offers a selectable date with a one-year window ending today', async () => {
    render(<WeeklyReview now={NOW} />)
    const input = (await screen.findByLabelText('日期')) as HTMLInputElement

    expect(input.type).toBe('date')
    expect(input.disabled).toBe(false)
    expect(input.readOnly).toBe(false)
    expect(input.max).toBe('2026-12-14')
    expect(input.min).toBe('2025-12-14')
  })

  it('accepts a different date typed by the user', async () => {
    render(<WeeklyReview now={NOW} />)
    const input = (await screen.findByLabelText('日期')) as HTMLInputElement
    fireEvent.change(input, { target: { value: '2026-06-01' } })
    await waitFor(() => expect(input.value).toBe('2026-06-01'))
    // A past date shows the backfill warning.
    expect(screen.getByText(/會標記為「補填」/)).toBeTruthy()
  })

  it('clamps a date outside the window', async () => {
    render(<WeeklyReview now={NOW} />)
    const input = (await screen.findByLabelText('日期')) as HTMLInputElement
    fireEvent.change(input, { target: { value: '2020-01-01' } })
    await waitFor(() => expect(input.value).toBe('2025-12-14'))
  })
})
