# 0011. Testing stack

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [0018](0018-api-evolution-and-versioning.md), [monorepo.md](../architecture/monorepo.md), [api-contract.md](../architecture/api-contract.md) |

## Context

- **Repo today** ([data-and-tooling.md](../discovery/data-and-tooling.md) §8):
  - The API has 38 integration tests: Vitest **2.1.9** + Supertest against real Postgres, with `fileParallelism: false`.
  - The web has 29 pure-logic tests on Vitest **4.1.10**.
  - A root Vitest `projects` config would need one Vitest version (§13 #10).
- **Org default** is Vitest.
- **React Native** ([stack-and-hosting.md](../research/stack-and-hosting.md) §0 D, §5):
  - Expo's official path is **jest-expo + Jest 30 + RNTL 14**.
  - "Vitest has no official React Native support."
  - Use `jest.config.js`, because `.ts` goes through ts-node.
- **E2E from Windows:**
  - iOS simulators need macOS, so Maestro iOS runs on EAS Workflows macOS workers.
  - Playwright works against `expo export` output or Vercel previews (with the `x-vercel-protection-bypass` header).

## Options considered

| Layer | Option A (chosen) | Option B | Why A |
|---|---|---|---|
| Packages + API | Vitest 5.1.2 | Jest | Org default; API already on Vitest |
| Mobile components | jest-expo ~58.0.16 + Jest 30 + RNTL 14.1.1 | Vitest + community `vitest-native` | Official, supported path; B is unofficial |
| Web preview E2E | Playwright 1.65.2 | Cypress | Works against any URL; bypass header documented |
| iOS E2E | Maestro (EAS Workflows) | Detox | Expo documents Maestro on EAS; no local Mac needed |
| API contract | Vitest + Supertest + strict zod schemas | OpenAPI diffing | No OpenAPI spec exists; schemas already shared ([0018](0018-api-evolution-and-versioning.md)) |

## Decision

| Scope | Tool | Location | Runs |
|---|---|---|---|
| `packages/*` unit | Vitest 5.1.2 | `packages/*/src/**/*.test.ts` | CI `unit` |
| `apps/api` integration + contract | Vitest 5.1.2 + Supertest, Postgres 16 service | `apps/api/tests/` | CI `api` |
| `apps/web` | **Stays on its Vitest 4.1.x** until the web follow-up PR | `apps/web/src/**/*.test.ts` | CI `web` |
| `apps/mobile` unit + component | jest-expo + Jest 30 + RNTL 14 (`await render(...)`) | `apps/mobile/src/**/*.test.tsx`, `apps/mobile/jest.config.js` | CI `mobile` |
| Web preview E2E | Playwright 1.65.2 | `apps/mobile/e2e-web/` | CI `e2e-web`: `expo export -p web` + `npx expo serve` + local API. Also against the Vercel preview URL with the bypass header |
| iOS E2E | Maestro flows | `apps/mobile/.maestro/` | Authored now; run later on EAS Workflows with a simulator build profile |

**Rules**
- **API upgrade:** move from Vitest 2.1.9 to 5.1.2 in its own commit. Keep `fileParallelism: false` and `setupFiles`. All 38 tests must stay green.
- **Contract tests:** API tests parse real responses with **strict** zod variants from `@marketplace/shared`, so an unknown field fails ([api-contract.md](../architecture/api-contract.md) §4).
- **Running Jest:** Jest runs only inside `apps/mobile`. There is no root Jest or Vitest `projects` config.
- **Org deviation:** jest-expo for mobile is a recorded deviation from the org Vitest default (research §0 D).

## Consequences

**Positive**
- Every layer uses its ecosystem's supported runner.
- The web app's test setup is untouched, so the "don't break the web" rule holds.
- Contract tests prove the shared schemas match the live API.

**Negative**
- Two runners (Vitest and Jest) and two Vitest majors (4 for web, 5 elsewhere) until the web follow-up.
- iOS E2E is not in CI until EAS Workflows (and, for devices, an Apple account) is set up.
- RNTL 14's async `render` differs from older examples. The team must use `await`.

**Follow-ups**
- Web follow-up PR: web to Vitest 5, then optionally one root `projects` config for Vitest packages.

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §0 D, §5
- [data-and-tooling.md](../discovery/data-and-tooling.md) §8, §13 #10
- https://docs.expo.dev/develop/unit-testing/ (checked 2026-12-09)
- https://oss.callstack.com/react-native-testing-library/docs/start/quick-start (checked 2026-12-09)
- https://docs.expo.dev/eas/workflows/examples/e2e-tests/ (checked 2026-12-09)
- https://vercel.com/docs/deployments/environments (checked 2026-12-09)
