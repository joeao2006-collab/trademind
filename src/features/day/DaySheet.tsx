import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import { getEventsForDate, saveDay, saveNetWorth } from '../../core/db/days'
import type { DayColor, Market } from '../../core/domain/types'
import type { DayCell } from '../../core/calendar/dayCell'
import { QuestionnaireFlow } from '../questionnaire/QuestionnaireFlow'

interface DaySheetProps {
  cell: DayCell
  now: Date
  onClose: () => void
}

type Mode = 'overview' | 'questionnaire' | 'direct' | 'override' | 'money'

export function DaySheet({ cell, now, onClose }: DaySheetProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>('overview')
  const [directColor, setDirectColor] = useState<'yellow' | 'red' | null>(null)
  const [directNote, setDirectNote] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const [money, setMoney] = useState<Record<string, string>>({})

  const rules = useLiveQuery(() => db.rules.toArray(), [])
  const accounts = useLiveQuery(() => db.accounts.toArray(), [])
  const netWorth = useLiveQuery(() => db.netWorthEntries.where('date').equals(cell.date).toArray(), [cell.date])
  const events = useLiveQuery(() => getEventsForDate(cell.date), [cell.date])

  useEffect(() => {
    if (netWorth) {
      setMoney(Object.fromEntries(netWorth.map((n) => [n.accountId, String(n.value / 100)])))
    }
  }, [netWorth])

  const market: Market = cell.markets[0] ?? 'US'
  const isNeutral = cell.state === 'nonTrading' || cell.state === 'preTracking'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={cell.date}
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-slate-950 p-5 ring-1 ring-slate-800 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <p className="text-xs text-slate-500">{cell.date}</p>
            <h2 className="text-lg font-semibold">{t(`day.${cell.state}`)}</h2>
            {cell.backfilled && <p className="mt-1 text-[11px] text-sky-400">{t('day.backfilledTag')}</p>}
            {cell.locked && <p className="mt-1 text-[11px] text-amber-400">{t('day.lockedTag')}</p>}
          </div>
          <button type="button" onClick={onClose} className="touch-target rounded-lg px-3 text-slate-400 hover:text-white">
            ✕
          </button>
        </div>

        {mode === 'overview' && (
          <div className="space-y-4">
            {isNeutral && <p className="text-sm text-slate-400">{t('day.neutralHint')}</p>}

            {!isNeutral && cell.editable && (
              <div className="space-y-2">
                <ActionButton onClick={() => setMode('questionnaire')}>{t('day.fillQuestionnaire')}</ActionButton>
                <div className="grid grid-cols-2 gap-2">
                  <ActionButton variant="yellow" onClick={() => { setDirectColor('yellow'); setMode('direct') }}>
                    {t('questionnaire.directYellow')}
                  </ActionButton>
                  <ActionButton variant="red" onClick={() => { setDirectColor('red'); setMode('direct') }}>
                    {t('questionnaire.directRed')}
                  </ActionButton>
                </div>
                {cell.color && (
                  <ActionButton variant="ghost" onClick={() => setMode('override')}>
                    {t('actions.override')}
                  </ActionButton>
                )}
              </div>
            )}

            {!isNeutral && !cell.editable && (
              <p className="text-sm text-slate-400">{t('day.lockedHint')}</p>
            )}

            <ActionButton variant="ghost" onClick={() => setMode('money')}>
              {t('day.enterNetWorth')}
            </ActionButton>

            {events && events.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-wide text-slate-500">{t('day.events')}</p>
                {events.map((e) => (
                  <div key={e.id} className="rounded-lg bg-slate-900 px-3 py-2 text-sm">
                    <span className={e.kind === 'red' ? 'text-red-400' : 'text-yellow-400'}>
                      {t(`day.${e.kind}`)}
                    </span>
                    {e.severity !== null && <span className="ml-2 text-xs text-slate-500">★{e.severity}</span>}
                    {e.description && <p className="mt-1 text-xs text-slate-400">{e.description}</p>}
                  </div>
                ))}
              </div>
            )}
            {cell.unexplained && <p className="text-xs text-amber-400">{t('day.unexplainedTag')}</p>}
          </div>
        )}

        {mode === 'questionnaire' && rules && (
          <QuestionnaireFlow
            date={cell.date}
            market={market}
            rules={rules}
            onCancel={() => setMode('overview')}
            onComplete={async (result) => {
              await saveDay({
                date: cell.date,
                isTradingDay: true,
                marketsOpen: cell.markets,
                answered: true,
                autoColor: result.color,
                finalColor: result.color,
                backfilled: cell.backfilled,
                locked: cell.locked,
                events: result.events.map((e) => ({ ...e, market })),
              })
              onClose()
            }}
          />
        )}

        {mode === 'direct' && directColor && (
          <div className="space-y-3">
            <p className="text-sm text-slate-300">{t('questionnaire.whatHappened')}</p>
            <textarea
              value={directNote}
              onChange={(e) => setDirectNote(e.target.value)}
              rows={3}
              className="w-full rounded-lg bg-slate-900 p-3 text-sm"
              placeholder={t('day.optionalNote')}
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode('overview')} className="touch-target rounded-lg bg-slate-800 px-4 py-2 text-sm">
                {t('actions.back')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await saveDay({
                    date: cell.date,
                    isTradingDay: true,
                    marketsOpen: cell.markets,
                    answered: false,
                    autoColor: null,
                    finalColor: directColor,
                    directColor,
                    backfilled: cell.backfilled,
                    locked: cell.locked,
                    events: directNote.trim()
                      ? [{ market, kind: directColor, description: directNote.trim(), severity: null, tags: [] }]
                      : [],
                  })
                  onClose()
                }}
                className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
              >
                {t('actions.save')}
              </button>
            </div>
          </div>
        )}

        {mode === 'override' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-300">{t('day.overrideHint')}</p>
            <div className="grid grid-cols-3 gap-2">
              {(['green', 'yellow', 'red'] as DayColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={async () => {
                    if (overrideReason.trim().length === 0) return
                    await saveDay({
                      date: cell.date,
                      isTradingDay: true,
                      marketsOpen: cell.markets,
                      answered: true,
                      autoColor: cell.color,
                      finalColor: c,
                      overrideReason,
                      backfilled: cell.backfilled,
                      locked: cell.locked,
                      events: [],
                    })
                    onClose()
                  }}
                  className={`touch-target rounded-lg py-3 text-sm text-white ${
                    c === 'green' ? 'bg-day-green' : c === 'yellow' ? 'bg-day-yellow' : 'bg-day-red'
                  } ${overrideReason.trim() ? '' : 'opacity-40'}`}
                >
                  {t(`day.${c}`)}
                </button>
              ))}
            </div>
            <textarea
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              rows={2}
              className="w-full rounded-lg bg-slate-900 p-3 text-sm"
              placeholder={t('day.overrideReasonPlaceholder')}
            />
            <button type="button" onClick={() => setMode('overview')} className="text-xs text-slate-500">
              {t('actions.cancel')}
            </button>
          </div>
        )}

        {mode === 'money' && accounts && (
          <div className="space-y-3">
            <p className="text-sm text-slate-300">{t('day.netWorthHint')}</p>
            {accounts.map((acc) => (
              <label key={acc.id} className="block">
                <span className="text-xs text-slate-500">
                  {t(acc.name)} ({acc.currency})
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={money[acc.id] ?? ''}
                  onChange={(e) => setMoney({ ...money, [acc.id]: e.target.value })}
                  className="mt-1 w-full rounded-lg bg-slate-900 px-3 py-2 text-sm"
                  placeholder="0"
                />
              </label>
            ))}
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode('overview')} className="touch-target rounded-lg bg-slate-800 px-4 py-2 text-sm">
                {t('actions.back')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const perAccount = accounts
                    .filter((a) => money[a.id] !== undefined && money[a.id] !== '')
                    .map((a) => ({ accountId: a.id, value: Math.round(Number(money[a.id]) * 100) }))
                  await saveNetWorth(cell.date, { perAccount, backfilled: !isToday(cell.date, now) })
                  onClose()
                }}
                className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
              >
                {t('actions.save')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function isToday(date: string, now: Date): boolean {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return date === `${y}-${m}-${d}`
}

function ActionButton({
  onClick,
  children,
  variant = 'primary',
}: {
  onClick: () => void
  children: React.ReactNode
  variant?: 'primary' | 'yellow' | 'red' | 'ghost'
}) {
  const cls =
    variant === 'primary'
      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
      : variant === 'yellow'
        ? 'bg-day-yellow text-white'
        : variant === 'red'
          ? 'bg-day-red text-white'
          : 'bg-slate-800 text-slate-300'
  return (
    <button type="button" onClick={onClick} className={`touch-target w-full rounded-lg px-4 py-3 text-sm ${cls}`}>
      {children}
    </button>
  )
}
