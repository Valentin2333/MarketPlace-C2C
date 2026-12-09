# Monorepo: layout, packages, tooling, CI and merge day

> How `frontend/` and `backend/` become `apps/web` and `apps/api` next to a new `apps/mobile` in one pnpm 12 + Turborepo workspace, with two shared packages, one Biome config and one CI workflow on Node 24.
> Only the folder move, the Biome switch and one additive static file (`apps/web/public/turnstile.html`, [ADR 0015](../adr/0015-turnstile-on-native.md)) touch `apps/web` now; the web keeps its tests, build and Netlify deploy. The merge-day runbook (§10) switches Netlify and Render without downtime.
> Decisions: [ADR 0007](../adr/0007-monorepo-pnpm-turborepo.md), [ADR 0008](../adr/0008-internal-package-build-strategy.md), [ADR 0009](../adr/0009-typescript-6-not-7.md), [ADR 0010](../adr/0010-biome-replaces-eslint.md), [ADR 0011](../adr/0011-testing-stack.md).

## 1. Layout

```text
.                                   repo root (private, not published)
├─ apps/
│  ├─ web/          @marketplace/web       was frontend/  · Vite 8 + React 19 · Netlify
│  ├─ api/          @marketplace/api       was backend/   · Express 5 + ws + pg · Render
│  │  ├─ src/  migrations/  scripts/       migrations stay next to src/ (data-and-tooling.md §13 #7)
│  │  └─ tests/  tests/contract/           new: *.contract.test.ts (strict zod parsing)
│  └─ mobile/       @marketplace/mobile    Expo SDK 58 · iOS + web preview (Vercel)
│     ├─ src/app/                          Expo Router routes (docs/product/navigation-map.md)
│     ├─ src/…                             layers: see mobile-layers.md
│     └─ app.config.ts  eas.json  metro.config.ts  vercel.json  jest.config.js  .env.example
├─ packages/
│  ├─ shared/       @marketplace/shared     zod schemas, DTO types, enums, limits, pure helpers
│  └─ api-client/   @marketplace/api-client typed fetch client, refresh single-flight, WS client
│                                          + entry @marketplace/api-client/query (TanStack hooks, key factory)
├─ tooling/
│  ├─ tsconfig/     @marketplace/tsconfig   base.json · library.json · node.json
│  └─ scripts/                             run with tsx from the root:
│                                          check-boundaries.ts · check-bundle-secrets.ts · check-bundle-size.ts
├─ docs/            discovery/ research/ product/ architecture/ adr/
│  └─ pdf/          @marketplace/docs-pdf   src/ renders Markdown + Mermaid to PDF (optional task)
├─ .github/workflows/ci.yml
├─ package.json      packageManager pnpm@12.28.0, root scripts, root devDependencies
├─ pnpm-workspace.yaml  pnpm-lock.yaml  turbo.json  biome.json
├─ .nvmrc            24.14.0
├─ .gitignore        root ignore (data-and-tooling.md §13 #16)
├─ .git-blame-ignore-revs   the one Biome formatting commit
└─ renovate.json
```

| Package | Contains | Consumed by | Built how | Tests |
|---|---|---|---|---|
| `@marketplace/shared` | zod 4 schemas for every API response and request body, inferred types, enums (report reasons, roles, statuses), limits (`maxListingImages`), no I/O | api-client, mobile, api (contract tests, new endpoints) | `tsc -b` → `dist/` for Node; source for bundlers (§3) | vitest 5 |
| `@marketplace/api-client` | `createApiClient({ baseUrl, tokenProvider, fetch })`, `ApiError`, refresh single-flight, `sessionExpired` / `accountBanned` events, WS client; `./query`: query-key factory, hooks, mutation defaults | mobile (web adoption is a follow-up, §9) | same as shared | vitest 5 |
| `@marketplace/tsconfig` | shared `tsconfig` presets | every package | none (JSON) | – |
| `@marketplace/docs-pdf` | tsx script around `@mermaid-js/mermaid-cli` 12 | humans | none | – |

Package rules (enforced by `tooling/scripts/check-boundaries.ts` and Biome `noRestrictedImports`, see [mobile-layers.md](mobile-layers.md)):

| Rule | Why |
|---|---|
| `packages/*` never import from `apps/*` | No cycles; packages stay reusable |
| `shared` has one runtime dependency: `zod` | Runs unchanged in Node, Metro, Vite and Jest |
| `api-client` core imports no `react`, `react-native` or `expo-*`; storage comes in through the injected `TokenProvider` | Same client for iOS, web preview and (later) the Vite web app |
| `api-client/query` is the only place that imports `@tanstack/react-query` (optional peer) | The core stays framework-free |
| No `enum`, `namespace` or parameter properties in packages (`erasableSyntaxOnly`) | Babel (Metro), Vite and Node type stripping all handle the source |

## 2. Package dependency graph

```mermaid
flowchart TB
    subgraph APPS["apps"]
        WEB["@marketplace/web<br>Vite SPA"]
        API["@marketplace/api<br>Express + ws"]
        MOB["@marketplace/mobile<br>Expo SDK 58"]
    end
    subgraph PKGS["packages"]
        ACQ["@marketplace/api-client/query<br>TanStack hooks + keys"]
        AC["@marketplace/api-client<br>fetch client + WS"]
        SH["@marketplace/shared<br>zod schemas + types"]
    end
    TSC["@marketplace/tsconfig<br>presets, dev only"]
    MOB --> ACQ
    MOB --> AC
    MOB --> SH
    ACQ --> AC
    AC --> SH
    API --> SH
    WEB -. "follow-up PR, not now" .-> AC
    SH -. "extends" .-> TSC
    AC -. "extends" .-> TSC
    API -. "extends" .-> TSC
    MOB -. "extends" .-> TSC
```

`@marketplace/web` has **no** workspace dependency until the follow-up in §9; its `tsconfig` files are untouched.

## 3. Internal package build and consumption (ADR 0008)

Hybrid: bundlers and type-checkers read TypeScript **source** through a custom export condition; Node (the API at runtime) reads **built** `dist/` output.

```jsonc
// packages/api-client/package.json (shared/ is the same with one "." entry)
{
  "name": "@marketplace/api-client",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": {
      "@marketplace/source": "./src/index.ts",
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    },
    "./query": {
      "@marketplace/source": "./src/query/index.ts",
      "types": "./dist/query/index.d.ts",
      "default": "./dist/query/index.js"
    }
  },
  "scripts": { "build": "tsc -b", "typecheck": "tsc -b", "test": "vitest run" },
  "dependencies": { "@marketplace/shared": "workspace:*" },
  "peerDependencies": { "@tanstack/react-query": "^5.108.7", "react": "^19.0.0" },
  "peerDependenciesMeta": { "@tanstack/react-query": { "optional": true }, "react": { "optional": true } }
}
```

| Consumer | Resolves to | How it picks the condition | Status |
|---|---|---|---|
| Metro (iOS bundle and `expo export -p web`) | `src/*.ts` | `metro.config.ts`: add `"@marketplace/source"` to the resolver's condition names (`resolver.unstable_conditionNames` today); fallback: add a `"react-native"` condition pointing at `src` | **Verify the option name at scaffold** (PR4) |
| `tsc` in apps/mobile | `src/*.ts` | `customConditions: ["react-native", "@marketplace/source"]` (§6) | By design |
| Jest (jest-expo) | `src/*.ts` | `testEnvironmentOptions.customExportConditions` incl. `"@marketplace/source"`; fallback `moduleNameMapper` | Verify at scaffold |
| vitest in packages | `src/*.ts` | relative imports inside the package; cross-package via `resolve.conditions` | By design |
| apps/api `tsc -b` | `dist/*.d.ts` | project `references` to `packages/shared`; no custom condition | By design |
| apps/api at runtime and in its vitest run | `dist/*.js` | `default` condition, same as production; `test` depends on `^build` (§5) | By design |

Source rules that make one source tree work in all of them:

| Setting / rule | Effect |
|---|---|
| Relative imports written with `.ts` (`import { x } from "./schemas/listing.ts"`) | Metro, Vite and Jest resolve the real file |
| `rewriteRelativeImportExtensions: true` in `library.json` | `tsc -b` rewrites `.ts` → `.js` in emitted `dist/` so Node ESM resolves them |
| `composite: true`, `declaration: true`, `declarationMap: true` | API project references work; editors jump to source |
| `"sideEffects": false` | Lets Metro/Vite tree-shake unused schemas |

## 4. pnpm 12 specifics

Root `package.json`:

```jsonc
{
  "name": "marketplace",
  "private": true,
  "packageManager": "pnpm@12.28.0",
  "engines": { "node": "^24.14.0" },
  "scripts": {
    "lint": "biome ci .",
    "format": "biome check --write .",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test",
    "build": "turbo run build",
    "docs:pdf": "turbo run docs:pdf"
  },
  "devDependencies": {
    "@biomejs/biome": "2.6.10",
    "turbo": "2.11.14",
    "tsx": "catalog:",
    "typescript": "catalog:"
  }
}
```

`pnpm-workspace.yaml`:

```yaml
packages:
  - apps/*
  - packages/*
  - tooling/*
  - docs/pdf

catalog:
  typescript: ~6.0.3
  zod: 4.6.7
  vitest: 5.1.2          # api + packages; apps/web keeps its own ^4.1.10 for now
  tsx: ^4.23.5
  "@types/node": ^24.12.4

# Dependency build scripts are blocked unless listed (strictDepBuilds defaults to true,
# so an unlisted script fails the install with ERR_PNPM_IGNORED_BUILDS).
allowBuilds:
  esbuild: true          # candidates; the real list is what the first install reports
  "@sentry/cli": true
  unrs-resolver: true
  puppeteer: true        # only for docs/pdf (mermaid-cli downloads Chromium)

minimumReleaseAge: 1440  # default; new versions wait 24 h
minimumReleaseAgeExclude: []   # add a package here only for an urgent security fix, then remove it

# nodeLinker: hoisted    # escape hatch, see below; default is isolated
```

| Setting | Value | Why | Source |
|---|---|---|---|
| `packageManager` | `pnpm@12.28.0` | Corepack, `pnpm/action-setup`, Netlify, Render and Vercel all read it | research §4 |
| `allowBuilds` | map of trusted packages | `onlyBuiltDependencies` was removed in pnpm v11; build scripts are opt-in | https://pnpm.io/settings/build (checked 2026-12-09) |
| `strictDepBuilds` | default `true` | Start from the packages that `pnpm install` lists under `ERR_PNPM_IGNORED_BUILDS`; approve each one deliberately | same |
| `nodeLinker` | default `isolated` | Expo supports isolated installs since SDK 54 | https://docs.expo.dev/guides/monorepos/ (checked 2026-12-09) |
| `nodeLinker: hoisted` | only if a native library fails to resolve | Workspace-wide switch; it can surface web React 19.2.6 next to mobile React 19.3.0 and cause "invalid hook call" (data-and-tooling.md §13 #14). After any change run `pnpm why --depth=10 react-native` and `npx expo-doctor` | Expo monorepo guide |
| `minimumReleaseAge` | `1440` (default) | Supply-chain delay; Renovate uses the same 24 h (security.md §2 CODE-3) | https://pnpm.io/settings/dependency-resolution (checked 2026-12-09) |
| Catalog | typescript, zod, vitest, tsx, `@types/node` | One version per tool; Expo's template already pins `typescript ~6.0.3` | research §1 |
| Removed in pnpm 12 | `--resolution-only`, `--frozen-lockfile false` | Don't use them in scripts | https://pnpm.io/blog/whats-different-in-pnpm-12 (checked 2026-12-09) |
| EAS image | ships Node 22.23.x and pnpm 11.28.x | Pin `"node": "24.14.0"` and `"pnpm": "12.28.0"` in every `eas.json` profile ([environments.md](environments.md) §7) | research §0 I |

Lockfile: one root `pnpm-lock.yaml`. `pnpm import` can't merge two per-app npm lockfiles, so PR1 is a fresh resolution; the reviewer compares resolved versions with `data-and-tooling.md` §6 (data-and-tooling.md §13 #2).

## 5. Turborepo pipeline

Turborepo only caches `lint`, `typecheck`, `test`, `build` and `docs:pdf`; native builds stay on EAS (research §4).

```jsonc
// turbo.json
{
  "$schema": "./node_modules/turbo/schema.json",
  "globalDependencies": [".nvmrc", "tooling/tsconfig/*.json"],
  "tasks": {
    "//#lint": { "inputs": ["**/*.{ts,tsx,js,mjs,json,jsonc,css}", "biome.json", "!**/dist/**"] },
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
    "typecheck": { "dependsOn": ["^build"] },
    "test": { "dependsOn": ["^build"] },
    "@marketplace/mobile#typecheck": { "dependsOn": [] },
    "@marketplace/mobile#test": { "dependsOn": [] },
    "@marketplace/mobile#export:web": {
      "env": ["EXPO_PUBLIC_*", "APP_VARIANT"],
      "outputs": ["dist/**"]
    },
    "@marketplace/api#test": {
      "dependsOn": ["^build"],
      "cache": false,
      "passThroughEnv": ["DATABASE_URL", "PORT", "FRONTEND_ORIGIN", "JWT_SECRET", "GMAIL_*", "R2_*", "GOOGLE_CLIENT_ID", "TURNSTILE_SECRET_KEY"]
    },
    "@marketplace/docs-pdf#docs:pdf": { "inputs": ["../**/*.md", "src/**"], "outputs": ["out/**"] },
    "dev": { "cache": false, "persistent": true }
  }
}
```

| Choice | Reason |
|---|---|
| `//#lint` is a root task running `biome ci .` | One Biome run over the whole repo is faster than one per package |
| Mobile `typecheck`/`test` have no `^build` | They read package source through `@marketplace/source` (§3) |
| API `test` depends on `^build` and is never cached | It resolves `dist/` like production and depends on database state |
| `EXPO_PUBLIC_*` in the export task's `env` | These values are inlined into the bundle, so they must be part of the cache key |
| `passThroughEnv` for API tests | Turbo 2 runs tasks in strict env mode; CI's dummy values reach the tests without entering the hash |
| CI runs `turbo run … --filter=...[origin/main]` on PRs | Only changed packages and their dependents; checkout needs `fetch-depth: 0`. `main` runs everything |

```mermaid
flowchart LR
    LINT["root lint<br>biome ci ."]
    SHB["shared build<br>tsc -b"]
    ACB["api-client build<br>tsc -b"]
    APIB["api build<br>tsc -b"]
    APITC["api typecheck<br>src + tests"]
    APIT["api test<br>vitest + Postgres, no cache"]
    MTC["mobile typecheck<br>native + web configs"]
    MT["mobile test<br>jest-expo"]
    MEX["mobile export web<br>expo export -p web"]
    WB["web build<br>unchanged"]
    WT["web test<br>unchanged"]
    SHB --> ACB
    SHB --> APIB
    SHB --> APITC
    SHB --> APIT
    MTC --> MEX
```

Web tasks have no edges because the web has no workspace dependency yet.

## 6. TypeScript configuration

TypeScript `~6.0.3` everywhere ([ADR 0009](../adr/0009-typescript-6-not-7.md)).

```jsonc
// tooling/tsconfig/base.json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "erasableSyntaxOnly": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "target": "ES2023",
    "lib": ["ES2023"],
    "types": []
  }
}

// tooling/tsconfig/library.json  (packages/shared, packages/api-client)
{
  "extends": "./base.json",
  "compilerOptions": {
    "composite": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "rewriteRelativeImportExtensions": true,
    "rootDir": "${configDir}/src",
    "outDir": "${configDir}/dist"
  }
}

// tooling/tsconfig/node.json  (apps/api)
{
  "extends": "./base.json",
  "compilerOptions": { "module": "NodeNext", "moduleResolution": "NodeNext", "target": "ES2022", "types": ["node"] }
}
```

| Project | Config | Notes |
|---|---|---|
| packages/* | `extends @marketplace/tsconfig/library.json`, `include ["src"]` | `${configDir}` keeps `rootDir`/`outDir` relative to each package, not to `tooling/` |
| apps/api | `extends …/node.json`, `rootDir src`, `outDir dist`, `references [{ "path": "../../packages/shared" }]` | TS 5.9 → 6.0 needs `"types": ["node"]` because TS 6 defaults `types` to `[]` (data-and-tooling.md §13 #13). PR3 sets `noUncheckedIndexedAccess`, `verbatimModuleSyntax` and `erasableSyntaxOnly` to `false` in the api to keep the diff small; a later PR turns them on |
| apps/api tests and scripts | new `tsconfig.test.json` (`noEmit`, `include ["tests", "scripts", "vitest.config.ts"]`) | Closes the gap that `tsc` never checks them (data-and-tooling.md §6) |
| apps/mobile | `extends "expo/tsconfig.base"` plus the strict flags above, `customConditions: ["react-native", "@marketplace/source"]`, `moduleSuffixes: [".ios", ".native", ""]`, `paths: { "@/*": ["./src/*"] }` | Second config `tsconfig.web.json` with `moduleSuffixes: [".web", ""]` so `.web.ts` import graphs are checked too; `typecheck` runs both |
| apps/web | **untouched** | Its `tsconfig.app.json` / `tsconfig.node.json` move with the folder |

## 7. Biome

One root `biome.json` replaces both ESLint configs ([ADR 0010](../adr/0010-biome-replaces-eslint.md)); format per https://biomejs.dev/reference/configuration/ (checked 2026-12-09).

```jsonc
// biome.json
{
  "$schema": "https://biomejs.dev/schemas/2.6.10/schema.json",
  "root": true,
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true, "defaultBranch": "main" },
  "files": { "includes": ["**", "!**/dist", "!**/.expo", "!**/ios", "!**/android", "!**/.turbo"] },
  "formatter": { "enabled": true, "indentStyle": "space", "indentWidth": 2, "lineWidth": 100 },
  "javascript": { "formatter": { "quoteStyle": "double", "semicolons": "always" } },
  "linter": { "enabled": true, "rules": { "recommended": true } },
  "assist": { "actions": { "source": { "organizeImports": "on" } } },
  "overrides": [
    { "includes": ["apps/web/**"], "linter": { "rules": { "correctness": { "useExhaustiveDependencies": "error", "useHookAtTopLevel": "error" } } } },
    { "includes": ["apps/mobile/**"], "linter": { "rules": { "correctness": { "useExhaustiveDependencies": "error", "useHookAtTopLevel": "error" } } } },
    { "includes": ["apps/mobile/src/**"], "linter": { "rules": { "style": { "noRestrictedImports": "error" } } } }
  ]
}
```

| Step | Detail |
|---|---|
| Port rules | `pnpm biome migrate eslint --write` reads both `eslint.config.js` files. `no-empty` with `allowEmptyCatch` and `no-unused-vars` with the `^_` patterns are ported where Biome has an equivalent (Biome's `noUnusedVariables` already ignores `_`-prefixed names); read the migration report for rules without one |
| Lost coverage | `eslint-plugin-react-refresh` and the React Compiler lint rules from `eslint-config-expo` have no full Biome equivalent (research §0 E); accepted |
| Formatter settings | Chosen to keep the one-off diff small; in PR2 run `biome format` on both apps with candidate settings and keep the smallest diff |
| One formatting commit | PR2 has a mechanical commit "chore: biome format" and nothing else in it. Its SHA goes into `.git-blame-ignore-revs` (GitHub honours the file; locally `git config blame.ignoreRevsFile .git-blame-ignore-revs`). If PR2 is squash-merged, add the **squashed** SHA in a follow-up commit |
| Delete | `apps/web/eslint.config.js`, `apps/api/eslint.config.js` and their ESLint devDependencies; each app's `lint` script is removed (the root `lint` covers them) |
| Nested configs | Allowed only if an area needs different settings: `{ "root": false, "extends": "//" }` |
| Layer rules | `noRestrictedImports` patterns and `noPrivateImports` (formerly `useImportRestrictions`) are specified in [mobile-layers.md](mobile-layers.md) |
| CI and editor | `biome ci .` fails on format or lint drift; recommend the Biome VS Code extension in `.vscode/extensions.json` |

## 8. CI (GitHub Actions)

Same triggers and concurrency group as today's `ci.yml` (`ci-${{ github.workflow }}-${{ github.ref }}`, cancel in progress). Every job: checkout → `pnpm/action-setup` (reads `packageManager`) → `actions/setup-node` with `node-version-file: .nvmrc` and `cache: pnpm`.

| Job | Runs | Blocks merge |
|---|---|---|
| `lint` | `pnpm install --frozen-lockfile` → `pnpm lint` (`biome ci .`) | yes |
| `typecheck` | `turbo run typecheck` (packages, api incl. tests, mobile native + web) | yes |
| `unit` | `turbo run test --filter=./packages/* --filter=@marketplace/mobile` (vitest + jest-expo) | yes |
| `api` | Postgres 16 service and the **same env block as today**; `pnpm install --frozen-lockfile --filter @marketplace/api...` → `pnpm --filter @marketplace/api run migrate:test` → `pnpm --filter @marketplace/api... run build` → `pnpm --filter @marketplace/api test` | yes |
| `web` | `pnpm install --frozen-lockfile --filter @marketplace/web` → `pnpm --filter @marketplace/web test` → `pnpm --filter @marketplace/web build` (unchanged commands, now on Node 24) | yes |
| `mobile-web-export` | `expo export -p web` with placeholder `EXPO_PUBLIC_*` → `tsx tooling/scripts/check-bundle-secrets.ts` ([security.md](security.md) §3) → `tsx tooling/scripts/check-bundle-size.ts` ([performance.md](performance.md) §5) | yes |
| `e2e-web` | Playwright 1.65.2 against the export served locally + local API + `seedDemo.ts` (BC-18); nightly and on demand, optional per PR | no (nightly) |
| `audit` | `pnpm audit --prod --audit-level high` | yes, with documented ignores |

```mermaid
flowchart LR
    PR["push or pull_request"]
    LINT["lint<br>biome ci"]
    TC["typecheck<br>turbo"]
    UNIT["unit<br>vitest + jest-expo"]
    APIJ["api<br>Postgres 16, migrate, build, test"]
    WEBJ["web<br>test + build"]
    AUD["audit<br>pnpm audit"]
    EXP["mobile-web-export<br>secrets + size checks"]
    E2E["e2e-web<br>Playwright, nightly"]
    PR --> LINT
    PR --> TC
    PR --> UNIT
    PR --> APIJ
    PR --> WEBJ
    PR --> AUD
    TC --> EXP
    EXP -. "artifact" .-> E2E
```

The API job builds before testing (today it tests first) because API tests now resolve `@marketplace/shared` from `dist/`.

## 9. Migration PR sequence

| PR | Content | Touches apps/web? | Done when |
|---|---|---|---|
| PR1 Move + workspace | `git mv frontend apps/web`, `git mv backend apps/api`; root `package.json`, `pnpm-workspace.yaml`, `.nvmrc`, `turbo.json`; delete both `package-lock.json`; root `.gitignore` (`node_modules/`, `*.tsbuildinfo`, `.env*` with `!*.example`, `.turbo/`, `.expo/`, `apps/mobile/ios/`, `apps/mobile/android/`, `*.p8`, `*.p12`, `*.mobileprovision`, `*.jks`); `git rm --cached apps/api/tsconfig.tsbuildinfo`; package names `@marketplace/web` / `@marketplace/api`; CI paths, pnpm and Node 24; README paths (§13 #15) | folder move + `name` field | web 29 tests + build and api 38 tests + build pass on CI; runbook §10 executed |
| PR2 Biome | §7, one formatting commit + `.git-blame-ignore-revs` | formatting only, ESLint removed | `biome ci .` green; web tests + build unchanged |
| PR3 Packages | `tooling/tsconfig`, `packages/shared`, `packages/api-client`; api TS 5.9 → 6.0 and vitest 2 → 5; `tests/contract/*.contract.test.ts`; `tsconfig.test.json` | no | contract tests green against the real API |
| PR4 Mobile scaffold | `apps/mobile` from the SDK 58 template, then: `web.output: "single"`, no ESLint, Metro condition, Jest config, Vercel project, `eas init` (no Apple credentials) | no | web export deploys to Vercel; iOS simulator build on EAS |
| PR5+ Backend changes | BC-01 … in the phases of [backend-changes.md](backend-changes.md) §1 | no | each BC's tests + web regression |
| Follow-up (not scheduled) | Web adopts `@marketplace/api-client`: 1) add the dependency; 2) re-implement `lib/api/client.ts` on top of it **behind the same exported function signatures**; 3) keep a `localStorage` `TokenProvider` adapter so storage behaviour is unchanged; 4) run the 29 web tests; 5) only then retire the legacy snake_case remapping | yes | separate, owner-approved PR |

Move risks from `data-and-tooling.md` §13 and where they are handled:

| # | Risk | Handled by |
|---|---|---|
| 1 | CI paths and npm | PR1 + §8 |
| 2 | One lockfile, version drift | §4 lockfile review |
| 3 / 4 | Netlify base dir / Render root dir | §10 runbook |
| 5 | `.env` loaded from the current directory | All api commands run inside `apps/api` (`pnpm --filter`, Turbo, Render root dir); never start api code from the repo root |
| 6 | Ignored files left behind on other clones | PR1 description tells collaborators to move `backend/.env*` and `frontend/.env` to `apps/*/` and delete the old folders |
| 7 | `migrations/` found relative to `src/migrate.ts` | `migrations/` stays next to `src/` and `dist/` in `apps/api`; nothing bundles the api |
| 8 | api can't compile shared source | §3 hybrid (`dist` for Node) |
| 9 | committed `tsconfig.tsbuildinfo` | PR1 `git rm --cached` + ignore |
| 12 / 13 | Node/pnpm unpinned; TS versions differ | `.nvmrc`, `packageManager`, catalog, `types: ["node"]` |
| 14 | React duplication | isolated linker; `pnpm why` check (§4) |
| 16 / 17 | no root `.gitignore`; package names | PR1 |

## 10. Merge-day runbook (PR1)

Netlify and Render both deploy from `main` and are configured only in their dashboards (data-and-tooling.md §10), so their settings must change at the moment PR1 merges. Netlify deploy previews of PR1 will fail with the old base directory; that is expected and doesn't affect production.

```mermaid
flowchart LR
    PREP["Before merge<br>lock Netlify publishing<br>Render auto-deploy off"]
    SET["Change settings<br>Netlify package dir apps/web<br>Render root dir apps/api"]
    MERGE["Merge PR1"]
    BUILD["Netlify build runs<br>Render manual deploy"]
    VERIFY["Verify<br>site loads, login, WS, health"]
    OPEN["Unlock publishing<br>auto-deploy on"]
    ROLL["Rollback<br>previous deploys stay live"]
    PREP --> SET --> MERGE --> BUILD --> VERIFY --> OPEN
    BUILD -. "build fails" .-> ROLL
    VERIFY -. "smoke test fails" .-> ROLL
```

| Phase | Netlify (`apps/web`) | Render (`apps/api`) |
|---|---|---|
| Before merge | Deploys → **Lock to stop auto publishing** (builds still run, nothing goes live until unlocked). Add `apps/web/netlify.toml` in PR1 (below). | Settings → **Auto-Deploy: Off**. Note the current deploy ID for rollback. |
| Settings | Base directory: **unset** (repo root). Package directory: `apps/web` (UI only). Build command: `pnpm --filter @marketplace/web build`. Publish directory: `apps/web/dist`. Env `NODE_VERSION=24.14.0` (the root `.nvmrc` should also be read). pnpm via `packageManager`/Corepack: **verify on the Netlify build image**. Existing `VITE_*` env vars unchanged. | Root Directory: `apps/api`. Build: `corepack enable && pnpm install --frozen-lockfile --filter @marketplace/api... && pnpm --filter @marketplace/api... run build`. Start: `node dist/index.js` (same as today's `npm start`). Env `NODE_VERSION=24.14.0`. Build Filters → included paths: `apps/api/**`, `packages/shared/**`, `packages/api-client/**` (if the api ever uses it), `pnpm-lock.yaml`, `pnpm-workspace.yaml`, because changes outside the root directory don't auto-deploy (https://render.com/docs/monorepo-support, checked 2026-12-09). |
| Merge | Merge PR1 into `main`. | same |
| After | Netlify builds the new commit; the result stays unpublished (locked). Open its deploy preview URL. | Manual Deploy → **Deploy latest commit**; watch the build log for pnpm/Node versions. |
| Verify | Deploy preview: home loads, deep link `/listings/<id>` works (`_redirects` still in `dist`), login, chat WS connects. Then **Publish deploy** and **unlock** auto publishing. | `GET /health` 200 (and `?deep=1` once BC-16 ships); web login against it; a WS message round-trip. Then Auto-Deploy back **On**. |
| If the build fails | The published deploy stays live. **High confidence, unconfirmed in the docs:** implied by atomic deploys and "Published deploy: the deploy that is currently available as the live version" (https://docs.netlify.com/deploy/deploy-overview, checked 2026-12-09) and stated by Netlify staff in the support forum; verify on the Deploys page during the run. | **Confirmed:** "Your service continues running its most recent successful deploy (if any), with zero downtime." (https://render.com/docs/deploys, checked 2026-12-09) |
| Rollback | Publish the previous deploy from the Deploys list; restore the old base directory `frontend` only if PR1 is reverted. | Rollback to the noted deploy in the dashboard; restore root `backend` and the npm build only if PR1 is reverted. |

```toml
# apps/web/netlify.toml (monorepo layout per https://docs.netlify.com/build/configure-builds/monorepos/, checked 2026-12-09)
[build]
  command = "pnpm --filter @marketplace/web build"
  publish = "apps/web/dist"   # relative to the base directory (repo root); verify on the first build
  # Exit code 0 skips the build: only build when the web app or the lockfile changed.
  ignore = "git diff --quiet $CACHED_COMMIT_REF $COMMIT_REF -- apps/web pnpm-lock.yaml pnpm-workspace.yaml"
```

Migrations stay manual and are not part of either deploy: run `pnpm --filter @marketplace/api run migrate` from a machine with the target `DATABASE_URL` in `apps/api/.env` (cwd matters, §9 #5).
