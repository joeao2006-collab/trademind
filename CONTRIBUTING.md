# Contributing to TradeMind

Thanks for your interest. This is a small, opinionated project with a strong bias toward **low daily friction** and **honest self-reporting**. Please read `docs/WORKFLOW.md` before opening a PR.

## Quick start

```bash
git clone <repo>
cd trademind
npm ci
npm run dev        # http://localhost:5173
```

Other commands: `npm run test` (watch), `npm run test:run`, `npm run typecheck`,
`npm run lint`, `npm run build`.

> Status: **v0.1.0** — daily ritual, heatmaps, weekly review, curves and
> attribution are implemented. See `docs/ROADMAP.md` for what comes next.

## Ground rules

1. **Don't add required daily-entry fields.** The daily ritual must stay under ~30 seconds. New fields are weekly/optional by default.
2. **Keep business logic pure.** Color derivation, TWR, attribution, and calendar math live in `src/core/domain` and must be framework-free and unit-tested.
3. **Don't hard-code one trader's system.** Strategy rules are user data, not code.
4. **Never let outcomes leak into the questionnaire.** No P&L or curves while a day's color is being decided.
5. **Migrations are additive.** Add a new Dexie version; never rewrite an old one.

## Workflow

- Branch from `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`.
- Conventional Commits.
- PRs must pass lint, typecheck, tests, build (CI enforces this).
- Update docs when behavior changes; add a `DEVLOG.md` entry for significant changes.

## Where things live

See `docs/ARCHITECTURE.md` §3 for the module map and dependency rules.

## Reporting bugs

Use the bug report template. **Never paste real portfolio values** — use demo data or redact.

## Code of conduct

Be civil, be specific, assume good faith. Critique ideas, not people.
