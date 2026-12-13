import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DayColor, Market, Rule } from '../../core/domain/types'
import {
  EMPTY_ANSWERS,
  deriveQuestionnaireOutcome,
  rulesForMarket,
  type QuestionnaireAnswers,
} from '../../core/domain/questionnaire'

interface QuestionnaireFlowProps {
  date: string
  market: Market
  rules: Rule[]
  onComplete: (result: {
    color: DayColor
    answers: QuestionnaireAnswers
    events: { kind: 'yellow' | 'red'; severity: number | null; tags: string[]; description: string | null }[]
  }) => void
  onCancel: () => void
}

type Step = 'traded' | 'urge' | 'plan' | 'gates' | 'constraints' | 'review'

export function QuestionnaireFlow({ date, market, rules, onComplete, onCancel }: QuestionnaireFlowProps) {
  const { t } = useTranslation()
  const { gates, constraints } = useMemo(() => rulesForMarket(rules, market), [rules, market])
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(EMPTY_ANSWERS)
  const [step, setStep] = useState<Step>('traded')

  const patch = (p: Partial<QuestionnaireAnswers>) => setAnswers((a) => ({ ...a, ...p }))

  const outcome = deriveQuestionnaireOutcome(answers, rules, market)

  const finish = () => {
    if (!outcome) return
    onComplete({
      color: outcome.color,
      answers,
      events: outcome.events.map((e) => ({
        kind: e.kind,
        severity: e.kind === 'red' ? 3 : 2,
        tags: e.reason === 'unplanned' ? [] : [e.reason],
        description: null,
      })),
    })
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs uppercase tracking-wide text-slate-500">{date}</p>
        <h2 className="text-lg font-semibold">{t('questionnaire.title')}</h2>
        <p className="mt-1 text-xs text-slate-500">{t('questionnaire.pnlHidden')}</p>
      </div>

      <Progress step={step} traded={answers.traded} />

      {step === 'traded' && (
        <Question
          text={t('questionnaire.q1')}
          options={[
            { label: t('questionnaire.no'), onClick: () => { patch({ traded: false }); setStep('urge') } },
            { label: t('questionnaire.yes'), onClick: () => { patch({ traded: true }); setStep('plan') } },
          ]}
        />
      )}

      {step === 'urge' && (
        <Question
          text={t('questionnaire.q2')}
          options={[
            { label: t('questionnaire.q2a'), onClick: () => { patch({ urge: 'none' }); finishWith({ urge: 'none' }) } },
            { label: t('questionnaire.q2b'), onClick: () => { patch({ urge: 'held' }); finishWith({ urge: 'held' }) } },
            { label: t('questionnaire.q2c'), onClick: () => { patch({ urge: 'cancelled' }); finishWith({ urge: 'cancelled' }) } },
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
            <label key={rule.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-900 px-3 py-3">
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
          <div className="flex gap-2">
            <BackButton onClick={() => setStep('plan')} />
            <PrimaryButton onClick={() => setStep('constraints')}>{t('actions.continue')}</PrimaryButton>
          </div>
        </div>
      )}

      {step === 'constraints' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-300">{t('questionnaire.constraintsTitle')}</p>
          {constraints.length === 0 && <p className="text-xs text-slate-500">—</p>}
          {constraints.map((rule) => (
            <label key={rule.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-900 px-3 py-3">
              <span className="text-sm">{rule.text}</span>
              <input
                type="checkbox"
                aria-label={rule.text}
                checked={answers.constraintViolations[rule.id] ?? false}
                onChange={(e) =>
                  patch({ constraintViolations: { ...answers.constraintViolations, [rule.id]: e.target.checked } })
                }
                className="h-5 w-5"
              />
            </label>
          ))}
          <label className="flex items-center justify-between gap-3 rounded-lg bg-slate-900 px-3 py-3">
            <span className="text-sm">{t('questionnaire.q5')}</span>
            <input
              type="checkbox"
              aria-label={t('questionnaire.q5')}
              checked={answers.sizeOk ?? false}
              onChange={(e) => patch({ sizeOk: e.target.checked })}
              className="h-5 w-5"
            />
          </label>
          <div className="flex gap-2">
            <BackButton onClick={() => setStep(gates.length ? 'gates' : 'plan')} />
            <PrimaryButton onClick={() => setStep('review')}>{t('actions.continue')}</PrimaryButton>
          </div>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-3">
          <div className="rounded-lg bg-slate-900 p-4">
            <p className="text-sm text-slate-300">{t('questionnaire.result')}</p>
            <ColorChip color={outcome?.color ?? 'green'} />
          </div>
          <div className="flex gap-2">
            <BackButton onClick={() => setStep('constraints')} />
            <PrimaryButton onClick={finish}>{t('actions.save')}</PrimaryButton>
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

  function finishWith(patchAnswers: Partial<QuestionnaireAnswers>) {
    const merged = { ...answers, ...patchAnswers }
    const result = deriveQuestionnaireOutcome(merged, rules, market)
    if (!result) return
    onComplete({
      color: result.color,
      answers: merged,
      events: result.events.map((e) => ({
        kind: e.kind,
        severity: e.kind === 'red' ? 3 : 2,
        tags: [e.reason],
        description: null,
      })),
    })
  }
}

function Progress({ step, traded }: { step: Step; traded: boolean | null }) {
  const steps: Step[] = traded === false ? ['traded', 'urge'] : ['traded', 'plan', 'gates', 'constraints', 'review']
  const index = steps.indexOf(step)
  return (
    <div className="flex gap-1" aria-hidden>
      {steps.map((s, i) => (
        <span
          key={s}
          className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-emerald-500' : 'bg-slate-800'}`}
        />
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
          className="touch-target w-full rounded-lg bg-slate-900 px-4 py-3 text-left text-sm hover:bg-slate-800"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function PrimaryButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500">
      {children}
    </button>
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

export function ColorChip({ color }: { color: DayColor }) {
  const { t } = useTranslation()
  const cls = color === 'green' ? 'bg-day-green' : color === 'yellow' ? 'bg-day-yellow' : 'bg-day-red'
  return (
    <span className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs text-white ${cls}`}>
      {t(`day.${color}`)}
    </span>
  )
}
