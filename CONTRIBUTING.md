# Contributing

This repository is a pnpm 12 + Turborepo monorepo:

| Path | Package | What it is |
| --- | --- | --- |
| `apps/web` | `@marketplace/web` | React 19 + Vite web app (Netlify) |
| `apps/api` | `@marketplace/api` | Express 5 + Postgres API and WebSocket server (Render) |
| `tooling/tsconfig` | `@marketplace/tsconfig` | Shared TypeScript base configs |
| `tooling/scripts` | `@marketplace/scripts` | Repository scripts (TypeScript, run with `tsx`) |

The architecture is described in [docs/architecture/monorepo.md](docs/architecture/monorepo.md) and the decisions in [docs/adr](docs/adr).

## Workflow

We use **trunk-based development**. `main` is always releasable, and Netlify and Render deploy from it.

1. Branch from an up-to-date `main` with a short-lived branch:
   - `feat/<topic>` for features;
   - `fix/<topic>` for bug fixes;
   - `chore/<topic>` for tooling, dependencies, docs and CI.

   Keep branches to a few days of work. Rebase on `main` rather than merging `main` in.
2. Commit in small, logical steps with **Conventional Commits**: `type(scope): subject`.
   - Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `style`, `build`, `ci`, `chore`, `revert`.
   - Scopes: the app or package, e.g. `web`, `api`, `mobile` or `shared`.
   - The `commit-msg` hook runs commitlint (`@commitlint/config-conventional`). A mass formatting commit (`style: …`) gets its full SHA added to `.git-blame-ignore-revs`.
3. Open a pull request into `main` using the PR template.

### Pull request rules

- One concern per PR. Don't mix refactors, formatting and behaviour changes.
- The PR title is a Conventional Commit subject; it becomes the squash-merge message.
- Fill in the template: summary, screenshots (light **and** dark theme for UI changes), test plan and checklist.
- Changes to `apps/web` must leave the web app's behaviour unchanged unless the PR is explicitly about changing it.
- Never commit secrets: `.env*` files are ignored, and only `*.example` files are tracked.
- Migrations get their own review: see [Database migrations](#database-migrations).

### Review gate

A PR merges only when:

- these required CI checks are green: `Lint & typecheck`, `Frontend (test · build)` and `Backend (test · build)`;
- a code owner has approved it (see `.github/CODEOWNERS`);
- every review conversation is resolved.

Merge with **squash** (or rebase for a series of commits that are already clean). The repository owner sets this up under branch protection for `main`: require a PR, the three status checks above, code-owner review and linear history, and block force pushes.

## Prerequisites

- **Node 24** (`.nvmrc`; `engines` requires `>=24.3 <25`).
- **pnpm 12.28.0** (`packageManager` in `package.json`):
  - `corepack enable` (it may need an elevated shell on Windows; see [Windows notes](#windows-notes));
  - or `npm i -g pnpm@12.28.0`.
- Git. On Windows, use Git Bash for the commands below.

## Running everything

```sh
pnpm install
```

`pnpm install` also installs the git hooks (the root `prepare` script runs `lefthook install`). Hook installation is skipped when `CI` is set or `LEFTHOOK=0`.

| Task | Command |
| --- | --- |
| Web dev server | `pnpm --filter @marketplace/web dev` |
| API dev server | `pnpm --filter @marketplace/api dev` |
| Lint (Biome + no-comments check) | `pnpm lint` |
| Format and apply safe fixes | `pnpm format` |
| Type-check every package | `pnpm typecheck` |
| Unit and integration tests | `pnpm test` |
| Build everything | `pnpm build` |
| Everything CI runs | `pnpm check` |
| API tests on a throwaway Postgres 16 | `pnpm --filter @marketplace/api test:local` |
| Apply migrations (`apps/api/.env`) | `pnpm --filter @marketplace/api migrate` |
| Apply migrations (`apps/api/.env.test`) | `pnpm --filter @marketplace/api migrate:test` |
| Run one package's task through Turbo | `pnpm turbo run build --filter=@marketplace/web` |

Environment variables are documented in [apps/web/README.md](apps/web/README.md) and [apps/api/README.md](apps/api/README.md). Run API commands through `pnpm --filter @marketplace/api …` or from inside `apps/api`: `dotenv` loads `.env` from the current directory, so never start API code from the repository root.

### API tests

The API tests are integration tests against a real Postgres. **They truncate tables**, so never point them at a database that holds data you care about.

- `pnpm --filter @marketplace/api test:local` needs no setup. It:
  1. starts a PostgreSQL 16 server from the `embedded-postgres` package on a free high port, with a temporary data directory;
  2. creates `marketplace_test` and runs the migrations;
  3. runs vitest with the same environment as CI;
  4. stops the server and deletes the data directory.

  It never connects to a PostgreSQL service already installed on your machine.
- `pnpm --filter @marketplace/api test` (and `pnpm test` / `pnpm check`) runs the tests against `DATABASE_URL` from the environment or `apps/api/.env.test`. When neither is set it skips and prints the `test:local` command. CI provides a Postgres 16 service.
- The fake environment in `apps/api/scripts/testLocal.ts` (`CI_ENV`) mirrors the `Backend (test · build)` job's `env` block in `.github/workflows/ci.yml`. Change both together.
- A local Postgres without TLS needs `?sslmode=disable` in `DATABASE_URL`. Without it, `src/db/pool.ts` connects with SSL, which hosted databases such as Neon require.

### Database migrations

- Migrations are plain SQL files in `apps/api/migrations`, named `NNNN_description.sql` and applied in file-name order. Each applied file is recorded in `schema_migrations`.
- Never edit or rename a migration that has been merged. Add a new file with the next number.
- Prefer additive, backwards-compatible changes: the web app and the API deploy independently.
- Migrations are not part of any deploy. After the PR merges, someone runs `pnpm --filter @marketplace/api migrate` against the target database.
- Every PR that adds a migration must have it reviewed as part of the PR, including what happens to existing rows.

## Dependencies

- Versions shared across packages live in the `catalog` in `pnpm-workspace.yaml`. Reference them with `"typescript": "catalog:"`.
- pnpm refuses package versions published less than 24 hours ago (`minimumReleaseAge`, pnpm's default). Renovate waits the same 24 hours.
- Install scripts only run for packages listed in `allowBuilds` in `pnpm-workspace.yaml`. Review a new package's install script before adding it there: pnpm fails with `ERR_PNPM_IGNORED_BUILDS` until you decide.
- There is one lockfile, `pnpm-lock.yaml`. CI installs with `--frozen-lockfile`, so commit lockfile changes together with the `package.json` change.
- Renovate (`renovate.json`) opens grouped update PRs weekly and lockfile maintenance monthly. Only devDependency patch updates automerge (after CI passes). Expo-pinned packages are left to `expo install --fix`.

## Code style

- **Biome 2.6.10** formats and lints everything (`biome.json`). There is no ESLint or Prettier. Install the Biome VS Code extension (it's in `.vscode/extensions.json`).
- **TypeScript 6.0** with `strict` on. Shared settings live in `tooling/tsconfig`.
- **All scripts are TypeScript run with `tsx`.** No Python, and no shell scripts beyond one-line `package.json` commands.

### No comments in code

The repository owner's rule is that **there are no comments in the codebase**. It covers:

- every `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs` and `.cjs` file;
- the JSON configs;
- the YAML, TOML and shell files, and dotfiles such as `.gitignore`.

Exceptions:

- triple-slash `/// <reference …>` directives;
- generated files on the allowlist in `tooling/scripts/check-no-comments.ts`;
- CSS, where a comment is genuinely needed;
- Markdown.

Name things so that they don't need a comment. Explanations belong in the PR description, the ADRs or the docs. Suppression comments such as `biome-ignore` are not allowed either: change the code or the configuration, and record the reason in [Lint rule decisions](#lint-rule-decisions).

`pnpm lint:comments` (part of `pnpm lint`, the pre-commit hook and CI) runs `tooling/scripts/check-no-comments.ts`. It uses the TypeScript scanner to find comments in tracked and new files and prints each finding as `file:line:col`.

### Git hooks (lefthook)

| Hook | Runs |
| --- | --- |
| `pre-commit` | `biome check --staged`, the no-comments check, `turbo run typecheck` for the packages affected since `HEAD` |
| `commit-msg` | commitlint |

If the hooks are missing, run `pnpm exec lefthook install`. Don't bypass them with `--no-verify`: CI runs the same checks.

## Lint rule decisions

`biome.json` starts from Biome's `recommended` preset. The changes below are the only deviations from it. The "all" rules come from `biome migrate eslint --include-inspired`, run on the previous `@eslint/js` + typescript-eslint recommended configs (ADR 0010). Because comments aren't allowed in `biome.json`, the reasons are recorded here. Update this table whenever you change the configuration.

| Rule or setting | Scope | Setting | Reason |
| --- | --- | --- | --- |
| `correctness/noUnusedVariables` | all | error | From `@typescript-eslint/no-unused-vars`. Biome ignores `_`-prefixed names, as the old API config did. |
| `performance/noDelete` | all | error | `biome migrate` maps ESLint `no-delete-var` to it as an "inspired" rule. It's broader: it bans every `delete`. No existing code used `delete`; use destructuring. |
| `style/noCommonJs` | all | error | From `@typescript-eslint/no-require-imports`. ESM only. |
| `style/noNamespace` | all | error | From `@typescript-eslint/no-namespace`. |
| `style/useAsConstAssertion` | all | error | From `@typescript-eslint/prefer-as-const`. |
| `style/useErrorCause` | all | error | From ESLint `preserve-caught-error`. Rethrown errors keep their cause. |
| `style/useSpreadOverApply` | all | error | From ESLint `prefer-spread`. |
| `suspicious/noConstantBinaryExpressions` | all | error | From ESLint `no-constant-binary-expression`. |
| `suspicious/noEmptyBlockStatements` | all | error | From ESLint `no-empty`. New code handles or rethrows errors explicitly. The old configs allowed empty `catch` blocks; see the legacy override below. |
| `suspicious/noUnassignedVariables` | all | error | From ESLint `no-unassigned-vars`. |
| `suspicious/noVar` | all | error | From ESLint `no-var`. |
| `assist/organizeImports` | all except legacy apps | on | Sorted imports for new code. |
| `assist/organizeImports` | `apps/web`, `apps/api` | off | Reordering imports changes ES module evaluation order (side-effect imports such as `dotenv/config` and CSS order), so it is not behaviour-neutral for the existing apps. |
| `style/noNonNullAssertion` | `apps/web`, `apps/api` | off | The existing code has 9 non-null assertions (`!`), which the previous ESLint setup allowed. Removing them means adding runtime checks, which changes behaviour. |
| `suspicious/noEmptyBlockStatements` | `apps/web`, `apps/api` | off | The old configs set `no-empty` with `allowEmptyCatch`. The existing best-effort `catch {}` blocks are intentional, and filling them would need a comment (not allowed) or new logic. |
| `correctness/useExhaustiveDependencies` | `apps/web` | warn | Same level as the previous `react-hooks/exhaustive-deps`. Changing dependency arrays changes effect timing. |
| `correctness/useHookAtTopLevel` | `apps/web` | error | Replaces `react-hooks/rules-of-hooks`. |
| `style/useComponentExportOnlyModules` (`allowConstantExport`) | `apps/web` | error | Replaces `react-refresh/only-export-components` with the same option. |
| `a11y/noLabelWithoutControl`, `a11y/noStaticElementInteractions`, `a11y/useKeyWithClickEvents` | `apps/web` | warn | New findings that ESLint never checked. Fixing them changes the rendered DOM and keyboard behaviour, so they are left for a dedicated accessibility PR. |
| `suspicious/noArrayIndexKey` | `apps/web` | warn | Changing React keys changes reconciliation behaviour; left for a dedicated PR. |
| linter | `apps/web/index.html` | off | The inline pre-paint theme script is deliberately ES5 (`var`, `function`, `catch (e)`) and ships verbatim. Rewriting it changes what runs before the bundle loads. |
| `a11y/noSvgWithoutTitle` | `apps/web/public/**` | off | Static SVG files (the favicon) are served as images, not inline SVG, so a `<title>` has no effect. |
| Markdown formatter and linter | all | off | Biome's Markdown formatting rewrote hand-aligned tables in the docs. |
| Formatter | all | 2 spaces, LF, width 80, double quotes, semicolons, trailing commas | Matches the style most existing code already used (2 spaces, semicolons, trailing commas, wrapping near 80 columns), so the bulk formatting commit stayed as small as possible. Double quotes replaced the single quotes in the old ESLint configs and some files. |

The remaining warnings in the legacy apps (`useExhaustiveDependencies`, a11y, `noArrayIndexKey`, two `complexity/useOptionalChain` in the API and four CSS `noDescendingSpecificity`) are known. Fix them in focused PRs with tests.

The web app's old ESLint config also ran the React Compiler rules from `eslint-plugin-react-hooks` 7. Biome has no equivalent, so that coverage is gone. Those rules already reported four errors before the migration.

## Windows notes

- **Shell**: use Git Bash. The scripts are cross-platform (Node and `tsx`), and the docs use POSIX syntax.
- **Line endings**: `.gitattributes` forces LF (`* text=auto eol=lf`), whatever `core.autocrlf` says. If an older clone shows every file as modified, run `git add --renormalize .` and check `git status`.
- **Blame**: run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once, so `git blame` skips the bulk formatting and comment-removal commits. GitHub applies it automatically.
- **pnpm**: `corepack enable` writes into the Node install directory, which needs an elevated shell when Node is in `Program Files`. Use `npm i -g pnpm@12.28.0` instead. Don't run the project itself in an elevated shell.
- **Local Postgres**: `test:local` uses its own PostgreSQL 16 binaries from the `@embedded-postgres/windows-x64` package, on a random port with a temporary data directory. It doesn't use or modify a PostgreSQL Windows service you may have installed. PostgreSQL refuses to run with administrator rights, so run it from a normal (non-elevated) terminal.
- **Paths with spaces**: the scripts quote paths and call `node` directly, so a checkout under a folder with spaces (e.g. `C:\VS Projects\…`) works.

## After the move to `apps/` (one-time)

The web app moved from `frontend/` to `apps/web` and the API from `backend/` to `apps/api`. Git only moves tracked files. Ignored files stay behind in the old folders: `node_modules`, `dist` and your `.env` files. After pulling:

1. Move `backend/.env*` to `apps/api/` and `frontend/.env*` to `apps/web/`. Don't commit them.
2. Delete the old `frontend/` and `backend/` folders.
3. Run `pnpm install` from the repository root. There are no `package-lock.json` files any more.
