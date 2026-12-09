# Error handling

> Every failure maps to exactly one `ApiError` kind. Each kind has a fixed UI treatment, retry policy and Sentry level, so there are no silent failures and no infinite spinners.
> Render crashes are caught by Expo Router `ErrorBoundary` exports (root + per route). Logs and Sentry events never carry PII.
> Status: **Accepted**. Builds on `flows.md` §23 (request pipeline) and `screen-inventory.md` §1 (state conventions). Copy keys are from `copy-and-tone.md` §3.

## 1. Taxonomy

| Kind | Detection | Example | UI treatment | Retry ([data-flow-and-caching.md](data-flow-and-caching.md) §8) | Sentry |
|---|---|---|---|---|---|
| `offline` | `onlineManager.isOnline() === false`, or fetch rejects while NetInfo says offline | Airplane mode | `OfflineBanner` under the nav bar; cached data stays read-only; writes disabled with `copy:offline.action`; no cache → `ErrorState` `copy:offline.full` | Queries pause, then refetch on reconnect; queueable writes wait (§7 there) | Breadcrumb |
| `network` | Fetch rejects (`TypeError`) while online | DNS failure, TLS error, reset | Load: `ErrorState` + Try again. Action: toast `copy:error.generic`. | Queries ×3; mutations 0 (idempotent PUT/PATCH/DELETE: 1 on timeout). Create listing and send message run the client duplicate check instead ([data-flow-and-caching.md](data-flow-and-caching.md) §7). | Breadcrumb; warning after 3 in a row |
| `timeout` | `AbortController` fires: 15 s, or 60 s while `serverWaking` | Render cold start | Skeleton + `copy:coldStart` after 4 s; after 60 s `ErrorState` `copy:error.timeout` (E9) | As `network`; timeouts while waking don't use up retries | Breadcrumb; warning if waking > 60 s |
| `validation` | 400 | `"Title must be at least 3 characters"`, `"Malformed JSON body"` (BC-10) | Inline field error when the field is known (client map of the web's rules, `frontend.md` §3), else a banner with the server text | None | Breadcrumb |
| `validation` + `code: CONTENT_REJECTED` (BC-24, **Proposed**) | 400 with `field` | Prohibited term in a title or message | Inline error on `field` (or under the composer); input and photos kept (`flows.md` §24) | None | Breadcrumb |
| `unauthorized` | 401 with a token sent | Access token expired | Transparent: single-flight refresh, replay once. If the refresh fails with 401 → **re-auth sheet** `copy:auth.sessionExpired` over the current screen, form state kept, user-initiated requests replayed once. Background-only → guest mode + toast `copy:toast.loggedOut` (`flows.md` §8). | api-client handles it once | Breadcrumb; info on forced logout |
| `unauthorized` (no token) | 401 on `/auth/login` | Wrong password | Inline `copy:auth.badCredentials` | None | None |
| `forbidden` + `EMAIL_NOT_VERIFIED` | 403 code | Login before verifying | Banner + Resend (AUT-01) | None | Breadcrumb |
| `forbidden` + `ACCOUNT_BANNED` (BC-19, **Proposed**) | 403 code, or `role: "banned"` from `/auth/me` or a token claim | Banned user writes | **Suspended screen** SYS-02: dismiss modals, stop WS and polling (`flows.md` §21). Actions: **Contact support** (mailto, lead decision 15) and Log out. | None | Info |
| `forbidden` + `USER_BLOCKED` (BC-22, **Proposed**) | 403 code | Message to a blocked pair | Inline in the composer "You can't message this person"; composer disabled | None | Breadcrumb |
| `forbidden` (other) | 403 | `"Admin access required"`, not the owner | Toast with the server text + navigate back. Admin 403 → leave the admin area and refetch `/auth/me` (`flows.md` §23). | None | Warning (the UI should have hidden the action) |
| `not_found` | 404 (incl. BC-10 non-UUID ids and JSON 404) | Listing deleted | Detail screens: **in-place gone state** (E7) `copy:gone.listing` / `copy:gone.profile`, and the item is removed from caches. Actions: toast `copy:gone.listingAlready`. | None | Breadcrumb |
| `conflict` | 409 | Already reported; email taken | **Info**, not error styling: `copy:report.already`, `copy:auth.emailTaken` | None | None |
| `payload_too_large` | 413 (BC-10) | Photo still > 15 MB after compression | Inline on the photo tile: "Photo too large. Choose another." | None | Warning (compression didn't shrink it) |
| `rate_limited` | 429 + `Retry-After` / `RateLimit-Reset` | Too many logins | `copy:error.rateLimited` with an mm:ss countdown; submit disabled until it ends | Queries: once if ≤ 30 s; forms: never | Info |
| `server` | 500, 502, 503, 504, or an HTML/non-JSON error body | Unhandled server error | Load: `ErrorState` + Try again. Action: toast. Never shows "Internal server error", HTML or a status code (`copy-and-tone.md` §2). | GET ×3; idempotent writes 1 | Error (500), warning (502–504) |
| `storage_full` | 507 on `POST /uploads` | R2 quota reached | Banner; uploaded photos kept; the user can remove photos and publish (`flows.md` §10) | None | Error |
| `contract` | A 2xx body fails its zod schema, or isn't JSON | API shape drift | Generic `ErrorState` `copy:error.generic` | None | **Error**, with the schema name + issue paths only (no values) |
| `update_required` | `/config.minSupportedAppVersion` > app version | Breaking server change | Full-screen **SYS-05 Update required** gate (session feature). The web preview offers **Reload** instead of the App Store. | None | Info |
| Render exception | Thrown during render | Bug | Route `ErrorBoundary` (§3): "Something went wrong" + Try again | User retry | Error |
| Native crash | Objective-C / Hermes fatal | Bug | App terminates; Sentry reports on next launch | — | Fatal |

Always:
- Partial failures (load more, per-photo upload, one bubble) stay inline and **never replace loaded content** (`screen-inventory.md` §1).
- Every request has a timeout, so no spinner can be infinite. The web's MessagesPage, FavoritesPage and facets spinners (`frontend.md` §13.3) can't happen.
- Best-effort calls (`POST /auth/logout`, `DELETE /uploads` cleanup) are logged, never shown (`flows.md` §23).

## 2. `ApiError`

```ts
// packages/api-client/src/errors.ts (illustrative)
export type ApiErrorKind =
  | "offline" | "network" | "timeout" | "validation" | "unauthorized" | "forbidden"
  | "not_found" | "conflict" | "payload_too_large" | "rate_limited" | "server"
  | "storage_full" | "contract";

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,               // server `error` text if human-readable, else ""
    readonly route: string,        // template, e.g. "GET /listings/:id"; never a concrete URL
    readonly status?: number,
    readonly code?: "EMAIL_NOT_VERIFIED" | "ACCOUNT_BANNED" | "USER_BLOCKED" | "CONTENT_REJECTED" | (string & {}),
    readonly field?: string,       // CONTENT_REJECTED (BC-24)
    readonly retryAfterMs?: number,
  ) { super(message); }
}
```

| Step | Rule |
|---|---|
| 1. Fetch | `fetch` with `AbortSignal.timeout` semantics. A rejection → `offline` or `network`; an abort → `timeout`. |
| 2. Status | **Always check `response.ok`.** This fixes the web's silent failures on mark read, delete chat, mark seen, dismiss and logout (`frontend.md` §5.1). |
| 3. Error body | Parse it with `apiErrorBodySchema` (`{ error: string, code?: string, field?: string }`, `@marketplace/shared`). HTML or invalid JSON → empty message. |
| 4. Kind | 400 → `validation`; 401 → `unauthorized`; 403 → `forbidden`; 404 → `not_found`; 409 → `conflict`; 413 → `payload_too_large`; 429 → `rate_limited`; 507 → `storage_full`; other ≥ 500 → `server` |
| 5. Message | Show the server `error` when it's human-readable: a string of ≤ 200 chars, with no `<`, not `"Internal server error"`, and not starting with `Cannot `. Otherwise the UI uses `copy:error.generic`. All server messages are English sentences (`backend.md` §9). |
| 6. Success body | Parse it with the endpoint's zod schema. A failure → `contract`. |
| 7. Retry hints | `retryAfterMs` comes from `Retry-After` (seconds or HTTP date), else from `RateLimit-Reset` |

## 3. Error boundaries

```mermaid
flowchart TD
    ROOT["app/_layout.tsx<br>export ErrorBoundary: full screen, Reload"]
    TABS["app/(tabs)/_layout.tsx<br>tab bar survives"]
    STACK["each tab stack _layout.tsx<br>export ErrorBoundary"]
    ROUTE["each route file<br>export ErrorBoundary = RouteErrorBoundary"]
    MODAL["(auth), (modals), (info) routes<br>export ErrorBoundary with Close"]
    ROOT --> TABS --> STACK --> ROUTE
    ROOT --> MODAL
    ROUTE -- "render throws" --> FB["Fallback: copy error.generic + Try again<br>calls retry, resets on navigation"]
    FB -- "captureException once" --> SEN["Sentry, level error"]
```

| Boundary | Fallback | Reset |
|---|---|---|
| Route (`RouteErrorBoundary` from `src/ui`, re-exported as `ErrorBoundary`) | In-place error + **Try again**; the tab bar and the other tabs keep working | `retry()` from Expo Router's `ErrorBoundaryProps`; navigating away resets it |
| Modal / sheet routes | Same, plus **Close** | Dismiss |
| Root `app/_layout.tsx` (wrapped with `Sentry.wrap`) | Full screen + **Reload**: `Updates.reloadAsync()` in release builds, `retry()` in dev | Reload |
| Data errors | **Not** boundaries. `throwOnError: false`, so screens render `ErrorState` from query state ([data-flow-and-caching.md](data-flow-and-caching.md) §2). | Query `refetch` |

## 4. Global handlers

| Source | Handler | Behaviour |
|---|---|---|
| Uncaught JS error | Sentry RN global handler (installed by `Sentry.init`) | Fatal event; RN's default crash behaviour |
| Unhandled promise rejection | Sentry RN rejection tracking | Error event. Prevention: Biome's type-aware `noFloatingPromises` (a nursery rule in Biome 2.x; *verify* it's stable enough on 2.6.10 before turning it on as an error) |
| `QueryCache.onError` | `src/data/queryClient.ts` | Background refetch failures with data still shown: breadcrumb only. `server`/`contract`: `captureException` with the route template. |
| `MutationCache.onError` | `src/data/queryClient.ts` | Default toast (`copy:error.generic` or the server text) unless `meta.handlesError`; Sentry per §1 |
| api-client events | `sessionExpired`, `accountBanned` | Session feature: re-auth sheet / SYS-02 ([auth.md](auth.md)) |
| Realtime errors | `data/realtime` | Never shown to the user; backoff, then polling ([realtime.md](realtime.md) §4, §8) |

## 5. Logging rules (no PII)

| Never log or send | Instead |
|---|---|
| Emails, names, city | User id only |
| Access/refresh tokens, `Authorization` headers, `?token=` | Removed |
| Passwords, Turnstile tokens, Google/Apple credentials | Never captured |
| Message bodies, listing descriptions, report reasons | Ids and lengths |
| Raw search text (`q`) | `hasQuery: true` |
| Full URLs | Route template (`GET /messages/:listingId/:otherId`) |
| Request and response bodies | Status + kind + `code` |
| zod issue values | Issue `path` and `code` only |

| Sentry option | Value |
|---|---|
| `sendDefaultPii` | `false` |
| `beforeSend` | Drops `request.data`, `request.cookies` and the `Authorization` header. Strips query strings. Replaces email (`/[^\s@]+@[^\s@]+\.[^\s@]+/g` → `[email]`) and JWT (`/eyJ[\w-]+\.[\w-]+\.[\w-]+/g` → `[jwt]`) patterns in messages, exception values and extra. |
| `beforeBreadcrumb` | `fetch`/`xhr` breadcrumbs keep method + route template + status only. Console breadcrumbs keep only `warn`/`error` from the `log` wrapper. Navigation breadcrumbs keep route names, without params. |
| `attachScreenshot`, `attachViewHierarchy`, Session Replay | **Off.** They could capture chat text or emails on screen. |
| User context | **Not set in v1** ([ADR 0012](../adr/0012-monitoring-and-analytics-abstraction.md)): no `Sentry.setUser`, so crash data stays "not linked to user" in App Privacy. If added later, only the opaque user UUID, and the privacy label changes to "linked". |
| Init | Only when `EXPO_PUBLIC_SENTRY_DSN` is set and it isn't a dev build ([observability.md](observability.md)) |

| Logging rule | Detail |
|---|---|
| `log` wrapper | `src/lib/log.ts`: `debug`/`info` print only in `__DEV__`; `warn`/`error` become Sentry breadcrumbs in release builds. Nothing goes to the device console in production. |
| `console.*` | Biome `suspicious/noConsole` is an error in `apps/mobile` and `packages/*`, except in `src/lib/log.ts` |
| Analytics | Same rules: event names + ids, no PII ([ADR 0012](../adr/0012-monitoring-and-analytics-abstraction.md)) |

| Sentry level | Used for |
|---|---|
| `fatal` | Native crashes, uncaught JS fatals |
| `error` | `server` 500, `storage_full`, `contract`, boundary catches |
| `warning` | 502–504, 3+ consecutive `network` errors, `payload_too_large` after compression, unexpected `forbidden`, WS payload schema drift |
| `info` / breadcrumb | Other 4xx, `offline`, `timeout` during warm-up, forced logout, rate limits, update required |
