import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { MarketQuestionnaire } from './MarketQuestionnaire'
import type { Rule } from '../../core/domain/types'

const rules: Rule[] = [
  { id: 'vix', text: 'VIX ≤ 25', order: 1, active: true, type: 'gate', market: 'US', check: { kind: 'numeric', metric: 'vix', op: '<=', threshold: 25 } },
  { id: 'stop', text: '有持倉跌破止損？', order: 2, active: true, type: 'continuous', market: 'any', when: 'holding' },
]

const renderFlow = () =>
  render(
    <MarketQuestionnaire
      market="US"
      date="2026-03-10"
      rules={rules}
      backfilled={false}
      now={new Date()}
      onComplete={() => {}}
      onCancel={() => {}}
    />,
  )

describe('MarketQuestionnaire flow', () => {
  beforeEach(async () => {
    await initI18n('zh-Hant')
  })

  it('never shows P&L while answering', () => {
    renderFlow()
    expect(screen.getByText('在完成問卷前，不顯示今日損益。')).toBeTruthy()
  })

  it('a trade day does NOT ask flat/holding', () => {
    renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '是' }))
    expect(screen.queryByText('今天是空倉還是持倉？')).toBeNull()
    expect(screen.getByText('下單前有寫下計畫嗎？')).toBeTruthy()
  })

  it('a no-trade day DOES ask flat/holding, then the urge question', () => {
    renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '否' }))
    expect(screen.getByText('今天是空倉還是持倉？')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '空倉' }))
    expect(screen.getByText(/想追高、抄底/)).toBeTruthy()
  })

  it('flat day with only holding rules skips the constraint question', () => {
    renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '否' }))
    fireEvent.click(screen.getByRole('button', { name: '空倉' }))
    fireEvent.click(screen.getByRole('button', { name: '完全沒有' }))
    // No holding-scoped rule applies to a flat day, so no "any violation?" prompt.
    expect(screen.queryByText('今天的持倉有沒有觸犯任何一條規則？')).toBeNull()
    expect(screen.getByText('目前沒有需要檢查的持續約束。')).toBeTruthy()
  })
})
