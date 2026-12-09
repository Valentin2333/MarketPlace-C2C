# Backend changes (apps/api) for the iOS app and web preview

> **Status update (2026-12-09):** the owner approved every decision in `MIGRATION_PLAN.md` (D1–D14) as recommended. Items marked **Proposed** in this folder are now **approved scope**, unless they are also marked **Roadmap** or **Deferred**. Migrations still need the owner to review the SQL before they run on any shared or demo database.


> Every API change the mobile app needs, each with a stable ID (**BC-01…BC-27**), rationale, compatibility argument, test plan and approval flag. All changes are **additive or opt-in**: the web app (`apps/web`) keeps working unchanged, its tests keep passing, and raw `pg` SQL stays.
> Sources: gaps #1–#25 in `docs/discovery/backend.md` §12, the tech lead's list, `MIGRATION_PLAN.md` §7 (B1–B18), the lead decisions in `docs/product/README.md`, and the proposed endpoints in `docs/product/flows.md` §25. Migrations below are **DRAFT, NOT APPLIED, requires owner review**.

## 0. Legend and rules

| Mark | Meaning |
|---|---|
| **Compatible** | Safe to ship any time. No web behaviour change. No DB change. |
| **Compatible · migration** | Additive DB change (new index/table/column). The owner runs migrations by hand (`data-and-tooling.md` §2), so it still needs the owner's go. |
| **Approval** | **Proposed — pending owner approval.** Touches auth, moderation policy or the DB. Ships behind an env flag that defaults to **off** where possible, so deploying the code changes nothing until the owner flips it. |
| **Roadmap** | Not planned for v1. Listed so nobody builds around its absence by accident. |

Ground rules for every change:
1. **Never change an existing response shape.** Only add fields. Old app binaries ignore new fields (clients parse with zod "strip" objects; see [api-contract.md](api-contract.md) §4).
2. **Never change a default.** `GET /listings` keeps `limit` = 1000 when omitted: the web favourites and user-listings pages rely on it (`backend.md` §2). The mobile app never relies on it: it **always sends `limit=20` explicitly** (lead decision 19).
3. **Error body stays `{ error: string }`**, optionally plus `code` (and `field` for content rejections). The web reads only `error` (`frontend.md` §5.1).
4. **Existing handlers keep their hand-written validation.** New endpoints may validate with `@marketplace/shared` zod schemas. Contract tests prove the schemas match real responses ([ADR 0018](../adr/0018-api-evolution-and-versioning.md)).
5. Route-order traps: register `GET /users/me/blocks` **before** `GET /users/:id`, and `POST /messages/:messageId/reports` **before** `POST /messages/:listingId/:otherId` (Express matches in registration order; `backend.md` gap #21).

**Plan IDs.** `MIGRATION_PLAN.md` §7 numbers the same work B1–B18. Both IDs are stable; this table maps them.

| Plan ID | BC ID(s) | Plan ID | BC ID(s) |
|---|---|---|---|
| B1 | BC-01 | B10 | BC-18 |
| B2 | BC-03, BC-04, BC-05, BC-06 | B11 | BC-19 |
| B3 | BC-07 | B12 | BC-20 |
| B4 | BC-02 | B13 | BC-21 |
| B5 | BC-08 | B14 | BC-22 |
| B6 | BC-09 | B15 | BC-23 |
| B7 | BC-10 | B16 | BC-24 |
| B8 | BC-11 | B17 | BC-25 |
| B9 | BC-12 | B18 | BC-27 |

Not in the plan's B-list (small hardening the app relies on, all Compatible): BC-14, BC-15, BC-16; approval-gated: BC-26. **Deferred to the roadmap by lead decisions 6 and 8:** BC-13 (`status`, with Mark as sold) and BC-17 (`Idempotency-Key`; the client duplicate check of `flows.md` §10 ships first).

## 1. Rollout overview

```mermaid
flowchart LR
    P0["Phase 0<br>Monorepo move<br>no API behaviour change"] --> P1
    subgraph P1["Phase 1: mobile prerequisites (Compatible)"]
        direction TB
        A1["BC-01 CORS allowlist"]
        A2["BC-03 WS origin allowlist"]
        A3["BC-04 heartbeat"]
        A4["BC-07 Google audiences"]
        A5["BC-10 status-code hygiene"]
        A6["BC-11 GET /config"]
        A8["BC-27 unread ignores deleted chats"]
        A7["BC-02, 05, 06, 08, 09 · 0010,<br>BC-12, 14, 15, 16, 18"]
    end
    P1 --> P2
    subgraph P2["Phase 2: approval-gated (flags default off)"]
        direction TB
        B1["BC-19 ban enforcement"]
        B2["BC-20 Google link fix"]
        B3["BC-21 atomic tokens · 0011"]
        B4["BC-22 blocking · 0007"]
        B5["BC-23 message reports · 0008"]
        B6["BC-24 content filter"]
        B7["BC-25 Sign in with Apple · 0009"]
        B8["BC-26 rate-limit keys"]
    end
    P2 --> SUB["Before App Store submission:<br>BC-22, 23, 24, 25 enabled in production<br>(Guidelines 1.2 and 4.8)"]
    RM["Roadmap: BC-13 status,<br>BC-17 Idempotency-Key, R-01 to R-10"]
```

## 2. Change register

| ID | Change | §12 gap | Status | Flag / env | Migration | Web impact |
|---|---|---|---|---|---|---|
| BC-01 | CORS origin allowlist + exposed rate-limit headers | #1 | Compatible | `CORS_ORIGINS`, `CORS_ORIGIN_REGEX` | – | None (fallback = today) |
| BC-02 | Separate email-link base URL | #1, #10 | Compatible | `EMAIL_LINK_BASE_URL` | – | None (fallback = today) |
| BC-03 | WS origin allowlist that accepts native clients | #2 | Compatible | reuses BC-01 | – | None |
| BC-04 | WS server heartbeat | #4 | Compatible | `WS_HEARTBEAT_MS` | – | None (browsers auto-pong) |
| BC-05 | Echo `message:new` to the sender's other sockets | #5 | Compatible | – | – | None (web filters these out) |
| BC-06 | Opt-in strict WS auth (close 4401/4403) + subprotocol token | #3 | Compatible | `?strict=1` | – | None (web doesn't opt in) |
| BC-07 | Multiple Google audiences | #7 | Compatible · owner FYI (auth config) | `GOOGLE_CLIENT_IDS` | – | None |
| BC-08 | Turnstile `hostname` check | #9 | Compatible | `TURNSTILE_ALLOWED_HOSTNAMES` | – | None while unset |
| BC-09 | `id` tiebreaker + opt-in cursor pagination | #12 | Compatible · migration (index only) | – | 0010 | None (defaults unchanged) |
| BC-10 | 400/404/413 instead of 500; JSON 404 | #15, #25 | Compatible | – | – | Status codes only; web reads `error` |
| BC-11 | `GET /config` (min app version, Turnstile, features, limits) | #20 | Compatible | `MIN_SUPPORTED_APP_VERSION`, `LATEST_APP_VERSION`, `TURNSTILE_SITE_KEY` | – | None |
| BC-12 | Upload hardening: image `fileFilter`, 413, safe extension | #16 | Compatible | – | – | None (web sends images only) |
| BC-13 | Add `status` to listing summary and detail | #19 | **Roadmap** (deferred with Mark as sold, lead decision 6) | – | – | None (extra field) |
| BC-14 | Account deletion with more than 1000 files | #24 | Compatible | – | – | Fixes a 500 |
| BC-15 | Log redaction + minimal access log | §9 | Compatible | `LOG_LEVEL` | – | None |
| BC-16 | Deep health check for warm-up | #23 | Compatible | – | – | None |
| BC-17 | `Idempotency-Key` on `POST /listings` and `POST /messages/:l/:o` | flows §25 #9 | **Roadmap** (deferred, lead decision 8) | `IDEMPOTENCY_TTL_SECONDS` | – | None (header optional) |
| BC-18 | Categories seed, demo seed and guarded demo reset scripts | `data-and-tooling.md` §4 | Compatible | `DEMO_MODE`, `DEMO_DATABASE_HOSTS`, `DEMO_USER_PASSWORD` | – | None |
| BC-19 | Server-side ban enforcement on writes (`ACCOUNT_BANNED`) + revoke tokens on ban | #13 | **Approval** | `BAN_ENFORCEMENT_ENABLED` (off) | – | Banned web users get 403 on writes and are signed out once (they already see BannedPage after logging in) |
| BC-20 | Google auto-link pre-account-hijack fix | #22 | **Approval** | – | – | Only the attack edge case |
| BC-21 | Atomic token consumption + rotation grace window | #17 | **Approval** | `REFRESH_ROTATION_GRACE_SECONDS` | 0011 | None (grace keeps multi-tab web working) |
| BC-22 | User blocking | #14 | **Approval** | `USER_BLOCKING_ENABLED` (off) | 0007 | Lists hide users the caller blocked (only iOS can block in v1) |
| BC-23 | Report a chat message | Guideline 1.2 | **Approval** | `MESSAGE_REPORTS_ENABLED` (off) | 0008 | WS `report:new {kind:"message"}` ignored by web |
| BC-24 | Objectionable-content / prohibited-items filter | Guideline 1.2, 1.4.3 | **Approval** | `CONTENT_FILTER_ENABLED` (off), `CONTENT_FILTER_EXTRA_TERMS` | – | When on: some web posts get 400 `CONTENT_REJECTED` |
| BC-25 | Sign in with Apple + token revoke on deletion | #8 | **Approval** | `APPLE_SIGN_IN_ENABLED` (off) | 0009 | None |
| BC-26 | Rate-limit keys: login by IP+email, separate Google limiter | #18 | **Approval** | – | – | Fewer false lockouts |
| BC-27 | **Bug fix:** `GET /messages/unread` ignores chats the caller deleted | lead decision 9 | Compatible | – | – | Fixes the web navbar badge too |

**Deferred (spec kept below, not built in v1):** BC-13, BC-17.

**Roadmap (not in v1):** R-01 push notifications (`device_tokens`, gap #6) · R-02 AASA file / Universal Links on the web host (gap #10; needs Team ID) · R-03 HttpOnly refresh-cookie transport for web clients ([ADR 0006](../adr/0006-auth-token-storage-and-web-fallback.md)) · R-04 server-side R2 cleanup + orphan GC (`data-and-tooling.md` §3.3) · R-05 `/v1` router alias · R-06 `verify-email/confirm {login:false}` (gap #11) · R-07 image thumbnails · R-08 refresh-token families with reuse detection · R-09 Redis store for rate limits and WS fan-out (only if scaling past one instance) · R-10 DB-backed idempotency store.

---

## 3. Phase 1: compatible changes

### BC-01 CORS origin allowlist
- **Why:** `cors({ origin: FRONTEND_ORIGIN })` sends one static origin, so the Expo web preview (`localhost:8081`, Vercel) is blocked by browsers (`backend.md` §4). Native `fetch` is unaffected.
- **Change:** origin function. Allowed when the request `Origin` is in `CORS_ORIGINS` (comma list, exact match), or matches `CORS_ORIGIN_REGEX` (one anchored regex for per-PR preview URLs, e.g. `^https://marketplace-mobile-[a-z0-9-]+-<team-slug>\.vercel\.app$`, which covers both the per-deployment and the per-branch `-git-` preview URLs; same value as [environments.md](environments.md)). Fallback when both are unset: `[FRONTEND_ORIGIN]`, which is exactly today. Reflect the allowed origin and send `Vary: Origin`. Add `exposedHeaders: ["Retry-After", "RateLimit-Reset", "RateLimit-Remaining"]` so the web preview can read the 429 back-off headers ([data-flow-and-caching.md](data-flow-and-caching.md) §8).
- **Never** allow `*` or a bare `\.vercel\.app$` suffix (any Vercel user could call the API from a browser).
- **Compatibility:** unset vars → identical behaviour. `credentials` stays off (no cookies).
- **Tests:** preflight from an allowed, regex-allowed and foreign origin; fallback when unset; `Vary: Origin` present; exposed headers listed.

### BC-02 `EMAIL_LINK_BASE_URL`
- **Why:** `FRONTEND_ORIGIN` does three jobs (CORS, WS origin, email links; `backend.md` §4). The demo API must email links to the web preview domain.
- **Change:** `/verify-email` and `/reset-password` links use `EMAIL_LINK_BASE_URL ?? FRONTEND_ORIGIN` (`auth/routes.ts:76,253`).
- **Compatibility:** unset → today. Production keeps links on the Netlify web app (see [auth.md](auth.md) §3 for the app-vs-web link behaviour).
- **Tests:** link host in the mocked email equals the env value; fallback.

### BC-03 WS origin allowlist
- **Why:** strict equality against `FRONTEND_ORIGIN` destroys the socket. React Native's iOS WebSocket likely sends `Origin: https://<api-host>` (`backend.md` §4, "verify on device"), so native realtime is probably broken today.
- **Change:** accept the upgrade when `Origin` is (a) absent (today), (b) allowed by BC-01, or (c) the API's own origin, `https://${req.headers.host}`. Reject otherwise (same `socket.destroy()`).
- **Security:** auth is a bearer token in the URL or subprotocol, not a cookie, so cross-site WebSocket hijacking can't ride a session. Browsers can't forge `Origin`.
- **Tests:** `ws` client with no Origin, an allowed origin, the API host origin, and a foreign origin (expect close 1006).

### BC-04 WS heartbeat
- **Change:** every `WS_HEARTBEAT_MS` (default 30000; `0` disables) the server pings each socket and `terminate()`s sockets that missed the previous pong. Clear the interval on server close.
- **Compatibility:** browsers and React Native answer pings automatically (`backend.md` §5). No frames visible to JS.
- **Tests:** fake timers; a client that never pongs is terminated after two intervals.

### BC-05 Echo `message:new` to the sender's other sockets
- **Change:** after `POST /messages/:listingId/:otherId`, also `sendToUser(senderId, "message:new", payload)`, excluding nothing (the sending device dedupes by `message.id`).
- **Compatibility:** web chat ignores `message:new` unless `sender_id === otherId`; the unread provider ignores it unless `receiver_id === me` (`backend.md` §5). The web inbox refetches once more; harmless.
- **Tests:** two sockets for user A, one for B; A sends; both A sockets and B receive one event each.

### BC-06 Opt-in strict WS auth
- **Why:** an expired token silently connects as anonymous, so a resumed app gets no `message:*` events (`backend.md` gap #3).
- **Change:** when the URL has `strict=1`: invalid or expired token → accept the upgrade, then `close(4401, "token_invalid")`; banned user (when BC-19 is on) → `close(4403, "forbidden")`. Also accept the token from `Sec-WebSocket-Protocol: bearer, <jwt>` (respond with the `bearer` subprotocol) so it stays out of proxy logs; the `?token=` form keeps working.
- **Compatibility:** without `strict=1` nothing changes. The web never sends it.
- **Tests:** strict + expired → 4401; strict + valid → open; non-strict + expired → open anonymous (today); subprotocol token authenticates.

### BC-07 Multiple Google audiences
- **Change:** `verifyIdToken({ idToken, audience: GOOGLE_CLIENT_IDS.split(",") })`, falling back to `[GOOGLE_CLIENT_ID]` (`google.ts:30-33`). Google documents an audience array for multiple clients (`stack-and-hosting.md` §10). Optionally check `azp` is in the same list.
- **Why:** native `@react-native-google-signin` tokens may carry the iOS client ID as `aud` (unconfirmed which one, research §10).
- **Tests:** mocked verifier receives the array; fallback; still 401 for a foreign `aud`.

### BC-08 Turnstile `hostname` check
- **Change:** when `TURNSTILE_ALLOWED_HOSTNAMES` is set, the siteverify response's `hostname` must be in the list, else 400 `"Human verification failed. Please try again."`. Also add a 10 s timeout to the siteverify fetch (none today, `backend.md` §7).
- **Why:** the native WebView page lives outside the app: on the production web domain in production and on the web preview for the demo ([ADR 0015](../adr/0015-turnstile-on-native.md)); this binds tokens to our own pages (research §9 recommends checking `hostname`).
- **Compatibility:** unset → today.
- **Tests:** mocked siteverify with a good/bad hostname; timeout → 502.

### BC-09 Stable ordering + opt-in cursor pagination
- **Change A (always on):** append `, l.id DESC` (or `ASC` to match) to every listings `ORDER BY`, and `, id` to the thread query. Rows with equal `created_at`/`price` get a deterministic order, which fixes offset paging duplicates (`backend.md` §2). Same rows, same default order.
- **Change B (opt-in):**
  - `GET /listings?pagination=cursor&limit=20` returns `{ listings, total, nextCursor }`; follow-ups send `cursor=<nextCursor>` (and ignore `offset`). `nextCursor` is `null` at the end. Keyset on `(created_at, id)` or `(price IS NULL, price, id)` per `sort`. `total` still comes only with the first page.
  - `GET /messages/:listingId/:otherId?limit=20[&before=<cursor>]` returns the newest `limit` messages older than the cursor, **still ascending** in the payload, plus `nextCursor` for the next older page. No `limit` → today's full thread.
  - Cursor = base64url JSON `{ v: 1, sort, k: [value, id] }`. Malformed cursor → 400 `"Invalid cursor"`.
- **Compatibility:** without the new params, responses are byte-for-byte today's (except the deterministic tie order). `limit` default 1000 is untouched.
- **Migration 0010** (indexes only) speeds up the keyset scans. Optional for correctness.
- **Client rule:** the app always sends `limit=20` on listings (lead decision 19). Threads still load fully until this ships ("Threads load fully", `docs/product/README.md`).
- **Tests:** 25 listings with identical `created_at` paged by 10 via offset and via cursor → no duplicates or gaps; thread `before` paging; bad cursor 400; no-param responses unchanged (snapshot).

### BC-10 Status-code hygiene and JSON 404
| Input | Today | After |
|---|---|---|
| Malformed JSON body | 500 | 400 `"Malformed JSON body"` |
| Body over 100 kB | 500 | 413 `"Request body too large"` |
| Multer file over 15 MB / unexpected field | 500 | 413 `"File too large (max 15 MB)"` / 400 `"Upload exactly one file in the field 'file'"` |
| Non-UUID `:id` / `:listingId` / `:otherId` / `:userId` | 500 | 404 with the route's existing not-found message (e.g. `"Listing not found"`) |
| pg `23503` (FK) on favourite / message / report | 500 | 404 `"Listing not found"` / `"User not found"` |
| pg `23514` (CHECK), e.g. bad listing-report reason | 500 | 400 with the allowed list, e.g. `"reason must be one of: illegal, scam, inappropriate, other"` |
| Negative / fractional `limit`, `offset`, `category` | 500 | 400 `"Invalid query parameter: limit"` |
| Unknown route | HTML `Cannot GET /x` | 404 JSON `{ "error": "Not found" }` |
- Implementation: a `validateUuidParams` middleware per router, error-type mapping in the global handler (`app.ts:38-48`), and a final JSON 404 handler. Keep the `{ error }` shape.
- **Compatibility:** the web shows `error` text and treats any non-OK as failure (`frontend.md` §5.1), so only status numbers change. `GET /users/me` now returns 404 instead of 500 (use `/auth/me`).
- **Tests:** one case per row.

### BC-11 `GET /config`
- **Response** (public, `Cache-Control: public, max-age=300`):

```json
{
  "minSupportedAppVersion": "1.0.0",
  "latestAppVersion": "1.0.0",
  "turnstile": { "required": true, "siteKey": "0x4AAAAAAA…" },
  "features": {
    "appleSignIn": false,
    "contentFilter": false,
    "googleSignIn": true,
    "userBlocking": false,
    "messageReports": false,
    "banEnforcement": false,
    "cursorPagination": true,
    "wsStrictAuth": true
  },
  "limits": { "maxListingImages": 5, "maxUploadBytes": 15728640 }
}
```
- Shape agreed by the lead (decision 7): `{ minSupportedAppVersion, turnstile: { required, siteKey }, features: { appleSignIn, contentFilter, … } }`. `latestAppVersion` and `limits` are optional extras.
- Values derive from env: `turnstile.required = !!TURNSTILE_SECRET_KEY`; `turnstile.siteKey = TURNSTILE_SITE_KEY` (the **public** site key, `null` when unset); `googleSignIn = !!(GOOGLE_CLIENT_IDS || GOOGLE_CLIENT_ID)`; the BC-19/22/23/24/25 flags; `MIN_SUPPORTED_APP_VERSION` (default `"0.0.0"`); `LATEST_APP_VERSION` (default = min). `cursorPagination` (BC-09) and `wsStrictAuth` (BC-06: `strict=1` and the `bearer` subprotocol) are `true` once that code is deployed; clients use them to pick the new path and fall back otherwise.
- **Client fallback** when `/config` fails or 404s (older server): Turnstile uses the build-time `EXPO_PUBLIC_TURNSTILE_SITE_KEY` (required iff that key is set, as the web does today); every feature is treated as `false` except what the build itself turns on.
- **Build flag vs server flag:** Sign in with Apple is a **build-time** flag (`EXPO_PUBLIC_APPLE_SIGN_IN`, on in every App Review build, off in the web preview until a paid account exists; lead decision 5). `features.appleSignIn` is only the server's "endpoint is live" signal: the button shows when the build flag is on **and** the server does not say `false`.
- The app blocks with an "Update required" screen when its version is below `minSupportedAppVersion` ([ADR 0018](../adr/0018-api-evolution-and-versioning.md)). Feature flags gate **UI that App Review has seen**, never unreviewed features (Guideline 2.5.19, research §1e). Push stays fully hidden until it ships.
- **Tests:** shape parses with the shared `ConfigResponse` schema (contract test); flags follow env.

### BC-12 Upload hardening
- **Change:** multer `fileFilter` accepts only `image/*` MIME types (400 `"Only image uploads are allowed"` otherwise); derive the key extension from the MIME type (`jpeg→jpg`, `png`, `webp`, `heic`, `gif`) instead of the client filename; 413 from BC-10.
- **Compatibility:** the web only sends `image/*` (client-validated, `frontend.md` §3). HEIC is still accepted (the app always converts to JPEG; the web may send it as today).
- **Tests:** text file → 400; JPEG → 201 with `.jpg` key; oversize → 413.

### BC-13 Listing `status` field — Deferred (roadmap, lead decision 6)
- **Status:** not built in v1. Mark as sold is deferred because it isn't a web feature. Kept here so the spec is ready.
- **Change:** add `status: "active" | "sold" | "removed"` to `ListingSummary` and `ListingDetail` (`db/listings.ts` selects). Unblocks "Sold" badges and the deferred "mark as sold" flow (`flows.md` §13).
- **Compatibility:** additive. Mobile schemas mark it optional until deployed.
- **Tests:** contract test; `userId=` returns sold rows with `status:"sold"`.

### BC-14 Account deletion with more than 1000 files
- **Change:** chunk `DeleteObjectsCommand` by 1000 keys (`users/routes.ts:56-73`). Required for reliable in-app deletion (Guideline 5.1.1(v)).
- **Tests:** mocked S3 client receives `ceil(n/1000)` calls.

### BC-15 Log redaction and access log
- **Why:** the global handler logs the full error. A body-parser `SyntaxError` carries the raw body, so a malformed login logs the plaintext password; pg errors log emails (`backend.md` §9).
- **Change:** log `{ name, message, code, route, status }` only; never `err.body`, `err.detail`, request bodies, `Authorization`, `?token=`. Add a one-line access log: method, **route template** (`/listings/:id`), status, duration ms, request id. No query strings, no IPs beyond what Render already logs.
- **Tests:** malformed `/auth/login` body → captured log contains no password.

### BC-16 Deep health check
- **Change:** `GET /health` stays as is (no DB). `GET /health?deep=1` also runs `SELECT 1` and returns `{ status: "ok", db: "ok" }` (503 `{ status: "degraded", db: "error" }` on failure). The app calls it to wake Render **and** Neon (scale-to-zero after 5 idle minutes, research §7) before the first real query.
- **Tests:** mocked pool failure → 503.

### BC-17 `Idempotency-Key` — Deferred (roadmap, lead decision 8)
- **Status:** not built in v1. v1 uses the **client-side duplicate check** from `flows.md` §10 instead ([data-flow-and-caching.md](data-flow-and-caching.md) §7). The client already generates a UUID per create/send attempt, so adopting the header later is a one-line client change.
- **Change (when built):** optional `Idempotency-Key` header (UUID) on `POST /listings` and `POST /messages/:listingId/:otherId`. Same `(userId, route, key)` within `IDEMPOTENCY_TTL_SECONDS` (default 86400) returns the stored first response (status + body) without re-executing. In-memory LRU (single instance; `backend.md` gap #23); R-10 moves it to Postgres.
- **Why:** lets the app retry a create or a send after a timeout without duplicates (`frontend.md` §13.3 duplicate listings).
- **Compatibility:** header absent → today.
- **Tests:** two identical POSTs with one key → one row, same `id` returned.

### BC-18 Seed and reset scripts (`apps/api/scripts/`)
| Script | Does | Guard |
|---|---|---|
| `seedCategories.ts` | Idempotent `INSERT … ON CONFLICT (slug) DO NOTHING` from a checked-in list exported from production `categories` (the owner provides it) | none (safe anywhere) |
| `seedDemo.ts` | 5 pre-verified users including **`demo@example.com`** (the App Review account) and a demo admin, password from `DEMO_USER_PASSWORD`; ~40 listings with photos in the **demo R2 bucket**; seeded conversations (at least one with `demo@example.com`); favourites; 1 report (`MIGRATION_PLAN.md` §8) | refuses unless `DEMO_MODE=true` **and** the `DATABASE_URL` host is in `DEMO_DATABASE_HOSTS` |
| `resetDemo.ts` (`pnpm --filter @marketplace/api demo:reset`) | `TRUNCATE` app tables (like `tests/helpers.ts`), then `seedCategories` + `seedDemo` | same guard: `DEMO_MODE=true` **and** host allowlisted; never set in production |
- Gives App Review its demo account and live data (Guideline 2.1, research §1f).

---

## 4. Phase 2: approval-gated changes

### BC-19 Server-side ban enforcement — Proposed, pending owner approval
- **Why:** bans are client-side only; banned users can still list, message, report and upload (`backend.md` §3.9).
- **Change (when `BAN_ENFORCEMENT_ENABLED=true`):** a `requireNotBanned` middleware on every **write** route behind `requireAuth` reads `users.role` by primary key (fresh, not the 15-minute JWT claim) and returns **403 `{ error: "Your account is suspended.", code: "ACCOUNT_BANNED" }`**.
  - **Still allowed for banned users:** `POST /auth/login`, `POST /auth/google`, `POST /auth/refresh`, `GET /auth/me`, `POST /auth/logout`, `DELETE /users/me` (account deletion stays available), and reads. This lets every client render the suspended screen from `/auth/me` (the lead's decision).
  - Product suggested refusing refresh instead (`flows.md` §25 #7). Rejected: without a token the app can't call `/auth/me`, so it would show a login screen rather than the suspended screen.
  - WS strict mode (BC-06) closes banned sockets with 4403.
  - **Revoke tokens on ban** (`MIGRATION_PLAN.md` B11): `PATCH /users/:id/role` setting the role to `banned` also revokes the user's refresh tokens (`revoked_reason = 'banned'` once migration 0011 exists). Every device is signed out once; logging in again still works and lands on the suspended screen. This is a one-time revoke, not a refusal of future refreshes.
- **Web impact:** a banned web user is signed out at the next refresh, logs in again and sees `BannedPage` as today; their writes now fail with 403.
- **Tests:** banned user: write → 403 code; login/me/refresh/logout/delete → OK; ban revokes existing refresh tokens; flag off → today.

### BC-20 Google auto-link pre-account-hijack fix — Proposed, pending owner approval
- **Why:** an attacker can pre-register an unverified password account with the victim's email; Google sign-in links it and the attacker's password keeps working (`backend.md` §3.8).
- **Change:** when step 2 (link by email) finds an account with `email_verified = false`, link it **and** set `password_hash = NULL` and revoke all its refresh tokens, in one transaction. Verified accounts link as today.
- **Web impact:** none except the attack edge case. A legitimate unverified user who then uses Google can set a password via the reset flow.
- **Tests:** unverified password account + Google sign-in → old password 401; verified → unchanged.

### BC-21 Atomic token consumption + rotation grace — Proposed, pending owner approval
- **Why:** refresh, reset and verification tokens are consumed with `SELECT` then `UPDATE`, so two concurrent uses can both succeed (`data-and-tooling.md` §3.3).
- **Change:**
  - Reset and verification tokens: single `UPDATE … SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`.
  - Refresh tokens: single `UPDATE` that also tolerates a **just-rotated** token for `REFRESH_ROTATION_GRACE_SECONDS` (default 10):

```sql
-- query sketch (application code, not a migration)
UPDATE refresh_tokens
   SET revoked_at     = COALESCE(revoked_at, now()),
       revoked_reason = COALESCE(revoked_reason, 'rotated')
 WHERE token_hash = $1
   AND expires_at > now()
   AND (revoked_at IS NULL
        OR (revoked_reason = 'rotated' AND revoked_at > now() - make_interval(secs => $2)))
RETURNING user_id;
```
- **Why the grace window (finding):** the web's single-flight refresh is **per tab** (`frontend.md` §5.1) while tokens live in shared `localStorage`. Two tabs refreshing the same token today both succeed. With a strict atomic consume, the losing tab gets 401, runs `clearTokens()` and wipes the winner's new pair, logging the user out everywhere. The grace window keeps today's behaviour for near-simultaneous refreshes and keeps rejecting stale replays (as today). Logout-revoked tokens (`revoked_reason = 'logout'`) never get grace.
- **Migration 0011** adds `revoked_reason`. Set it to `'logout'`, `'password_reset'`, `'account_deleted'`, `'banned'` (BC-19) at the revoke call sites.
- **Tests:** concurrent `Promise.all` of two refreshes within grace → both 200; replay after grace → 401; reset token used twice concurrently → one 204, one 400.

### BC-22 User blocking — Proposed, pending owner approval
- **Why:** Guideline 1.2 requires "the ability to block abusive users" (research §1b). Must ship before App Store submission.
- **Endpoints** (when `USER_BLOCKING_ENABLED=true`; otherwise 404):
  - `POST /users/:id/block` → 204 (idempotent; self → 400 `"You can't block yourself"`; unknown → 404)
  - `DELETE /users/:id/block` → 204 (idempotent)
  - `GET /users/me/blocks` → 200 `{ users: [{ id, name, avatarUrl, blockedAt }] }`, newest first, unpaginated (a personal block list stays small) (register **before** `/users/:id`)
  - These are exactly the shapes proposed in `flows.md` §25 #1 and approved as B14 (lead decision 12).
- **Enforcement** (either direction of the pair):
  - `POST /messages/:listingId/:otherId` → 403 `{ error: "You can't message this user.", code: "USER_BLOCKED" }`.
  - `GET /messages/conversations` and `GET /messages/unread` exclude blocked pairs; `GET /messages/:l/:o` returns `[]`.
  - `GET /listings` with a valid Bearer token excludes listings whose seller the caller blocked (the web already sends the token when it has one, `frontend.md` §5.5). Anonymous requests are unaffected.
  - WS `message:new` is not delivered between a blocked pair.
  - Not filtered: `GET /users/:id` and `GET /listings/:id` (direct links still open; the UI shows "You blocked this person" with Unblock, `flows.md` §15 and §17).
- **Migration 0007** creates `user_blocks`.
- **Tests:** block → send 403 both ways; conversations hidden; unblock restores; flag off → 404.

### BC-23 Report a chat message — Proposed, pending owner approval
- **Endpoints** (when `MESSAGE_REPORTS_ENABLED=true`):
  - `POST /messages/:messageId/reports { reason }` → 201 (empty body, like the other report endpoints); 409 `"You've already reported this message."`; 404 if the caller is neither sender nor receiver. Register **before** `POST /messages/:listingId/:otherId`.
  - Reasons (shared constant `MESSAGE_REPORT_REASONS`): `harassment | scam | inappropriate | other` (`flows.md` §25 #2).
  - Admin: `GET /admin/message-reports` (grouped, like `/admin/reports`), `GET /admin/message-reports/:reportId` (body snapshot, sender, listing, reporter), `PATCH /admin/message-reports/:reportId/seen`, `DELETE /admin/message-reports/:reportId` (soft dismiss).
  - WS `report:new { kind: "message", reportId }` to admins. The web `ReportsProvider` only reacts to `listing`/`user`, so it ignores it.
- **Migration 0008** creates `message_reports` with a **body snapshot**, so evidence survives chat deletes. **Owner decision:** retention of reported message text after account deletion (privacy policy must say so).
- **Tests:** participant can report; outsider 404; duplicate 409; admin list/detail/seen/dismiss.

### BC-24 Objectionable-content / prohibited-items filter — Proposed, pending owner approval
- **Why:** Guideline 1.2 requires a method for "filtering objectionable material from being posted"; 1.4.3 / 1.1.3 forbid facilitating sales of drugs, tobacco, firearms (research §1b, §1d).
- **Change (when `CONTENT_FILTER_ENABLED=true`; default off so web behaviour is unchanged):**
  - Normalise (lowercase, strip diacritics and separators) and match listing `title`/`description` and message `body` against a server-side term list and a prohibited-category slug list. The list is **repo-owned** (`apps/api/src/moderation/terms.ts`, not shipped to clients) and the owner extends it through config (`CONTENT_FILTER_EXTRA_TERMS`, comma list) without a deploy (lead decision 13). No image moderation: accepting that risk is an owner decision.
  - Reject with **400 `{ error: "<friendly reason>", code: "CONTENT_REJECTED", field: "title" | "description" | "body" | "categoryId" }`** on `POST /listings`, `PUT /listings/:id`, `POST /messages/:l/:o`.
  - No third-party AI (would need disclosure and consent under 5.1.2(i)).
- **Tests:** blocked term in each field → 400 with `field`; clean text → 201; flag off → 201.

### BC-25 Sign in with Apple — Proposed, pending owner approval
- **Why:** Guideline 4.8 requires an equivalent privacy-preserving login because Google sign-in exists (research §1a). With Block, it is a **launch blocker for the store** (lead decision 5). Needs a paid Apple Developer account, so the server flag stays off until then; the app's build-time flag is on in every App Review build and off in the web preview (BC-11).
- **Endpoint** (when `APPLE_SIGN_IN_ENABLED=true`): `POST /auth/apple { identityToken, authorizationCode, nonce, fullName? }` → 200 `{ user, accessToken, refreshToken }`. Shares `loginLimiter`.
  1. Verify the identity token against Apple's JWKS (`https://appleid.apple.com/auth/keys`): signature, `iss = https://appleid.apple.com`, `aud ∈ APPLE_BUNDLE_IDS`, `exp`, and `nonce = sha256(nonce)` (research §8). Library: `jose` (new dependency).
  2. Exchange `authorizationCode` at `https://appleid.apple.com/auth/token` with a `client_secret` JWT (ES256, `.p8` key) and store the Apple refresh token **encrypted** (AES-256-GCM, `APPLE_CREDENTIALS_ENC_KEY`) for revocation.
  3. Resolve the account: by `apple_id = sub`; else by email **only if** the existing account is verified (same rule as BC-20); else create (`email_verified = true`, `name` from `fullName`, which Apple sends only the first time). Accept `@privaterelay.appleid.com` emails.
- **Deletion:** `DELETE /users/me` calls `POST https://appleid.apple.com/auth/revoke` **before** deleting rows (cascade removes the stored token). Revoke failure is logged and does not block deletion.
- **Email to relay addresses:** register the Gmail sender (`GMAIL_USER`) as an email source in Apple's private relay settings (research §8). Whether a `gmail.com` source address passes Apple's SPF/DKIM checks is **unconfirmed**; verify before launch.
- **Optional:** `POST /auth/apple/notifications` for Apple server-to-server events (`consent-revoked`, `account-deleted`).
- **Migration 0009** adds `users.apple_id` and `apple_credentials`.
- **Tests:** mocked JWKS + token endpoint: new user; link verified email; refuse unverified link; nonce mismatch 401; wrong `aud` 401; deletion calls revoke.

### BC-26 Rate-limit keying — Proposed, pending owner approval
- **Why:** login and Google share one 10-per-15-minutes IP bucket; carrier-grade NAT puts many iPhones behind one IP (`backend.md` gap #18).
- **Change:** `loginLimiter` key = `ip + ":" + lowercased email`; a separate `googleLimiter` (same numbers) for `/auth/google` and `/auth/apple`; keep an IP-only ceiling of 50 per 15 minutes on both.
- **Tests:** with `NODE_ENV` ≠ test in a dedicated suite: two emails from one IP don't share a budget.

### BC-27 Unread count ignores deleted chats (bug fix, plan B18)
- **Bug:** `listUnread` (`backend/src/db/messages.ts:142`, `apps/api/src/db/messages.ts` after the move) selects `listing_id, sender_id FROM messages WHERE receiver_id = $1 AND read_at IS NULL` and ignores `chat_deletes` (`data-and-tooling.md` §3, `listUnread` row). A chat the user deleted keeps counting in the badge while `listConversations` hides it. The web navbar badge has the same bug.
- **Change:** exclude messages created at or before the caller's own delete marker for that pair:

```sql
-- query sketch (application code, not a migration)
SELECT m.listing_id, m.sender_id
  FROM messages m
  LEFT JOIN chat_deletes d
         ON d.listing_id = m.listing_id
        AND d.user_id    = m.receiver_id
        AND d.other_id   = m.sender_id
 WHERE m.receiver_id = $1
   AND m.read_at IS NULL
   AND (d.deleted_at IS NULL OR m.created_at > d.deleted_at);
```

- **Client consequence (lead decision 9):** deleting a chat does **not** send an implicit `PATCH …/read` (no "Seen" side effect). After `DELETE /messages/:l/:o` the client invalidates `['messages','unread']` and `['messages','conversations']`. Until BC-27 is deployed the badge can over-count deleted chats, exactly as on the web today.
- **Compatibility:** same response shape (`{ unread: [{ listing_id, sender_id }] }`), fewer rows. A message that arrives after the delete still counts (the chat reappears, `backend.md` §1.2).
- **Tests:** unread message, then delete chat → not counted; new message after the delete → counted; the other participant's count unaffected.

---

## 5. New and changed API environment variables

| Variable | BC | Default | Secret? | Notes |
|---|---|---|---|---|
| `CORS_ORIGINS` | 01, 03 | `FRONTEND_ORIGIN` | no | Comma list of exact origins |
| `CORS_ORIGIN_REGEX` | 01, 03 | unset | no | One anchored regex for preview URLs |
| `EMAIL_LINK_BASE_URL` | 02 | `FRONTEND_ORIGIN` | no | |
| `WS_HEARTBEAT_MS` | 04 | `30000` | no | `0` disables |
| `GOOGLE_CLIENT_IDS` | 07 | `GOOGLE_CLIENT_ID` | no | Web + iOS client IDs |
| `TURNSTILE_ALLOWED_HOSTNAMES` | 08 | unset (no check) | no | Production `marketplacec2c.netlify.app`; demo `marketplace-mobile.vercel.app` when it uses a real widget |
| `MIN_SUPPORTED_APP_VERSION` | 11 | `0.0.0` | no | semver |
| `LATEST_APP_VERSION` | 11 | = min | no | semver |
| `TURNSTILE_SITE_KEY` | 11 | unset (`siteKey: null`) | no (public key) | Returned by `/config`; must belong to the same widget as `TURNSTILE_SECRET_KEY` |
| `LOG_LEVEL` | 15 | `info` | no | |
| `IDEMPOTENCY_TTL_SECONDS` | 17 (deferred) | `86400` | no | Only when BC-17 is built |
| `DEMO_MODE` | 18 | `false` | no | Never set in production |
| `DEMO_DATABASE_HOSTS` | 18 | unset (scripts refuse) | no | Comma list of demo DB hosts the seed/reset may touch |
| `DEMO_USER_PASSWORD` | 18 | unset | **yes** (demo only) | |
| `BAN_ENFORCEMENT_ENABLED` | 19 | `false` | no | |
| `REFRESH_ROTATION_GRACE_SECONDS` | 21 | `10` | no | Needs migration 0011 |
| `USER_BLOCKING_ENABLED` | 22 | `false` | no | Needs migration 0007 |
| `MESSAGE_REPORTS_ENABLED` | 23 | `false` | no | Needs migration 0008 |
| `CONTENT_FILTER_ENABLED` | 24 | `false` | no | |
| `CONTENT_FILTER_EXTRA_TERMS` | 24 | unset | no | Owner-maintained extra terms, comma list |
| `APPLE_SIGN_IN_ENABLED` | 25 | `false` | no | Needs migration 0009 |
| `APPLE_BUNDLE_IDS` | 25 | unset | no | `com.marketplacec2c.app` (+ variants) |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID` | 25 | unset | no | |
| `APPLE_PRIVATE_KEY` | 25 | unset | **yes** | `.p8` contents |
| `APPLE_CREDENTIALS_ENC_KEY` | 25 | unset | **yes** | 32-byte base64 |

`FRONTEND_ORIGIN` stays required in practice and keeps its meaning as the fallback for all three jobs. The full matrix across api/web/mobile is in [environments.md](environments.md) §3.

---

## 6. Draft migrations

> **DRAFT, NOT APPLIED, requires owner review.** Additive only: no `DROP`, no `DELETE`, no `UPDATE`, no type changes. Each file runs in one transaction in the existing runner (`apps/api/src/migrate.ts`), so plain `CREATE INDEX` is used (no `CONCURRENTLY`); the tables are small. Apply to the test DB with `migrate:test` and to each environment by hand, as today (`data-and-tooling.md` §2).

Numbering follows `MIGRATION_PLAN.md` §7 (blocking 0007, message reports 0008, Apple 0009); the two index/column migrations come after them.

| File | BC | Needed by |
|---|---|---|
| `0007_user_blocks.sql` | BC-22 | Block (store launch blocker) |
| `0008_message_reports.sql` | BC-23 | Report message (1.2) |
| `0009_sign_in_with_apple.sql` | BC-25 | Sign in with Apple (4.8) |
| `0010_pagination_indexes.sql` | BC-09 | Performance only; optional |
| `0011_refresh_token_revoked_reason.sql` | BC-21, BC-19 | Rotation grace window; ban revoke reason |

### `0007_user_blocks.sql` (BC-22)

```sql
-- DRAFT, NOT APPLIED, requires owner review
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS user_blocks_blocked_id_idx ON user_blocks (blocked_id);
```

### `0008_message_reports.sql` (BC-23)

```sql
-- DRAFT, NOT APPLIED, requires owner review
-- message_id / sender_id become NULL if the message or sender is deleted;
-- body_snapshot keeps the evidence (retention: owner decision, privacy policy).
CREATE TABLE IF NOT EXISTS message_reports (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id    uuid REFERENCES messages(id) ON DELETE SET NULL,
  listing_id    uuid REFERENCES listings(id) ON DELETE SET NULL,
  sender_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  reporter_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason        text NOT NULL CHECK (reason IN ('harassment', 'scam', 'inappropriate', 'other')),
  body_snapshot text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  seen          boolean NOT NULL DEFAULT false,
  dismissed     boolean NOT NULL DEFAULT false,
  UNIQUE (message_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS message_reports_reporter_id_idx ON message_reports (reporter_id);
CREATE INDEX IF NOT EXISTS message_reports_open_idx ON message_reports (created_at) WHERE dismissed = false;
```

### `0009_sign_in_with_apple.sql` (BC-25)

```sql
-- DRAFT, NOT APPLIED, requires owner review
ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_id text UNIQUE;

CREATE TABLE IF NOT EXISTS apple_credentials (
  user_id                  uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_ciphertext text NOT NULL,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);
```

### `0010_pagination_indexes.sql` (BC-09)

```sql
-- DRAFT, NOT APPLIED, requires owner review
-- Keyset pagination for GET /listings (active feed) and chat threads. Performance only.
CREATE INDEX IF NOT EXISTS listings_active_created_id_idx
  ON listings (created_at, id) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS listings_active_price_id_idx
  ON listings (price, id) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS messages_listing_created_id_idx
  ON messages (listing_id, created_at, id);
```

### `0011_refresh_token_revoked_reason.sql` (BC-21, BC-19)

```sql
-- DRAFT, NOT APPLIED, requires owner review
-- Distinguishes rotation from logout so only rotated tokens get the grace window.
-- Nullable column: existing rows and today's code are unaffected.
ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS revoked_reason text
  CHECK (revoked_reason IN ('rotated', 'logout', 'password_reset', 'account_deleted', 'banned'));
```

**Roadmap only (no SQL here):** `device_tokens` for push (R-01), idempotency table (R-10), refresh-token `family_id` (R-08).

---

## 7. Test plan summary

| Layer | Where | Covers |
|---|---|---|
| Unit + integration (vitest 5 + supertest, real Postgres) | `apps/api/tests/*.test.ts` (existing pattern, `fileParallelism: false`) | Every BC's cases above. Rate-limit cases in a separate suite that doesn't set `NODE_ENV=test`. |
| WebSocket | new `apps/api/tests/ws.test.ts`: `http.createServer(app)` + `attachWs` on port 0, `ws` client | BC-03/04/05/06, block filtering (BC-22) |
| Unread (BC-27) | `apps/api/tests/messages.test.ts` | Deleted chat not counted; new message after delete counted; web badge regression |
| Contract | `apps/api/tests/contract/*.contract.test.ts` | Real responses parse with `@marketplace/shared` schemas in **strict** mode ([api-contract.md](api-contract.md) §4) |
| Web regression | `apps/web` tests + build, unchanged | Must stay green on every BC PR |
| Migrations | CI runs `migrate:test` on the `postgres:16` service | 0007–0011 apply cleanly on top of 0001–0006 and re-run as no-ops |

Each BC ships as its own PR with: the change, its tests, a contract-test update if a shape changed, a `.env.example` entry for new vars, and a line in the API README.
