import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '../core/i18n'
import { DateField } from './DateField'

beforeEach(async () => {
  await initI18n('zh-Hant')
})

describe('DateField', () => {
  it('renders an enabled date input with bounds', () => {
    render(
      <DateField value="2026-12-14" min="2025-12-14" max="2026-12-14" ariaLabel="日期" onChange={() => {}} />,
    )
    const input = screen.getByLabelText('日期') as HTMLInputElement
    expect(input.type).toBe('date')
    expect(input.disabled).toBe(false)
    expect(input.readOnly).toBe(false)
    expect(input.min).toBe('2025-12-14')
    expect(input.max).toBe('2026-12-14')
  })

  it('provides a visible calendar button', () => {
    render(<DateField value="2026-12-14" ariaLabel="日期" onChange={() => {}} />)
    const button = screen.getByRole('button', { name: /開啟日曆/ })
    expect(button).toBeTruthy()
  })

  it('calls showPicker when the calendar button is clicked', () => {
    const showPicker = vi.fn()
    render(<DateField value="2026-12-14" ariaLabel="日期" onChange={() => {}} />)
    const input = screen.getByLabelText('日期') as HTMLInputElement & { showPicker?: () => void }
    input.showPicker = showPicker
    fireEvent.click(screen.getByRole('button', { name: /開啟日曆/ }))
    expect(showPicker).toHaveBeenCalled()
  })

  it('emits the selected value', () => {
    const onChange = vi.fn()
    render(<DateField value="2026-12-14" ariaLabel="日期" onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('日期'), { target: { value: '2026-06-01' } })
    expect(onChange).toHaveBeenCalledWith('2026-06-01')
  })
})
