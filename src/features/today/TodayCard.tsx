import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import { saveMarketDay, type EventInput } from '../../core/db/days'
import type { MarketId } from '../../core/calendar/markets'
import type { DayColor, Rule } from '../../core/domain/types'
import {
  EMPTY_ANSWERS,
  deriveQuestionnaireOutcome,
  rulesForMarket,
  type QuestionnaireAnswers,
} from '../../core/domain/questionnaire'
import { getDatabaseStatus } from '../../core/db/persistence'
import { useToday, type TodayMarket } from './useToday'
import { MarketQuestionnaire } from './MarketQuestionnaire'
import { NetWorthEntry } from '../ledger/NetWorthEntry'

export function TodayCard({
  now,
  onOpenCalendar,
  onOpenSettings,
}: {
  now: Date
  onOpenCalendar: () => void
  onOpenSettings: () => void
}) {
  const { t } = useTranslation()
  const data = useToday(now)
  const rules = useLiveQuery(() => db.rules.toArray(), [])
  const store = useLiveQuery(() => getDatabaseStatus(), [])
  const [editing, setEditing] = useState<MarketId | null>(null)
  const [moneyDate, setMoneyDate] = useState<string | null>(null)

  if (!data || !rules) return <p className="text-sm text-slate-500">…</p>

  const primaryDate = data.markets[0]?.session.date

  return (
    <section className="space-y-3" aria-label={t('today.title')}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-medium text-slate-300">{t('today.title')}</h2>
        <button type="button" onClick={onOpenCalendar} className="text-xs text-slate-500 hover:text-slate-300">
          {t('today.openCalendar')}
        </button>
      </div>

      {store && store.marketDays > 0 && store.neverExported && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full rounded-lg border border-amber-900 bg-amber-950/30 px-3 py-2 text-left text-[11px] text-amber-300 hover:bg-amber-950/50"
        >
          {t('store.neverExported')}
        </button>
      )}

      {data.markets.map((m) => (
        <MarketRow
          key={m.market}
          entry={m}
          editing={editing === m.market}
          onEdit={() => setEditing(m.market)}
          onCancel={() => setEditing(null)}
          rules={rules}
          now={now}
          onSaved={() => setEditing(null)}
        />
      ))}

      {moneyDate ? (
        <NetWorthEntry date={moneyDate} onDone={() => setMoneyDate(null)} />
      ) : (
        primaryDate && (
          <button
            type="button"
            onClick={() => setMoneyDate(primaryDate)}
            className="touch-target w-full rounded-lg border border-slate-800 px-4 py-2.5 text-sm text-slate-400 hover:bg-slate-900"
          >
            {t('day.enterNetWorth')}
          </button>
        )
      )}
    </section>
  )
}

function MarketRow({
  entry,
  editing,
  onEdit,
  onCancel,
  onSaved,
  rules,
  now,
}: {
  entry: TodayMarket
  editing: boolean
  onEdit: () => void
  onCancel: () => void
  onSaved: () => void
  rules: Rule[]
  now: Date
}) {
  const { t } = useTranslation()
  const recorded = entry.record?.answered

  if (editing) {
    return (
      <MarketQuestionnaire
        market={entry.market}
        date={entry.session.date}
        rules={rules}
        now={now}
        backfilled={entry.willBeBackfilled}
        onCancel={onCancel}
        onComplete={onSaved}
      />
    )
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-900 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {t(`market.${entry.market}`)}
          <span className="ml-2 text-xs font-normal text-slate-500">
            {entry.session.date}
            {entry.session.live ? ` · ${t('today.live')}` : ''}
          </span>
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          {recorded ? (
            <RecordedSummary color={entry.record?.finalColor ?? null} backfilled={entry.record?.backfilled} />
          ) : (
            t('today.notRecorded')
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        className="touch-target shrink-0 rounded-lg bg-slate-800 px-4 text-sm text-slate-200 hover:bg-slate-700"
      >
        {recorded ? t('actions.edit') : t('actions.record')}
      </button>
    </div>
  )
}

function RecordedSummary({ color, backfilled }: { color: DayColor | null; backfilled?: boolean }) {
  const { t } = useTranslation()
  if (!color) return <>{t('today.recordedNoColor')}</>
  const cls = color === 'green' ? 'text-emerald-400' : color === 'yellow' ? 'text-yellow-400' : 'text-red-400'
  return (
    <span className={cls}>
      {t(`day.${color}`)}
      {backfilled ? ` · ${t('day.backfilledTag')}` : ''}
    </span>
  )
}

/** Shared save helper used by the questionnaire and the override sheet. */
export async function persistAnswers(
  market: MarketId,
  date: string,
  answers: QuestionnaireAnswers,
  rules: Parameters<typeof rulesForMarket>[0],
  opts: { backfilled: boolean; now: Date; submitDurationMs?: number | null },
): Promise<void> {
  const outcome = deriveQuestionnaireOutcome(answers, rules, market)
  if (!outcome) return
  const events: EventInput[] = outcome.events.map((e) => ({
    kind: e.kind,
    reasonCode: e.reason,
    ruleId: e.ruleId ?? null,
    severity: e.kind === 'red' ? 3 : 2,
    tags: [],
  }))
  await saveMarketDay({
    market,
    date,
    answered: true,
    state: answers.state,
    autoColor: outcome.color,
    finalColor: outcome.color,
    backfilled: opts.backfilled,
    frozen: false,
    submitDurationMs: opts.submitDurationMs ?? null,
    events,
  })
}

export { EMPTY_ANSWERS }
