---
name: git-workflow
description: Use this skill whenever the user asks to commit, ship, land, push, open a PR, or "save this work" in the WHY repo. Enforces branch + Conventional Commit + PR conventions, with a direct-to-main shortcut for trivial fixes. Invoke before running git commit / gh pr create so commits land with the right branch and message format from the start.
---

# git-workflow

Project git conventions for WHY. Follow these in order; do not skip steps.

## Step 1 — classify the change

Look at the diff (`git status` + `git diff`) and pick exactly one:

- **trivial** — typo fix, README/comment-only edit, `.gitignore` tweak, dependency version bump with no code change, formatting-only diff. **Single file, no behavior change.** → go to **Step 2A**.
- **non-trivial** — anything else: new feature, bug fix in code, refactor, multi-file edit, schema change, dependency add/remove, anything touching `backend/internal/` or `frontend/src/`. → go to **Step 2B**.

When in doubt, treat it as non-trivial. The branch+PR path is the default; trivial is the exception.

## Step 2A — trivial path (direct to main)

1. Confirm you are on `main` and it is clean apart from the trivial diff: `git status` and `git branch --show-current`. If not on main, switch to the non-trivial path instead — do not rewrite history to "make it trivial."
2. Stage the specific files (never `git add -A` / `git add .`).
3. Commit with a Conventional Commit message (see **Commit format** below). Most trivial fixes are `docs:`, `chore:`, or `style:`.
4. `git push origin main`.
5. Report the commit hash and a one-line summary. Stop.

## Step 2B — non-trivial path (branch + PR)

1. **Pick a type and slug.** Branch name = `<type>/<slug>`.
   - `type` ∈ `feat`, `fix`, `chore`, `docs`, `refactor`, `perf`, `test`, `build`.
   - `slug` is kebab-case, 2–5 words, describes the change not the file (`feat/orchestration-router`, not `feat/update-broker-go`).
2. **Create and switch to the branch from an up-to-date main:**
   ```bash
   git checkout main && git pull --ff-only && git checkout -b <type>/<slug>
   ```
   If `main` has uncommitted work the user wants to keep on the branch, `git stash`, branch, `git stash pop` — never `git reset --hard`.
3. **Stage specific files** and commit with a Conventional Commit message. One logical change per commit; multiple commits on the branch are fine (squash-merge collapses them).
4. **Run pre-PR checks** matching what was touched:
   - Frontend files changed → `cd frontend && npm run lint`
   - Backend files changed → `cd backend && go build ./...`
   - Both → run both. Fix failures before pushing; do **not** open a PR with red checks.
5. **Push the branch:** `git push -u origin <type>/<slug>`.
6. **Open the PR with `gh pr create`** using the template in **PR body template** below. PR title = the same Conventional Commit subject you'd use for the squash commit.
7. **Stop and report the PR URL.** Do not merge. The user reviews and clicks merge themselves.

## Step 3 — after the user merges (only if asked)

If the user says the PR is merged and asks for cleanup:

```bash
git checkout main && git pull --ff-only && git branch -d <type>/<slug>
git push origin --delete <type>/<slug>   # only if the remote branch still exists
```

GitHub is configured (or should be) to delete remote branches on merge — the second command is a fallback. Never `git branch -D` (force-delete) unless the user explicitly says the branch's commits are abandoned.

## Commit format — Conventional Commits

```
<type>(<optional-scope>): <imperative subject, lowercase, no trailing period>

<optional body explaining WHY, wrapped at ~72 chars>

<optional footer: BREAKING CHANGE: ..., Refs: #123, Co-Authored-By: ...>
```

Rules:
- **Type is lowercase.** Use `feat:` not `Feat:` (the repo has historical inconsistency — do not propagate it).
- **Allowed types:** `feat`, `fix`, `docs`, `chore`, `refactor`, `perf`, `test`, `build`, `style`, `ci`.
- **Scope is optional** but useful for narrow changes: `feat(broker):`, `fix(inbox-ws):`, `docs(claude-md):`.
- **Subject ≤ 72 chars**, imperative mood (`add`, not `added`/`adds`), no period at the end.
- **Body** explains *why*, not *what* — the diff already shows the what. Skip the body for self-evident changes.
- **Breaking changes** get a `BREAKING CHANGE:` footer **and** a `!` after the type: `feat(broker)!: change ProcessInboundMessage signature`.

Examples:
```
feat(broker): debounce AI replies per conversation
fix(auth): reject WS handshakes with empty origin
docs(claude-md): document settings package
chore: bump next from 14.2.3 to 14.2.5
refactor(gateway-wa)!: rename SendMessage to SendOutboundWA
```

## PR body template

Pass via heredoc to `gh pr create --body`:

```markdown
## Summary
<1–3 bullets — what changed and why>

## Test plan
- [ ] <how to verify locally>
- [ ] `npm run lint` (if frontend touched)
- [ ] `go build ./...` (if backend touched)
- [ ] <feature-specific check>

## Notes
<anything reviewer should know: schema changes, env var additions, migration order, etc. Delete this section if empty.>
```

The PR title is the same subject line you used (or would use) for the squash commit — Conventional Commit format, no PR number suffix.

## Hard rules

- **Never push directly to main from the non-trivial path.** If you're on a branch, you push the branch.
- **Never** `git push --force` / `--force-with-lease` to `main`. On feature branches, prefer `--force-with-lease` over `--force` when a force-push is genuinely needed (e.g. after `git rebase main`).
- **Never** `--no-verify`, `--no-gpg-sign`, or `commit.gpgsign=false`. If a hook fails, fix the root cause.
- **Never** amend a commit that's already pushed. Make a new commit; squash-merge will tidy the history.
- **Never** `git add -A` / `git add .` — name the files. Avoids accidentally staging `.env`, build artifacts, or in-progress unrelated work.
- **Never** delete a branch with `-D` unless the user has explicitly said its work is abandoned.

## Sensitive files — never stage

Refuse to stage and warn the user if any of these appear in the diff:
- `.env`, `.env.local`, `.env.production`
- anything under `backend/credentials/`, `*.pem`, `*.key`
- `frontend/.next/`, `node_modules/`, `backend/build.log` (should already be gitignored — flag if not)

## Reference

- Repo conventions evolve here. When a new rule is agreed (e.g., when CI is added), update this file in the same PR that introduces the rule.
- See `CLAUDE.md` for architecture context that informs commit scope naming (`broker`, `gateway-wa`, `inbox-ws`, `auth`, etc. mirror `backend/internal/` packages).
