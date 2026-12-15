import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { db } from '../../core/db/db'
import { seedDefaults } from '../../core/db/seed'
import { getDatabaseStatus, markExported } from '../../core/db/persistence'
import { saveMarketDay } from '../../core/db/days'
import { StoreStatus } from './StoreStatus'

beforeEach(async () => {
  await initI18n('zh-Hant')
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

describe('getDatabaseStatus', () => {
  it('reports an empty store and that it was never exported', async () => {
    const s = await getDatabaseStatus()
    expect(s.marketDays).toBe(0)
    expect(s.netWorthEntries).toBe(0)
    expect(s.neverExported).toBe(true)
  })

  it('counts recorded market-days and notices a prior export', async () => {
    await saveMarketDay({
      market: 'CN', date: '2026-12-11', answered: true, state: 'flat',
      autoColor: 'green', finalColor: 'green', backfilled: false, frozen: false, events: [],
    })
    await markExported()
    const s = await getDatabaseStatus()
    expect(s.marketDays).toBe(1)
    expect(s.neverExported).toBe(false)
  })
})

describe('StoreStatus', () => {
  it('warns that the store is empty and explains per-origin isolation', async () => {
    render(<StoreStatus />)
    await waitFor(() => expect(screen.getByText('這個儲存區目前是空的。')).toBeTruthy())
    expect(screen.getByText(/瀏覽器 \+ 網址/)).toBeTruthy()
  })

  it('shows the record counts once data exists', async () => {
    await saveMarketDay({
      market: 'CN', date: '2026-12-11', answered: true, state: 'flat',
      autoColor: 'green', finalColor: 'green', backfilled: false, frozen: false, events: [],
    })
    render(<StoreStatus />)
    await waitFor(() => expect(screen.getByText(/1 筆市場日/)).toBeTruthy())
    expect(screen.queryByText('這個儲存區目前是空的。')).toBeNull()
  })
})
