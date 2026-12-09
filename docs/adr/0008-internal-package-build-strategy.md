# 0008. Internal package build strategy: source for bundlers, `dist` for the API

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [0007](0007-monorepo-pnpm-turborepo.md), [0009](0009-typescript-6-not-7.md), [monorepo.md](../architecture/monorepo.md) |

## Context

- `@marketplace/shared` (zod schemas, types, constants) and `@marketplace/api-client` (plus its `/query` entry) are consumed by consumers with different resolvers:
  - Metro, for `apps/mobile`
  - Vite, for `apps/web`, later
  - plain Node, for `apps/api`
- `apps/api` builds with `tsc -b`, using NodeNext and `rootDir: src`, and runs `node dist/index.js`. It **can't** compile a dependency's `.ts` source, because that is outside `rootDir`, and Node can't run TypeScript from a dependency ([data-and-tooling.md](../discovery/data-and-tooling.md) §13 #8).
- `src/migrate.ts` finds `../migrations` relative to its own file, so changing the `dist` depth breaks migrations (§13 #7).
- The Expo base tsconfig already uses `customConditions: ["react-native"]` with `moduleResolution: bundler` ([stack-and-hosting.md](../research/stack-and-hosting.md) §1).

## Options considered

| | (a) TS source everywhere | (b) Everything consumes `dist` | (c) Bundle the API (tsup/esbuild) | (d) Hybrid export condition (chosen) |
|---|---|---|---|---|
| API works with `node dist` | No (§13 #8) | Yes | Yes | Yes |
| Mobile/web dev loop | Instant | Needs `tsc -w`; stale builds | Instant | Instant |
| Changes API `dist` layout | n/a | No | **Yes** (migrate.ts path risk, §13 #7) | No |
| New tools | None | None | tsup/esbuild | None |

## Decision

Option **(d)**. Each internal package declares:

```json
{
  "type": "module",
  "exports": {
    ".": {
      "@marketplace/source": "./src/index.ts",
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  }
}
```

`@marketplace/api-client` adds a `"./query"` subpath with the same three conditions.

```mermaid
flowchart LR
    PKG["packages/shared<br>packages/api-client"]
    PKG -- "condition @marketplace/source" --> SRC["src/*.ts"]
    PKG -- "types / default" --> DIST["dist/*.js + .d.ts<br>(tsc -b)"]
    SRC --> M["Metro (apps/mobile)"]
    SRC --> V["Vite (apps/web, later)"]
    SRC --> TS["tsc customConditions<br>(mobile, web, packages)"]
    DIST --> API["apps/api<br>tsc -b NodeNext, node dist"]
```

| Consumer | How it reaches the source | Verify at scaffold |
|---|---|---|
| Metro | Add `@marketplace/source` to the resolver's condition names in `apps/mobile/metro.config.ts` | Exact Metro option name. Fallback: put the source path under the `react-native` condition, which Expo's resolver already uses |
| Vite (web, follow-up) | `resolve.conditions` | — |
| TypeScript (mobile, web, packages) | `customConditions: ["@marketplace/source"]` | — |
| Jest (jest-expo) | Custom export conditions in the test environment options | Works with the jest-expo preset |
| Vitest (packages, api tests) | Vite resolve conditions, so tests need no prior build | Correct key for SSR/node environments in Vitest 5 |
| `apps/api` | No custom condition. `types`/`default` point at `dist`. `composite: true` in packages and `references` from `apps/api/tsconfig.json` | — |

**Source rules for packages**
- ESM only, no `paths` aliases, and no JSX in `@marketplace/shared`.
- Relative imports use **`.ts` extensions** with `rewriteRelativeImportExtensions: true`, so `tsc` emits `.js` specifiers that NodeNext accepts, and bundlers resolve the real file.
- React and `@tanstack/react-query` are **peer dependencies** of `@marketplace/api-client`, used only by `/query`. `apps/api` never imports `/query`.

**Build wiring**
- Turbo `build` has `dependsOn: ["^build"]`.
- The Render build runs `pnpm --filter @marketplace/api... run build`, which builds the packages first ([monorepo.md](../architecture/monorepo.md)).

## Consequences

**Positive**
- Instant HMR in mobile and web.
- The API keeps its exact `dist/index.js` layout and start command.
- No new build tool.

**Negative**
- **Two resolution paths** must stay equivalent. CI builds the packages and type-checks the API against `dist`, which catches drift.
- **Unverified condition wiring:** the Metro and Jest condition settings are unverified until the scaffold PR (see the table above).
- **Lowest-common-denominator code:** packages must compile under both NodeNext and bundler resolution.

## Links

- [data-and-tooling.md](../discovery/data-and-tooling.md) §6, §13 #7, #8, #13
- [stack-and-hosting.md](../research/stack-and-hosting.md) §1 (tsconfig base), §4 (Metro in monorepos)
- https://docs.expo.dev/guides/monorepos/ (checked 2026-12-09)
- https://docs.expo.dev/guides/typescript/ (checked 2026-12-09)
