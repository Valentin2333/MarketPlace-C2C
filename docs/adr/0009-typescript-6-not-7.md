# 0009. TypeScript ~6.0.3 everywhere, not 7.x

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [0008](0008-internal-package-build-strategy.md), [0010](0010-biome-replaces-eslint.md), [0011](0011-testing-stack.md) |

## Context

From [stack-and-hosting.md](../research/stack-and-hosting.md) §0 A and §2:

| Fact | Detail |
|---|---|
| TS 7.0 released 2026-07-08 | npm `latest` is `7.0.2`; `7.1.1-rc` is on the `rc` tag |
| **TS 7.0 has no compiler API** | `require("typescript")` exports only `version` / `versionMajorMinor` |
| Tools that need the API | typescript-eslint 8.75.0 (peer `<6.1.0`), ts-jest (peer `<7`), ts-node-loaded `jest.config.ts` (unconfirmed) |
| Expo | Template pins `typescript ~6.0.3`. Expo CLI had several TS 7 bugs in `app.config.ts` loading (Jul–Nov 2026), all now closed |
| TS 7 config changes | Hard errors on `moduleResolution: node`, `baseUrl`, `target: es5`; `types` defaults to `[]` |

Repo today ([data-and-tooling.md](../discovery/data-and-tooling.md) §6, §13 #13):
- The API is on TS 5.9.3; the web app is on 6.0.3.
- The API relies on automatic `@types/*` inclusion.

## Options considered

| | A. TS ~6.0.3 everywhere (chosen) | B. TS 7.0.2 everywhere | C. Side-by-side: 6.0 as `typescript` + TS 7 `tsc` for CI type-check only |
|---|---|---|---|
| Expo template alignment | Yes | No | Yes |
| API-dependent tools | Work | Break | Work |
| Type-check speed | Baseline | Much faster | Faster in CI |
| Complexity | One version (pnpm catalog) | One version | Two compilers, possible diagnostic drift |

## Decision

1. Use **`typescript ~6.0.3`** in every workspace package, through the pnpm `catalog:`.
2. Base config `tooling/tsconfig/base.json` (`@marketplace/tsconfig`):
   - `strict: true` set **explicitly** (do not rely on the TS 6 default)
   - `noUncheckedIndexedAccess: true`
   - `verbatimModuleSyntax: true`
   - `isolatedModules: true`
   - `skipLibCheck: true`
   
   `apps/mobile` and `packages/*` extend it from day one. `apps/web` and `apps/api` keep their current compiler flags, plus an explicit `strict: true`. Adopting the stricter base there is a separate follow-up, so the move doesn't force code changes in the web app.
3. Moving the API from 5.9 to 6.0 adds `"types": ["node"]` to `apps/api/tsconfig.json`, because TS 6 defaults `types` to `[]`. The upgrade lands in its own commit with the API tests green.
4. Option C is allowed later as an **optional** CI speed-up. It is not part of v1.

## Consequences

**Positive**
- Matches what `npx expo install` and the template expect.
- Every tool works with it: Expo CLI, typed routes, jest-expo, Biome and Vitest.
- One version across apps makes shared packages compile identically everywhere.

**Negative**
- Slower type checks than TS 7. Turbo caching offsets this.
- A second upgrade later, when TS 7.1 lands.

**Revisit when all of these are true**
- TS 7.1 is stable, with its API (`typescript/sync`, `typescript/async`).
- The Expo template moves to 7.x.
- No tool in this repo pins `<7`.

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §0 A, §2
- [data-and-tooling.md](../discovery/data-and-tooling.md) §6, §13 #13
- https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ (checked 2026-12-09)
- https://www.npmjs.com/package/typescript/v/7.0.2 (checked 2026-12-09)
- https://docs.expo.dev/guides/typescript/ (checked 2026-12-09)
