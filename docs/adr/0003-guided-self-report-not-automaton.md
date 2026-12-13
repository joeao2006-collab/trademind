# ADR 0003 — Guided self-report, not a finite state machine

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
The original idea was to model the daily color decision as a finite state machine ("did you trade? → was it outside your system? → ..."). In the interview the founder confirmed their system is **not yet quantified**; colors come from subjective yes/no answers. A hard-coded automaton would encode someone's unstated system and be wrong for everyone else — fatal for an open-source tool.

## Decision
Implement a **guided, ordered self-report**:
- **Core layer** (fixed): universal behavior questions.
- **Rules layer** (user-authored): 3–10 rules asked as "did you violate this?".
- **Templates** (built-in): seed rule sets; founder's momentum template included.
- **Editor** (v0.2): full custom tree serialized to the same rule schema.

Color is still **derived** from answers and events (worst-wins) via a pure function, and the questionnaire imposes **order** and **hides P&L** to reduce self-deception. This captures the value of a state machine (forced honesty) without hard-coding one trader's system.

## Consequences
- Works for any trading style (short-term, value, ETF, leverage).
- Rules are data, not code — editable without releases.
- Slightly less "automatic" than a pure automaton; acceptable, because the founder's own system is subjective anyway.
- Analytics reads `events` + `finalColor`, decoupled from the question wording.

## Alternatives rejected
- **Hard-coded automaton:** unmaintainable across users; wrong for non-founder styles.
- **Free color picker only:** loses the anti-self-deception benefit of ordered questions.
