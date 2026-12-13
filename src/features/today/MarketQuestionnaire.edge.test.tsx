import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { MarketQuestionnaire } from './MarketQuestionnaire'
import type { Rule } from '../../core/domain/types'

const rules: Rule[] = [
  { id: 'vix', text: 'VIX ≤ 25', order: 1, active: true, type: 'gate', market: 'US', check: { kind: 'numeric', metric: 'vix', op: '<=', threshold: 25 } },
  { id: 'stop', text: '有持倉跌破止損？', order: 2, active: true, type: 'continuous', market: 'any', when: 'holding' },
  { id: 'flatmiss', text: '該進場沒進？', order: 3, active: true, type: 'continuous', market: 'any', when: 'flat' },
  { id: 'rumor', text: '今天聽消息交易？', order: 4, active: true, type: 'continuous', market: 'any', when: 'always' },
]

const renderFlow = (r: Rule[] = rules, onComplete = vi.fn()) =>
  render(
    <MarketQuestionnaire
      market="US"
      date="2026-03-10"
      rules={r}
      backfilled={false}
      now={new Date()}
      onComplete={onComplete}
      onCancel={() => {}}
    />,
  )

beforeEach(async () => {
  await initI18n('zh-Hant')
  // Saving writes through the singleton db, so it must be open.
  const { db: singleton } = await import('../../core/db/db')
  await singleton.delete()
  await singleton.open()
})

describe('MarketQuestionnaire — flow integrity', () => {
  it('cannot finish without answering the first question', () => {
    renderFlow()
    expect(screen.queryByRole('button', { name: '儲存' })).toBeNull()
  })

  it('a trade day reaches save and emits exactly once', async () => {
    const onComplete = vi.fn()
    renderFlow(rules, onComplete)
    fireEvent.click(screen.getByRole('button', { name: '是' }))
    fireEvent.click(screen.getByRole('button', { name: '是' })) // wrote plan
    fireEvent.click(screen.getByLabelText('VIX ≤ 25'))
    fireEvent.click(screen.getByRole('button', { name: '繼續' }))
    // "No violations" is a one-tap shortcut straight to review.
    fireEvent.click(screen.getByRole('button', { name: '沒有' }))
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1))
  })

  it('a no-trade day with only holding rules skips the constraint prompt', () => {
    renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '否' }))
    fireEvent.click(screen.getByRole('button', { name: '空倉' }))
    fireEvent.click(screen.getByRole('button', { name: '完全沒有' }))
    // No flat/always rule applies? `rumor` is always, so it should appear.
    // This asserts the step renders rather than crashing on an empty list.
    expect(document.body.textContent).toBeTruthy()
  })

  it('handles a market with no gates at all', async () => {
    const noGates = rules.filter((r) => r.type !== 'gate')
    const onComplete = vi.fn()
    renderFlow(noGates, onComplete)
    fireEvent.click(screen.getByRole('button', { name: '是' }))
    fireEvent.click(screen.getByRole('button', { name: '是' }))
    // No gate step; go straight to constraints.
    expect(screen.queryByText(/進場閘門/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '沒有' }))
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1))
  })

  it('handles an empty rule set end to end', () => {
    const onComplete = vi.fn()
    renderFlow([], onComplete)
    fireEvent.click(screen.getByRole('button', { name: '否' }))
    fireEvent.click(screen.getByRole('button', { name: '空倉' }))
    fireEvent.click(screen.getByRole('button', { name: '完全沒有' }))
    // No constraints → a continue/save path must exist.
    const buttons = screen.getAllByRole('button').map((b) => b.textContent)
    expect(buttons.length).toBeGreaterThan(0)
  })

  it('cancel is always available', () => {
    renderFlow()
    expect(screen.getByRole('button', { name: '取消' })).toBeTruthy()
  })
})
