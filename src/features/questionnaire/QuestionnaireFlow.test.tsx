import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '../../core/i18n'
import { QuestionnaireFlow } from './QuestionnaireFlow'
import type { Rule } from '../../core/domain/types'

const rules: Rule[] = [
  { id: 'vix', text: 'VIX ≤ 25', order: 1, active: true, type: 'gate', market: 'US', check: { kind: 'numeric', metric: 'vix', op: '<=', threshold: 25 } },
  { id: 'size', text: '單一持股 ≤ 20%', order: 2, active: true, type: 'continuous', market: 'any' },
]

const renderFlow = (onComplete = vi.fn(), onCancel = vi.fn()) => {
  render(
    <QuestionnaireFlow date="2026-03-10" market="US" rules={rules} onComplete={onComplete} onCancel={onCancel} />,
  )
  return { onComplete, onCancel }
}

describe('QuestionnaireFlow', () => {
  beforeEach(async () => {
    await initI18n('zh-Hant')
  })

  it('never shows P&L while answering', () => {
    renderFlow()
    expect(screen.getByText('在完成問卷前，不顯示今日損益。')).toBeTruthy()
  })

  it('no trade + no urge → green', () => {
    const { onComplete } = renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '否' }))
    fireEvent.click(screen.getByRole('button', { name: '完全沒有' }))
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ color: 'green', events: [] }),
    )
  })

  it('no trade + held back → yellow', () => {
    const { onComplete } = renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '否' }))
    fireEvent.click(screen.getByRole('button', { name: '有念頭但忍住了' }))
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ color: 'yellow' }),
    )
  })

  it('traded without a plan → red', () => {
    const { onComplete } = renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '是' }))
    fireEvent.click(screen.getByRole('button', { name: '否' })) // no plan
    fireEvent.click(screen.getByRole('button', { name: '繼續' })) // gates
    fireEvent.click(screen.getByRole('button', { name: '繼續' })) // constraints
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ color: 'red' }))
  })

  it('traded with plan, gate checked, size ok → green', () => {
    const { onComplete } = renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '是' }))
    fireEvent.click(screen.getByRole('button', { name: '是' })) // wrote plan
    fireEvent.click(screen.getByLabelText('VIX ≤ 25'))
    fireEvent.click(screen.getByRole('button', { name: '繼續' }))
    fireEvent.click(screen.getByLabelText('倉位與止損有守住嗎？'))
    fireEvent.click(screen.getByRole('button', { name: '繼續' }))
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ color: 'green' }))
  })

  it('a failed gate turns the day red', () => {
    const { onComplete } = renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '是' }))
    fireEvent.click(screen.getByRole('button', { name: '是' }))
    // leave VIX unchecked
    fireEvent.click(screen.getByRole('button', { name: '繼續' }))
    fireEvent.click(screen.getByLabelText('倉位與止損有守住嗎？'))
    fireEvent.click(screen.getByRole('button', { name: '繼續' }))
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ color: 'red' }))
  })

  it('cancel calls onCancel', () => {
    const { onCancel } = renderFlow()
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(onCancel).toHaveBeenCalled()
  })
})
