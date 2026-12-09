# 0018. API evolution: additive-only REST, `GET /config`, shared schemas and contract tests

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [api-contract.md](../architecture/api-contract.md), [backend-changes.md](../architecture/backend-changes.md) BC-11, R-05, [0011](0011-testing-stack.md), [0016](0016-eas-update-runtime-version-policy.md) |

## Context

- **The API today** ([backend.md](../discovery/backend.md) §0, §10):
  - No version prefix.
  - Mixed camelCase and snake_case fields, which are part of the contract.
  - Error body `{error}`, plus `code` on one endpoint.
  - Hand-written validation in handlers; no shared schemas or OpenAPI spec.
- **Shipped iOS binaries live for months.** Users don't update immediately, while the web app updates on every deploy. A breaking API change would break installed apps that the API owner can't recall.
- **Lead constraints:**
  - Don't break the web app.
  - Every backend change is backward compatible.
  - Raw `pg` SQL stays.
  - zod for runtime validation.
- **Guideline 2.5.19** forbids hidden or dormant features, so remote flags may only gate UI that App Review has seen ([apple-policy-and-hig.md](../research/apple-policy-and-hig.md) §1e).

## Options considered

| | A. Additive-only + `/config` + contract tests (chosen) | B. URL versioning now (`/v1/...`) | C. tRPC for new endpoints | D. OpenAPI spec + codegen |
|---|---|---|---|---|
| Web app impact | None | Must move to `/v1` or keep dual routes | New client stack | Spec must be written for 37 routes |
| Old app binaries | Keep working | Keep working on `/v1` | Not applicable to existing REST | Keep working |
| Org fit | REST stays | REST | Org standard for new product APIs | Neutral |
| Effort now | Low | Medium (router alias + docs) | High; splits the API in two styles | High; duplicates zod |

- **C** is rejected for now. The web app's REST contract and shapes must stay, and the mobile app needs the same endpoints the web uses.
- **B** is kept as roadmap item **R-05**: a `/v1` alias, used only if a breaking change ever becomes unavoidable.

## Decision

1. **Additive-only changes.**
   - Allowed: new endpoints, new optional request fields, new response fields, new `code` values and new WS events.
   - Never: remove or rename a field, change a type or default, or change a status code a client relies on ([backend-changes.md](../architecture/backend-changes.md) §0).
2. **`GET /config`** (BC-11) returns `{ minSupportedAppVersion, turnstile: { required, siteKey }, features: { appleSignIn, contentFilter, … } }` (lead decision 7), plus optional `latestAppVersion` and `limits.*`.
   - The app compares its native version. If it is below `minSupportedAppVersion`, a blocking "Update required" screen (SYS-05 in `docs/product/screen-inventory.md`) shows. If it is below `latestAppVersion`, a soft banner shows.
   - A **404 from an older server means "all features false"**, and no gate.
   - Feature flags gate only UI that shipped in a reviewed build.
3. **Shared zod schemas** in `@marketplace/shared` describe every response the clients read, including the mixed casing as it is.
   - **Clients parse with default (strip) objects**, so new server fields never break shipped binaries.
   - **Contract tests** in `apps/api` parse real Supertest responses with **strict** variants, so a field the schema doesn't know fails CI, and the schemas provably match the API ([0011](0011-testing-stack.md), [api-contract.md](../architecture/api-contract.md) §4).
4. **Validation.** Existing handlers **keep their hand-written validation**; no refactor. New endpoints may validate input with the shared zod schemas. Error responses stay `{error, code?, field?}`.
5. **Unknown values.** Clients treat an unknown `code` by its HTTP status ([error-handling.md](../architecture/error-handling.md)), and ignore unknown WS events.
6. **Deprecation rule.** A field may be removed only when **both** are true:
   - no supported app version (≥ `minSupportedAppVersion`) reads it
   - the web app no longer reads it

   Record removals in the [api-contract.md](../architecture/api-contract.md) change list. `minSupportedAppVersion` rises only with a store release, never with an OTA update ([0016](0016-eas-update-runtime-version-policy.md)).

## Consequences

**Positive**
- The web app and installed iOS builds keep working through every backend change.
- Old clients degrade gracefully against old or new servers through `/config` defaults.
- Schema drift is caught in CI, not in production.

**Negative**
- Mistakes accumulate: mixed casing and odd shapes live on until a `/v1` (R-05).
- The schemas must be kept in step with handlers by hand. Strict contract tests are the safety net, so endpoint test coverage matters (today: auth and listings only, [data-and-tooling.md](../discovery/data-and-tooling.md) §8).
- `/config` becomes a launch dependency and must be fast and cacheable. The client caches the last value ([data-flow-and-caching.md](../architecture/data-flow-and-caching.md)).

## Links

- [backend.md](../discovery/backend.md) §0, §10, §12
- [backend-changes.md](../architecture/backend-changes.md) §0, BC-11, R-05
- [apple-policy-and-hig.md](../research/apple-policy-and-hig.md) §1e
- https://developer.apple.com/app-store/review/guidelines/ (2.5.19) (checked 2026-12-09)
