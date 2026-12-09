# Runbook: merge day for the monorepo move

Use this runbook when the PR that moves `frontend/` to `apps/web` and `backend/` to `apps/api` merges into `main`. The plan behind it is [monorepo.md §10](../architecture/monorepo.md#10-merge-day-runbook-pr1).

Netlify (web) and Render (API) both deploy from `main`, and both are configured only in their dashboards. Their settings still point at `frontend` and `backend`, so they must change at the moment the PR merges. Until then, Netlify deploy previews of the PR fail because the old base directory no longer exists. That is expected, and it doesn't affect production.

```mermaid
flowchart LR
    PREP["Before merge<br>lock Netlify publishing<br>Render auto-deploy off"]
    SET["Change settings<br>Netlify package dir apps/web<br>Render root dir apps/api"]
    MERGE["Merge the PR"]
    BUILD["Netlify build runs<br>Render manual deploy"]
    VERIFY["Verify<br>site loads, login, WS, health"]
    OPEN["Unlock publishing<br>auto-deploy on"]
    ROLL["Rollback<br>previous deploys stay live"]
    PREP --> SET --> MERGE --> BUILD --> VERIFY --> OPEN
    BUILD -. "build fails" .-> ROLL
    VERIFY -. "smoke test fails" .-> ROLL
```

## 0. Preconditions

- [ ] The PR's three CI checks are green: `Lint & typecheck`, `Frontend (test · build)`, `Backend (test · build)`. The last two keep their old names, so existing required status checks still match. Add `Lint & typecheck` to the required checks after its first run.
- [ ] Locally on the PR branch, these all pass:
  - `pnpm install --frozen-lockfile`;
  - `pnpm check`;
  - `pnpm --filter @marketplace/api test:local`.
- [ ] Nobody else is merging to `main` during the window (about 30 minutes).
- [ ] The PR has no migrations. Migrations are never part of this runbook (see §6).

## 1. Before merging

| Netlify (`apps/web`) | Render (`apps/api`) |
| --- | --- |
| Deploys → **Lock to stop auto publishing**. Builds still run, but nothing goes live until you unlock. | Settings → **Auto-Deploy: Off**. |
| Note the currently published deploy, for rollback. | Note the current deploy ID, for rollback. |

## 2. Change the settings

### Netlify

| Setting | Old | New |
| --- | --- | --- |
| Base directory | `frontend` | **unset** (repository root) |
| Package directory | – | `apps/web` |
| Build command | `npm run build` | `pnpm --filter @marketplace/web build` |
| Publish directory | `frontend/dist` | `apps/web/dist` |
| Environment | `VITE_*` | `VITE_*` unchanged; add `NODE_VERSION=24.14.0` |

- `apps/web/netlify.toml` holds the same build command and publish directory, plus an `ignore` rule. Netlify reads the file only once the package directory is `apps/web`, and its values override the UI.
- The `ignore` rule skips builds when nothing relevant changed. It checks `apps/web`, the root `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json` and `.nvmrc`. With it, commits that only touch the API don't rebuild the site. A failing `git diff` (for example on the first build) exits non-zero, which means "build".
- Netlify detects pnpm from `pnpm-lock.yaml` and installs from the repository root before running the build command. `packageManager` pins pnpm 12.28.0. **Verify** in the build log that pnpm 12.28.0 and Node 24 are used.
- If the image can't provide pnpm 12, change the build command to `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @marketplace/web build`.

### Render

| Setting | Old | New |
| --- | --- | --- |
| Root Directory | `backend` | `apps/api` |
| Build Command | `npm install && npm run build` | `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @marketplace/api... build` |
| Start Command | `npm start` | `node dist/index.js` (what `npm start` ran) |
| Environment | unchanged | add `NODE_VERSION=24.14.0` |
| Build Filters → included paths | – | `apps/api/**`, `tooling/tsconfig/**`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.nvmrc` |

- The build filters matter because, with a root directory set, changes outside it don't auto-deploy (https://render.com/docs/monorepo-support, checked 2026-12-09). Add `packages/shared/**` once the API depends on it.
- Corepack resolves `pnpm@12.28.0` from the root `package.json` even when it runs inside `apps/api`. This was checked locally with Corepack 0.34.6 on Node 24.14.0.
- The install needs devDependencies (TypeScript, `tsx`). That is the same requirement today's npm build has, so `NODE_ENV=production` must not be set at build time.
- The install also downloads the `embedded-postgres` Linux binaries, a devDependency of the API used only by `test:local`. That costs build time but is harmless.

## 3. Merge

Merge the PR into `main` (squash).

## 4. Build and verify

| Netlify | Render |
| --- | --- |
| Netlify builds the merge commit. The result stays unpublished because publishing is locked. Open the deploy's permalink. | Manual Deploy → **Deploy latest commit**. Watch the build log for pnpm 12.28.0, Node 24 and a clean `tsc -b`. |
| Check that the home page loads. | `GET /health` returns 200. |
| Open a deep link (`/listings/<id>`) directly. It must work, which means `_redirects` is still in `dist`. | Log in from the web app against the new deploy. |
| Log in, and check that a chat WebSocket connects. | Do a WebSocket message round-trip (two browsers, one conversation). |
| Then **Publish deploy** and **Unlock** auto publishing. | Then turn **Auto-Deploy** back **On**. |

## 5. Rollback

| If… | Netlify | Render |
| --- | --- | --- |
| The build fails | The published deploy stays live. This follows from atomic deploys; confirm on the Deploys page. | "Your service continues running its most recent successful deploy" (https://render.com/docs/deploys, checked 2026-12-09). |
| The smoke test fails | Publish the previous deploy from the Deploys list. | Roll back to the noted deploy in the dashboard. |
| The move itself must be undone | Revert the PR, then restore base directory `frontend`, build `npm run build` and publish `frontend/dist`. | Revert the PR, then restore root `backend`, build `npm install && npm run build` and start `npm start`. |

## 6. Migrations

Migrations are not part of either deploy. When a later PR adds one, run it by hand after that PR merges. Use a machine with the target `DATABASE_URL` in `apps/api/.env`:

```sh
pnpm --filter @marketplace/api run migrate
```

The working directory matters: `dotenv` reads `.env` from it, and `pnpm --filter` runs inside `apps/api`.

## 7. After merging

Tell collaborators what to do once they pull. This is also in [CONTRIBUTING.md](../../CONTRIBUTING.md#after-the-move-to-apps-one-time).

1. Move `backend/.env*` to `apps/api/` and `frontend/.env*` to `apps/web/`.
2. Delete the old `frontend/` and `backend/` folders, which now hold only ignored files.
3. Run `pnpm install` from the root, and `git config blame.ignoreRevsFile .git-blame-ignore-revs`.
