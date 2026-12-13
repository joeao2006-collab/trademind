# Versioning & Rollback — TradeMind

- **Last updated:** 2026-12-13

This project uses Git for version history. Work in small commits so any change can be reverted precisely.

## Baseline

| Tag | Commit | Meaning |
| --- | --- | --- |
| `v0.2.0-baseline` | `ea7a00b` | M1 + M2 done, docs realigned to per-market model, **before** the M2.5 rework |

## Daily workflow

```bash
git status                 # what changed
git diff                   # what changed, line by line
git add -A
git commit -m "feat(schema): add marketDays table"
```

Conventional Commits (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`).

## Rolling back

**Discard uncommitted changes** (you have not committed yet):

```bash
git restore .                 # revert working tree to last commit
git clean -fd                 # also delete new untracked files (careful)
```

**Undo the last commit but keep the changes:**

```bash
git reset --soft HEAD~1
```

**Go back to the baseline** (the state before M2.5):

```bash
# inspect first, without touching anything
git log --oneline
git diff v0.2.0-baseline --stat

# then, to actually return the working tree to it
git restore --source v0.2.0-baseline --worktree --staged .
```

**Experiment safely** — work on a branch; if it goes wrong, delete the branch:

```bash
git switch -c m2.5-experiment
# ...work...
git switch main               # back to the stable line
git branch -D m2.5-experiment # throw the experiment away
```

**Recover a commit you thought you lost** (before garbage collection):

```bash
git reflog                    # every position HEAD has been at
git reset --hard <sha>
```

## Milestone tags

Tag each milestone so you can always return to a known-good state:

```bash
git tag -a v0.3.0-m2.5 -m "M2.5: per-market redesign"
```

## Safety notes

- `node_modules/` and `dist/` are ignored; never commit them.
- Data lives in the browser (IndexedDB), **not** in Git. Git rollback does not affect your trading records — use the in-app JSON export/import for those.
- Before a large refactor, commit first. The baseline tag exists exactly for this.
