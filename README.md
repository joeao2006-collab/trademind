# TradeMind

> A local-first trading discipline journal. Color your day, then check whether your discipline actually pays.

**TradeMind** is not a portfolio tracker. It is a mirror. Every **market-day** you answer a short, ordered questionnaire about *how* you traded — not what you earned. The market-day gets a color:

| Color | Meaning |
| --- | --- |
| 🟢 Green | Recorded, and you followed your own system (including a flat day with no violation) |
| 🟡 Yellow | You hesitated, or had an idea outside your system |
| 🔴 Red | You executed a violation — **or held a position that broke a rule and did nothing** |
| ⬜ Light gray | That market closed (neutral) |
| ⬛ Dark gray | Market open, no record (a real miss) |
| ▫️ Pale | Before you started tracking (neutral) |

Tracking is **per market** (A-shares and US separately), because the two sessions and currencies cannot share one color. A combined overview is display-only.

Then the app does the part most journals don't: it measures **what happened after the yellow and red days** — future 1/5/20-day excess return versus that market's benchmark — so the cost of indiscipline is a number, not a feeling. It reports associations with sample sizes, never causal claims.

## Why

The hardest part of trading is not knowing what to do. It is doing it. TradeMind exists to make that gap visible, one day at a time.

## Status

**First release (v0.1.0).** Per-market tracking, the daily questionnaire, the
365-day heatmap, weekly review (net worth, benchmarks, holdings), return curves
and sample-guarded attribution are implemented. 426 tests pass. See
[`docs/ROADMAP.md`](docs/ROADMAP.md) for what is next.

**Live:** <https://joeao2006-collab.github.io/trademind/> — installable PWA,
works offline.

```bash
npm ci
npm run dev
```

Data lives only in your browser (IndexedDB). Export a JSON backup from the
Settings tab; importing snapshots your current data first.

> **Your data is per browser and per origin.** `http://localhost:5173` and
> `https://joeao2006-collab.github.io` are two separate databases, and Chrome
> and Edge do not share one either. Opening the app from a different browser or
> URL shows an empty journal — the data is not deleted. The header shows which
> origin this tab is reading and how many records it holds. Export is the only
> way to move data between them.

## Documents

- [`docs/PRD.md`](docs/PRD.md) — product requirements, scope, non-goals
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — stack, module boundaries, deployment
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — entities, indexes, derived metrics
- [`docs/QUESTIONNAIRE.md`](docs/QUESTIONNAIRE.md) — the color decision tree and rule schema
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — milestones
- [`docs/DEVLOG.md`](docs/DEVLOG.md) — dated development log
- [`docs/adr/`](docs/adr/) — architecture decision records

## License

MIT — see [`LICENSE`](LICENSE).

---

# TradeMind（繁體中文）

> 本地優先的交易紀律日誌。先為今天上色，再驗證紀律到底有沒有回報。

**TradeMind 不是持倉追蹤工具，而是一面鏡子。** 每個**市場交易日**你回答一份簡短、有順序的問卷——問的是你*怎麼*交易，而不是你賺了多少。該市場日會得到一個顏色：

| 顏色 | 含義 |
| --- | --- |
| 🟢 綠 | 有記錄，且遵守了自己的體系（含空倉且無違規） |
| 🟡 黃 | 有動搖，或有體系外的念頭 |
| 🔴 紅 | 執行了違規交易——**或持有違規倉位卻沒有處理** |
| ⬜ 淡灰 | 該市場休市（中性） |
| ⬛ 深灰 | 開市但沒有記錄（真正的失誤） |
| ▫️ 極淡 | 開始追蹤之前（中性） |

追蹤是**分市場**的（A 股與美股各自記錄），因為兩邊的交易時段與幣別不同，無法共用一個顏色。合併總覽僅供瀏覽。

接著是大多數日誌沒做的事：量測**黃色與紅色日之後發生了什麼**——未來 1／5／20 日相對該市場基準的超額報酬——讓不守紀律的代價變成一個數字，而不是一種感覺。報告呈現的是關聯與樣本數，不宣稱因果。

## 為什麼

交易最難的不是知道該做什麼，而是真的去做。TradeMind 存在的目的，就是讓這個落差一天一天地看得見。

## 狀態

**初版（v0.1.0）。** 分市場追蹤、每日問卷、365 天熱力圖、週檢視（淨值、基準、持倉）、收益曲線與樣本把關的歸因分析皆已完成，426 個測試通過。後續規劃見 [`docs/ROADMAP.md`](docs/ROADMAP.md)。

**線上版：** <https://joeao2006-collab.github.io/trademind/> —— 可安裝的 PWA，離線可用。

```bash
npm ci
npm run dev
```

資料只存在瀏覽器（IndexedDB）。請到「設定」分頁匯出 JSON 備份；匯入前會自動先備份目前資料。

> **資料是按「瀏覽器 + 網址」各自獨立儲存的。** `http://localhost:5173` 與
> `https://joeao2006-collab.github.io` 是兩個不同的資料庫，Chrome 與 Edge 也不共用。
> 換瀏覽器或換網址打開會看到空白，但資料沒有被刪除。頁首會顯示這頁正在讀哪個來源、
> 有幾筆記錄。匯出是唯一能把資料帶到另一個來源的方法。

## 授權

MIT，見 [`LICENSE`](LICENSE)。
