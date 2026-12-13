# Changelog

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- M1: project scaffold (Vite + React 18 + TypeScript + Tailwind + Dexie + i18next + Vitest).
- Pure domain core: day-state derivation, override rules, gate evaluation, TWR,
  forward excess-return attribution, FX merge, streaks, day-boundary/calendar helpers.
- Dexie schema v1 with idempotent seeding and three rule templates.
- Versioned JSON export/import.
- zh-Hant + en i18n with a key-parity test.
- Minimal app shell and a calendar-driven year heatmap.
- 107 unit/component tests; typecheck, lint, build and PWA generation verified.
- Design documentation: PRD, architecture, data model, questionnaire spec, roadmap, devlog.
- Architecture decision records (0001–0004).
- Development workflow guide, CI and GitHub Pages deploy workflows.
- Bilingual README, MIT license.

### Notes
- Design phase complete; M1 (skeleton, domain core, persistence) is implemented.
  The UI is still a placeholder — the daily ritual and analytics arrive in M2/M3.
