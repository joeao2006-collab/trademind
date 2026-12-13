# Data Model — TradeMind

- **Status:** Draft v0.2 — per-market model (decided, implementation pending)
- **Last updated:** 2026-12-13
- **Storage:** IndexedDB via Dexie

## 0. Conventions

- **Dates** are `YYYY-MM-DD` strings and always denote **a market's trading date**, not the device's calendar date. A market-day is identified by `[market + date]`.
- **Timestamps** are ISO 8601 UTC strings.
- **Money** is stored as integer **minor units** (cents/分), always in the owning account's currency. FX-converted values are **never persisted**; they exist only in the merged display layer.
- **Derived facts are not stored.** Trading-day status, day color, streak values, and merged series are computed from source data on read.

## 1. Entities

### `profile` (single row)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | `"default"` | Single-user MVP |
| `displayName` | string \| null | optional |
| `displayCurrency` | `"CNY"` | currency for the optional merged curve |
| `inceptionDate` | date | first day of tracking; earlier dates are `preTracking` |
| `locale` | `"zh-Hant" \| "en"` | UI language |
| `weekStartsOn` | 0 \| 1 | calendar display |
| `backfillGraceHours` | integer | default 24; measured from **market close** |
| `freezeAfterHours` | integer | default 72; after this, only a reflection note |

> There is **no** `dayBoundaryHour`. Which cell to record is derived per market from "most recently closed session" (see §3.1). There is **no** `timeZone`; each market has a fixed zone.

### `accounts` (one per market)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `cn`, `us` |
| `name` | i18n key | |
| `market` | `"CN" \| "US"` | |
| `currency` | `"CNY" \| "USD"` | |
| `initialCapital` | integer (minor units) | in account currency |
| `active` | boolean | inactive accounts are not asked daily |

### `rules` (user-authored system)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | uuid | |
| `text` | string | e.g. "VIX ≤ 25" |
| `order` | integer | questionnaire order |
| `active` | boolean | |
| `type` | `"gate" \| "continuous"` | gate = trade-day check; continuous = daily self-report |
| `market` | `"CN" \| "US" \| "any"` | which market asks it |
| `when` | `"holding" \| "flat" \| "always"` | **continuous only**; default `always`. MVP UI creates only `holding` |
| `check` | `GateCheck?` | gates only |
| `templateId` | string? | provenance if from a template |
| `createdAt` | iso | |

`GateCheck = { kind: 'numeric'; metric: string; op: '>'|'>='|'<'|'<='; threshold: number } | { kind: 'flag'; expected: boolean }`

### `ruleTemplates` (built-in, read-only seed)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `momentum`, `value-hold`, `index-etf` (MVP); `leverage` later |
| `name` | i18n key | |
| `description` | i18n key | |
| `rules` | `Omit<Rule,'id'>[]` | full rule objects incl. `type`/`market`/`when`/`check` |

Founder's seed template (`momentum`):

| # | Rule | type | market | check |
| --- | --- | --- | --- | --- |
| 1 | VIX ≤ 25 | gate | US | numeric `vix <= 25` |
| 2 | 入場日量比 ≥ 1.2 | gate | any | numeric `volumeRatio >= 1.2` |
| 3 | 個股均線多頭排列 | gate | any | flag `true` |
| 4 | 大盤均線多頭排列 | gate | any | flag `true` |
| 5 | 股價 ≥ MA250 | gate | any | numeric `priceOverMa250 >= 1.0` |
| 6 | 單一持股 ≤ 20% | continuous | any | `when: holding` |
| 7 | 止損要執行 | continuous | any | `when: holding` |

### `marketDays` — the per-market record (replaces `days`)

One row per **market-day**. This is the core change from v0.1: a date alone is no longer a key; `[market+date]` is.

| Field | Type | Notes |
| --- | --- | --- |
| `market` | `"CN" \| "US"` | composite PK |
| `date` | date | composite PK; the market's trading date |
| `answered` | boolean | questionnaire submitted |
| `state` | `"flat" \| "holding" \| null` | answer to Q2 |
| `autoColor` | color \| null | derived from outcomes |
| `finalColor` | color \| null | after override |
| `overridden` | boolean | `finalColor !== autoColor` |
| `overrideReason` | string \| null | **required** when overridden |
| `directColor` | `"yellow" \| "red" \| null` | escape hatch |
| `unexplained` | boolean | colored with zero events |
| `firstSubmittedAt` | iso \| null | immutable analysis record marker |
| `revisionCount` | integer | number of appended revisions |
| `backfilled` | boolean | recorded > `backfillGraceHours` after market close |
| `frozenAt` | iso \| null | set after `freezeAfterHours` |
| `reflection` | string \| null | weekly review line |
| `note` | string \| null | free text |
| `submitDurationMs` | integer \| null | local friction measurement |
| `updatedAt` | iso | |

`color = 'green' | 'yellow' | 'red'`.

### `revisions` (append-only)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | uuid | |
| `market` | `"CN" \| "US"` | FK → marketDays |
| `date` | date | FK → marketDays |
| `at` | iso | when the revision was made |
| `before` | object | snapshot of the previous answer/color |
| `after` | object | snapshot of the new answer/color |
| `reason` | string \| null | optional |

The **first** submission is the analysis record; revisions are reported as a separate `revised` cohort.

### `events` (many per market-day)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | uuid | |
| `market` | `"CN" \| "US"` | |
| `date` | date | |
| `kind` | `"yellow" \| "red"` | contributes to color |
| `reasonCode` | string \| null | **system** reason: `gate-failed`, `constraint-violated`, `unplanned`, `urge-held`, `urge-cancelled`, `size-violated` |
| `ruleId` | string \| null | which rule produced the reason |
| `severity` | 1–5 \| null | per-event |
| `tags` | string[] | **user** tags only; references `tags` |
| `description` | string \| null | optional |
| `plannedIntent` | string \| null | optional |
| `gateResults` | `{ ruleId; value; passed }[] \| null` | snapshot at trade time |
| `createdAt` | iso | |

> `reasonCode` and `tags` are **separate columns**. System reasons never pollute the user tag list.

### `tags` (customizable, user-facing)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | |
| `label` | `{ zhHant: string; en: string }` | |
| `color` | string \| null | display hint |
| `builtin` | boolean | |

Seed tags: `chase-high` 追高, `buy-dip` 抄底, `revenge` 報復單, `oversize` 超倉, `stop-loss-violation` 違反止損, `rumor` 聽消息, `emotional` 情緒化, `other` 其他.

### `netWorthEntries` (per account, per date)
| Field | Type | Notes |
| --- | --- | --- |
| `accountId` | string | composite PK |
| `date` | date | composite PK |
| `value` | integer (minor units) | account currency |
| `source` | `"manual" \| "import"` | |
| `backfilled` | boolean | |
| `updatedAt` | iso | |

PK = `[accountId+date]`. **There is no merged-total row.** Net worth is per account only.

### `fxRates` (weekly, merged display only)
| Field | Type | Notes |
| --- | --- | --- |
| `date` | date (PK) | |
| `pair` | `"USDCNY"` | |
| `rate` | number | quote per base |
| `updatedAt` | iso | |

### `cashFlows` (deposits / withdrawals / transfers)
| Field | Type | Notes |
| --- | --- | --- |
| `id` | uuid | |
| `accountId` | string | |
| `date` | date | |
| `amount` | integer (minor units) | + deposit, − withdrawal, account currency |
| `transferGroupId` | string \| null | links the two legs of an inter-account transfer |
| `note` | string \| null | |

### `holdingsSnapshots` (weekly, per account)
| Field | Type | Notes |
| --- | --- | --- |
| `accountId` | string | composite PK |
| `weekStart` | date | composite PK |
| `items` | `{ name; weightPct }[]` | sum ≤ 100 |
| `cashPct` | number \| null | |
| `note` | string \| null | |
| `updatedAt` | iso | |

### `benchmarks`
| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `nasdaq`, `sp500`, `csi300`, `szse` |
| `name` | i18n key | |
| `currency` | string | display only |
| `market` | `"CN" \| "US"` | |
| `primaryFor` | `"CN" \| "US" \| null` | one primary per market drives attribution |
| `kind` | `"price" \| "totalReturn"` | **must be declared**; affects excess-return bias |

### `benchmarkValues` (manual)
| Field | Type | Notes |
| --- | --- | --- |
| `benchmarkId` | string | composite PK |
| `date` | date | composite PK |
| `close` | number | index level |
| `changePct` | number \| null | optional |

### `appMeta`
| Field | Type | Notes |
| --- | --- | --- |
| `key` | string (PK) | `schemaVersion`, `lastExportAt`, `lastReviewAt`, `rulesSeeded`, `clockRollbackDetected` |
| `value` | unknown | |

> **No `marketCalendar` table.** Trading days are derived at runtime from bundled holiday tables (`core/calendar/holidays.ts`). This avoids a stale, exported, or duplicated source of truth.

## 2. Dexie table/index plan (schema v2)

```ts
db.version(2).stores({
  profile: 'id',
  accounts: 'id, market',
  rules: 'id, order, active',
  marketDays: '[market+date], market, date, finalColor',
  revisions: 'id, [market+date], at',
  events: 'id, [market+date], market, date, kind, *tags, reasonCode',
  tags: 'id, builtin',
  netWorthEntries: '[accountId+date], accountId, date, source',
  fxRates: 'date, pair',
  cashFlows: 'id, accountId, date, transferGroupId',
  holdingsSnapshots: '[accountId+weekStart], accountId, weekStart',
  benchmarks: 'id, market',
  benchmarkValues: '[benchmarkId+date], benchmarkId, date',
  appMeta: 'key',
});
```

Migration from v1: rename `days` → `marketDays`, adding a `market` column. In v1 the market was implicit per event; rows are duplicated per market present in the day's events, and days with no events are assigned to the market whose session the record belongs to (or duplicated to both if ambiguous). `marketCalendar` is dropped. `days.status` is dropped (derived).

## 3. Derived metrics (computed, never stored)

### 3.1 Which cell to record
For each market, the target is **the most recently closed trading session** at the current instant, using the market's fixed time zone:

| Market | Zone | Session (local) |
| --- | --- | --- |
| CN | `Asia/Shanghai` | 09:30–15:00 |
| US | `America/New_York` | 09:30–16:00 |

At 21:00 Beijing: CN → today, US → yesterday. DST is handled by the IANA zone. No user tuning.

### 3.2 Promptness
`backfilled = recordedAt − marketClose > backfillGraceHours`. Measured from the market close of the recorded session, **not** from any day boundary.

### 3.3 Market-day status & color
- `preTracking` if `date < inceptionDate`; `nonTrading` if the market is closed that date; else `recorded` if answered or has events; else `missing`.
- Color = worst-wins **within the market** over trades, urges, and constraint outcomes; override may replace it (recorded separately).

### 3.4 Returns & attribution
- **Account daily return:** `(NW_t − NW_{t−1} − CF_t) / NW_{t−1}`, `NW_{t−1} > 0`; otherwise the step is marked invalid (not zero). `t−1` is the previous **recorded** point; the return is a period return over the actual gap, compounded accordingly.
- **Account TWR:** chain account returns.
- **Forward excess return (per market, horizon h ∈ {1,5,20}):** account return over the next h **market trading days** minus that market's primary benchmark return over the same h days.
- **Attribution buckets:** per market, grouped by `finalColor`, reporting **n, mean, median** — but a mean is **suppressed when n < minSampleN (default 30)** and replaced with "insufficient data". Overrides, `unexplained`, and `revised` are separate diagnostic cohorts. Language reports association, never causation.

## 4. Invariants

- `finalColor !== autoColor` ⇒ `overrideReason` non-empty.
- `state === null` and `answered === true` is invalid (Q2 is mandatory).
- `preTracking` / `nonTrading` ⇒ `finalColor === null`.
- `unexplained === true` ⇒ `finalColor` is yellow/red and there are no events.
- `events.tags` contains only ids present in `tags`; system reasons live in `reasonCode`.
- At most one `netWorthEntries` per `[accountId, date]`.
- Exactly one benchmark has `primaryFor === 'CN'` and one has `primaryFor === 'US'`.
- `holdingsSnapshots.items` weight sum ≤ 100.
- Money always integer minor units.
- The overview heatmap never feeds attribution.

## 5. Export format (v2)

```json
{
  "format": "trademind",
  "schemaVersion": 2,
  "exportedAt": "2026-12-13T00:00:00Z",
  "data": {
    "profile": {}, "accounts": [], "rules": [],
    "marketDays": [], "revisions": [], "events": [], "tags": [],
    "netWorthEntries": [], "fxRates": [], "cashFlows": [],
    "holdingsSnapshots": [], "benchmarks": [], "benchmarkValues": [],
    "appMeta": {}
  }
}
```

- Derived data (`marketCalendar`, day status, colors, streaks) is **excluded** — it is rebuilt on load.
- Import: **snapshot the current database first**, show a summary (row counts, newest date, backup time), refuse downgrade (`schemaVersion > current`), then replace.
- Old v1 backups are migrated on import.
