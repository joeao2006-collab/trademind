import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MarketId } from '../../core/calendar/markets'
import type { Rule } from '../../core/domain/types'
import {
  EMPTY_ANSWERS,
  constraintsForState,
  deriveQuestionnaireOutcome,
  rulesForMarket,
  type QuestionnaireAnswers,
} from '../../core/domain/questionnaire'
import { persistAnswers } from './TodayCard'

type Step = 'traded' | 'state' | 'urge' | 'plan' | 'gates' | 'constraints' | 'review'

/**
 * Per-market questionnaire. The "Today" card renders one of these at a time;
 * the user is never asked to fill two markets at once.
 *
 * Friction rules (from the review):
 *  - No-trade days stay short: traded → state → urge → a single constraints
 *    question (default "none") → done. The full constraint list only expands
 *    when the user says there was a violation.
 *  - P&L is never shown here.
 */
export function MarketQuestionnaire({
  market,
  date,
  rules,
  backfilled,
  now,
  onComplete,
  onCancel,
}: {
  market: MarketId
  date: string
  rules: Rule[]
  backfilled: boolean
  now: Date
  onComplete: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const { gates } = useMemo(() => rulesForMarket(rules, market), [rules, market])
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(EMPTY_ANSWERS)
  const [step, setStep] = useState<Step>('traded')
  const [showConstraintList, setShowConstraintList] = useState(false)
  const [saving, setSaving] = useState(false)

  // Measured from mount to submit, so the real daily friction is a number.
  // First submission only: a later edit is not the daily ritual.
  const startedAt = useRef(Date.now())

  const patch = (p: Partial<QuestionnaireAnswers>) => setAnswers((a) => ({ ...a, ...p }))
  const constraints = constraintsForState(rules, answers.state)
  const outcome = deriveQuestionnaireOutcome(answers, rules, market)

  const save = async () => {
    setSaving(true)
    try {
      await persistAnswers(market, date, answers, rules, {
        backfilled,
        now,
        submitDurationMs: Date.now() - startedAt.current,
      })
      onComplete()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4 rounded-lg bg-slate-900 p-4">
      <div>
        <p className="text-xs uppercase tracking-wide text-slate-500">
          {t(`market.${market}`)} · {date}
        </p>
        <h3 className="text-base font-semibold">{t('questionnaire.title')}</h3>
        <p className="mt-1 text-xs text-slate-500">{t('questionnaire.pnlHidden')}</p>
      </div>

      <Progress steps={stepList(answers, gates.length, constraints.length)} current={step} />

      {step === 'traded' && (
        <Question
          text={t('questionnaire.q1')}
          options={[
            { label: t('questionnaire.no'), onClick: () => { patch({ traded: false }); setStep('state') } },
            // Trading implies holding: never ask flat/holding on a trade day.
            { label: t('questionnaire.yes'), onClick: () => { patch({ traded: true, state: 'holding' }); setStep('plan') } },
          ]}
        />
      )}

      {step === 'state' && (
        <Question
          text={t('questionnaire.qState')}
          options={[
            { label: t('questionnaire.flat'), onClick: () => { patch({ state: 'flat' }); setStep('urge') } },
            { label: t('questionnaire.holding'), onClick: () => { patch({ state: 'holding' }); setStep('urge') } },
          ]}
        />
      )}

      {step === 'urge' && (
        <Question
          text={t('questionnaire.q2')}
          options={[
            { label: t('questionnaire.q2a'), onClick: () => { patch({ urge: 'none' }); setStep('constraints') } },
            { label: t('questionnaire.q2b'), onClick: () => { patch({ urge: 'held' }); setStep('constraints') } },
            { label: t('questionnaire.q2c'), onClick: () => { patch({ urge: 'cancelled' }); setStep('constraints') } },
          ]}
        />
      )}

      {step === 'plan' && (
        <Question
          text={t('questionnaire.q3')}
          options={[
            { label: t('questionnaire.no'), onClick: () => { patch({ wrotePlan: false }); setStep(gates.length ? 'gates' : 'constraints') } },
            { label: t('questionnaire.yes'), onClick: () => { patch({ wrotePlan: true }); setStep(gates.length ? 'gates' : 'constraints') } },
          ]}
        />
      )}

      {step === 'gates' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-300">{t('questionnaire.q4')}</p>
          {gates.map((rule) => (
            <label key={rule.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-950 px-3 py-3">
              <span className="text-sm">{rule.text}</span>
              <input
                type="checkbox"
                aria-label={rule.text}
                checked={answers.gateValues[rule.id] ?? false}
                onChange={(e) => patch({ gateValues: { ...answers.gateValues, [rule.id]: e.target.checked } })}
                className="h-5 w-5"
              />
            </label>
          ))}
          <Nav onBack={() => setStep('plan')} onNext={() => setStep('constraints')} />
        </div>
      )}

      {step === 'constraints' && (
        <ConstraintsStep
          constraints={constraints}
          answers={answers}
          expanded={showConstraintList}
          onExpand={() => setShowConstraintList(true)}
          onCollapse={() => {
            patch({ constraintViolations: {} })
            setShowConstraintList(false)
          }}
          onToggle={(ruleId, value) =>
            patch({ constraintViolations: { ...answers.constraintViolations, [ruleId]: value } })
          }
          onNext={() => setStep('review')}
          onBack={() => setStep(answers.traded ? (gates.length ? 'gates' : 'plan') : 'urge')}
        />
      )}

      {step === 'review' && (
        <div className="space-y-3">
          <div className="rounded-lg bg-slate-950 p-4">
            <p className="text-sm text-slate-300">{t('questionnaire.result')}</p>
            <ColorChip color={outcome?.color ?? 'green'} />
          </div>
          {answers.traded && (
            <label className="flex items-center justify-between gap-3 rounded-lg bg-slate-950 px-3 py-3">
              <span className="text-sm">{t('questionnaire.q5')}</span>
              <input
                type="checkbox"
                aria-label={t('questionnaire.q5')}
                checked={answers.sizeOk ?? false}
                onChange={(e) => patch({ sizeOk: e.target.checked })}
                className="h-5 w-5"
              />
            </label>
          )}
          <div className="flex gap-2">
            <BackButton onClick={() => setStep('constraints')} />
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {t('actions.save')}
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-800 pt-3">
        <button type="button" onClick={onCancel} className="text-xs text-slate-500 hover:text-slate-300">
          {t('actions.cancel')}
        </button>
      </div>
    </div>
  )
}

function stepList(answers: QuestionnaireAnswers, gateCount: number, _constraintCount: number): Step[] {
  if (answers.traded === null) return ['traded', 'state']
  if (answers.traded === false) return ['traded', 'state', 'urge', 'constraints', 'review']
  // Trade day: state is implicit (holding), so it is not a step.
  return gateCount > 0
    ? ['traded', 'plan', 'gates', 'constraints', 'review']
    : ['traded', 'plan', 'constraints', 'review']
}

function ConstraintsStep({
  constraints,
  answers,
  expanded,
  onExpand,
  onCollapse,
  onToggle,
  onNext,
  onBack,
}: {
  constraints: Rule[]
  answers: QuestionnaireAnswers
  expanded: boolean
  onExpand: () => void
  onCollapse: () => void
  onToggle: (ruleId: string, value: boolean) => void
  onNext: () => void
  onBack: () => void
}) {
  const { t } = useTranslation()
  const anyViolated = constraints.some((r) => answers.constraintViolations[r.id] === true)

  // No rule applies to this state (e.g. flat day with only holding-scoped
  // rules): asking "any violation?" would be a question with no possible
  // answer. Skip straight through instead of showing an empty prompt.
  if (constraints.length === 0 && !anyViolated) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-400">{t('questionnaire.noConstraints')}</p>
        <Nav onBack={onBack} onNext={onNext} />
      </div>
    )
  }

  // Friction fix: one tap when there is nothing to report.
  if (!expanded && !anyViolated) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-300">{t('questionnaire.qConstraints')}</p>
        <button
          type="button"
          onClick={onNext}
          className="touch-target w-full rounded-lg bg-slate-950 px-4 py-3 text-left text-sm hover:bg-slate-800"
        >
          {t('questionnaire.constraintsNone')}
        </button>
        <button
          type="button"
          onClick={onExpand}
          className="touch-target w-full rounded-lg bg-slate-950 px-4 py-3 text-left text-sm text-amber-300 hover:bg-slate-800"
        >
          {t('questionnaire.constraintsSome')}
        </button>
        <BackButton onClick={onBack} />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-300">{t('questionnaire.constraintsTitle')}</p>
      {constraints.map((rule) => (
        <label key={rule.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-950 px-3 py-3">
          <span className="text-sm">{rule.text}</span>
          <input
            type="checkbox"
            aria-label={rule.text}
            checked={answers.constraintViolations[rule.id] ?? false}
            onChange={(e) => onToggle(rule.id, e.target.checked)}
            className="h-5 w-5"
          />
        </label>
      ))}
      <div className="flex gap-2">
        <BackButton onClick={onCollapse} />
        <button
          type="button"
          onClick={onNext}
          className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
        >
          {t('actions.continue')}
        </button>
      </div>
    </div>
  )
}

function Progress({ steps, current }: { steps: Step[]; current: Step }) {
  const index = steps.indexOf(current)
  return (
    <div className="flex gap-1" aria-hidden>
      {steps.map((s, i) => (
        <span key={s} className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-emerald-500' : 'bg-slate-800'}`} />
      ))}
    </div>
  )
}

function Question({ text, options }: { text: string; options: { label: string; onClick: () => void }[] }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-300">{text}</p>
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          onClick={o.onClick}
          className="touch-target w-full rounded-lg bg-slate-950 px-4 py-3 text-left text-sm hover:bg-slate-800"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Nav({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex gap-2">
      <BackButton onClick={onBack} />
      <button type="button" onClick={onNext} className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white">
        {t('actions.continue')}
      </button>
    </div>
  )
}

function BackButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation()
  return (
    <button type="button" onClick={onClick} className="touch-target rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-300">
      {t('actions.back')}
    </button>
  )
}

export function ColorChip({ color }: { color: 'green' | 'yellow' | 'red' }) {
  const { t } = useTranslation()
  const cls = color === 'green' ? 'bg-day-green' : color === 'yellow' ? 'bg-day-yellow' : 'bg-day-red'
  return (
    <span className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs text-white ${cls}`}>
      {t(`day.${color}`)}
    </span>
  )
}
