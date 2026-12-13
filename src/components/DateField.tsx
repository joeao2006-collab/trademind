import { useRef } from 'react'

/**
 * A date input with a visible calendar button.
 *
 * The native `<input type="date">` picker indicator is nearly invisible on a
 * dark background and gives no clear affordance, so we hide it and provide our
 * own button that calls `showPicker()` (falling back to focus where unsupported).
 */
export function DateField({
  value,
  onChange,
  min,
  max,
  ariaLabel,
  className = '',
}: {
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  ariaLabel: string
  className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)

  const openPicker = () => {
    const el = ref.current
    if (!el) return
    el.focus()
    // `showPicker` is not in the TS DOM lib for all versions and is unsupported
    // in some browsers; guard it and fall back to focusing the input.
    const withPicker = el as HTMLInputElement & { showPicker?: () => void }
    if (typeof withPicker.showPicker === 'function') {
      try {
        withPicker.showPicker()
        return
      } catch {
        // NotAllowedError etc. — focusing is the best fallback.
      }
    }
  }

  return (
    <div className={`relative flex items-center ${className}`}>
      <input
        ref={ref}
        type="date"
        aria-label={ariaLabel}
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        onClick={openPicker}
        // Dark native picker, and hide the default indicator so our button is
        // the only affordance.
        className="w-full rounded-lg bg-slate-950 px-2 py-2 pr-10 text-sm [color-scheme:dark] [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-10 [&::-webkit-calendar-picker-indicator]:cursor-pointer"
      />
      <button
        type="button"
        onClick={openPicker}
        aria-label={`${ariaLabel} — 開啟日曆`}
        title={ariaLabel}
        className="absolute right-0 top-0 flex h-full w-10 items-center justify-center rounded-r-lg text-slate-400 hover:text-slate-200"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M8 3v4M16 3v4M3 11h18" />
        </svg>
      </button>
    </div>
  )
}
