# Development Workflow — TradeMind

- **Status:** Draft v0.2
- **Last updated:** 2026-12-13

## 0. Version control

The repo is a Git repository. Work in small commits; each milestone is tagged.
See [`VERSIONING.md`](VERSIONING.md) for rollback procedures and the baseline tag.

## 1. Branching

Trunk-based with short-lived branches.

```
main            ← always deployable, protected
feat/<slug>     ← feature work
fix/<slug>      ← bug fixes
docs/<slug>     ← documentation
chore/<slug>    ← tooling, deps
```

- Branch from `main`, open a PR back to `main`.
- Squash-merge. Delete branch after merge.
- No direct pushes to `main` once protection is on.

## 2. Commit messages

[Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

<body optional>

<footer optional>
```

Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`.
Scopes: feature/module names, e.g. `calendar`, `questionnaire`, `ledger`, `analytics`, `core`.

Examples:
- `feat(questionnaire): derive day color worst-wins`
- `fix(ledger): correct TWR on same-day cash flow`
- `docs(adr): record attribution decision`

## 3. Pull requests

PR template must state:
- **What** changed and **why**
- **Screenshots** for UI changes
- **Tests** added/updated
- **Docs** updated (if behavior changed)
- Checklist: lint, typecheck, tests pass

Review: at least self-review against the checklist before merge (solo project may merge self-reviewed PRs; contributors need one approval).

## 4. Definition of Done

A change is done when:
- [ ] Behavior matches the spec (`PRD` / `DATA_MODEL` / `QUESTIONNAIRE`)
- [ ] Unit tests cover new pure logic
- [ ] Lint + typecheck + tests pass locally and in CI
- [ ] Docs updated (and DEVLOG entry if significant)
- [ ] No new required field that increases daily entry friction

## 5. Module rules

- New code lives in `src/features/<name>/` or `src/core/<area>/`.
- Features import from `core/*` only; cross-feature imports go through `index.ts` and are discouraged.
- Pure business logic goes in `core/domain` and must be framework-free (no React, no Dexie).
- Every new pure function gets unit tests in the same PR.

## 6. Database changes

- Never edit an existing Dexie version block; add a new `db.version(n+1)` with an upgrade function.
- Migrations must be additive or copy data before deleting.
- Export/import must handle the new schema version.
- Update `DATA_MODEL.md`.

## 7. i18n rules

- No hard-coded user-facing strings; use i18n keys.
- Every key exists in both `zh-Hant` and `en`.
- Missing translation falls back to `en`; CI warns (not fails) on missing keys.

## 8. CI/CD (GitHub Actions)

`.github/workflows/ci.yml` on every PR and push to `main`:
1. `npm ci`
2. `npm run lint`
3. `npm run typecheck`
4. `npm run test -- --run`
5. `npm run build`

`.github/workflows/deploy.yml` on push to `main`:
- build → deploy `dist/` to GitHub Pages.

## 9. Releases

- Semantic version tags `v0.x.y`.
- `CHANGELOG.md` updated per release (Keep a Changelog format).
- Release notes summarize user-visible changes.

## 10. Documentation map

| File | Purpose | Audience |
| --- | --- | --- |
| `README.md` | overview, quickstart | users, contributors |
| `docs/PRD.md` | what & why, scope | contributors |
| `docs/ARCHITECTURE.md` | how, modules, stack | contributors |
| `docs/DATA_MODEL.md` | schema, metrics | contributors |
| `docs/QUESTIONNAIRE.md` | color logic & rules | contributors |
| `docs/ROADMAP.md` | milestones | everyone |
| `docs/DEVLOG.md` | running log | maintainer |
| `docs/adr/` | decisions + rationale | contributors |
| `docs/WORKFLOW.md` | this file | contributors |

## 11. Issue conventions

Labels: `type:feature`, `type:bug`, `type:docs`, `area:<module>`, `good-first-issue`, `milestone:M1..M5`.
Issues for v0.2+ features are labeled `backlog` and not scheduled.
