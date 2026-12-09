# API contract (Express API as consumed by the iOS app and web preview)

> The wire contract between `apps/api` and the mobile app: conventions, every one of the 46 REST routes plus `/ws` mapped to the screens that use it, the planned additions (BC IDs from [backend-changes.md](backend-changes.md)), and the rules that keep shared zod schemas honest (clients **strip**, contract tests are **strict**).
> Ground truth is `docs/discovery/backend.md` (cited as `backend.md §n`). Screen IDs come from `docs/product/screen-inventory.md`; routes from `docs/product/navigation-map.md`. Nothing here changes the web app's behaviour.

## 1. Conventions

| Topic | Contract today | Mobile rule |
|---|---|---|
| Base URL | No prefix, no version. REST and WS share one host and port (`backend.md` §0) | `EXPO_PUBLIC_API_URL` (demo `https://marketplace-api-demo.onrender.com`), `EXPO_PUBLIC_WS_URL` (`wss://…/ws`). HTTPS/WSS only ([security.md](security.md)) |
| Bodies | JSON only (`express.json()`, 100 kB, top level object/array). Without `Content-Type: application/json` the body is `undefined` and the call fails with 400 | api-client always sets the header when it sends a body. Only `POST /uploads` is multipart (field `file`) |
| Auth | `Authorization: Bearer <access JWT>`, HS256, **15 min**, payload `{ sub, role }` (`backend.md` §3.1). Prefix is case-sensitive | Token from the token store ([auth.md](auth.md)). Refresh proactively when < 120 s remain |
| Refresh token | Opaque 96 hex chars, 30 days sliding, rotated on every refresh, sent in the **JSON body** of `/auth/refresh` and `/auth/logout`. **No cookies** (`backend.md` §3.2) | Single-flight refresh, retry the original request once ([auth.md](auth.md)) |
| Error body | `{ error: string }`; human-readable English sentence (`backend.md` §9) | Shown to the user when readable; mapped by [error-handling.md](error-handling.md) §2 |
| Error codes | Optional `code` (and `field` for content rejection). See the catalogue below | Branch on `code`, never on the `error` text |
| Timestamps | ISO-8601 UTC strings, e.g. `"2026-12-09T10:00:00.000Z"` (`backend.md` §0) | Parsed as strings by the schema; converted to `Date` at the edge (§4) |
| Numbers | Listing `price` is a JS number or `null` (pg `numeric` parsed to float, `db/pool.ts:4`). Counts are ints | Never treat price as a string |
| IDs | Users, listings, messages, reports, images: **UUID strings**. Categories: **integers** | Validate UUIDs client-side before any call built from a deep link or route param. A non-UUID returns **500** today (fixed to 404 by BC-10) |
| Page size | `GET /listings` defaults to `limit=1000`; `GET /admin/users` to 10 (`backend.md` §2) | **Always send `limit=20` explicitly** (lead decision 19). Never rely on a server default |
| Rate limits | `RateLimit-*` headers on limited routes, `Retry-After` when blocked (`backend.md` §8). Only auth and Turnstile routes are limited | Honour `Retry-After` ([data-flow-and-caching.md](data-flow-and-caching.md) §8). Browsers can read these headers only after BC-01 exposes them |
| CORS | One static origin (`FRONTEND_ORIGIN`); native `fetch` is unaffected (`backend.md` §4) | The web preview needs BC-01 |

### 1.1 Error code catalogue

| `code` | Status | Where | Since | Client treatment |
|---|---|---|---|---|
| `EMAIL_NOT_VERIFIED` | 403 | `POST /auth/login` after a correct password (`backend.md` §1.2) | **Today** | "Verify your email" banner with Resend (AUT-01) |
| `ACCOUNT_BANNED` | 403 | Every write behind `requireAuth` | BC-19 (**Proposed**) | Suspended screen SYS-02 |
| `USER_BLOCKED` | 403 | `POST /messages/:l/:o` between a blocked pair | BC-22 (**Proposed**) | Inline in INB-02, composer disabled |
| `CONTENT_REJECTED` | 400 (+ `field`) | `POST /listings`, `PUT /listings/:id`, `POST /messages/:l/:o` | BC-24 (**Proposed**, flag off) | Inline error on `field` |
| (none) | 401 | `requireAuth`: `"Authentication required"` / `"Invalid or expired token"` | Today | Refresh once, then the re-auth sheet |
| (none) | 403 | `requireAdmin`: `"Admin access required"` | Today | Leave the admin area, refetch `/auth/me` (`flows.md` §23) |

### 1.2 Status codes in use

| Status | Meaning in this API |
|---|---|
| 200 / 201 / 204 | OK with body / created (`{id}`, `{message}`, `{url}`, `{user}` or **empty** for reports) / no body |
| 400 | Validation; also Turnstile missing or failed |
| 401 | Missing/invalid access token, bad credentials, bad refresh token, bad Google/Apple credential |
| 403 | Not verified, admin-only, not owner, Google email unverified; later `ACCOUNT_BANNED`, `USER_BLOCKED` |
| 404 | Not found. Today many "not found" cases are **500** instead (non-UUID params, FK violations); BC-10 fixes this |
| 409 | Email already registered; already reported |
| 413 | Body or file too large (**BC-10**; 500 today) |
| 429 | Rate limited (auth, email actions, Turnstile) |
| 500 | `{ "error": "Internal server error" }` from the global handler |
| 502 | Turnstile siteverify unreachable |
| 503 | `GET /health?deep=1` with the DB down (**BC-16**) |
| 507 | Global upload storage cap reached |

### 1.3 Field casing (part of the contract)

Casing is **mixed** and stays that way (ground rule 1 in [backend-changes.md](backend-changes.md)). Shared schemas mirror the wire exactly; `@marketplace/api-client` maps to camelCase domain types in one place (`packages/api-client/src/mappers/*`), so screens never see snake_case.

| camelCase on the wire | snake_case on the wire |
|---|---|
| `AuthUser`, `PublicUserProfile`, token pair, `{ listingIds }` | `ListingSummary.created_at` and `ListingDetail.created_at` |
| `ListingDetail.categoryId`, `category`, `seller.avatarUrl` | Every `Message` field: `sender_id`, `receiver_id`, `created_at`, `read_at` |
| `Conversation` (`listingId`, `otherId`, `lastBody`, `lastAt`, `lastFromMe`, `unread`) | Unread rows `{ listing_id, sender_id }` |
| Admin grouped reports (`listingId`, `unseenCount`, `lastReportedAt`, …) | Admin report-detail rows (`created_at`, `reporter_id`, `reporter_email`, `reporter_name`) |
| Admin users `{ id, email, role, reported }` | |
| All new endpoints (`/config`, blocks, message reports, `/auth/apple`) | |

```mermaid
flowchart LR
    UI["Screen hook<br>useListing, useThread"] --> Q["TanStack Query<br>key factory"]
    Q --> AC["@marketplace/api-client<br>request fn"]
    AC --> TOK["Token provider<br>fresh access token"]
    AC --> F["fetch with timeout"]
    F --> S{"response.ok?"}
    S -->|"no"| ERR["ApiError<br>status, code, field, retryAfterMs"]
    S -->|"yes"| P["zod parse<br>shared schema, strip mode"]
    P -->|"fails"| CE["ApiError kind contract<br>schema name + issue paths"]
    P -->|"ok"| M["Mapper<br>wire to camelCase domain type"]
    M --> Q
    ERR --> Q
    CE --> Q
```

## 2. Endpoint table

Numbers follow `backend.md` §1.1. "Screens" uses screen-inventory IDs; "Tab badge" is the Inbox tab badge. Planned changes reference [backend-changes.md](backend-changes.md); **Approval** = Proposed, pending owner approval; **Deferred** = roadmap.

### 2.1 Existing routes (46 + WebSocket)

| # | Method + path | Auth | Request | Success | Notable errors | iOS screens | Planned change |
|---|---|---|---|---|---|---|---|
| 1 | `GET /health` | – | – | 200 `{status:"ok"}` | – | SYS-01 warm-up | BC-16 adds `?deep=1` |
| 2 | `POST /auth/register` | – (Turnstile) | `{email, password ≥ 8, name?, turnstileToken?}` | 201 `{user}`, **no tokens** | 400 validation or Turnstile, 409 email taken, 429, 502 | AUT-02 | BC-08 hostname check |
| 3 | `POST /auth/login` | – (Turnstile) | `{email, password, turnstileToken?}` | 200 `{user, accessToken, refreshToken}` | 401, 403 `EMAIL_NOT_VERIFIED`, 429 (shared with #4), 400/502 Turnstile | AUT-01, re-auth sheet | BC-08, BC-26 (**Approval**); stays open to banned users (BC-19) |
| 4 | `POST /auth/google` | – | `{credential}` (Google ID token) | 200 `{user, accessToken, refreshToken}` | 400, 401 bad credential, 403 Google email unverified, 429 | AUT-01, AUT-02 | BC-07 iOS audience; BC-20, BC-26 (**Approval**) |
| 5 | `POST /auth/refresh` | – | `{refreshToken}` | 200 `{accessToken, refreshToken}`, **no user** | 400, 401 | Every screen via api-client; SYS-01 | BC-21 atomic + grace (**Approval**) |
| 6 | `POST /auth/logout` | – | `{refreshToken?}` | 204 always | – | PRO-01, SYS-02 | BC-21 records `revoked_reason` |
| 7 | `GET /auth/me` | Bearer | – | 200 `{user: AuthUser}` | 401, 404 deleted | SYS-01, SYS-02, PRO-01, PRO-03 | – |
| 8 | `POST /auth/password-reset/request` | – | `{email}` | 204 always | 400, 429 (shared with #11) | AUT-04, PRO-03 (Change password) | BC-02 link host |
| 9 | `POST /auth/password-reset/confirm` | – | `{token, password ≥ 8}` | 204; revokes all refresh tokens | 400 | AUT-05 (only once email links open the app, R-02; until then the web handles them) | – |
| 10 | `POST /auth/verify-email/confirm` | – | `{token}` | 200 `{user, accessToken, refreshToken}` (auto-login) | 400, 404 | AUT-06 (same caveat as #9) | BC-02; R-06 `{login:false}` |
| 11 | `POST /auth/verify-email/resend` | – | `{email}` | 204 always | 400, 429 | AUT-03, AUT-01 | – |
| 12 | `GET /listings/cities` | – | – | 200 `{cities: string[]}` | – | BRW-02, SEL-02, SEL-03, PRO-02 | – |
| 13 | `GET /listings` | – (Bearer optional) | `q, category, city, min, max, sort, userId, ids, limit, offset` | 200 `{listings: ListingSummary[], total}`; `total` only when `offset=0` | Non-numeric `category`/`min`/`max`/`limit`/`offset` are ignored; negative or fractional `limit`/`offset`, a fractional `category`, or a non-UUID `userId`/`ids` → 500 (400 after BC-10) | BRW-01, BRW-06, SEL-01, FAV-01 (`ids=`) | BC-09 tiebreaker + cursor; BC-22 hides blocked sellers when a Bearer token is sent; BC-13 `status` (**Deferred**) |
| 14 | `GET /listings/:id` | – | – | 200 `{listing: ListingDetail}` (any status, no `status` field) | 404; non-UUID 500 | BRW-03, SEL-03, INB-02 (listing card) | BC-10 |
| 15 | `POST /listings` | Bearer | `{title, description, price, city, categoryId, images?: [{url, position}]}` | 201 `{id}` + WS `listing:new` | 400 `"Invalid listing data"` (all failures), FK 500 | SEL-02 | BC-24, BC-19 (**Approval**); BC-17 (**Deferred**, client duplicate check meanwhile) |
| 16 | `PUT /listings/:id` | Bearer, owner or admin | **Full replacement** of the POST body; `images` array replaces all, omit to keep; optional `status` (never sent by the app) | 204 | 403, 404, 400 | SEL-03 | BC-24, BC-19 |
| 17 | `DELETE /listings/:id` | Bearer, owner or admin | – | 204 (cascade; R2 objects kept) | 403, 404 | BRW-03, SEL-01 | R-04 server-side R2 cleanup |
| 18 | `POST /listings/:id/reports` | Bearer | `{reason}`: `illegal`, `scam`, `inappropriate`, `other` (DB CHECK) | 201 **empty** + WS `report:new` | 400, 409 already reported, 500 on other reasons or missing listing | RPT-01 | BC-10 (CHECK → 400, FK → 404), BC-19 |
| 19 | `GET /categories` | – | – | 200 `{categories: [{id:int, name, slug}]}` by name | – | BRW-01, BRW-02, SEL-02, SEL-03, SEL-04 | BC-18 seed |
| 20 | `PATCH /users/me` | Bearer | `{name?, city?: string or null, avatarUrl?}`; `avatarUrl` can't be cleared | 200 `{user: PublicUserProfile}` (**no email**) | 400, 404 | PRO-02 | – |
| 21 | `DELETE /users/me` | Bearer | – | 204 | 500 with more than 1000 files | PRO-06 | BC-14; BC-25 Apple revoke |
| 22 | `PATCH /users/:id/role` | Bearer, admin | `{role: "banned" or "user"}` | 200 `{user: PublicUserProfile}` | 400 self, 403 target admin, 404 | BRW-05 (admin Ban / Unban) | BC-19 revokes tokens on ban (**Approval**) |
| 23 | `GET /users/:id` | – | – | 200 `{user: PublicUserProfile}` (exposes `role`) | 404; non-UUID 500 | BRW-05, BRW-06, INB-02 | BC-10 |
| 24 | `POST /users/:id/reports` | Bearer | `{reason}` free text; app sends `harassment`, `scam`, `fake_profile`, `other` (web values) | 201 **empty** + WS `report:new` | 400, 409 | RPT-02 | BC-10, BC-19 |
| 25 | `POST /uploads` | Bearer | multipart, one file in field `file` (app sends `image/jpeg`, `*.jpg`) | 201 `{url}` | 400 no file, **507** storage full, 500 over 15 MB | SEL-02, SEL-03, PRO-02 | BC-12 image filter, BC-10 → 413 |
| 26 | `DELETE /uploads` | Bearer | `{urls: string[]}` (only the caller's keys are deleted) | 204 | 400 | SEL-02 discard and orphan cleanup, SEL-03, PRO-02, BRW-03 after delete | – |
| 27 | `GET /favorites` | Bearer | – | 200 `{listingIds: string[]}` newest first, any status | 401 | FAV-01, BRW-01 and BRW-03 (heart state) | – |
| 28 | `POST /favorites/:listingId` | Bearer | – | 204 (idempotent) | 500 missing listing | BRW-01, BRW-03, FAV-01 (Undo) | BC-10 → 404 |
| 29 | `DELETE /favorites/:listingId` | Bearer | – | 204 (idempotent) | – | BRW-01, BRW-03, FAV-01 | – |
| 30 | `GET /messages/conversations` | Bearer | – | 200 `{conversations: Conversation[]}` by `lastAt` desc, unpaginated | 401 | INB-01 | BC-22 filtering |
| 31 | `GET /messages/unread` | Bearer | – | 200 `{unread: [{listing_id, sender_id}]}` one row per unread message | 401 | Tab badge, INB-01 | **BC-27** excludes deleted chats; BC-22 filtering |
| 32 | `GET /messages/:listingId/:otherId` | Bearer | – | 200 `{messages: Message[]}` ascending, unpaginated, after the caller's delete point | non-UUID 500 | INB-02 | BC-09 `limit` + `before`; BC-22 returns `[]` for blocked pairs |
| 33 | `POST /messages/:listingId/:otherId` | Bearer | `{body}` (app caps at 2,000 chars; server has no cap) | 201 `{message}` + WS `message:new` to the receiver | 400 blank or self, 500 missing listing/user | INB-02 (also opened by "Message seller" on BRW-03) | BC-05 echo; BC-22 `USER_BLOCKED`, BC-24, BC-19; BC-17 (**Deferred**) |
| 34 | `PATCH /messages/:listingId/:otherId/read` | Bearer | – | 204 + WS `message:read` (always) | – | INB-02 | – |
| 35 | `DELETE /messages/:listingId/:otherId` | Bearer | – | 204 (per-user soft delete; thread returns on a new message) | – | INB-01, INB-02 | BC-27 makes `unread` agree; no implicit read receipt (lead decision 9) |
| 36 | `GET /admin/users` | Bearer, admin | `filter=all or banned, limit, offset` | 200 `{users: [{id, email, role, reported}]}`, no total | 401, 403 | ADM-01 Users | App sends `limit=20` |
| 37 | `GET /admin/users/search` | Bearer, admin | `q` (≥ 2 chars), `filter` | 200 `{users}` fixed 20, by email | 401, 403 | ADM-01 Users | – |
| 38 | `GET /admin/reports` | Bearer, admin | – | 200 `{reports: [{listingId, listingTitle, count, unseenCount, reasons, lastReportedAt}]}` | 401, 403 | ADM-01 Listings, PRO-01 badge | – |
| 39 | `GET /admin/reports/:listingId` | Bearer, admin | – | **Always 200** `{listing: {id, title} or null, reports: [snake_case rows]}` | non-UUID 500 | ADM-02 | BC-10 |
| 40 | `PATCH /admin/reports/:listingId/seen` | Bearer, admin | – | 204 | – | ADM-02 | – |
| 41 | `DELETE /admin/reports/:listingId` | Bearer, admin | – | 204 (soft dismiss; listing kept) | – | ADM-01, ADM-02 | – |
| 42 | `GET /admin/user-reports` | Bearer, admin | – | 200 `{reports: [{reportedId, reportedEmail, reportedName, count, unseenCount, reasons, lastReportedAt}]}` | 401, 403 | ADM-01 Users, PRO-01 badge | – |
| 43 | `GET /admin/user-reports/:reportedId` | Bearer, admin | – | **Always 200** `{user: {id, name} or null, reports: [...]}` | non-UUID 500 | ADM-03 | BC-10 |
| 44 | `PATCH /admin/user-reports/:reportedId/seen` | Bearer, admin | – | 204 | – | ADM-03 | – |
| 45 | `DELETE /admin/user-reports/:reportedId` | Bearer, admin | – | 204 | – | ADM-01, ADM-03 | – |
| 46 | `POST /turnstile/verify` | – | `{token}` | 200 `{success:true}` | 400, 429, 502 | **— (not used on iOS or in the web preview).** The web's on-load robot gate issues nothing and is dropped ([ADR 0015](../adr/0015-turnstile-on-native.md)) | – |
| WS | `GET /ws?token=<access>` (Upgrade) | token optional | see §3 | 101 | origin mismatch → socket destroyed (1006) | Tab badge, INB-01, INB-02, BRW-01, ADM-01 | BC-03, BC-04, BC-05, BC-06 |

**Rules the app follows because of these shapes:**
- `GET /listings?userId=` needs the **real UUID** of the signed-in user. The product docs write it as `userId={me.id}` (the session user's id); there is no `me` alias, and the literal string `me` hits a UUID column and returns 500.
- `GET /listings?ids=` returns rows in `sort` order (default newest), not in favourites order, and ignores the status filter. FAV-01 re-sorts each chunk by the `listingIds` order.
- `PUT /listings/:id` is a full replacement: SEL-03 always sends every field; it omits `images` when photos didn't change.
- `POST /listings/:id/reports` only accepts the four DB reasons. The app's reason list is the shared constant `LISTING_REPORT_REASONS` so a typo can't produce a 500.
- ADM-01's "Reported" scope has no server filter (`filter` is only `all` or `banned`); it is a client filter on `reported` and may show short pages. Flagged for the backend roadmap.

### 2.2 New endpoints (planned)

Route-order traps: `GET /users/me/blocks` must be registered **before** `GET /users/:id`, and `POST /messages/:messageId/reports` **before** `POST /messages/:listingId/:otherId` (Express matches in order; `backend.md` gap #21).

| Method + path | Auth | Request | Success | Errors | BC / status | iOS screens |
|---|---|---|---|---|---|---|
| `GET /config` | – | – | 200 `{minSupportedAppVersion, latestAppVersion?, turnstile: {required, siteKey}, features: {appleSignIn, contentFilter, googleSignIn, userBlocking, messageReports, banEnforcement, cursorPagination, wsStrictAuth}, limits?: {maxListingImages, maxUploadBytes}}`, `Cache-Control: public, max-age=300` | 404 on older servers → client fallback (BC-11) | BC-11, Compatible | SYS-01 / SYS-05 Update required (update gate), AUT-01/AUT-02 (Turnstile, Apple button), feature gating everywhere |
| `GET /health?deep=1` | – | – | 200 `{status:"ok", db:"ok"}` | 503 `{status:"degraded", db:"error"}` | BC-16, Compatible | SYS-01 warm-up, foreground after > 10 min |
| `POST /users/:id/block` | Bearer | – | 204 (idempotent) | 400 self, 404 unknown, 404 when the flag is off | BC-22, **Approval** | BRW-03, BRW-05, INB-01, INB-02 |
| `DELETE /users/:id/block` | Bearer | – | 204 (idempotent) | 404 when the flag is off | BC-22, **Approval** | PRO-04, BRW-05, INB-02 |
| `GET /users/me/blocks` | Bearer | – | 200 `{users: [{id, name, avatarUrl, blockedAt}]}` (exactly `flows.md` §25 #1) | 401 | BC-22, **Approval** | PRO-04 |
| `POST /messages/:messageId/reports` | Bearer, participant | `{reason}`: `harassment`, `scam`, `inappropriate`, `other` | 201 **empty** + WS `report:new {kind:"message", reportId}` | 404 not a participant, 409 already reported | BC-23, **Approval** | RPT-03 (from INB-02, received bubbles only) |
| `GET /admin/message-reports` | Bearer, admin | – | 200 `{reports: [...]}` grouped like `/admin/reports` | 401, 403 | BC-23, **Approval** | ADM-01 Messages |
| `GET /admin/message-reports/:reportId` | Bearer, admin | – | 200 body snapshot, sender, listing, reporters | 404 | BC-23, **Approval** | ADM-04 |
| `PATCH /admin/message-reports/:reportId/seen` | Bearer, admin | – | 204 | 404 | BC-23, **Approval** | ADM-04 |
| `DELETE /admin/message-reports/:reportId` | Bearer, admin | – | 204 (soft dismiss) | 404 | BC-23, **Approval** | ADM-01, ADM-04 |
| `POST /auth/apple` | – | `{identityToken, authorizationCode, nonce, fullName?}` | 200 `{user, accessToken, refreshToken}` | 401 bad token or nonce, 429 | BC-25, **Approval** (flag off until a paid Apple account) | AUT-01, AUT-02 |

Not planned for v1: `POST /devices`, `DELETE /devices/:token` (push, R-01; the Notifications screen PRO-05 stays hidden), `status` on listings (BC-13, **Deferred**), `Idempotency-Key` (BC-17, **Deferred**).

## 3. WebSocket contract

| Item | Contract |
|---|---|
| URL | `${EXPO_PUBLIC_WS_URL}/ws?token=<access JWT>`; path must start with `/ws` (`backend.md` §5) |
| Auth today | Token checked **once** at connect; a missing, invalid or expired token connects **anonymously** with no error (gap #3) |
| Strict mode (BC-06) | The app always adds `strict=1` (ignored by older servers). Then an invalid or expired token → `close(4401, "token_invalid")`, a banned user → `close(4403, "forbidden")` |
| Subprotocol token (BC-06) | `Sec-WebSocket-Protocol: bearer, <jwt>`, used **only** when `/config.features.wsStrictAuth` is true, because a client that asks for a subprotocol the server doesn't echo fails the handshake |
| Origin (BC-03) | Today a present `Origin` ≠ `FRONTEND_ORIGIN` destroys the socket (client sees 1006). React Native iOS likely sends `Origin: https://<api-host>`, so native realtime needs BC-03 (verify on device) |
| Frames | Server → client only, text JSON `{ "event": string, "payload": object }`. Client → server frames are ignored |
| Heartbeat (BC-04) | Server pings every `WS_HEARTBEAT_MS` (30 s) and terminates sockets that miss a pong. RN and browsers answer pings automatically |

| Event | Payload | Sent to | Zod schema (`packages/shared/src/schemas/ws.ts`) | Screens that react |
|---|---|---|---|---|
| `listing:new` | `{ listingId }` | **All** sockets, anonymous included | `listingNewEventSchema` | BRW-01 "New listings" pill (signed-in users only; guests don't connect) |
| `message:new` | `{ listingId, message: Message }` (snake_case message) | Receiver's sockets; also the **sender's** sockets after BC-05 | `messageNewEventSchema` (reuses `messageSchema`) | INB-02 append, INB-01 bump, tab badge |
| `message:read` | `{ listingId, readerId }` | The other party's sockets (always, even if nothing changed) | `messageReadEventSchema` | INB-02 "Seen" |
| `report:new` | `{ kind: "listing", listingId }` or `{ kind: "user", reportedId }`; `{ kind: "message", reportId }` after BC-23 | Admin sockets (role at connect time) | `reportNewEventSchema` (discriminated on `kind`, unknown kinds ignored) | ADM-01 to ADM-04, PRO-01 badge |

| Close code | Today | After BC-06 (strict) | Client action ([realtime.md](realtime.md) §4) |
|---|---|---|---|
| 1006 | Origin or path rejected (pre-handshake destroy), network loss | same | Backoff; polling fallback after repeated failures |
| 1000 / 1001 | Normal close, server shutdown | same | Reconnect if still signed in and foreground |
| 4401 | – | Invalid or expired token | Refresh, reconnect once; then session-expired flow |
| 4403 | – | Banned user (when BC-19 is on) | Suspended screen SYS-02, no reconnect |

No events exist for listing edit/delete, bans, favourites, chat delete or profile changes (`backend.md` §5); the app covers those with refetch-on-focus and gap recovery ([realtime.md](realtime.md) §7).

## 4. Schema rules: strip on clients, strict in contract tests

| Rule | Detail |
|---|---|
| Location | `@marketplace/shared`, `packages/shared/src/schemas/*.ts`. One file per resource. Types are `z.infer` of the schemas; no hand-written duplicates |
| Mirror the wire | Schemas describe the JSON exactly as sent, casing included (§1.3). Mapping to domain types happens in api-client mappers, never in schemas |
| Clients **strip** | Clients parse with default `z.object` (zod 4 strips unknown keys). A server that adds a field never breaks a shipped binary (ground rule 1, [backend-changes.md](backend-changes.md) §0) |
| Contract tests are **strict** | `apps/api/tests/contract/*.contract.test.ts` call the real routes (supertest + Postgres, same harness as today's tests) and parse the responses with **strict** variants (`z.strictObject`, or a `strict()` helper that rebuilds the same shape). A server field the schema doesn't know fails CI, so the schemas provably match the API |
| Not-yet-deployed fields | `.optional()` in client schemas until every supported server has them (e.g. `nextCursor` from BC-09, `code`/`field` on errors, `latestAppVersion`, `limits`). Contract tests assert presence once the BC is merged |
| Extensible enums | Values the server may extend (report reasons, `role`, `report:new` `kind`, WS event names) are tolerant on the client: unknown values fall back via `.catch()` (e.g. role → treat as `user` for UI, unknown event → ignore). Contract tests use the exact enum |
| Nullability | Mirrors the DB exactly: `name`, `city`, `avatarUrl`, `description`, `price`, `categoryId`, `category`, `seller`, `read_at`, conversation `listing`/`other` are nullable; `.nullable()`, never `.optional()`, for these |
| Dates | ISO strings validated with zod 4's `z.iso.datetime()` (UTC `Z`, which is what the API sends; add `{ offset: true }` only if a route ever returns offsets; verify the option at scaffold). Converted to `Date` in mappers |
| Numbers | `price: z.number().nullable()` (pg `numeric` is already parsed to a float). Category `id: z.number().int()`. UUIDs: `z.uuid()` |
| Empty bodies | 201/204 with no body are typed `void`; the client never calls `.json()` on them |
| Failure | A 2xx that fails its schema (or isn't JSON) becomes `ApiError` with `kind: "contract"`, logged with the **schema name and issue paths only, never values** ([error-handling.md](error-handling.md) §1, §5) |
| New endpoints | May validate **requests** with the same shared schemas on the server. Existing handlers keep their hand-written validation ([ADR 0018](../adr/0018-api-evolution-and-versioning.md)) |

| Schema (`…Schema` in code) | Endpoints |
|---|---|
| `authUser`, `authResponse` (`{user, accessToken, refreshToken}`), `tokenPair` | #2–#5, #7, #10, `POST /auth/apple` |
| `publicUserProfile` | #20, #22, #23 |
| `listingSummary`, `listingsPage` (`{listings, total, nextCursor?}`) | #13 |
| `listingDetail` | #14 |
| `createListingBody` / `updateListingBody`, `createdId` (`{id}`) | #15, #16 |
| `category` | #19 |
| `citiesResponse` | #12 |
| `favoriteIds` (`{listingIds}`) | #27 |
| `conversation` | #30 |
| `unreadRow` | #31 |
| `message` | #32, #33, WS `message:new` |
| `uploadResponse` (`{url}`) | #25 |
| `adminUser` | #36, #37 |
| `listingReportGroup`, `listingReportDetail`, `userReportGroup`, `userReportDetail`, `reportRow` | #38, #39, #42, #43 |
| `configResponse` | `GET /config` |
| `blockedUser` | `GET /users/me/blocks` |
| `messageReportGroup`, `messageReportDetail` | BC-23 admin routes |
| `apiErrorBody` (`{error, code?, field?}`) | Every non-2xx |
| `wsFrame`, `wsEvent` union (`listingNewEvent`, `messageNewEvent`, `messageReadEvent`, `reportNewEvent`) | `/ws` |

```mermaid
flowchart LR
    SH["packages/shared<br>schemas, strip by default"] --> CL["api-client<br>parse strip"]
    SH --> ST["strict variants"]
    ST --> CT["apps/api contract tests<br>real routes, real Postgres"]
    API["apps/api handlers"] --> CT
    CT -->|"unknown or missing field"| FAIL["CI fails<br>update schema or handler"]
    CT -->|"match"| PASS["Schema proven"]
    CL --> APP["iOS app and web preview"]
```

## 5. Pagination contract

| Endpoint | Today (`backend.md` §2) | App request | "Has more" | After BC-09 |
|---|---|---|---|---|
| `GET /listings` (feed, BRW-01) | offset/limit, default 1000, no tiebreaker, `total` only at offset 0 | `limit=20&offset=N` + filters | `rows.length === 20`; dedupe by `id` across pages | `pagination=cursor&limit=20`, then `cursor=<nextCursor>`; `nextCursor: null` at the end. Used when `/config.features.cursorPagination` |
| `GET /listings?userId=` (SEL-01, BRW-06) | same | `userId=<uuid>&sort=newest&limit=20&offset=N` | same | same cursor |
| Favourites (FAV-01) | `GET /favorites` returns all ids; `GET /listings?ids=` unbounded | `GET /favorites` once, then `GET /listings?ids=<≤ 20 ids>&limit=20` per page | more ids left | unchanged |
| `GET /messages/:l/:o` (INB-02) | full thread, ascending | full thread | – | `limit=20&before=<cursor>` returns older pages, still ascending, plus `nextCursor`. Page size 20 like every list (lead decision 19) |
| `GET /messages/conversations` | unpaginated | as is | – | unchanged |
| `GET /admin/users` (ADM-01) | offset/limit, default 10, no total | `filter&limit=20&offset=N` | `rows.length === 20` | unchanged |
| `GET /admin/users/search` | fixed 20, no offset | `q&filter` | – (one page) | unchanged |
| Admin report lists, `/users/me/blocks`, `/categories`, `/listings/cities`, `/messages/unread` | unpaginated | as is | – | unchanged |

## 6. Planned changes and client fallbacks

| BC | Endpoints affected | Client behaviour until it is deployed |
|---|---|---|
| BC-01 CORS allowlist | all (browser only) | Web preview can't call the API; native unaffected |
| BC-03 / BC-04 / BC-05 / BC-06 WS | `/ws` | Polling fallback (unread 30 s, open thread 10 s) when the socket keeps failing; sender's other devices refresh on focus |
| BC-07 Google audiences | #4 | Native Google sign-in may get 401 if the token's `aud` is the iOS client id |
| BC-09 cursor | #13, #32 | Offset paging with id dedupe; full threads |
| BC-10 status hygiene | many | Client validates UUIDs first; treats 500 on detail routes as "gone or broken" ErrorState |
| BC-11 `/config` | new | Build-time `EXPO_PUBLIC_TURNSTILE_SITE_KEY` decides Turnstile; all server features treated as off; no update gate |
| BC-12 upload filter | #25 | App only sends JPEG anyway |
| BC-16 deep health | #1 | Warm up with plain `/health` (wakes Render, not Neon) |
| BC-19 ban enforcement (**Approval**) | writes | Client gate only: `/auth/me` role → SYS-02 |
| BC-22 blocking (**Approval**) | new + #13, #30–#33 | Block UI hidden (`features.userBlocking` false). **Store launch blocker** |
| BC-23 message reports (**Approval**) | new | Report-message UI hidden; report the user instead |
| BC-24 content filter (**Approval**) | #15, #16, #33 | No `CONTENT_REJECTED`; client-side checks only |
| BC-25 Sign in with Apple (**Approval**) | new | Button needs the build flag **and** `features.appleSignIn` not false; hidden in the web preview |
| BC-27 unread fix | #31 | Badge may over-count deleted chats (same as the web). After `DELETE /messages/:l/:o` the client invalidates `unread` and `conversations`; **no implicit `PATCH …/read`** (lead decision 9) |
| BC-13 `status` (**Deferred**) | #13, #14 | No Sold badge, no Mark as sold |
| BC-17 `Idempotency-Key` (**Deferred**) | #15, #33 | Create: on an ambiguous failure, `GET /listings?userId=<me>&sort=newest&limit=5` and look for the same title and price in the last 10 min before re-sending (`flows.md` §10). Send: one in-flight send per bubble, Retry only on a definite failure; on timeout refetch the thread and match by body before re-sending |

## 7. Versioning and deprecation

| Rule | Detail |
|---|---|
| Additive only | New fields, new endpoints, new optional params, new opt-in modes. Never rename, remove, retype or change a default ([backend-changes.md](backend-changes.md) §0) |
| No `/v1` now | The web calls root paths; a `/v1` alias is roadmap R-05 |
| Minimum version | `/config.minSupportedAppVersion` above the running app version → blocking "Update required" screen SYS-05 ([ADR 0018](../adr/0018-api-evolution-and-versioning.md)) |
| Feature flags | `/config.features` only switch on UI that App Review has already seen (Guideline 2.5.19). Sign in with Apple is also a **build-time** flag, on in every review build |
| Deprecation | A field stays while any supported app version (≥ `minSupportedAppVersion`) or the web reads it. Removal = raise the minimum version first, wait for adoption, then remove in a separate PR |
| Proof | Contract tests (§4) run on every API PR; the web's tests and build must stay green on every BC PR |
