import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { db } from '../../core/db/db'
import { seedDefaults } from '../../core/db/seed'
import { InitialCapitalPanel } from './InitialCapitalPanel'

beforeEach(async () => {
  await initI18n('zh-Hant')
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

describe('InitialCapitalPanel', () => {
  it('saves starting capital per account', async () => {
    render(<InitialCapitalPanel />)
    const inputs = await screen.findAllByRole('spinbutton')
    fireEvent.change(inputs[0], { target: { value: '80000' } })
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    await waitFor(async () => {
      const cn = await db.accounts.get('cn')
      expect(cn?.initialCapital).toBe(8_000_000)
    })
  })

  it('does not overwrite a value typed before accounts finish loading', async () => {
    // Regression: a live-query re-seed wiped in-progress input. Type, then let
    // the accounts query resolve, then save.
    render(<InitialCapitalPanel />)
    const inputs = await screen.findAllByRole('spinbutton')
    fireEvent.change(inputs[0], { target: { value: '12345' } })
    // Force the accounts live query to re-emit by touching an account row.
    await db.accounts.update('us', { active: true })
    await waitFor(() => expect((inputs[0] as HTMLInputElement).value).toBe('12345'))
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    await waitFor(async () => {
      const cn = await db.accounts.get('cn')
      expect(cn?.initialCapital).toBe(1_234_500)
    })
  })
})
