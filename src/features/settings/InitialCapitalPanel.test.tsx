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
})
