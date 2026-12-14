# Questionnaire & Color Rules — TradeMind

- **Status:** v0.1.0 released — per-market model implemented
- **Last updated:** 2026-12-14

## 1. What this is (and is not)

It is **not** a finite state machine. The founder's system is not yet quantified, and forcing a rigid automaton would either be wrong or be abandoned. It is a **guided, ordered self-report**: a short tree of questions that makes self-deception harder by (a) imposing order and (b) hiding outcomes.

Three properties make it work:
1. **Order matters.** You answer questions; the color is derived, never picked first.
2. **Results are hidden.** The market-day's P&L and curve are not shown until the questionnaire is submitted.
3. **Compliance is never one question.** Gates are answered one by one; "did I follow my system?" is never a single checkbox.

## 2. Layers

| Layer | Who defines it | Purpose |
| --- | --- | --- |
| Core (behavior) | fixed in code | universal discipline questions |
| State question | fixed in code | flat vs holding — decides which constraints apply |
| Entry gates (strategy) | the user | factual checks on trade days |
| Continuous constraints (strategy) | the user | daily "did you violate this?", scoped to a state |
| Templates | built-in seeds | lower onboarding friction |
| Editor (v0.2) | advanced users | full custom tree, JSON |

## 3. Core tree (v0.2, per market)

Every market-day is answered **for one market** (`CN` or `US`). The same tree runs once per market; each market produces its own color.

```
Q1  Did you trade today (this market)?
├─ No
│   Q2  Are you flat or holding?
│   │   (flat = no position in this market)
│   │
│   Q3  Did you have an urge to act (chase / buy the dip / act on news / FOMO)?
│   │   ├─ No                                → continue to Q4
│   │   ├─ Yes, but I held back              → YELLOW
│   │   └─ Yes, I placed then cancelled      → YELLOW
│   │
│   Q4  Continuous constraints applicable to your state: any violated?
│       ├─ None violated → GREEN (flat+compliant, or holding+compliant)
│       └─ Any violated  → RED   (passive violation: e.g. should have cut, did not)
└─ Yes
    Q5  Did you write down your entry plan (reason, entry, exit, size) before ordering?
    ├─ No                        → RED   (unplanned trade)
    └─ Yes
        Q6  Entry gates: check each active gate rule that was true at entry.
            ├─ All gates checked   → Q7
            └─ Any gate unchecked  → RED   (unchecked = failed)
        Q7  Continuous constraints applicable to your state: any violated?
            └─ Any violated → RED; none → GREEN
```

### 3.0 Why the state question exists

The founder wants **flat-and-compliant** distinguished from **flat-but-violating**. Without Q2, a day where you should have cut a position but did nothing would be green. With it:

| State | Violation | Color |
| --- | --- | --- |
| flat | none | green |
| flat | yes (e.g. missed a required entry) | red |
| holding | none | green |
| holding | yes (e.g. breached stop, did not cut) | red |

**Passive violations are the point.** A position that breaches a stop while you do nothing is a violation, even with zero trades.

### 3.1 Per-trade answering
If a market-day has multiple trades, answer **Q5–Q7 per trade**. Only gates scoped to that market are asked. The market-day's color is the **worst** result across its trades, its standalone yellow urges, and its constraint answers.

### 3.2 Two kinds of rules

| Kind | When asked | How answered (MVP) | Judgment |
| --- | --- | --- | --- |
| `gate` | trade days only, before entry | one checkbox per gate ("VIX ≤ 25 ✓") | self-checked in MVP; numeric evaluation in v0.2 |
| `continuous` | **every day**, filtered by `when` | "did you violate this?" yes/no | self-report |

Continuous constraints declare applicability:

```ts
when: 'holding' | 'flat' | 'always'
```

Examples: "single position ≤ 20%" → `holding`; "enter when setup confirms" → `flat`; "never act on a rumor" → `always`.

**MVP ships only `holding` constraints.** `flat`/`always` are reserved in the schema; there is no editor UI yet. A constraint whose `when` does not match the answered state is **not shown**.

### 3.3 Entry gates

A gate is a check with an expected outcome:
- **numeric**: `metric` + operator + `threshold` (e.g. VIX ≤ 25, volume ratio ≥ 1.2, price/MA250 ≥ 1.0).
- **flag**: a factual observation with an expected boolean (e.g. "個股均線多頭排列" expected `true`).

**MVP rendering:** gates appear as a **row of checkboxes**, one per gate. A gate is a positive claim ("this was true when I entered"), so an **unchecked gate counts as failed** — skipping the whole gate step must not produce a green day.

A failed gate is a **RED** outcome; the user may override to yellow/green **only with a mandatory reason**. Numeric value entry (letting the app compute pass/fail) is **v0.2**; the schema already carries `check`.

### 3.4 Direct color selection (escape hatch)

The user may tap **red or yellow directly**, bypassing the tree. Forcing an explanation at the moment of shame produces *no record at all*, which is worse than an unexplained record.

- Tapping red/yellow opens a sheet: "What did you do?" — **optional** free text, optional tags, optional severity.
- Leaving it empty is allowed. The market-day is flagged `unexplained`.
- The `unexplained` rate is surfaced as a diagnostic metric, not a punishment.
- Green cannot be set directly; green means "I checked and I was fine".

Founder seed (`momentum`, US-scoped where noted):

| # | Gate | Kind | Check |
| --- | --- | --- | --- |
| 1 | VIX ≤ 25 | numeric | `vix <= 25` (US) |
| 2 | 入場日量比 ≥ 1.2 | numeric | `volumeRatio >= 1.2` |
| 3 | 個股均線多頭排列 | flag | expected `true` |
| 4 | 大盤均線多頭排列 | flag | expected `true` |
| 5 | 股價 ≥ MA250 | numeric | `priceOverMa250 >= 1.0` |

## 4. Color derivation (pure function, per market-day)

```ts
type Outcome = 'green' | 'yellow' | 'red';

function deriveMarketDayColor(input: {
  isTradingDay: boolean;          // this market open on this date
  dateBeforeInception: boolean;
  answered: boolean;
  directColor?: 'yellow' | 'red' | null;
  outcomes: Outcome[];            // from trades, urges, constraints
}): 'green' | 'yellow' | 'red' | 'missing' | 'nonTrading' | 'preTracking' {
  if (input.dateBeforeInception) return 'preTracking';
  if (!input.isTradingDay) return 'nonTrading';
  if (!input.answered && !input.directColor && input.outcomes.length === 0) return 'missing';
  if (input.directColor === 'red' || input.outcomes.includes('red')) return 'red';
  if (input.directColor === 'yellow' || input.outcomes.includes('yellow')) return 'yellow';
  return 'green';
}
```

Rules:
- **Worst wins within the market.**
- A submitted questionnaire with no negative outcome ⇒ green.
- A direct red/yellow counts even with zero events (`unexplained`).
- No answer, no direct selection, no outcomes on an open day ⇒ missing.
- The **overview** heatmap takes worst-wins across markets and is display-only.

## 5. Override

```ts
function canOverride(auto: DayColor, final: DayColor, reason: string): boolean {
  if (auto === final) return true;
  return reason.trim().length > 0;   // mandatory reason
}
```

- Store both `autoColor` and `finalColor`; `overridden = auto !== final`.
- Overrides form their own analytics cohort.
- Override is allowed only while the market-day is unlocked (see §6).

## 6. Locking, revisions & promptness

Two separate concepts — do not conflate them:

**(a) Which cell.** The target is the market's **most recently closed session**. This is decided by the market, not by a clock constant, so it is DST-proof. At 21:00 Beijing: A-shares = today, US = yesterday.

**(b) Promptness.** A market-day is `backfilled` only if recorded **more than 24h after that market's close**. Recording A-shares at 21:00 (≈6h after close) and US the next morning (≈5h after close) are both **on time**.

**Revisions.** The first submission is preserved immutably as the analysis record (`firstSubmittedAt`). Later edits append revisions (old value, new value, timestamp, optional reason); analysis uses the **first** submission by default, and a `revised` cohort is reported separately. After a configurable freeze window, only a reflection note may be added.

**Net worth:** backfillable up to **365 days** (`NET_WORTH_BACKFILL_DAYS`) — it is a real amount, not a judgement. **Benchmark / holdings / FX:** weekly cadence.

## 7. Severity, tags & reason codes

- Each yellow/red `event` has `severity` ∈ 1–5 and ≥0 **user tags**.
- **System reason codes are stored separately** (`events.reasonCode`, e.g. `gate-failed`, `constraint-violated`, `unplanned`, `urge-held`), never in the user tag list. This keeps tag analytics clean and avoids dangling references.
- Tags are customizable; built-in seeds:
  `chase-high` 追高 · `buy-dip` 抄底 · `revenge` 報復單 · `oversize` 超倉 ·
  `stop-loss-violation` 違反止損 · `rumor` 聽消息 · `emotional` 情緒化 · `other` 其他
- `plannedIntent` is optional and encouraged.

## 8. Rule schema

```ts
interface Rule {
  id: string;
  text: string;                    // user-facing, i18n or free text
  order: number;
  active: boolean;
  templateId?: string;
  type: 'gate' | 'continuous';
  market: 'CN' | 'US' | 'any';     // gates: which market asks it
  when?: 'holding' | 'flat' | 'always';  // continuous only; default 'always'
  check?:                          // gate only
    | { kind: 'numeric'; metric: string; op: '>' | '>=' | '<' | '<='; threshold: number }
    | { kind: 'flag'; expected: boolean };
}

interface RuleTemplate {
  id: string;
  name: string;                    // i18n key
  rules: Omit<Rule, 'id'>[];
}
```

`when` is reserved in the schema from day one; the MVP editor only creates `holding` constraints.

## 9. Answer storage

```ts
interface Answer {
  questionId: string;   // 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'Q5' | 'Q6:<ruleId>' | 'Q7:<ruleId>'
  value: boolean | string;
}
```

Stored per market-day. Event outcomes live in `events`; analytics reads `events` + `finalColor` + the first submission.

## 10. UX constraints

- One question per screen on mobile; progress indicator.
- No P&L, no curve, no "today's return" anywhere in the flow.
- Back navigation allowed before submit; answers draft-saved locally.
- Submitting shows only the resulting color and events, not money.
- The override control is visually secondary and demands a reason.
- Submit duration is measured locally and shown as a median in settings.

## 11. Test cases (unit)

1. Market open, no answers, no outcomes → `missing`.
2. Market closed → `nonTrading` regardless of answers.
3. Date before inception → `preTracking`, excluded from all stats.
4. One red outcome + one yellow → `red`.
5. Only yellow outcomes → `yellow`.
6. Answered, no negative outcome → `green`.
7. **Flat + no violation → `green`.**
8. **Holding + violation with zero trades → `red` (passive violation).**
9. Override without reason → rejected.
10. Override with reason → `finalColor` changed, `overridden` true, `autoColor` preserved.
11. Re-answering → first submission preserved, revision appended, analysis uses first.
12. Multi-trade market-day, one compliant + one red → `red`.
13. Gate unchecked → failed → red candidate; override to green without reason → rejected.
14. Gate scoped `market: 'US'` is not asked for a CN-only trade.
15. Direct red with zero events → `red`, `unexplained = true`.
16. Direct green without answering → rejected.
17. A `when: 'flat'` constraint is not shown on a holding day (and vice versa).
18. Overview heatmap is worst-wins across markets and never feeds attribution.
