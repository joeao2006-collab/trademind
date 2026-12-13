import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DateField } from '../../components/DateField'

export interface GridRow {
  id: string
  values: string[]
}

export interface GridColumn {
  key: string
  label: string
  placeholder?: string
  type?: 'text' | 'number' | 'date'
  /** Column width hint, in `fr` units. */
  flex?: number
  /** Bounds for date columns. */
  min?: string
  max?: string
}

let rowCounter = 0
function newRow(columns: number): GridRow {
  rowCounter += 1
  return { id: `r${rowCounter}`, values: Array.from({ length: columns }, () => '') }
}

/**
 * A small editable grid. Each row is one record; `+` appends another row.
 * This replaces free-text CSV entry, which is easy to get wrong.
 */
export function GridEditor({
  columns,
  initial,
  onChange,
  minRows = 3,
  addLabel,
}: {
  columns: GridColumn[]
  initial?: string[][]
  onChange: (rows: string[][]) => void
  minRows?: number
  addLabel: string
}) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<GridRow[]>(() => {
    const base = (initial ?? []).map((values, i) => ({
      id: `init${i}`,
      values: [...values, ...Array.from({ length: columns.length - values.length }, () => '')].slice(
        0,
        columns.length,
      ),
    }))
    while (base.length < minRows) base.push(newRow(columns.length))
    return base
  })

  const emit = (next: GridRow[]) => {
    setRows(next)
    onChange(next.map((r) => r.values))
  }

  const setCell = (rowIndex: number, colIndex: number, value: string) => {
    const next = rows.map((r, i) =>
      i === rowIndex ? { ...r, values: r.values.map((v, j) => (j === colIndex ? value : v)) } : r,
    )
    emit(next)
  }

  const addRow = () => emit([...rows, newRow(columns.length)])
  const removeRow = (index: number) => {
    const next = rows.filter((_, i) => i !== index)
    emit(next.length > 0 ? next : [newRow(columns.length)])
  }

  return (
    <div className="space-y-2">
      <div className="grid gap-2" style={{ gridTemplateColumns: `${columns.map((c) => `${c.flex ?? 1}fr`).join(' ')} 2.5rem` }}>
        {columns.map((c) => (
          <div key={c.key} className="text-[11px] text-slate-500">
            {c.label}
          </div>
        ))}
        <div />
      </div>

      {rows.map((row, rowIndex) => (
        <div
          key={row.id}
          className="grid items-center gap-2"
          style={{ gridTemplateColumns: `${columns.map((c) => `${c.flex ?? 1}fr`).join(' ')} 2.5rem` }}
        >
          {columns.map((col, colIndex) =>
            col.type === 'date' ? (
              <DateField
                key={col.key}
                value={row.values[colIndex] ?? ''}
                min={col.min}
                max={col.max}
                ariaLabel={`${col.label} ${rowIndex + 1}`}
                onChange={(v) => setCell(rowIndex, colIndex, v)}
              />
            ) : (
              <input
                key={col.key}
                type={col.type ?? 'text'}
                inputMode={col.type === 'number' ? 'decimal' : undefined}
                value={row.values[colIndex] ?? ''}
                placeholder={col.placeholder}
                aria-label={`${col.label} ${rowIndex + 1}`}
                onChange={(e) => setCell(rowIndex, colIndex, e.target.value)}
                className="min-w-0 rounded-lg bg-slate-950 px-2 py-2 text-sm"
              />
            ),
          )}
          <button
            type="button"
            onClick={() => removeRow(rowIndex)}
            aria-label={`${t('actions.remove')} ${rowIndex + 1}`}
            className="touch-target rounded-lg text-slate-500 hover:bg-slate-800 hover:text-slate-300"
          >
            −
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={addRow}
        className="touch-target rounded-lg border border-dashed border-slate-700 px-3 py-2 text-sm text-slate-400 hover:border-slate-500 hover:text-slate-200"
      >
        + {addLabel}
      </button>
    </div>
  )
}
