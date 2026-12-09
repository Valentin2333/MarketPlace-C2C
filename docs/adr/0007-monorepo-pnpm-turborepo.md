# 0007. Monorepo with pnpm 12 workspaces and Turborepo

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [0008](0008-internal-package-build-strategy.md), [monorepo.md](../architecture/monorepo.md) |

## Context

- **Today** ([data-and-tooling.md](../discovery/data-and-tooling.md) §6, §9, §13):
  - `frontend/` and `backend/` each have their own npm `package-lock.json`.
  - There is no root `package.json`, no pinned Node, and CI runs on Node 22.
  - The two apps share no code.
- **The iOS app needs** the API types and an API client shared with the web app, so a workspace is required.
- **Expo monorepo guide** ([stack-and-hosting.md](../research/stack-and-hosting.md) §4):
  - Isolated installs are supported from SDK 54. The escape hatch is `nodeLinker: hoisted` in `pnpm-workspace.yaml`.
  - Metro is configured automatically.
  - Duplicate `react-native` / `react` must be avoided.
- **pnpm 12.28.0** (§4; https://pnpm.io/settings/build, checked 2026-12-09):
  - `nodeLinker` defaults to `isolated`.
  - Dependency build scripts are blocked unless listed in **`allowBuilds`** (replaces `onlyBuiltDependencies`, removed in pnpm 11). `strictDepBuilds` defaults to `true`, so an unlisted build fails with `ERR_PNPM_IGNORED_BUILDS`.
  - `minimumReleaseAge` defaults to `1440` minutes.
- **Turborepo** has **no official Expo guide** (§4).

## Options considered

| | A. pnpm 12 + Turborepo 2.11.14 (chosen) | B. pnpm workspaces only | C. npm workspaces | D. Nx | E. Separate folders/repos |
|---|---|---|---|---|---|
| Strict dependencies | Yes (isolated) | Yes | Hoisted only | Depends on the package manager | n/a |
| Task caching | Local (+ remote optional) | None | None | Yes | None |
| Expo fit | Documented (pnpm); Turbo only for scripts | Documented | Documented | Plugin, extra concepts | Duplicate types |
| Supply-chain controls | `allowBuilds`, `minimumReleaseAge` | Same | Fewer | Depends on the package manager | Per repo |
| Learning cost | Low | Lowest | Low | High | Low, but ongoing drift |

## Decision

Use **pnpm 12.28.0 workspaces + Turborepo 2.11.14**, with the layout in [monorepo.md](../architecture/monorepo.md):
- apps: `apps/web`, `apps/api`, `apps/mobile`
- packages: `packages/shared`, `packages/api-client`
- `tooling/` and `docs/`

| Setting | Value | Where |
|---|---|---|
| `packageManager` | `pnpm@12.28.0` | Root `package.json` (Corepack) |
| Node | 24.14.0 | `.nvmrc`, `engines`, CI `node-version-file`, `eas.json` profiles |
| `nodeLinker` | Default `isolated`; switch to `hoisted` only if a native library fails to resolve (workspace-wide, and risks duplicate React, §13 #14) | `pnpm-workspace.yaml` |
| `allowBuilds` | Explicit allowlist, confirmed with `pnpm approve-builds` (candidates in [monorepo.md](../architecture/monorepo.md)) | `pnpm-workspace.yaml` |
| `minimumReleaseAge` | Keep the 1440-minute default; use `minimumReleaseAgeExclude` only for urgent security patches | `pnpm-workspace.yaml` |
| Catalog | `typescript ~6.0.3`, `zod 4.6.7`, `@types/node`, vitest 5 for packages/api | `pnpm-workspace.yaml` `catalog:` |
| Turborepo tasks | `lint`, `typecheck`, `test`, `build` (`dependsOn: ["^build"]`), `docs:pdf` | `turbo.json` |
| Native builds | **Not** run by Turbo; EAS Build runs from `apps/mobile` | `apps/mobile/eas.json` |

## Consequences

**Positive**
- One lockfile and one install.
- Shared zod schemas and the API client are imported, not copied.
- Install-script allowlisting and the release-age delay reduce supply-chain risk.
- CI runs only affected tasks (`turbo run --filter=...[origin/main]`).

**Negative**
- **Fresh resolution:** `pnpm import` can't merge two npm lockfiles. Compare key versions with data-and-tooling.md §6 before merging.
- **Settings change at merge:** Netlify and Render settings change on merge day (runbook in [monorepo.md](../architecture/monorepo.md)), and CI must move to `pnpm/action-setup` (§13 #1).
- **Release delay:** new releases arrive about 24 h late because of `minimumReleaseAge`.
- **EAS versions:** EAS images default to pnpm 11.28 / Node 22.23, so every build profile must pin `node` and `pnpm` (§0 I).

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §0 I, §4
- [data-and-tooling.md](../discovery/data-and-tooling.md) §6, §9, §13
- https://docs.expo.dev/guides/monorepos/ (checked 2026-12-09)
- https://pnpm.io/settings/build, https://pnpm.io/settings/node-modules, https://pnpm.io/blog/whats-different-in-pnpm-12 (checked 2026-12-09)
- https://turborepo.dev/docs/guides/frameworks (checked 2026-12-09)
