# 架構契約（Core Interfaces & Constants）

> **用途：** 本檔是專案的**唯一架構錨點**。所有核心型別、函式名、常數以本檔為準。
> **規則：** 未經產品經理明確指令，不得修改以下命名或參數結構。
> **同步：** 每次新增/變更核心介面時，必須同步更新本檔。
> **最後同步：** 2026-12-14（v0.1.0 發布準備）

---

## 0. 專案邊界

| 項目 | 值 |
| --- | --- |
| 名稱 | TradeMind（本地優先交易紀律日誌） |
| 技術棧 | React 18 + TypeScript（strict）+ Vite + Tailwind + Dexie + i18next + Recharts + Vitest |
| 儲存 | IndexedDB（Dexie），**無後端、無網路請求** |
| 部署 | PWA（GitHub Pages），Capacitor 為後續 |
| 授權 | MIT |

---

## 1. 核心型別（`src/core/domain/types.ts`）

```ts
type Market = 'CN' | 'US'
type DayColor = 'green' | 'yellow' | 'red'
type DayState = DayColor | 'missing' | 'pending' | 'nonTrading' | 'preTracking'
type EventKind = 'yellow' | 'red'

type GateCheck =
  | { kind: 'numeric'; metric: string; op: '>' | '>=' | '<' | '<='; threshold: number }
  | { kind: 'flag'; expected: boolean }

interface Rule {
  id: string; text: string; order: number; active: boolean
  type: 'gate' | 'continuous'
  market: Market | 'any'
  when?: 'holding' | 'flat' | 'always'   // continuous only; default 'always'
  check?: GateCheck                       // gate only
  templateId?: string
}

interface BucketStats {
  n: number; nEff: number
  mean: number | null; median: number | null   // null when suppressed
  suppressed: boolean
}
type ColorBuckets = Partial<Record<DayColor, BucketStats>>
```

---

## 2. 純函式核心（`src/core/domain/`）

### color.ts — 顏色推導
| 函式 | 簽名 |
| --- | --- |
| `deriveDayState` | `(input: DayColorInput) => DayState` |
| `stateToColor` | `(state: DayState) => DayColor \| null` |
| `isUnexplained` | `(color: DayColor \| null, eventCount: number) => boolean` |
| `applyOverride` | `(input: OverrideInput) => OverrideResult` |

`DayColorInput = { date, inceptionDate, isTradingDay, answered, directColor?, events: {kind}[] }`

### questionnaire.ts — 問卷
| 函式 | 簽名 |
| --- | --- |
| `deriveQuestionnaireOutcome` | `(answers, rules, market) => QuestionnaireOutcome \| null` |
| `rulesForMarket` | `(rules, market) => { gates: Rule[]; constraints: Rule[] }` |
| `constraintsForState` | `(rules, state: PositionState \| null) => Rule[]` |

`PositionState = 'flat' | 'holding'`；`EMPTY_ANSWERS` 為初始值常數。

### calendar.ts — 日期與交易日
| 函式 | 簽名 |
| --- | --- |
| `toDateString` | `(d: Date) => string` |
| `marketsOpenOn` | `(date, config: CalendarConfig) => Market[]` |
| `isTradingDay` | `(date, config) => boolean` |
| `datesOfYear` | `(year: number) => string[]` |
| `addDays` / `daysBetween` | `(date, n) => string` / `(a, b) => number` |
| `monthDates` / `daysInMonth` | `(year, month) => string[]` / `(year, month) => number` |
| `firstWeekdayOfMonth` / `dayOfMonth` | `(year, month) => number` / `(date) => number` |

### dates.ts — 使用者日期輸入（**固定 UTC+8 日曆**）
| 常數 / 函式 | 值 / 簽名 |
| --- | --- |
| `APP_ZONE` | `'Asia/Shanghai'` |
| `zonedDateString` | `(instant, zone = APP_ZONE) => string` |
| `zonedDateTimeString` | `(instant, zone = APP_ZONE) => string` |
| `localDateString` | `(instant) => string`（= `zonedDateString(instant, APP_ZONE)`） |
| `appDateTimeString` | `(instant) => string`（`YYYY-MM-DD HH:mm`） |
| `appYear` / `appMonth` | `(instant) => number` |
| `shiftDate` / `shiftYear` | `(date, n) => string` |
| `netWorthDateWindow` | `(now, yearsBack = 1) => DateWindow` |
| `clampDate` | `(date, window: DateWindow) => string` |

**日曆規則：** 全 app 只有一個日曆 = **UTC+8**。`localDateString` 名稱中的 “local” 指 app 時區，**不是裝置時區**。日曆算術（`toDateString`、`datesOfYear`、`addDays`、`daysBetween`、`daysInMonth`、`monthDates`、`firstWeekdayOfMonth`）全部以 **UTC** 運算，與主機時區無關。

### twr.ts — 時間加權報酬
| 函式 | 簽名 |
| --- | --- |
| `computeDailyReturns` | `(points: MoneyPoint[], flows?: CashFlow[]) => DailyReturn[]` |
| `computeTWR` | `(points, flows?) => number` |
| `computeTWRSeries` | `(points, flows?) => { date, twr }[]` |

### principal.ts — 本金/收益與 TWR 曲線
| 函式 | 簽名 |
| --- | --- |
| `splitPrincipalAndGains` | `(dates, netWorth, flows, initialCapital) => PrincipalPoint[]` |
| `bucketFlowsToCalendar` | `(dates, flows) => Map<string, number>` |
| `twrSeries` | `(dates, netWorth, flows) => TwrPoint[]` |
| `benchmarkTwrAligned` | `(twr, benchmark, dates) => {date, twr, benchmark}[]` |
| `isFlowDay` / `netDeposits` | `(date, flows) => boolean` / `(flows, from?, to?) => number` |

### series.ts — 曲線與期間聚合
| 函式 | 簽名 |
| --- | --- |
| `weekKey` / `monthKey` / `yearKey` / `periodKey` | `(date, granularity?) => string` |
| `periodReturns` | `(dates, values, granularity: Granularity) => PeriodReturn[]` |
| `cumulativeSeries` | `(dates, values) => {date, ret}[]` |
| `alignedCumulative` | `(dates, account, benchmark) => AlignedChartPoint[]` |
| `coverageRatio` | `(values) => number` |
| `carryForward` | `(dates, points) => CarriedPoint[]` |
| `netWorthChanges` | `(entries) => NetWorthChange[]` |

### attribution.ts — 歸因
| 常數 / 函式 | 值 / 簽名 |
| --- | --- |
| `HORIZONS` | `[1, 5, 20] as const` |
| `MIN_SAMPLE_N` | `30` |
| `Cohort` | `'overridden' \| 'unexplained' \| 'revised'` |
| `forwardReturn` | `(values, index, h) => number \| null` |
| `denseSeries` | `(tradingDates, points) => (number \| null)[]` |
| `forwardExcessOnCalendar` | `(account, benchmark, index, h) => number \| null` |
| `effectiveSampleSize` | `(n, h) => number` |
| `aggregateAttribution` | `(input: AttributionInput) => AttributionResult` |

`AttributionResult = { horizon, buckets, cohorts, skipped, minSampleN }`；`cohorts` 為跨顏色的分組，套用相同的 `MIN_SAMPLE_N` 抑制。

### trialMetrics.ts — M2.75 試驗指標
| 函式 | 簽名 |
| --- | --- |
| `medianOf` | `(values: number[]) => number \| null` |
| `computeTrialMetrics` | `(input: TrialInput) => TrialMetrics` |

`TrialMetrics = { tradingDays, recorded, completionRate, medianSubmitMs, backfilled, unexplained, missing, backfilledRate, unexplainedRate, missingRate }`；全部即時推導，不落庫。

### streaks.ts — 連勝
| 函式 | 簽名 |
| --- | --- |
| `deriveStreaks` | `(days: DayForStreak[], opts?) => StreakResult` |
| `coverage` | `(streak: StreakResult) => number` |

`StreakResult = { recorded, allGreen, elapsed, recordedTotal }`

### gates.ts — 閘門判定
`evaluateGate(check, value) => boolean`；`evaluateGates(rules, market, values) => GateEvaluation`

---

## 3. 市場與交易日（`src/core/calendar/`）

### markets.ts
| 常數 / 函式 | 值 / 簽名 |
| --- | --- |
| `MarketId` | `'CN' \| 'US'` |
| `MARKETS` | `Record<MarketId, MarketDef>`（固定 IANA 時區） |
| `MARKET_IDS` | `['CN','US']` |
| `zonedParts` | `(instant, zone) => ZonedParts` |
| `resolveTargetSession` | `(market, instant, isTradingDay) => SessionResolution` |
| `isSessionClosed` | `(market, date, instant) => boolean` |
| `computePromptness` | `(recordedAt, sessionClosedAt, graceHours) => Promptness` |

**時區規則：** CN = `Asia/Shanghai`（09:30–15:00）；US = `America/New_York`（09:30–16:00）。**不使用裝置時區，不使用可調日界。**

**兩層時間：**
1. **市場交易時段** — 依各市場 IANA 時區（美股收盤 = 北京時間夏令 04:00 / 冬令 05:00）。
2. **app 日曆與顯示** — 一律 **UTC+8**：`localDateString`、日期選擇器、週起始、分析範圍、修訂/匯出時間顯示。

### dayCell.ts
`buildDayCell(input: DayCellInput) => DayCell`

### holidays.ts
`HOLIDAY_CONFIG: CalendarConfig`（內建 2025–2027 假日表）

---

## 4. 持久層（`src/core/db/`）

### db.ts
| 常數 / 類 | 說明 |
| --- | --- |
| `SCHEMA_VERSION` | `2` |
| `class TradeMindDB extends Dexie` | 14 張表 |
| `db` | 單例 |

**Schema v2 主鍵：**
```
marketDays        [market+date]     market, date, finalColor
revisions         id                [market+date], at
events            id                [market+date], market, date, kind, *tags, reasonCode
netWorthEntries   [accountId+date]  accountId, date, source
benchmarkValues   [benchmarkId+date]
cashFlows         id                accountId, date, transferGroupId
holdingsSnapshots [accountId+weekStart]
```

### 各 repository 主要函式
| 檔案 | 函式 |
| --- | --- |
| `days.ts` | `saveMarketDay`, `overrideColor`, `getEventsForDate`, `getRevisions`, `getRevisionHistory`, `saveNetWorth`, `getNetWorthForDate`, `getNetWorthOnDate`, `NET_WORTH_BACKFILL_DAYS = 365` |
| `cashflows.ts` | `saveCashFlow`, `saveTransfer`, `getCashFlows`, `deleteCashFlow`, `deleteTransferGroup` |
| `benchmarks.ts` | `getBenchmarks`, `getPrimaryBenchmark`, `setPrimaryBenchmark`, `importBenchmarkCsv`, `getBenchmarkValues` |
| `holdings.ts` | `weekStartOf`, `getHoldingsSnapshot`, `getLatestHoldings`, `saveHoldingsSnapshot`, `parseHoldings`, `totalWeight` |
| `seed.ts` | `DEFAULT_PROFILE`, `DEFAULT_ACCOUNTS`, `DEFAULT_BENCHMARKS`, `DEFAULT_TAGS`, `RULE_TEMPLATES`, `seedDefaults` |
| `exportImport.ts` | `exportDatabase`, `importDatabase`, `ExportDocument` |
| `persistence.ts` | `requestPersistentStorage`, `getExportStatus`, `markExported`, `getDatabaseStatus` |
| `migrations.ts` | `migrateV1toV2` |
| `schema.ts` | 所有 `*Row` 型別（`MarketDayRow`, `EventRow`, `NetWorthRow`, `CashFlowRow`, …） |

### 關鍵常數
- `SCHEMA_VERSION = 2`
- `NET_WORTH_BACKFILL_DAYS = 365`
- `DEFAULT_PROFILE.backfillGraceHours = 24`
- 模板 ID：`momentum`、`value-hold`、`index-etf`

---

## 5. UI 元件（`src/features/`）

| 元件 | 職責 |
| --- | --- |
| `today/TodayCard` | **唯一輸入入口**，逐市場記錄 |
| `today/MarketQuestionnaire` | 分步問卷 |
| `calendar/Heatmap` | 唯讀分市場熱力圖 + `[A股][美股][總覽]` |
| `day/DaySheet` | 當日詳情（收益、事件、修訂；改色為次要） |
| `ledger/NetWorthEntry` | 淨值輸入 |
| `ledger/NetWorthLog` | 淨值變化日誌 |
| `ledger/CashFlowPanel` | 入金/出金/轉帳 |
| `review/WeeklyReview` | 週檢視（淨值、基準、現金流、持倉） |
| `review/GridEditor` | 格子式輸入（基準、持倉） |
| `analytics/AnalyticsPage` | 曲線（TWR）+ 歸因 |
| `settings/BackupPanel` | 匯出/匯入 |
| `settings/StoreStatus` | 頁首顯示目前來源與記錄數（空儲存區警示） |
| `components/DateField` | 帶日曆按鈕的日期輸入 |

**依賴規則：** `features/* → core/*`。features 之間不得互相 import。

---

## 6. 不可違反的架構決策

1. **分市場追蹤**：顏色、日曆、連勝皆以 `[market+date]` 為單位；總覽僅供顯示，**不參與分析**。
2. **無日界設定**：格子由「該市場最近已收盤的交易日」決定。
3. **顏色不可事後改**：僅在該市場當前交易時段內可改；過去已鎖定。
4. **淨值可補記一年內**（真實金額），`backfilled` 依日期自動判定。
5. **首次提交即分析依據**；後續編輯為追加式修訂。
6. **未勾選的閘門 = 失敗**。
7. **被動違規 = 紅**（持倉違規且未處理）。
8. **歸因只報關聯**：`n < MIN_SAMPLE_N` 不顯示均值；分市場計算。
9. **現金流歸屬到下一個交易日**（週末入金不可忽略）。
10. **推導資料不落庫**：交易日狀態、顏色、連勝、合併序列皆即時計算。
11. **資料按來源隔離，且必須可見**：IndexedDB 依「瀏覽器 + origin」各自獨立。頁首必須顯示目前來源與記錄數；空儲存區必須明確說明資料未遺失。匯入/遷移**絕不靜默丟棄任何一筆記錄**（無法判定市場的 v1 記錄回退為 US 並標記 ambiguous）。
