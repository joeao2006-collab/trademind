# ADR 0001 — Single codebase, PWA first, Capacitor later

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
The product targets both a web demo and an Android app. The founder is a solo developer (CS junior). Maintaining two native codebases (web + Android) doubles the data model, UI, and debugging surface — a common failure mode for student projects.

## Decision
Build one React + TypeScript SPA. Ship it as an installable **PWA** (GitHub Pages) for MVP. Package the same `dist/` with **Capacitor** in a later milestone for Play Store distribution.

## Consequences
- One codebase, one data model, one test suite.
- Web and Android stay in sync automatically.
- PWA install UX is slightly less native-feeling; acceptable for a daily-ritual app.
- Capacitor packaging deferred but not blocked — no architectural change needed.
- Native-only features (e.g. widgets) would need plugins; not needed for MVP.

## Alternatives rejected
- **Native Android + separate web:** two codebases, high maintenance.
- **Flutter:** good, but web build is heavier and the founder accepted the React/TS stack.
