# 上下文交接（Handoff）

> 每次完成一批操作後更新本檔。**簡明扼要，不貼全量代碼。**
> 最新在上。

---

## 2026-12-14 · 首次發布準備完成

### 1. 剛完成了什麼
- **現金流 UI + TWR 曲線**：新增 `CashFlowPanel`（入金/出金/轉帳）；分析頁曲線改用時間加權報酬，入金不再算成獲利；曲線下方顯示本金/收益拆分。
- **修復兩個資料正確性 bug**（審查 agent 發現，已獨立驗證）：
  - 週末/假日的現金流被忽略 → 曲線顯示假獲利。已用 `bucketFlowsToCalendar` 修復。
  - v1→v2 遷移產生孤兒事件（無 market-day）→ 事件消失。已為孤兒建立最小 market-day。
- **死代碼清理**：移除 `fx.ts`、`resolveTradingDate`、`lockStatus`、`getMarketDay`、`setReflection`、`freezeAfterHours`。
- **全面邊界測試**：267 → 397 tests（DST、閏年、跨年、遷移、現金流、端到端煙霧）。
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
