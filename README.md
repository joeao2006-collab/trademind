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

**M1 and M2 built; M2.5 (per-market redesign) designed and next.** The docs in `docs/` describe the per-market model that the code does not yet implement. See [`docs/ROADMAP.md`](docs/ROADMAP.md).

```bash
npm ci
npm run dev
```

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

**M1、M2 已完成；M2.5（分市場重構）已設計、下一步實作。** `docs/` 描述的是分市場模型，程式碼尚未跟上。見 [`docs/ROADMAP.md`](docs/ROADMAP.md)。

```bash
npm ci
npm run dev
```

## 授權

MIT，見 [`LICENSE`](LICENSE)。
