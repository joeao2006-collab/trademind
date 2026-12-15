# 上下文交接（Handoff）

> 每次完成一批操作後更新本檔。**簡明扼要，不貼全量代碼。**
> 最新在上。

---

## 2026-12-15 · 線上版實測與修正

### 1. 剛完成了什麼
- **用無頭 Chrome（CDP）實測線上版**：記錄 CN 日、輸入淨值、走遍各分頁、重新載入、讀取圖表 React props。全程**零 console 錯誤**。
- **驗證正常**：問卷→儲存、分市場計數、365 格熱力圖、分析頁曲線/歸因/試驗面板、週檢視、匯出、重載後資料保留、空儲存區提示消失。
- **修了三個真 bug**：
  1. **本金拆分說謊**：無 `initialCapital`（預設 0）時，第一筆淨值全被算成收益。已改為以第一筆觀察值為基準本金。
  2. **曲線軸虛構 400%**：全零 TWR 時 Recharts 自動縮放成 0–400%。已改為依真實範圍加 padding。
  3. **幣別重複顯示**：帳戶標籤出現「A 股帳戶（CNY） (CNY)」。
- **新增**：設定頁「初始本金」面板，讓本金/收益拆分從第一天就精確。

### 2. 核心類名與函式名（速查）
- 新增：`InitialCapitalPanel`, `getDatabaseStatus`, `DatabaseStatus`, `StoreStatus`
- 本金：`splitPrincipalAndGains`（第一筆觀察值為基準）、`twrSeries`
- 歸因：`aggregateAttribution`, `Cohort`, `MIN_SAMPLE_N=30`
- 試驗：`computeTrialMetrics`, `medianOf`
- 時間：`APP_ZONE`, `localDateString`, `appYear`, `appMonth`
- 遷移：`migrateV1toV2`（不再丟資料）

### 3. 接下來準備做哪一步
- 到「設定」填初始本金（可選，但建議），再開始 7 天使用試驗。
- 剩餘功能缺口：直接紅/黃逃生艙、pause UI、規則編輯器、語言切換、持倉圓餅圖、週匯率、反思筆記。

### 驗證狀態
`431 tests passed (host UTC+8 + TZ=UTC) · tsc OK · eslint OK · build OK · 線上版實測通過`

---

## 2026-12-15 · 「記錄不見了」：根因與防護

### 1. 剛完成了什麼
- **取證結論：資料沒有被刪。** 記錄存在 **VS Code 內建瀏覽器** 的 `http://localhost:5173` IndexedDB（`%APPDATA%\Code\Partitions\vscode-browser\IndexedDB\`），內含 v2 記錄（`firstSubmittedAt`、`answered`、`revisionCount`、CN/US 2026-12-11、revisions、events）。Chrome 與線上版的儲存區是空的。
- **根因**：IndexedDB 按「瀏覽器 + origin」隔離，換地方打開就看不到。
- **順帶發現真 bug**：`migrateV1toV2` 對「無 `marketsOpen` 且無 event market」的 v1 日執行 `continue`，升級時**靜默丟棄**該日。已修為回退 US 並標 `migrated-ambiguous`（仍排除於分市場歸因），加回歸測試。
- **防護**：
  - `getDatabaseStatus()` + 頁首 `StoreStatus`：顯示來源與記錄數；空儲存區明確說明「資料未遺失」。
  - 「今天」卡片在「有記錄但從未匯出」時顯示匯出提醒。
  - README 雙語寫明來源隔離與匯出是唯一跨來源搬移方式。

### 2. 核心類名與函式名（速查）
- 新增：`getDatabaseStatus`, `DatabaseStatus`, `StoreStatus`
- 遷移：`migrateV1toV2`（不再 `continue` 丟資料）
- 持久層：`saveMarketDay`, `saveNetWorth`, `saveCashFlow`, `exportDatabase`, `importDatabase`, `markExported`
- 時間：`APP_ZONE`, `localDateString`, `appYear`, `appMonth`
- 歸因：`aggregateAttribution`, `Cohort`, `MIN_SAMPLE_N=30`
- 試驗：`computeTrialMetrics`, `medianOf`

### 3. 接下來準備做哪一步
- 回到 **VS Code 內建瀏覽器**（`localhost:5173`）即可看到原資料；或在該處匯出 JSON，再到其他來源匯入。
- 繼續 7 天使用試驗（M2.75）。
- 剩餘功能缺口：直接紅/黃逃生艙、pause UI、規則編輯器、語言切換、持倉圓餅圖、週匯率、反思筆記。

### 驗證狀態
`426 tests passed (host UTC+8 + TZ=UTC) · tsc OK · eslint OK · build OK`

---

## 2026-12-15 · P1：試驗指標 + 歸因分組

### 1. 剛完成了什麼
- **`submitDurationMs` 寫入**：問卷掛載到按儲存的時間差，只在**首次提交**記錄；之後的修訂不會覆蓋（`saveMarketDay` 優先保留既有值）。
- **試驗指標面板**：新增 `core/domain/trialMetrics.ts`（`computeTrialMetrics`、`medianOf`），分析頁顯示所選市場/區間的**記錄完成率、提交中位時長、補填/不願說明/未記錄佔比**。全部即時推導，不落庫。
- **歸因分組**：`Cohort = 'overridden' | 'unexplained' | 'revised'`；`aggregateAttribution` 以相同 `MIN_SAMPLE_N` 抑制分組均值，`buildMarketAnalytics` 將分組投影到日曆，分析頁獨立成表。
- 修正文檔不一致：淨值補填是 **365 天**，非 7 天。

### 2. 核心類名與函式名（速查）
- 新增：`computeTrialMetrics`, `medianOf`, `TrialMetrics`, `Cohort`, `AttributionResult.cohorts`
- 歸因：`aggregateAttribution`, `denseSeries`, `forwardExcessOnCalendar`, `MIN_SAMPLE_N=30`
- 問卷/持久：`persistAnswers`, `saveMarketDay`（`submitDurationMs` 首提交優先）
- 分析：`buildMarketAnalytics`（回傳 `cohorts`）, `AnalyticsPage`（`TrialPanel`）
- 時間：`APP_ZONE`, `localDateString`, `appYear`, `appMonth`

### 3. 接下來準備做哪一步
- **開始 7 天真實使用（M2.75）**：每天記錄兩個市場，週末補淨值/基準。之後看分析頁的試驗指標面板決定方向。
- 剩餘功能缺口：直接紅/黃逃生艙 UI、pause UI、規則編輯器、語言切換、持倉圓餅圖、週匯率、反思筆記/事件 tags。
- 歸因剩餘項：跨市合併主結論 + 分市場 drill-down、事件級結果主指標。

### 驗證狀態
`421 tests passed (host UTC+8 + TZ=UTC) · tsc OK · eslint OK · build OK`

---

## 2026-12-15 · 網站上線（GitHub Pages）

### 1. 剛完成了什麼
- **Pages 已啟用**（repo Settings → Pages → Source = GitHub Actions）。
- **部署成功**：重跑 Deploy workflow 後 `build` 與 `deploy` 皆 success。
- **線上網址**：<https://joeao2006-collab.github.io/trademind/>（HTTP 200，所有資源與 service worker 皆可載入）。
- **manifest 修正**：`lang` 由預設 `en` 改為 `zh-Hant`（app 預設語言）。
- README 加上線上網址（中英雙語）。

### 2. 核心類名與函式名（速查）
- 時間：`APP_ZONE`, `localDateString`, `zonedDateString`, `appDateTimeString`, `appYear`, `appMonth`
- 日曆（純 UTC）：`toDateString`, `datesOfYear`, `addDays`, `daysBetween`
- 交易日：`resolveTargetSession`, `isSessionClosed`, `computePromptness`
- 顏色/問卷：`deriveDayState`, `applyOverride`, `isUnexplained`, `deriveQuestionnaireOutcome`
- 報酬/歸因：`computeTWR`, `twrSeries`, `splitPrincipalAndGains`, `aggregateAttribution`, `MIN_SAMPLE_N=30`
- 持久層：`TradeMindDB`, `db`, `saveMarketDay`, `overrideColor`, `saveNetWorth`, `saveCashFlow`, `saveTransfer`

### 3. 接下來準備做哪一步
- **7 天真實使用試驗（M2.75）**：先補 `submitDurationMs` 寫入，否則拿不到提交時長數據。
- 功能缺口（代碼確認未實作）：直接紅/黃逃生艙 UI、pause UI、規則編輯器、語言切換、持倉圓餅圖、週匯率、反思筆記/事件 tags。
- 文檔不一致：`QUESTIONNAIRE.md:168` 寫「淨值補填 7 天」，代碼是 365 天。

### 驗證狀態
`406 tests passed (host UTC+8 + TZ=UTC) · tsc OK · eslint OK · build OK · deploy success · site 200`

---

## 2026-12-14 · 全 app 日曆固定 UTC+8

### 1. 剛完成了什麼
- **決策**：app 只有一個日曆 = **UTC+8（Asia/Shanghai）**，不再用裝置時區。「今天」、日期選擇器、週起始、分析範圍、修訂/匯出時間顯示全部固定 UTC+8。
- **核心**：`dates.ts` 新增 `APP_ZONE`、`zonedDateString`、`zonedDateTimeString`、`appYear`、`appMonth`、`appDateTimeString`；`localDateString` 改為 UTC+8。
- **日曆算術改純 UTC**：`calendar.ts` 的 `toDateString` / `datesOfYear` / `addDays` / `daysBetween` / `daysInMonth` / `monthDates` / `firstWeekdayOfMonth` 改用 `getUTC*`，與主機時區無關。
- **持久層**：`saveNetWorth`、`saveCashFlow`、`saveTransfer` 的「today」改用 `localDateString`（UTC+8）。
- **UI**：Heatmap/AnalyticsPage 的當前年/月改用 `appYear`/`appMonth`；DaySheet 修訂時間、BackupPanel 匯出時間改用 UTC+8 格式化。
- **市場交易時段不變**：仍依 `Asia/Shanghai` / `America/New_York`。
- **測試**：改用絕對時刻（`…Z` 或 `zonedWallTimeToInstant`）；新增 UTC+8 邊界測試。**405 tests 全過**（host UTC+8 與 `TZ=UTC` 兩種環境）。

> 注意：Windows 上 Node 只認 `TZ=UTC`，其他時區字串會被忽略，所以驗證以 host + UTC 兩種為準。

### 2. 核心類名與函式名（速查）
- 時間：`APP_ZONE`, `localDateString`, `zonedDateString`, `zonedDateTimeString`, `appDateTimeString`, `appYear`, `appMonth`
- 日曆（純 UTC）：`toDateString`, `datesOfYear`, `addDays`, `daysBetween`, `daysInMonth`, `monthDates`, `firstWeekdayOfMonth`
- 交易日：`resolveTargetSession`, `isSessionClosed`, `computePromptness`, `zonedWallTimeToInstant`
- 顏色/問卷：`deriveDayState`, `applyOverride`, `isUnexplained`, `deriveQuestionnaireOutcome`, `constraintsForState`
- 報酬/歸因：`computeTWR`, `twrSeries`, `splitPrincipalAndGains`, `bucketFlowsToCalendar`, `aggregateAttribution`, `denseSeries`, `MIN_SAMPLE_N=30`
- 持久層：`TradeMindDB`, `db`, `saveMarketDay`, `overrideColor`, `saveNetWorth`, `saveCashFlow`, `saveTransfer`, `exportDatabase`, `importDatabase`

### 3. 接下來準備做哪一步
- 等 CI 綠燈；repo Settings → Pages 把 Source 設為 **GitHub Actions**。
- 發布後優先項（見 `docs/ROADMAP.md` Backlog）：事件級結果主指標、跨市合併主結論、持倉圓餅圖、週匯率、pause UI。

### 驗證狀態
`406 tests passed (host UTC+8 + TZ=UTC) · tsc OK · eslint OK · build OK`

---

## 2026-12-14 · 修復 CI 時區失敗

### 1. 剛完成了什麼
- **CI 首跑失敗**：ubuntu runner 是 UTC，本機是 UTC+8。3 個 UI 測試用 `new Date(2026,2,10,12,0)`（本地時間）建構 `NOW`，在 UTC 上對應到不同的北京/紐約時刻，導致「可改顏色」「pending」斷言失敗。**App 本身無 bug**（固定 IANA 市場時區）。
- **修正**：測試改用 `zonedWallTimeToInstant('Asia/Shanghai', …)` 建構絕對時刻；4 個測試檔（DaySheet / heatmap / AnalyticsPage / smoke）。
- **順帶修一個真 bug**：`analyticsRange` 用 `now.toISOString()`（UTC 日期）結束序列，與其他 UI 的本地日期不一致——UTC 以東的使用者在本地午夜後會少算今天。改用 `localDateString(now)`，並新增 3 個測試。
- **驗證**：UTC / Asia-Shanghai / America-New_York / Pacific/Kiritimati（UTC+14）四個時區下 **400 tests 全過**；tsc / eslint / build 綠。

### 2. 核心類名與函式名（速查）
- 型別：`Market`, `DayColor`, `DayState`, `Rule`, `BucketStats`
- 顏色：`deriveDayState`, `applyOverride`, `isUnexplained`
- 問卷：`deriveQuestionnaireOutcome`, `constraintsForState`
- 交易日：`resolveTargetSession`, `isSessionClosed`, `computePromptness`, `zonedWallTimeToInstant`
- 報酬：`computeTWR`, `twrSeries`, `splitPrincipalAndGains`, `bucketFlowsToCalendar`
- 歸因：`aggregateAttribution`, `denseSeries`, `effectiveSampleSize`, `MIN_SAMPLE_N=30`
- 持久層：`TradeMindDB`, `db`, `saveMarketDay`, `overrideColor`, `saveNetWorth`, `saveCashFlow`, `saveTransfer`, `exportDatabase`, `importDatabase`
- 元件：`TodayCard`, `MarketQuestionnaire`, `Heatmap`, `DaySheet`, `AnalyticsPage`, `WeeklyReview`, `CashFlowPanel`, `DateField`

> 完整契約見 `docs/ARCHITECTURE_CONTRACT.md`。

### 3. 接下來準備做哪一步
- 等 CI / Pages 綠燈；到 repo Settings → Pages 把 Source 設為 **GitHub Actions**。
- 發布後優先項（見 `docs/ROADMAP.md` Backlog）：
  - 事件級結果作為歸因主指標
  - 跨市合併主結論 + 分市場 drill-down
  - 持倉圓餅圖、週匯率輸入、pause UI

### 驗證狀態
`400 tests passed (4 zones) · tsc OK · eslint OK · build OK`

---

## 2026-12-14 · 已發布至 GitHub

### 1. 剛完成了什麼
- **發布前檢查**：無 secrets、未追蹤 `dist`/`node_modules`、git 歷史 687K、CI/deploy/issue templates 齊全、build 通過。
- **文檔對齊**（`f293c91`）：測試數 379→397、PRD/QUESTIONNAIRE 狀態改為已發布、ROADMAP 勾選匯出提醒、CONTRIBUTING 狀態、移除契約文件的過時 HEAD。
- **作者身份改寫**：25 個 commit 全部改為 `joeao2006-collab <248319468+joeao2006-collab@users.noreply.github.com>`；三個 tag 一併改寫；本機 git config 已設定。
- **推送成功**：`https://github.com/joeao2006-collab/trademind`（public），main + 3 tags 已上傳；CI 與 Pages workflow 已觸發。

### 2. 核心類名與函式名（速查）
- 型別：`Market`, `DayColor`, `DayState`, `Rule`, `BucketStats`
- 顏色：`deriveDayState`, `applyOverride`, `isUnexplained`
- 問卷：`deriveQuestionnaireOutcome`, `constraintsForState`
- 交易日：`resolveTargetSession`, `isSessionClosed`, `computePromptness`
- 報酬：`computeTWR`, `twrSeries`, `splitPrincipalAndGains`, `bucketFlowsToCalendar`
- 歸因：`aggregateAttribution`, `denseSeries`, `effectiveSampleSize`, `MIN_SAMPLE_N=30`
- 持久層：`TradeMindDB`, `db`, `saveMarketDay`, `overrideColor`, `saveNetWorth`, `saveCashFlow`, `saveTransfer`, `exportDatabase`, `importDatabase`
- 元件：`TodayCard`, `MarketQuestionnaire`, `Heatmap`, `DaySheet`, `AnalyticsPage`, `WeeklyReview`, `CashFlowPanel`, `DateField`

> 完整契約見 `docs/ARCHITECTURE_CONTRACT.md`。

### 3. 接下來準備做哪一步
- **確認 CI/Pages 綠燈**；到 repo Settings → Pages 把 Source 設為 **GitHub Actions**（否則 deploy job 無 Pages 站台可發布）。
- 可選：清理本機 `refs/original/`（改寫前的舊歷史，不會推送）。
- 發布後優先項（見 `docs/ROADMAP.md` Backlog）：
  - 事件級結果作為歸因主指標
  - 跨市合併主結論 + 分市場 drill-down
  - 持倉圓餅圖、週匯率輸入、pause UI

### 驗證狀態
`397 tests passed · tsc OK · eslint OK · build OK`

---

## 2026-12-14 · 首次發布準備完成

### 1. 剛完成了什麼
- **現金流 UI + TWR 曲線**：新增 `CashFlowPanel`（入金/出金/轉帳）；分析頁曲線改用時間加權報酬，入金不再算成獲利；曲線下方顯示本金/收益拆分。
- **修復兩個資料正確性 bug**（審查 agent 發現，已獨立驗證）：
  - 週末/假日的現金流被忽略 → 曲線顯示假獲利。已用 `bucketFlowsToCalendar` 修復。
  - v1→v2 遷移產生孤兒事件（無 market-day）→ 事件消失。已為孤兒建立最小 market-day。
- **死代碼清理**：移除 `fx.ts`、`resolveTradingDate`、`lockStatus`、`getMarketDay`、`setReflection`、`freezeAfterHours`。
- **全面邊界測試**：267 → 397 tests（DST、閏年、跨年、遷移、現金流、端到端煙霧）；後續增至 400。
- **發布文件**：CHANGELOG v0.1.0、README 更新、外部審查歸檔至 `docs/reviews/`。

### 2. 核心類名與函式名（速查）
- 型別：`Market`, `DayColor`, `DayState`, `Rule`, `BucketStats`
- 顏色：`deriveDayState`, `applyOverride`, `isUnexplained`
- 問卷：`deriveQuestionnaireOutcome`, `constraintsForState`
- 交易日：`resolveTargetSession`, `isSessionClosed`, `computePromptness`
- 報酬：`computeTWR`, `twrSeries`, `splitPrincipalAndGains`, `bucketFlowsToCalendar`
- 歸因：`aggregateAttribution`, `denseSeries`, `effectiveSampleSize`, `MIN_SAMPLE_N=30`
- 持久層：`TradeMindDB`, `db`, `saveMarketDay`, `overrideColor`, `saveNetWorth`, `saveCashFlow`, `saveTransfer`, `exportDatabase`, `importDatabase`
- 元件：`TodayCard`, `MarketQuestionnaire`, `Heatmap`, `DaySheet`, `AnalyticsPage`, `WeeklyReview`, `CashFlowPanel`, `DateField`

> 完整契約見 `docs/ARCHITECTURE_CONTRACT.md`。

### 3. 接下來準備做哪一步
- **上傳 GitHub**（待產品經理提供 repo URL）。
- 發布後優先項（見 `docs/ROADMAP.md` Backlog）：
  - 事件級結果作為歸因主指標
  - 跨市合併主結論 + 分市場 drill-down
  - 持倉圓餅圖、週匯率輸入

### 驗證狀態
`397 tests passed · tsc OK · eslint OK · build OK`

---

## 歷史紀錄

| 日期 | 里程碑 | 狀態 |
| --- | --- | --- |
| 2026-12-13 | M0 設計、M1 骨架、M2 單市場儀式 | ✅ |
| 2026-12-13 | M2.5 分市場重構 + 誠實性修正 | ✅ |
| 2026-12-13 | M3 曲線、歸因、週檢視 | ✅ |
| 2026-12-14 | 現金流/TWR、審查 bug 修復、發布準備 | ✅ |

完整開發日誌見 `docs/DEVLOG.md`。
