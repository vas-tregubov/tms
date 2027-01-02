# Contributing

## Git workflow

* `main` — stable releases;
* `develop` — current development version;
* `feature/*` — new functionality;
* `fix/*` — bug fixes;
* `chore/*` — configuration and maintenance;
* `docs/*` — documentation.

Changes are added to `develop` through pull requests.

### Naming

- **Branches:** use lowercase kebab-case in `category/short-task-name` format
  with the categories listed above, for example `feature/db-setup-seed`.
- **Commits and pull request titles:** follow
  [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/)
  using `type(scope): description`, where scope is optional. Write a short English
  description starting with an action verb, without a trailing period, for example
  `feat(database): implement development database setup and seed`.
  Pull request titles describe the overall result of the changes.
  Automatically generated merge commits are exempt.

## AI-assisted development

- **Instructions & Skills:** follow [canonical instructions](.ai/instructions.md)
  and applicable [.ai/skills/](.ai/skills/). `AGENTS.md`, `CLAUDE.md` and
  `.agents/skills/` are provider adapters. Work only within authorized scope.
- **Codex:** restart in the trusted repository to load [configuration](.codex/config.toml)
  and [rules](.codex/rules/project.rules). Keep workspace sandboxing; never use
  Full Access. Inspect approvals: automatic review is not human approval, which
  project files cannot enforce per operation. Retain manual review for sensitive actions.
- **Claude Code:** use [configuration](.claude/settings.json), `acceptEdits` and
  sandboxing with regular permissions. Check `/permissions` and `/sandbox`.
  Use v2.1.314 or newer for outside-directory write protection. Bypass mode and
  unsandboxed retries remain disabled.
- **Security:** protected instructions, CI, hooks and package files require
  confirmation; blocked security settings are edited manually. Review raw SQL,
  migrations and deletion commands. Follow canonical dependency approval rules.
  No project MCP server is automatically approved. Inspect inherited permissions;
  project defaults and allowlists are not authorization or isolation guarantees.
  Do not broaden executable permissions/directories or bypass protections through
  commands, scripts or tools. Workspace sandboxing restricts writes, not all reads.
  Request narrow network/access approval for blocked checks; never disable protection.
  Keep browser reports, screenshots and traces local; do not publish them externally.
- **Database:** agents must not modify working `tms_dev`. Use isolated `tms_test`
  schemas with explicit test parameters, verify the actual database before writes,
  and do not read working env files. Test/network approval never authorizes
  working-database migrations; clean up only owned test resources.
- **Git:** developers perform commit, push, merge and branch deletion manually.
  Agents provide commands and commit messages. Keep Husky and lint-staged enabled;
  never bypass hooks or move the full test suite into them.

## Project setup

Install Node.js 24, npm and PostgreSQL 17 yourself, and start PostgreSQL. Use an
existing local PostgreSQL role with access to the maintenance database `postgres`
and permission to create `tms_dev`, apply migrations and install required
extensions, including `btree_gist`. These commands do not install PostgreSQL,
create roles or grant permissions.

From the repository root, install dependencies and prepare missing local env files:

```bash
npm run setup
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env.local
```

Keep existing env files. Set `DB_USER` in `backend/.env` to your local PostgreSQL
role, and set `DB_PASSWORD` only if required. Keep credentials out of Git.
Environment variables override file settings. Frontend env values are public;
`VITE_API_BASE_URL` selects the API URL.

Prepare the working database from `backend`:

```bash
cd backend
npm run db:setup
npm run db:seed
npm run build
npm run db:check
```

`db:setup` creates a missing `tms_dev` and applies existing migrations. `db:seed`
adds missing demo records and preserves existing edits. Both run directly from
TypeScript after dependency installation; they do not need `dist`. The existing
`db:check` uses compiled code, so build before running it. The public setup/seed
commands accept only local `tms_dev` with `NODE_ENV` unset or `development`; they
reject production, remote connections and `tms_test`.

Create `tms_test` manually before local backend database tests or smoke checks.
Neither the tests nor the smoke server creates the database. They create their
own random schemas, apply migrations and populate fixtures; the test role needs
schema creation and migration/extension permissions. The E2E setup selects
`DB_NAME=tms_test`; it does not provision it. GitHub Actions provisions the database
through the PostgreSQL service's `POSTGRES_DB` setting.

Pass `DB_HOST`, `DB_PORT`, `DB_USER` and `DB_NAME=tms_test` explicitly; set
`DB_PASSWORD` in the environment only if needed. Do not use working env files or
public development setup/seed commands for tests. Follow the isolation rules above.
From the repository root:

```bash
npm --prefix backend test -- --runInBand
DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=your_test_role DB_NAME=tms_test npm --prefix backend run test:e2e -- --runInBand
npm --prefix frontend test
npm --prefix frontend run test:e2e
```

Install Chromium once with `npx playwright install chromium` from `frontend`.
Playwright builds and starts its preview locally; when `CI` is set, build first.
For browser tests against the isolated real API, from the repository root:

```bash
TRIP_SMOKE=1 VITE_API_BASE_URL=http://127.0.0.1:55441/api DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=your_test_role DB_NAME=tms_test npm --prefix frontend run test:e2e -- trip-create
```

Playwright starts/stops both servers in this mode. For manual API checks, use the
same test `DB_*` parameters with `npm --prefix backend run test:smoke:serve`.
The smoke server binds to `127.0.0.1:55441` and seeds drivers, vehicles, a distribution
center and routes. Stop it with SIGINT/SIGTERM and let schema cleanup finish.
Keep ports 4173 and 55441 free for these checks.

Start the backend and frontend in separate terminals:

```bash
# From backend
npm run start:dev
```

```bash
# From frontend
npm run dev
```

The backend binds to `127.0.0.1`; another interface requires developer approval.
Dependencies and database preparation are not required on every start. Reinstall
when dependencies change, rerun setup after migration changes, and seed again
only when missing demo data is needed.

## Starting a new task

Switch to `develop` and download the latest changes:

```bash
git switch develop
git pull --ff-only origin develop
git fetch --prune
```

Create a branch for the task:

```bash
git switch -c <type>/<short-task-name>
```

Example:

```bash
git switch -c feature/routes-api
```

### Stacked branches

If a task depends on a feature branch that has not yet merged into `develop`,
create the dependent local branch from that feature branch instead of `develop`.
You may work, stage changes with `git add`, and create local commits there.
`git add` and `git commit` operate locally; only `git push` sends changes to the
remote repository. By default, do not push the dependent branch or open its pull
request into `develop` until the base feature branch has merged.

After the base branch merges:

```bash
git fetch --prune
git switch <dependent-branch>
git rebase origin/develop
```

Resolve any conflicts and rerun the standard project checks. Only after the
checks pass, push the branch and open a pull request into `develop`.

Keep stacks short: the recommended maximum depth is 2–3 dependent feature
branches. If further work requires a deeper stack, prefer an independent task.

The existing Git policy still applies: the developer performs commits, pushes,
and merges manually; coding agents do not execute them. Destructive Git
operations and force pushes require an explicit request.

## Rebase and merge

### Rebase

Use `rebase` when `develop` has changed while you are working in your branch.

Update remote branch information:

```bash
git fetch origin
```

Rebase your branch onto the latest `develop`:

```bash
git rebase origin/develop
```

If the branch was already pushed to GitHub:

```bash
git push --force-with-lease
```

Use rebase only in your own working branch. Do not rebase `main`, `develop`, or another developer’s branch.

### Merge

When the task is complete, create a pull request:

```text
working branch → develop
```

On GitHub, use:

```text
Create a merge commit
```

Do not merge `develop` into your working branch locally. Use rebase to update the working branch and a pull request to merge the completed work into `develop`.

## After merging a pull request

Switch to `develop`:

```bash
git switch develop
```

Download the merged changes:

```bash
git pull --ff-only origin develop
```

Remove outdated remote branch references:

```bash
git fetch --prune
```

Delete the local working branch:

```bash
git branch -d <branch-name>
```

## When to use `git pull`

Run:

```bash
git pull --ff-only origin develop
```

* before creating a new working branch;
* after a pull request has been merged;
* when you need the latest version of `develop`.

Do not run `git pull` randomly inside a working branch. Use `git fetch` and `git rebase origin/develop` to update it.
