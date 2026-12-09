# Backend discovery: MarketPlace C2C API (`backend/`)

> Read-only discovery for the planned React Native (Expo) iOS client. Every file in `backend/src/` and `backend/tests/` was read, along with `backend/migrations/*.sql`, `backend/scripts/*`, `backend/package.json` and lockfile versions, `backend/README.md`, `.github/workflows/ci.yml`, and the web client's API layer (`frontend/src/lib/**`) to see which endpoints the web app calls. `.env*` files were not opened. Env var names come from `process.env` usages, the README and CI.
>
> Stack (lockfile): express 5.2.1, body-parser 2.x (via `express.json()`), cors 2.8, express-rate-limit 8.6.1, jsonwebtoken 9.0.3, multer 1.4.5-lts.2, ws 8.21, pg 8, google-auth-library 11, bcryptjs 3, @aws-sdk/client-s3 3. Hosted on Render (single instance, free tier), DB on Neon, files on Cloudflare R2, web frontend on Netlify.

---

## 0. Conventions that apply to every endpoint

- **Base URL**: no prefix and no versioning. Routers are mounted at the root (`backend/src/app.ts:28-36`). REST and WebSocket share one HTTP server and port (`backend/src/index.ts:5-11`, default port 4000).
- **Request bodies**: JSON only, via `express.json()` (`backend/src/app.ts:22`). Body-parser defaults apply: 100 kB limit, `strict` (top-level must be an object or array), and only `Content-Type: application/json` is parsed. **If the client omits the JSON content type, `req.body` is `undefined`.** Handlers use `req.body ?? {}`, so the request fails validation with a 400. The only non-JSON body is multipart on `POST /uploads`.
- **Auth header**: `Authorization: Bearer <accessToken>`. The `Bearer ` prefix is case-sensitive (`backend/src/middleware/requireAuth.ts:13-14`).
- **Error body**: `{ "error": string }`. One endpoint adds `code` (`EMAIL_NOT_VERIFIED`, `backend/src/auth/routes.ts:139-142`).
- **Timestamps**: Postgres `timestamptz` comes back as JS `Date`, which serialises to ISO-8601 UTC (`"2026-12-09T10:00:00.000Z"`).
- **Numbers**: `numeric` (listing `price`) is parsed to a JS float (`backend/src/db/pool.ts:4`). Counts are cast `::int` or `Number()`.
- **IDs**: users, listings, messages, reports and images are UUID strings. Categories have integer IDs.
- **Field casing is mixed. This is part of the contract:**
  - camelCase: auth user, public profile, listing detail's `categoryId`/`seller.avatarUrl`, conversations, admin grouped reports.
  - snake_case: `created_at` on listings, every field of a message, unread rows, and admin report-detail rows.
- **Errors common to all endpoints**:
  - **500 `{ "error": "Internal server error" }`** comes from the global handler (`backend/src/app.ts:38-48`) for any thrown or rejected error. Express 5 forwards async rejections to it. Cases that hit this path:
    - malformed JSON (should be 400)
    - body over 100 kB (should be 413)
    - multer errors such as file too large (should be 413)
    - **non-UUID path params** (Postgres `22P02`, so e.g. `GET /listings/abc` and `GET /users/me` return 500, not 404)
    - FK violations (`23503`, e.g. favouriting or messaging a nonexistent listing)
    - CHECK violations (`23514`, e.g. a bad listing-report reason or listing status)
    - email-send failures and R2 failures
  - **Unknown routes** get Express's default **HTML** 404 (`Cannot GET /x`), not JSON.
  - **Exception**: under `/admin/*`, auth runs first, so unknown admin paths return 401 or 403 before the 404.
- **Auth-guard errors** (abbreviated **AUTH401** below):
  - `401 { "error": "Authentication required" }` when the header is missing or not `Bearer`.
  - `401 { "error": "Invalid or expired token" }` when JWT verification fails (`backend/src/middleware/requireAuth.ts:16-27`).
- **Admin-guard error** (abbreviated **ADMIN403**): `403 { "error": "Admin access required" }` when the JWT `role` claim is not `admin` (`backend/src/middleware/requireAdmin.ts:9-12`).

### Shared response shapes (used throughout)

```ts
// Returned by /auth/register, /auth/login, /auth/google, /auth/verify-email/confirm, /auth/me
// Built by toPublicUser(): backend/src/auth/routes.ts:48-58
type AuthUser = {
  id: string; email: string; name: string | null; city: string | null;
  avatarUrl: string | null; role: "user" | "admin" | "banned"; emailVerified: boolean;
};
type TokenPair = { accessToken: string; refreshToken: string };

// Returned by GET /users/:id, PATCH /users/me, PATCH /users/:id/role (no email!)
// backend/src/db/users.ts:32-38
type PublicUserProfile = {
  id: string; name: string | null; city: string | null; avatarUrl: string | null;
  role: "user" | "admin" | "banned";
};

// GET /listings items: backend/src/db/listings.ts:8-15, 104-111
type ListingSummary = {
  id: string; title: string; price: number | null; city: string | null;
  created_at: string;                                   // ISO; the web client ignores it
  images: { url: string; position: number }[];          // ordered by position, [] if none
};                                                      // NOTE: no status, description, category, seller

// GET /listings/:id: backend/src/db/listings.ts:17-28, 137-157
type ListingDetail = {
  id: string; title: string; description: string | null; price: number | null;
  city: string | null; created_at: string; categoryId: number | null;
  category: { name: string } | null;
  seller: { id: string; name: string | null; avatarUrl: string | null } | null;
  images: { id: string; url: string; position: number }[];
};                                                      // NOTE: no status field

// backend/src/db/messages.ts:68-75
type Message = {
  id: string; sender_id: string; receiver_id: string; body: string;
  created_at: string; read_at: string | null;
};                                                      // NOTE: no listing_id

// backend/src/db/messages.ts:3-12
type Conversation = {
  listingId: string; otherId: string; lastBody: string; lastAt: string;
  lastFromMe: boolean; unread: number;
  listing: { id: string; title: string; imageUrl: string | null } | null; // imageUrl = image at lowest position
  other: { id: string; name: string | null; avatarUrl: string | null } | null;
};

type Category = { id: number; name: string; slug: string };   // backend/src/db/categories.ts:3-7
type ErrorBody = { error: string; code?: "EMAIL_NOT_VERIFIED" };
```

---

## 1. Endpoint table

### 1.1 Summary (37 routes)

"Web caller" lists the function in `frontend/src/lib/**` that calls the route. Every route except `/health` has a web caller.

| # | Method | Path | Middleware chain | Success | Web caller |
|---|---|---|---|---|---|
| 1 | GET | `/health` | none | 200 `{status:"ok"}` | not called (infra) |
| 2 | POST | `/auth/register` | registerLimiter (60 min / 5) → requireTurnstile | 201 `{user}` | `registerRequest` (auth/authApi.ts) |
| 3 | POST | `/auth/login` | loginLimiter (15 min / 10, shared with #4) → requireTurnstile | 200 `{user, accessToken, refreshToken}` | `loginRequest` |
| 4 | POST | `/auth/google` | loginLimiter (15 min / 10, shared with #3) | 200 `{user, accessToken, refreshToken}` | `googleLoginRequest` |
| 5 | POST | `/auth/refresh` | none | 200 `{accessToken, refreshToken}` | `refreshRequest` (via api/client.ts) |
| 6 | POST | `/auth/logout` | none | 204 | `logoutRequest` |
| 7 | GET | `/auth/me` | requireAuth | 200 `{user}` | `meRequest` |
| 8 | POST | `/auth/password-reset/request` | emailActionLimiter (60 min / 5, shared with #11) | 204 | `requestPasswordResetRequest` |
| 9 | POST | `/auth/password-reset/confirm` | none | 204 | `confirmPasswordResetRequest` |
| 10 | POST | `/auth/verify-email/confirm` | none | 200 `{user, accessToken, refreshToken}` | `confirmEmailVerificationRequest` |
| 11 | POST | `/auth/verify-email/resend` | emailActionLimiter (shared with #8) | 204 | `resendVerificationRequest` |
| 12 | GET | `/listings/cities` | none | 200 `{cities}` | `fetchListingCities` |
| 13 | GET | `/listings` | none | 200 `{listings, total}` | `fetchListings` |
| 14 | GET | `/listings/:id` | none | 200 `{listing}` | `fetchListing` |
| 15 | POST | `/listings` | requireAuth | 201 `{id}` + WS `listing:new` | `createListingRequest` |
| 16 | PUT | `/listings/:id` | requireAuth (+ owner-or-admin check) | 204 | `updateListingRequest` |
| 17 | DELETE | `/listings/:id` | requireAuth (+ owner-or-admin check) | 204 | `deleteListingRequest` |
| 18 | POST | `/listings/:id/reports` | requireAuth | 201 (empty) + WS `report:new` | `reportListingRequest` |
| 19 | GET | `/categories` | none | 200 `{categories}` | `fetchCategories` |
| 20 | PATCH | `/users/me` | requireAuth | 200 `{user}` | `updateOwnProfile` (users/usersApi.ts) |
| 21 | DELETE | `/users/me` | requireAuth | 204 | `deleteOwnAccount` |
| 22 | PATCH | `/users/:id/role` | requireAuth → requireAdmin | 200 `{user}` | `updateUserRole` |
| 23 | GET | `/users/:id` | none | 200 `{user}` | `fetchPublicUser` (two copies) |
| 24 | POST | `/users/:id/reports` | requireAuth | 201 (empty) + WS `report:new` | `reportUserRequest` |
| 25 | POST | `/uploads` | requireAuth → multer `single("file")`, 15 MB, memory | 201 `{url}` | `uploadImage` |
| 26 | DELETE | `/uploads` | requireAuth | 204 | `deleteImages` |
| 27 | GET | `/favorites` | requireAuth | 200 `{listingIds}` | `fetchFavoriteIds` |
| 28 | POST | `/favorites/:listingId` | requireAuth | 204 | `addFavoriteRequest` |
| 29 | DELETE | `/favorites/:listingId` | requireAuth | 204 | `removeFavoriteRequest` |
| 30 | GET | `/messages/conversations` | requireAuth | 200 `{conversations}` | `fetchConversations` |
| 31 | GET | `/messages/unread` | requireAuth | 200 `{unread}` | `fetchUnread` |
| 32 | GET | `/messages/:listingId/:otherId` | requireAuth | 200 `{messages}` | `fetchThread` |
| 33 | POST | `/messages/:listingId/:otherId` | requireAuth | 201 `{message}` + WS `message:new` | `sendMessageRequest` |
| 34 | PATCH | `/messages/:listingId/:otherId/read` | requireAuth | 204 + WS `message:read` | `markThreadReadRequest` |
| 35 | DELETE | `/messages/:listingId/:otherId` | requireAuth | 204 | `deleteChatRequest` |
| 36 | GET | `/admin/users` | requireAuth → requireAdmin (router-level) | 200 `{users}` | `fetchAdminUsers` |
| 37 | GET | `/admin/users/search` | requireAuth → requireAdmin | 200 `{users}` | `searchAdminUsers` |
| 38 | GET | `/admin/reports` | requireAuth → requireAdmin | 200 `{reports}` | `fetchGroupedListingReports` |
| 39 | GET | `/admin/reports/:listingId` | requireAuth → requireAdmin | 200 `{listing, reports}` | `fetchListingReportDetail` |
| 40 | PATCH | `/admin/reports/:listingId/seen` | requireAuth → requireAdmin | 204 | `markListingReportsSeen` |
| 41 | DELETE | `/admin/reports/:listingId` | requireAuth → requireAdmin | 204 | `dismissListingReports` |
| 42 | GET | `/admin/user-reports` | requireAuth → requireAdmin | 200 `{reports}` | `fetchGroupedUserReports` |
| 43 | GET | `/admin/user-reports/:reportedId` | requireAuth → requireAdmin | 200 `{user, reports}` | `fetchUserReportDetail` |
| 44 | PATCH | `/admin/user-reports/:reportedId/seen` | requireAuth → requireAdmin | 204 | `markUserReportsSeen` |
| 45 | DELETE | `/admin/user-reports/:reportedId` | requireAuth → requireAdmin | 204 | `dismissUserReports` |
| 46 | POST | `/turnstile/verify` | turnstileLimiter (15 min / 30) | 200 `{success:true}` | `verifyTurnstileToken` (turnstile/turnstileApi.ts) |
| WS | GET (Upgrade) | `/ws?token=<accessToken>` | origin check, optional JWT | 101 | `wsClient.ts` (see §5) |

(The table numbers 46 REST rows. Some rows are the same path with different methods; the distinct `router.<verb>()` registrations total 45 plus `/health`.)

### 1.2 Detailed specs

#### Health
**GET `/health`** (`backend/src/app.ts:24-26`). 200 `{ "status": "ok" }`. Does not touch the DB.

#### Auth router: `backend/src/auth/routes.ts`

**POST `/auth/register`** (`:84-117`)
- Chain: `registerLimiter` → `requireTurnstile` → handler.
- Body: `{ email: string, password: string, name?: string, turnstileToken?: string }`. `turnstileToken` is required only when `TURNSTILE_SECRET_KEY` is set (§7).
- Validation, in order:
  1. Turnstile (§7): 400 `"Please complete the human verification."`, 400 `"Human verification failed. Please try again."`, or 502 `"Couldn't reach the verification service. Please try again."`.
  2. `email` must be a string matching `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` (`:44-46`), else 400 `"A valid email is required"`.
  3. `password` must be a string of length ≥ 8 (no max; bcrypt uses only the first 72 bytes), else 400 `"Password must be at least 8 characters"`.
  4. `name`, if present (including `null`), must be a string, else 400 `"Name must be a string"`.
  5. Email is lowercased and trimmed. If it already exists: 409 `"Email is already registered"`. A concurrent duplicate hits the unique violation and returns 500.
- Effects: inserts user with `email_verified=false` and bcrypt hash (12 rounds, `backend/src/auth/password.ts:3`). `name` is trimmed; empty becomes `null`. Sends the verification email **synchronously**. If Gmail fails the response is 500, but the user row already exists, so the user must use `/verify-email/resend`.
- 201 `{ user: AuthUser }` with `emailVerified: false`. **No tokens.**
- 429 `{ error: "Too many accounts created from this network. Please try again later." }`.

**POST `/auth/login`** (`:119-148`)
- Chain: `loginLimiter` → `requireTurnstile` → handler.
- Body: `{ email: string, password: string, turnstileToken?: string }`.
- Validation and errors:
  - Turnstile errors as above.
  - Either field not a string: 400 `"Email and password are required"`.
  - Unknown email, wrong password, or Google-only account (`password_hash` null): 401 `"Invalid email or password"`.
  - Correct password but unverified: **403 `{ error: "Please verify your email before logging in.", code: "EMAIL_NOT_VERIFIED" }`**.
  - **No ban check.**
  - 429 `"Too many login attempts. Please try again later."`.
- 200 `{ user: AuthUser, accessToken: string, refreshToken: string }`.

**POST `/auth/google`** (`:150-193`)
- Chain: `loginLimiter` only (**no Turnstile**).
- Body: `{ credential: string }`, a Google ID token (JWT).
- Errors:
  - Missing or empty: 400 `"credential is required"`.
  - Verification throws (bad signature, expired, wrong `aud`, missing `sub`/`email`, **or `GOOGLE_CLIENT_ID` unset**, because the env check runs inside the try): 401 `"Invalid Google credential"`.
  - `email_verified !== true`: 403 `"Your Google email is not verified"`.
  - 429 loginLimiter message.
- Account resolution (linking rules are in §3.8).
- 200 `{ user: AuthUser, accessToken, refreshToken }`. **No ban check.**

**POST `/auth/refresh`** (`:195-217`)
- Body: `{ refreshToken: string }`.
- Errors:
  - Not a string: 400 `"refreshToken is required"`.
  - Unknown, revoked or expired token, or the user was deleted: 401 `"Invalid or expired refresh token"`.
- 200 `{ accessToken, refreshToken }`. **No `user` in the response.** The new access token carries the user's **current DB role**. No ban or verification check.

**POST `/auth/logout`** (`:219-227`)
- Body: `{ refreshToken?: string }`. If it is a string, that token is revoked.
- Always 204, even with no body or an unknown token. The access token stays valid until it expires (at most 15 minutes).

**GET `/auth/me`** (`:229-237`)
- requireAuth.
- 200 `{ user: AuthUser }`, read fresh from the DB.
- 404 `"User not found"` if the account was deleted but the token is still valid. AUTH401.

**POST `/auth/password-reset/request`** (`:239-263`)
- Chain: `emailActionLimiter`.
- Body: `{ email: string }`. Fails the regex: 400 `"A valid email is required"`.
- If the user exists, including Google-only users, issues a reset token and emails `${FRONTEND_ORIGIN}/reset-password?token=<hex64>`.
- Always 204, so there is no enumeration in normal operation. A Gmail failure returns 500, but only for existing emails.
- 429 `"Too many requests. Please try again later."`.

**POST `/auth/password-reset/confirm`** (`:265-288`)
- Body: `{ token: string, password: string }`.
- Errors:
  - Token not a string: 400 `"token is required"`.
  - Password length < 8: 400 `"Password must be at least 8 characters"`. This is checked before the token is consumed.
  - Invalid, used or expired token: 400 `"Invalid or expired reset token"`.
- Effects: sets the password hash and **revokes all of the user's refresh tokens** (sign-out everywhere). Does not set `email_verified`. Does not invalidate other outstanding reset tokens.
- 204.

**POST `/auth/verify-email/confirm`** (`:290-316`)
- Body: `{ token: string }`.
- Errors:
  - Not a string: 400 `"token is required"`.
  - Invalid, used or expired token: 400 `"This verification link is invalid or has expired."`.
  - User missing: 404 `"User not found"`.
- Effects: marks the email verified and **logs the user in**.
- 200 `{ user: AuthUser, accessToken, refreshToken }`.

**POST `/auth/verify-email/resend`** (`:318-336`)
- Chain: `emailActionLimiter`.
- Body: `{ email: string }`. Fails the regex: 400 `"A valid email is required"`.
- Sends a new verification email only if the user exists and is unverified. Older tokens stay valid.
- Always 204. 429 `"Too many requests. Please try again later."`.

#### Listings router: `backend/src/listings/routes.ts`, SQL in `backend/src/db/listings.ts`

**GET `/listings/cities`** (`:42-45`)
- 200 `{ cities: string[] }`: distinct non-null `city` of `status='active'` listings, sorted ascending (`db/listings.ts:256-261`).

**GET `/listings`** (`:47-68`, SQL `db/listings.ts:44-131`). Public.

| Query param | Parsing | Effect |
|---|---|---|
| `q` | string | `title ILIKE %q% OR description ILIKE %q%`. `%` and `_` are **not escaped**; the web client strips `%,()`. |
| `category` | `Number()`; ignored if empty or NaN | `category_id = n`. A non-integer (e.g. `1.5`) returns 500. |
| `city` | string | exact, **case-sensitive** `city = $` |
| `min` / `max` | `Number()` | `price >= min` / `price <= max`. Listings with null price are excluded when either is set. |
| `sort` | `newest` (default) \| `oldest` \| `price_asc` \| `price_desc`; anything else becomes `newest` | `created_at DESC` / `created_at ASC` / `price ASC NULLS LAST` / `price DESC NULLS LAST`. **No tiebreaker column.** |
| `userId` | string | `user_id = $`. **When present, the status filter is removed**, so `sold`/`removed` listings are returned too. |
| `ids` | comma-separated string; empty segments dropped; repeated `ids=` params are ignored because they parse as an array | `id = ANY($)`. When given and `userId` is absent, **the status filter is removed**. `ids=` (empty) returns `{listings:[], total:0}`. Any non-UUID returns 500. |
| `limit` | `Number()` | **default 1000; no cap.** Negative or non-integer returns 500. `0` returns an empty list. |
| `offset` | `Number()`; default 0 | Negative returns 500. |

- Without `userId` and `ids`: `status = 'active'`.
- 200 `{ listings: ListingSummary[], total: number | null }`. `total` is computed **only when `offset === 0`** (same WHERE clause, ignores limit); otherwise it is `null`.

**GET `/listings/:id`** (`:70-77`)
- 200 `{ listing: ListingDetail }`. Returned for **any status**, and the payload has no status field.
- 404 `"Listing not found"`. A non-UUID id returns 500.

**POST `/listings`** (`:125-142`). requireAuth.
- Body: `{ title: string, description: string, price: number, city: string, categoryId: number, images?: {url: string, position: number}[] }`.
- Validation (`validateListingBody`, `:79-104`). Every failure returns the same **400 `"Invalid listing data"`**:
  - body must be an object
  - `title` is a string, non-empty after trim
  - `description` is a string (empty allowed)
  - `price` is a number and not NaN (negative and 0 allowed, no max)
  - `city` is a string, non-empty after trim
  - `categoryId` is a number. Existence is not checked (FK failure returns 500); a non-integer also returns 500.
- Strings are trimmed. Status is forced to `'active'`.
- `images` (`validateImages`, `:106-123`): ignored if not an array. Entries without a string `url` and a numeric `position` are **silently dropped**. There is no count limit and no check that the URL is an R2 URL or owned by the caller. A `position` outside the `smallint` range returns 500.
- **Banned users can create listings** (no ban check).
- 201 `{ id: string }`. Broadcasts WS `listing:new` `{ listingId }` to **all** sockets.

**PUT `/listings/:id`** (`:144-174`). requireAuth. This is a **full replacement**, not a partial update.
- Order of checks:
  1. Listing exists, else 404 `"Listing not found"`.
  2. Caller is owner or JWT role is `admin`, else 403 `"You don't have permission to edit this listing"`.
  3. Same body validation as POST, else 400 `"Invalid listing data"`.
- Optional `status: string`. Any string is accepted by the handler; values other than `active`/`sold`/`removed` violate the DB CHECK and return 500. The web client never sends `status`.
- `images`: when an array is present it **replaces all** images (`[]` clears them). When absent or not an array, images are unchanged.
- 204. No WS event.

**DELETE `/listings/:id`** (`:176-191`). requireAuth.
- 404 `"Listing not found"`. 403 `"You don't have permission to delete this listing"`.
- Hard delete. Images, messages, favourites, reports and chat_deletes cascade.
- **R2 objects are not deleted.** The web client calls `DELETE /uploads` afterwards on a best-effort basis (`frontend/src/features/listings/ListingDetailPage.tsx:78-87`). That call only removes the *caller's own* files, so an admin deleting someone else's listing leaves orphaned objects.
- 204.

**POST `/listings/:id/reports`** (`:193-217`, `db/reports.ts:30-45`). requireAuth.
- Body: `{ reason: string }`. Must be non-empty after trim, else 400 `"A reason is required"`. The raw, untrimmed value is stored.
- **The DB CHECK only allows `illegal` | `scam` | `inappropriate` | `other`** (`migrations/0001_init.sql:60`). Any other value returns 500. These are the web's values (`frontend/src/features/listings/ReportListingModal.tsx:4-9`).
- Duplicate (unique `listing_id, reporter_id`): 409 `"You've already reported this listing."`.
- Nonexistent listing: 500. Self-reporting is allowed.
- 201 with **empty body**. Broadcasts WS `report:new` `{ kind: "listing", listingId }` to admins.

#### Categories router: `backend/src/categories/routes.ts`
**GET `/categories`** (`:6-9`). 200 `{ categories: Category[] }`, ordered by `name`. **No migration seeds categories**; they must exist in the DB already.

#### Users router: `backend/src/users/routes.ts`, SQL in `backend/src/db/users.ts`

**PATCH `/users/me`** (`:26-54`). requireAuth.
- Body (all optional): `{ name?: string, city?: string | null, avatarUrl?: string }`.
- Validation and errors:
  - `name` is present but not a string, or blank after trim (includes `null`): 400 `"Name must be a non-empty string"`.
  - `city` is not a string and not `null`: 400 `"City must be a string or null"`.
  - `avatarUrl` is present but not a string (includes `null`): 400 `"avatarUrl must be a string"`.
- Semantics (`db/users.ts:56-76`):
  - `name`: trimmed and COALESCEd, so it cannot be cleared.
  - `city`: `null` or `""` clears it. A whitespace-only value is stored as `""`.
  - `avatarUrl`: COALESCEd, so it **cannot be set back to null**. Any string is accepted, with no R2 validation.
- 200 `{ user: PublicUserProfile }` (**no email or emailVerified**). 404 `"User not found"`.

**DELETE `/users/me`** (`:56-73`). requireAuth.
- Deletes all of the user's tracked R2 objects with **one** `DeleteObjectsCommand`. S3/R2 cap that call at 1000 keys, so more than 1000 files returns 500.
- Then deletes the `uploaded_files` rows and the user. Listings, messages, tokens and everything else cascade.
- 204. The access token stays valid for up to 15 minutes, but most authed writes then fail with an FK violation (500).

**PATCH `/users/:id/role`** (`:75-107`). requireAuth → requireAdmin.
- Body: `{ role: "banned" | "user" }`.
- Errors:
  - Any other value: 400 `"role must be 'banned' or 'user'"`.
  - Target is the caller: 400 `"You can't change your own role"`.
  - Target missing: 404 `"User not found"`.
  - Target is an admin: 403 `"Admins can't be banned through this action"`.
- 200 `{ user: PublicUserProfile }`. Does **not** revoke the target's tokens and sends **no** WS event.

**GET `/users/:id`** (`:109-116`). Public.
- 200 `{ user: PublicUserProfile }`. This exposes `role`, including `banned` and `admin`.
- 404 `"User not found"`. A non-UUID returns 500, **including `GET /users/me`**, which falls through to `/:id`.

**POST `/users/:id/reports`** (`:118-142`, `db/userReports.ts:31-46`). requireAuth.
- Body: `{ reason: string }`, non-empty after trim, else 400 `"A reason is required"`. **Free text** (no DB CHECK). The web sends `harassment` | `scam` | `fake_profile` | `other` (`frontend/src/features/profile/ReportUserModal.tsx:4-9`).
- 409 `"You've already reported this user."`. Nonexistent user: 500. Self-reporting is not blocked.
- 201 with empty body. Broadcasts WS `report:new` `{ kind: "user", reportedId }` to admins.

#### Uploads router: `backend/src/uploads/routes.ts` (details in §6)

**POST `/uploads`** (`:32-66`). requireAuth → `multer.memoryStorage().single("file")`.
- Body: `multipart/form-data` with a file part named exactly **`file`**.
- Errors:
  - No file part (or the request is not multipart): 400 `"No file uploaded"`.
  - Global storage cap exceeded: **507** `"Storage limit reached. Please contact the site owner."`.
  - File over 15 MB, or an extra or unexpected file field: **500** (MulterError reaches the global handler).
- 201 `{ url: string }` = `${R2_PUBLIC_URL}/${userId}/${uuid}.${ext}`.

**DELETE `/uploads`** (`:68-97`). requireAuth.
- JSON body: `{ urls: string[] }`. Otherwise 400 `"urls must be an array of strings"`.
- URLs that don't start with `${R2_PUBLIC_URL}/`, or whose key is not under `${callerId}/`, are **silently ignored**.
- 204 in all non-error cases. Does not touch `listing_images` or `users.avatar_url`.

#### Favourites router: `backend/src/favorites/routes.ts`, SQL in `backend/src/db/favorites.ts`
- **GET `/favorites`** (`:19-22`): 200 `{ listingIds: string[] }`, newest first. Includes listings of any status. To get listing data, the web calls `GET /listings?ids=a,b,c` with no `limit`.
- **POST `/favorites/:listingId`** (`:24-31`): idempotent (`ON CONFLICT DO NOTHING`). 204. Nonexistent or non-UUID listing: 500.
- **DELETE `/favorites/:listingId`** (`:33-40`): idempotent. 204.

#### Messages router: `backend/src/messages/routes.ts`, SQL in `backend/src/db/messages.ts`

Conversations are keyed by **(listingId, otherUserId)** from the caller's point of view. There is no conversation id.

- **GET `/messages/conversations`** (`:23-30`, SQL `:14-66`): 200 `{ conversations: Conversation[] }`, ordered by `lastAt` DESC. Messages before the caller's soft-delete timestamp are hidden. `unread` counts messages to the caller with `read_at IS NULL`. Unpaginated.
- **GET `/messages/unread`** (`:32-35`, SQL `:142-148`): 200 `{ unread: { listing_id: string, sender_id: string }[] }`. **One row per unread message**, not aggregated. **Ignores soft-deletes.**
- **GET `/messages/:listingId/:otherId`** (`:37-46`, SQL `:77-94`): 200 `{ messages: Message[] }` in both directions, ascending by `created_at`, after the caller's soft-delete point. **Unpaginated.** Unknown IDs return `[]`; non-UUIDs return 500.
- **POST `/messages/:listingId/:otherId`** (`:48-77`)
  - Body: `{ body: string }`.
  - Errors: blank after trim gives 400 `"Message body is required"`. `otherId` equal to the caller gives 400 `"You can't message yourself"`. Nonexistent listing or user gives 500.
  - The body is trimmed, with **no max length** beyond the 100 kB JSON limit.
  - **Not checked**: that either party owns the listing, the listing's status, or whether either party is banned.
  - 201 `{ message: Message }`.
  - WS: `message:new` `{ listingId, message }` goes **only to `otherId`'s sockets**. The sender's other devices get nothing.
- **PATCH `/messages/:listingId/:otherId/read`** (`:79-94`): sets `read_at=now()` on unread messages from `otherId` to the caller for that listing. 204. **Always** emits WS `message:read` `{ listingId, readerId: callerId }` to `otherId`, even when nothing changed.
- **DELETE `/messages/:listingId/:otherId`** (`:96-105`): per-user soft delete (upserts `chat_deletes.deleted_at=now()`). The thread reappears when a new message arrives. 204.

#### Admin router: `backend/src/admin/routes.ts`

`router.use(requireAuth, requireAdmin)` at `:20` applies to every `/admin/*` path. Errors are AUTH401 or ADMIN403.

- **GET `/admin/users`** (`:31-37`, SQL `db/adminUsers.ts:10-30`)
  - Query: `limit = Number(q) || 10` (so `0` or NaN becomes 10; no cap; negative returns 500), `offset = Number(q) || 0`, `filter = "banned"` or anything else meaning `"all"`.
  - 200 `{ users: { id, email, role, reported: boolean }[] }`, ordered by `created_at` DESC. `reported` means the user has any undismissed user report. No total.
- **GET `/admin/users/search`** (`:39-48`, SQL `:32-54`)
  - Query: `q`, trimmed; fewer than 2 characters returns 200 `{ users: [] }`. `filter` as above.
  - `email ILIKE %q%`, **fixed LIMIT 20**, ordered by email ASC. 200 `{ users: AdminUser[] }`.
- **GET `/admin/reports`** (`:50-53`, SQL `db/reports.ts:47-63`): 200 `{ reports: { listingId, listingTitle, count, unseenCount, reasons: string[], lastReportedAt: string }[] }`. Only undismissed reports, grouped by listing, ordered by most recent report.
- **GET `/admin/reports/:listingId`** (`:55-58`, SQL `:65-88`): **always 200** with `{ listing: { id, title } | null, reports: { id, reason, created_at, reporter_id, reporter_email, reporter_name }[] }` (snake_case, undismissed, newest first). Non-UUID returns 500.
- **PATCH `/admin/reports/:listingId/seen`** (`:60-63`): 204.
- **DELETE `/admin/reports/:listingId`** (`:65-68`): soft-dismisses all of the listing's reports. 204. Does not delete the listing.
- **GET `/admin/user-reports`** (`:70-73`, SQL `db/userReports.ts:48-62`): 200 `{ reports: { reportedId, reportedEmail, reportedName, count, unseenCount, reasons, lastReportedAt }[] }`.
- **GET `/admin/user-reports/:reportedId`** (`:75-78`): always 200 `{ user: { id, name } | null, reports: [...same row shape...] }`.
- **PATCH `/admin/user-reports/:reportedId/seen`** (`:80-83`) and **DELETE `/admin/user-reports/:reportedId`** (`:85-88`): 204.

#### Turnstile router: `backend/src/turnstile/routes.ts`
**POST `/turnstile/verify`** (`:7-33`). Chain: `turnstileLimiter`.
- If `TURNSTILE_SECRET_KEY` is unset: always 200 `{ success: true }`, with no body required.
- Otherwise body `{ token: string }`:
  - Missing or empty: 400 `"token is required"`.
  - Siteverify unreachable or non-2xx: 502 `"Couldn't reach the verification service"`.
  - Verification failed: 400 `"Verification failed. Please try again."`.
  - Success: 200 `{ success: true }`.
- 429 `"Too many verification attempts. Please try again later."`.
- This is the web app's on-load "robot check" gate. It issues **nothing** (no cookie or token), so it is purely advisory for the UI.

---

## 2. Pagination

| Endpoint | Mechanism | Defaults / caps | Notes |
|---|---|---|---|
| `GET /listings` | offset/limit | `limit` default **1000**, **no cap**; `offset` default 0 | `total` only when `offset=0`. Sort has **no unique tiebreaker** (`ORDER BY created_at`/`price` only, `db/listings.ts:89-96`), so rows with equal values can be duplicated or skipped across pages. Inserts shift offsets; the web handles this with a "new listings" banner and a reload from 0. Web infinite scroll uses `limit=10` and treats `rows.length === 10` as "has more" (`frontend/src/features/listings/useListings.ts:32,101,195`). **The favourites page (`ids=`) and user-listings page (`userId=`) send no `limit` and rely on the 1000 default**, so adding a default cap would break them. |
| `GET /admin/users` | offset/limit | `limit` default 10 (`0` becomes 10), no cap | No total. The web uses a page size of 10 and "has more" when a full page comes back. |
| `GET /admin/users/search` | none | fixed 20 | No offset. |
| `GET /messages/conversations` | none | all | |
| `GET /messages/:listingId/:otherId` | none | all messages since soft-delete | Will grow without bound for long chats. |
| `GET /messages/unread` | none | one row per unread message | |
| `GET /favorites` | none | all IDs | |
| `GET /categories`, `/listings/cities` | none | all | |
| Admin report lists and details | none | all undismissed | |

There is no cursor pagination anywhere.

---

## 3. Auth mechanism

### 3.1 Access token
- **Format**: JWT signed with **HS256** (jsonwebtoken default) using `JWT_SECRET`. The process fails at import if it is unset (`backend/src/auth/jwt.ts:3-9`).
- **Lifetime**: **15 minutes** (`expiresIn: "15m"`, `jwt.ts:17`).
- **Payload**: `{ sub: userId, role: "user" | "admin" | "banned", iat, exp }`. There is no `iss`, `aud`, email or `emailVerified`.
- **Verification**: `jwt.verify(token, JWT_SECRET)` with no explicit algorithm list (jsonwebtoken 9 restricts to HMAC algorithms for a string secret) (`jwt.ts:20-22`).
- **Statelessness**: `requireAuth` does not hit the DB. It does not check that the user exists, is verified or is not banned. `req.user = { id: sub, role }` (`requireAuth.ts:21-24`).
- **Role freshness**: the role claim is a snapshot from issue time. Promotion, demotion and bans take effect only at the next refresh (up to 15 minutes later).

### 3.2 Refresh token (`backend/src/auth/refreshTokens.ts`)
- **Format**: 48 random bytes as **96 hex characters**, opaque (`:4,12`).
- **Storage**: only the **SHA-256 hex hash** is stored in `refresh_tokens.token_hash` (unique), with `expires_at`, `revoked_at` and `created_at` (`migrations/0002_refresh_tokens.sql`).
- **Lifetime**: **30 days** from issue (`:5`). Each rotation issues a fresh 30-day token, so sessions slide indefinitely as long as the app refreshes at least once every 30 days.
- **Rotation**: every `/auth/refresh` consumes the presented token (sets `revoked_at`) and issues a new pair (`:25-47`, `routes.ts:195-217`).
- **Not atomic**: the consume is a `SELECT … WHERE revoked_at IS NULL` followed by an `UPDATE`. Two concurrent refreshes with the same token can **both** succeed and fork the session.
- **No reuse detection and no token families**: presenting an already-rotated token just returns 401. It does **not** revoke the other descendants, and there is no `family_id` column.
- **Revoked and expired rows are never purged.**
- **Transport**: **JSON request body** only, `{ "refreshToken": "..." }`, for `/auth/refresh` and `/auth/logout`. **No cookies anywhere**; the backend has no cookie parser and sets no cookies. The web client stores both tokens in `localStorage` (`frontend/src/lib/auth/tokenStorage.ts`) and de-duplicates concurrent refreshes with a shared promise (`frontend/src/lib/api/client.ts:11-33`). It retries a request once on 401.

### 3.3 Logout
- `POST /auth/logout { refreshToken }` revokes **that one** refresh token and returns 204 unconditionally.
- The access token stays valid until it expires.
- There is no "log out everywhere" endpoint. Password-reset confirmation is the only mass revocation (`revokeAllRefreshTokensForUser`, `refreshTokens.ts:57-64`). Account deletion removes tokens by cascade.

### 3.4 What each auth endpoint returns
| Endpoint | Body |
|---|---|
| register | `201 { user }`, **no tokens** (must verify email first) |
| login | `200 { user, accessToken, refreshToken }` |
| google | `200 { user, accessToken, refreshToken }` |
| verify-email/confirm | `200 { user, accessToken, refreshToken }` (auto-login) |
| refresh | `200 { accessToken, refreshToken }`, **no user** |
| me | `200 { user }` |
| logout, password-reset/request, password-reset/confirm, verify-email/resend | `204` |

### 3.5 Email verification
- New password accounts are created with `email_verified=false` (`db/users.ts:94-106`). `migrations/0005` defaulted existing users to `true`.
- **Login is blocked until verified**: 403 with `code: "EMAIL_NOT_VERIFIED"`, returned only after a correct password (`routes.ts:138-144`).
- **Only `/auth/login` enforces verification.** Refresh, `requireAuth` and WS do not check it. Unverified users can't obtain tokens through password login, though.
- **Verification token**: 32 random bytes as 64 hex characters, stored SHA-256-hashed in `email_verification_tokens`. TTL **24 hours**. Single use (`used_at`) (`backend/src/auth/emailVerificationTokens.ts`).
- **Email URL**: **`${FRONTEND_ORIGIN}/verify-email?token=<hex64>`** (`routes.ts:76`). Subject: "Verify your MarketPlace C2C email". HTML only, no plain-text part (`routes.ts:70-72`).
- The web route `/verify-email` reads `?token` and calls `POST /auth/verify-email/confirm` (`frontend/src/features/auth/VerifyEmail.tsx:11-31`).
- Google sign-in and Google linking set `email_verified=true`.

### 3.6 Password reset
- **Token**: 32 random bytes as 64 hex characters, SHA-256-hashed in `password_reset_tokens`. TTL **1 hour**. Single use (`used_at`) (`backend/src/auth/passwordResetTokens.ts`).
- **Email URL**: **`${FRONTEND_ORIGIN}/reset-password?token=<hex64>`** (`routes.ts:253`). Subject: "Reset your MarketPlace C2C password".
- **Confirm**: sets the new bcrypt hash and revokes all refresh tokens. It does not log the user in (returns 204), so the client must call login afterwards.
- Works for Google-only accounts too: it adds a password to them.

### 3.7 Email transport
- Gmail API over HTTPS (`backend/src/email/gmail.ts`). OAuth2 refresh-token flow using `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN`. `From: GMAIL_USER`. 10 s timeout (`:79`).
- Sending is synchronous inside the request handler. Any failure returns 500.

### 3.8 Google sign-in (`backend/src/auth/google.ts`, `routes.ts:150-193`)
- **Verification**: `OAuth2Client.verifyIdToken({ idToken, audience: GOOGLE_CLIENT_ID })` with a **single audience string**, the web client ID (`google.ts:6-16,30-33`). The library checks signature, expiry, issuer and `aud`. `azp` and `hd` are not checked.
- **Required claims**: `sub` and `email`. `email_verified` must be `true`, else 403.
- **Account resolution and linking, in order**:
  1. Look up the user by `google_id = sub`.
  2. If not found, look up by lowercased email. If that finds a user, **auto-link** with `UPDATE users SET google_id = sub, email_verified = true` (`db/users.ts:138-150`). This happens **whether or not the existing password account was verified**. It overwrites any previous `google_id` and keeps the existing password.
  3. Otherwise create a new user: `password_hash = NULL`, `email_verified = true`, `name` from Google, `avatar_url` = Google `picture` (a googleusercontent URL, not R2) (`db/users.ts:118-136`).
- **Security note (pre-account-hijack)**: someone can register an unverified password account with a victim's email. When the victim later signs in with Google, the account is linked and verified, and the attacker's password keeps working. A fix would be to clear `password_hash` (or refuse to link) when the existing account is unverified.
- Google-only accounts cannot use password login (401) until they run the reset flow.

### 3.9 Bans and roles
- **Roles**: `users.role ∈ {'user','admin','banned'}` (DB CHECK, `migrations/0001_init.sql:10`). Admins are set manually in the DB; there is no API to grant admin. Admins can ban or unban non-admins (`PATCH /users/:id/role`).
- **Admin-gated**: `/admin/*` and `PATCH /users/:id/role` via `requireAdmin`, based on the JWT claim. Owner-or-admin checks on `PUT`/`DELETE /listings/:id` use `req.user.role === "admin"` (`listings/routes.ts:150,182`).
- **Ban enforcement: none on the server.** Login, Google, refresh, `requireAuth` and WS all accept `role: "banned"`, so banned users can still create listings, send messages, report and upload.
- The web enforces bans **client-side only**: `BanGate` renders a "suspended" page when `user.role === "banned"` (`frontend/src/components/BanGate/BanGate.tsx`, `frontend/src/lib/useCurrentUser.ts:11`).
- A ban does not revoke tokens or push anything over WS (also listed in the root README roadmap).

---

## 4. CORS and origins

- **CORS** (`backend/src/app.ts:17-21`): `cors({ origin: process.env.FRONTEND_ORIGIN })`.
  - With a string origin, the `cors` package sends a **static** `Access-Control-Allow-Origin: <FRONTEND_ORIGIN>` on every response. It does not reflect the request origin, so **exactly one web origin works**. The value must match exactly (scheme, host and port, no trailing slash).
  - Default methods: `GET,HEAD,PUT,PATCH,POST,DELETE`. Allowed headers are reflected from `Access-Control-Request-Headers`. Preflights get 204.
  - No `credentials` (cookies aren't used anyway).
  - If `FRONTEND_ORIGIN` is unset, `cors` falls back to `*`.
- **Native iOS `fetch` is not subject to CORS**, so the native app works unchanged. A **web preview on another origin** (Expo web `http://localhost:8081`, preview deploys) would be blocked by browsers.
- **`FRONTEND_ORIGIN` covers three different jobs**: (1) the CORS origin, (2) the WS origin check, and (3) the base URL for links in emails (`auth/routes.ts:76,253`). Multi-origin support needs to separate these.
- **`trust proxy`** is `1` (`app.ts:15`): `req.ip` is taken from the last `X-Forwarded-For` hop. This affects rate limiting and the Turnstile `remoteip`.
- **WebSocket origin check** (`backend/src/ws/server.ts:51-55`):
  ```ts
  const origin = req.headers.origin;
  if (origin && origin !== process.env.FRONTEND_ORIGIN) { socket.destroy(); return; }
  ```
  - **Missing `Origin` header: allowed.**
  - Present and different: the TCP socket is destroyed with no HTTP response. The client sees an error or abnormal close (1006).
  - If `FRONTEND_ORIGIN` is unset, every request that carries an Origin header is rejected.
  - **Native caveat (verify on device)**: React Native's built-in `WebSocket` (SocketRocket-derived on iOS, OkHttp on Android) usually **sends a default `Origin` derived from the socket URL** (e.g. `https://<api-host>`) rather than omitting it. If so, the native client **will be rejected** by this check.
    - Client-only workaround: RN's non-standard third constructor argument, `new WebSocket(url, undefined, { headers: { Origin: <FRONTEND_ORIGIN> } })`.
    - The cleaner fix is on the backend (§12).

---

## 5. WebSocket protocol (`backend/src/ws/server.ts`)

- **Endpoint**: an HTTP Upgrade on the same server/port. The path must **start with** `/ws` (`req.url?.startsWith("/ws")`, `:46`); anything else gets its socket destroyed. Uses `wss://<api-host>/ws` in production. Implemented with `ws` `WebSocketServer({ noServer: true })` (`:43`).
- **Auth**: access JWT in the **query string**: `/ws?token=<accessToken>` (`:57-70`). The token is verified **once** at connect time.
  - Missing, invalid or **expired** token: the connection is still **accepted as anonymous**, silently, with no error.
  - After connecting, the token's expiry is never rechecked. A socket stays authenticated (and admin, if `role=admin`) until it closes.
  - The identity changes only on reconnect. The web client reconnects whenever the user changes, and refreshes the access token before each reconnect (`frontend/src/lib/ws/WebSocketConnector.tsx`, `frontend/src/lib/ws/wsClient.ts:51-63`).
  - Tokens in URLs may appear in proxy logs.
- **Connection registry** (in-memory, single instance only):
  - `connections: Map<userId, Set<WebSocket>>` supports multiple sockets per user (multi-device).
  - `adminSockets` holds sockets whose JWT role was `admin`.
  - `allSockets` holds every socket, anonymous ones included.
  - Sockets are removed on `close` or `error` (`:9-40`).
- **Client → server messages: none handled.** There is no `message` listener, so anything the client sends is ignored. `maxPayload` is the ws default.
- **Server → client frames**: text JSON, always `{ "event": string, "payload": object }`:

| event | payload | scope | trigger |
|---|---|---|---|
| `listing:new` | `{ listingId: string }` | **all** sockets, anonymous included (`broadcastToAll`, `:103-110`) | `POST /listings` (`listings/routes.ts:139`) |
| `message:new` | `{ listingId: string, message: Message }` | every socket of the **receiver** only (`sendToUser`, `:78-92`) | `POST /messages/:listingId/:otherId` (`messages/routes.ts:73`) |
| `message:read` | `{ listingId: string, readerId: string }` | every socket of the **other party** (the original sender) | `PATCH /messages/:l/:o/read` (`messages/routes.ts:87-90`) |
| `report:new` | `{ kind: "listing", listingId: string }` or `{ kind: "user", reportedId: string }` | admin sockets (`broadcastToAdmins`, `:94-101`) | `POST /listings/:id/reports`, `POST /users/:id/reports` |

- **No events** for: listing edit or delete, ban or unban, favourites, chat delete, profile changes, or the sender's own other devices on `message:new`.
- **How the web filters events**:
  - The chat page ignores `message:new` unless `sender_id === otherId`, and dedupes by `id`.
  - The unread provider ignores it unless `receiver_id === me`.
  - The messages page refetches conversations on any `message:new`.
  - Sources: `frontend/src/features/messages/ChatThreadPage.tsx:132-157`, `frontend/src/components/Messages/UnreadProvider.tsx:63-72`.
  - Because of this filtering, echoing `message:new` to the sender's other sockets would be harmless for the web.
- **Heartbeat**: none on the server. The `ws` library auto-replies to client pings with pongs, but the server never pings, so there is no dead-peer detection and nothing keeps idle connections alive through proxies.
- **Close codes**: none are used. Rejections are a raw `socket.destroy()` before the handshake. The server never calls `ws.close(code)`.
- **Web reconnect policy**: exponential backoff from 1 s to 15 s (`wsClient.ts:13-63`).

---

## 6. Uploads (`backend/src/uploads/routes.ts`, `backend/src/storage/r2.ts`, `backend/src/db/uploadedFiles.ts`)

- **Middleware order**: `requireAuth` runs before multer, so a 401 comes back before the body is parsed.
- **Multer config** (`uploads/routes.ts:16-23`):
  - `memoryStorage()`; the whole file is buffered in RAM.
  - `limits.fileSize = 15 MB`. Over the limit: MulterError, which becomes a **500** (not 413).
  - `upload.single("file")`: exactly one file, in the field **`file`**. A second file or a different file field triggers `LIMIT_UNEXPECTED_FILE`, which becomes a 500.
  - **No `fileFilter`**, so any MIME type is accepted.
  - No limit on non-file fields.
- **Object key**: `${userId}/${randomUUID()}.${ext}` (`:51`).
  - `ext` is the lowercased text after the last `.` in the client-supplied `originalname`, or `jpg` if there is no dot (`:27-30`). It is not sanitised.
  - `ContentType` is the client-supplied part MIME type (`:58`).
  - No server-side transcoding or resizing. The web client compresses to JPEG before uploading (`frontend/src/features/listings/listingImages.ts`; max 5 images per listing, enforced client-side only).
- **R2**: S3 client against `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, region `auto` (`r2.ts:43-50`). `PutObjectCommand` to `R2_BUCKET_NAME`.
- **Returned URL**: `${R2_PUBLIC_URL}/${key}` (trailing slash stripped from the env value, `r2.ts:40`). This is a **permanent public URL** (no signing) that clients store in listing `images[].url` or `avatarUrl`.
- **Storage cap** (`uploads/routes.ts:17-18,42-48`):
  - `SUM(uploaded_files.size_bytes)` across **all users**, compared with `(R2_STORAGE_LIMIT_GB || 9.5) GiB`. Over the cap: 507.
  - Check-then-insert, so not race-safe. No per-user quota.
- **Tracking**: an `uploaded_files(key PK, user_id FK cascade, size_bytes, created_at)` row is inserted after a successful put (`ON CONFLICT DO NOTHING`, `db/uploadedFiles.ts:10-21`).
- **Deletion and cleanup**:
  - `DELETE /uploads {urls}` deletes only the caller's own keys, from both R2 and the tracking table.
  - `DELETE /users/me` deletes all of the user's tracked keys.
  - **Listing deletion, image replacement and avatar change do not delete objects.** The web client does this itself, on a best-effort basis:
    - `EditListingModal.tsx:266` (edit)
    - `ListingDetailPage.tsx:87` (listing delete)
    - `ProfilePage.tsx:157` (avatar change)
  - Uploads that are never attached to anything are orphaned forever. There is no garbage-collection job.
  - `listing_images.url` and `avatar_url` accept arbitrary strings, so they are not tied to `uploaded_files`.

---

## 7. Turnstile (`backend/src/middleware/requireTurnstile.ts`, `backend/src/turnstile/*`)

- **Where it applies**: `POST /auth/register` and `POST /auth/login` via `requireTurnstile`, plus the standalone `POST /turnstile/verify`. **It does not apply to** `/auth/google`, password reset, resend or anything else.
- **Token transport**:
  - Middleware: the **JSON body field `turnstileToken`** (`requireTurnstile.ts:14`).
  - `/turnstile/verify`: body field `token`.
- **Verification** (`turnstile/verify.ts`): POST to `https://challenges.cloudflare.com/turnstile/v0/siteverify` with form fields `secret`, `response` and `remoteip` (= `req.ip`). Only `success === true` is checked. **`hostname`, `action` and `cdata` are not checked.** There is no timeout on the fetch.
- **Errors (middleware)**:
  - Missing token: 400 `"Please complete the human verification."`.
  - Network error or non-2xx: 502 `"Couldn't reach the verification service. Please try again."`.
  - Verification failed: 400 `"Human verification failed. Please try again."`.
- **Bypass**: when `TURNSTILE_SECRET_KEY` is unset, the middleware calls `next()` and `/turnstile/verify` returns `{ success: true }` (`requireTurnstile.ts:9-12`, `turnstile/routes.ts:8-11`). CI runs without it. Tokens are single-use with a short life (Cloudflare-side), so each login or register attempt needs a fresh one.

---

## 8. Rate limiting (`backend/src/middleware/rateLimit.ts`)

| Limiter | Window | Max | Applied to | 429 body |
|---|---|---|---|---|
| `loginLimiter` | 15 min | 10 | `POST /auth/login` **and** `POST /auth/google` (same instance, so the **budget is shared**) | `{ error: "Too many login attempts. Please try again later." }` |
| `registerLimiter` | 60 min | 5 | `POST /auth/register` | `{ error: "Too many accounts created from this network. Please try again later." }` |
| `emailActionLimiter` | 60 min | 5 | `POST /auth/password-reset/request` **and** `POST /auth/verify-email/resend` (**shared budget**) | `{ error: "Too many requests. Please try again later." }` |
| `turnstileLimiter` | 15 min | 30 | `POST /turnstile/verify` | `{ error: "Too many verification attempts. Please try again later." }` |

- **Keying**: express-rate-limit v8 default key, which is `req.ip` (IPv6 grouped by /56). With `trust proxy = 1`, this relies on Render's proxy chain putting the real client in the last `X-Forwarded-For` hop. If there is more than one proxy hop, every user would share one bucket; worth verifying in production.
- **Store**: default in-memory, so counts are per process and reset on restart or spin-down.
- **Headers**: `standardHeaders: true` sends `RateLimit-*` headers (and `Retry-After` when blocked). `legacyHeaders: false`, so no `X-RateLimit-*`.
- **Test bypass**: `skip` when `NODE_ENV === "test"` (`:3`).
- **Everything else** (listings, messages, uploads, refresh) is **unlimited**.

---

## 9. Error handling and logging

- **Error body format**: `{ error: string }` almost everywhere; only `EMAIL_NOT_VERIFIED` has a `code`. Messages are human-readable English, and the web client displays them directly (`apiJson` throws `body.error`, `frontend/src/lib/api/client.ts:63-72`).
- **Inconsistencies**:
  - Unknown routes return an HTML 404.
  - Malformed JSON, oversized body and multer errors return 500 instead of 400/413.
  - Invalid UUIDs return 500 instead of 404.
  - FK and CHECK violations return 500 instead of 400/404.
  - The two report endpoints return `201` with **no body**.
  - Turnstile returns `{ success: true }`.
- **Global handler** (`backend/src/app.ts:38-48`): `console.error(err)`, then always `500 { error: "Internal server error" }`. It ignores `err.status` and `err.statusCode`.
- **Logging**: no request or access logging (no morgan or similar). Other output:
  - `console.log` at startup (`index.ts:8`) and during migrations.
  - `console.error` for idle pool errors (`db/pool.ts:22-24`) and in the global handler.
- **PII risk in the global handler**, which logs the full error object:
  - pg errors include `detail`, for example `Key (email)=(x@y.com) already exists.` on a duplicate-register race.
  - body-parser `SyntaxError`s include a `body` property holding the **raw request body**. Malformed JSON sent to `/auth/login` would therefore log the plaintext password.
  - Gmail failures log the Gmail API response body.
- No secrets or tokens are logged intentionally.

---

## 10. Validation approach and types

- **No schema library** (no zod, joi or class-validator). Validation is hand-written `typeof` checks inside each handler, as itemised in §1. Responses are not validated or serialised through a schema; DB rows (with SQL aliases) go straight to `res.json`.
- **There is no shared types package.** The web client re-declares its own types in `frontend/src/lib/**/…Api.ts` and maps some responses to legacy Supabase-style snake_case shapes (`listing_images`, `profiles`, `avatar_url`).
- **TypeScript types declared in the backend**:

| File | Types |
|---|---|
| `backend/src/db/users.ts` | `User` (DB row: `id, email, password_hash: string\|null, name, city, avatar_url, role: string, email_verified: boolean, google_id: string\|null, created_at: Date`); `PublicUserProfile {id, name, city, avatarUrl, role}`; `UpdateOwnProfileInput {name?, city?: string\|null, avatarUrl?}` |
| `backend/src/auth/routes.ts` | `toPublicUser()` return shape (inline, not exported) = `AuthUser` in §0 |
| `backend/src/db/listings.ts` | `ListingImageRow {url, position}`; `ListingSummaryRow`; `ListingDetailRow`; `ListingFilters`; `CreateListingInput`; `UpdateListingInput` |
| `backend/src/db/categories.ts` | `Category {id: number, name, slug}` |
| `backend/src/db/messages.ts` | `ConversationRow`; `MessageRow`; `UnreadRow {listing_id, sender_id}` |
| `backend/src/db/reports.ts` | `GroupedListingReport`; `ListingReportRow {id, reason, created_at, reporter_id, reporter_email, reporter_name}` |
| `backend/src/db/userReports.ts` | `GroupedUserReport`; `UserReportRow` (same shape as above) |
| `backend/src/db/adminUsers.ts` | `AdminUserRow {id, email, role, reported: boolean}` |
| `backend/src/auth/jwt.ts` | `AuthTokenPayload {sub, role}` |
| `backend/src/auth/google.ts` | `GoogleIdentity {googleId, email, emailVerified, name?, picture?}` |
| `backend/src/middleware/requireAuth.ts` | `AuthenticatedRequest extends Request { user?: {id, role} }` |
| `backend/src/email/gmail.ts` | `SendEmailParams {to, subject, html}` |
| `backend/src/turnstile/verify.ts` | `SiteverifyResponse` |

- **Favourites** have no type; they are a `string[]` of listing IDs. **Role** is typed as `string` (not a union) in `User`/`PublicUserProfile`, but the DB constrains it to `user|admin|banned`. **Listing status** (`active|sold|removed`) exists only in the DB and is never returned by the API.

### Data model (migrations `backend/migrations/0001…0006`)
- `users`: `id uuid`, `email unique`, `password_hash null` (since 0006), `name`, `city`, `avatar_url`, `role CHECK(user|admin|banned)`, `email_verified bool` (0005), `google_id unique null` (0006), `created_at`.
- `categories`: `id int identity`, `name`, `slug unique`.
- `listings`: `id`, `user_id → users CASCADE`, `title not null`, `description`, `price numeric`, `category_id → categories`, `city`, `status CHECK(active|sold|removed) default active`, `created_at`.
- `listing_images`: `id`, `listing_id CASCADE`, `url`, `position smallint`.
- `messages`: `id`, `listing_id CASCADE`, `sender_id`, `receiver_id`, `body`, `created_at`, `read_at`.
- `favorites`: PK `(user_id, listing_id)`.
- `reports`: unique `(listing_id, reporter_id)`, `reason CHECK(illegal|scam|inappropriate|other)`, `seen`, `dismissed`.
- `user_reports`: unique `(reported_id, reporter_id)`, free-text reason.
- `chat_deletes`: PK `(listing_id, user_id, other_id)`, `deleted_at`.
- Token tables: `refresh_tokens`, `password_reset_tokens`, `email_verification_tokens`.
- `uploaded_files`.
- Migration runner: `backend/src/migrate.ts`, which tracks applied files in `schema_migrations`.

### Environment variables (from `process.env` usage)
- **Required at import** (the app crashes without them): `DATABASE_URL` (`?sslmode=disable` turns off SSL), `JWT_SECRET`, `GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`.
- **Effectively required**: `FRONTEND_ORIGIN`.
- **Checked lazily**: `GOOGLE_CLIENT_ID`.
- **Optional**:
  - `TURNSTILE_SECRET_KEY`
  - `R2_STORAGE_LIMIT_GB` (default 9.5)
  - `PORT` (default 4000)
  - `NODE_ENV` (`test` disables rate limits)

---

## 11. Tests (`backend/tests/`)

- **Runner**: vitest (`backend/vitest.config.ts`): node environment, `setupFiles: ["./tests/env.setup.ts"]`, 20 s test and hook timeouts, `fileParallelism: false` because all files share one DB. Supertest drives the real Express `app` in-process. The WS server is not started.
- **`tests/env.setup.ts`**: loads `backend/.env.test` and **mocks `src/email/gmail.js`**, replacing `sendEmail` with a `vi.fn()` that resolves.
- **`tests/helpers.ts`**:
  - `resetDatabase()`: `TRUNCATE … RESTART IDENTITY CASCADE` on all tables except `categories` (email-verification tokens go via cascade).
  - `ensureTestCategory()`: upserts slug `test-category`.
  - `registerTestUser()`: registers through the API, pulls the verification token out of the mocked email's `href`, confirms it, and returns `{id, email, accessToken, refreshToken}`.
  - `makeAdmin()`: currently unused.
- **`tests/auth.test.ts`** (26 tests; `verifyGoogleIdToken` is mocked):
  - register: 201 unverified with no tokens and one email sent; 409 duplicate; 400 bad email; 400 short password.
  - login: 200; 401 wrong password; 401 unknown email.
  - google: create verified user; same user on second sign-in; links to an existing password account by email; 400 missing credential; 401 invalid credential; 403 unverified Google email.
  - email verification: login blocked with `EMAIL_NOT_VERIFIED`; confirm returns tokens and then login works; 400 bad token; resend returns 204 for an unknown email with no email sent.
  - `/auth/me`: 200; 401 missing token; 401 garbage token.
  - refresh: rotates to a new token; reusing the old one gives 401.
  - logout: revoked token can't refresh.
  - password reset: 204 for an unknown email with no send; full reset where the old password fails and the new one works; reusing a token gives 400.
- **`tests/listings.test.ts`** (12 tests):
  - create 201; 401 without auth; 400 invalid data.
  - appears in the feed; price is numeric; detail includes `seller.id` and `category.name`; 404 for a nonexistent UUID.
  - owner update 204; non-owner update 403; owner delete 204 (then 404); non-owner delete 403.
  - `city` filter.
- **Not covered**:
  - favourites, messages, uploads/R2, users routes (profile, delete, role, reports), admin, listing reports, Turnstile
  - rate limits (skipped under `NODE_ENV=test`)
  - pagination, sort, `ids`/`userId` filters
  - the WebSocket layer
- **Test DB**:
  - Locally: a real Postgres pointed to by `.env.test`'s `DATABASE_URL` (the README suggests a Neon branch), migrated with `npm run migrate:test` (`scripts/migrateTest.ts` loads `.env.test` and imports `src/migrate.ts`).
  - CI (`.github/workflows/ci.yml`): a `postgres:16` service with `sslmode=disable`, dummy R2/Gmail/Google env values, Turnstile unset. Runs `npm ci`, `migrate:test`, `npm test`, then `npm run build` on Node 22.

---

## 12. Mobile-readiness gaps

"Compatible" means the change can ship without breaking the current web client.

| # | Gap | Impact on iOS / web preview | Proposed backend change | Compatible? |
|---|---|---|---|---|
| 1 | **CORS allows a single static origin** (`app.ts:17-21`) | Native fetch is unaffected. The Expo web preview and any second web origin are **blocked**. | Add `CORS_ORIGINS` (comma list, optional wildcard for preview domains). Pass `cors` an origin function that reflects allowlisted origins and add `Vary: Origin`. Fall back to `FRONTEND_ORIGIN`. Keep `FRONTEND_ORIGIN` only for email-link bases. | Yes |
| 2 | **WS origin check is strict equality** (`ws/server.ts:51-55`); RN likely sends `Origin: https://<api-host>` | The native socket will probably be **rejected before the handshake**: no realtime chat, no unread counts. | Reuse the allowlist from #1 and also accept the API's own origin. Auth is a bearer token, not cookies, so cross-site WebSocket hijacking risk is low. Client stopgap: RN `new WebSocket(url, undefined, { headers: { Origin: FRONTEND_ORIGIN } })` (verify on device). | Yes |
| 3 | **WS auth silently downgrades** expired or invalid tokens to anonymous, and expiry is never rechecked | An app resuming from background with an expired token connects "successfully" but gets no `message:*` events. | Opt-in strict mode (e.g. `?strict=1`) that closes with app codes 4401 (bad token) or 4403. Optionally accept the token via `Sec-WebSocket-Protocol` or a first-message `auth` frame. Native client meanwhile: always refresh before reconnecting, as the web does. | Yes (opt-in) |
| 4 | **No server heartbeat** | Mobile networks and NATs drop idle sockets silently, leaving half-open connections. | Server `ping` every ~30 s and terminate on a missed `pong`. RN handles control frames automatically. | Yes |
| 5 | **The sender's other devices don't get `message:new`** | A user on iOS and web at the same time won't see their own sent messages sync across devices. | Also `sendToUser(senderId, "message:new", …)`. The web already ignores these (filters on `sender_id === otherId` / `receiver_id === me`), or a new event such as `message:sent` could be used. | Yes |
| 6 | **No push notifications** | The WS only works in the foreground, so a native user gets no new-message alerts in the background. | New `device_tokens` table plus `POST /devices` / `DELETE /devices/:token` (Expo push tokens). Send on message create. | Yes (additive) |
| 7 | **Google audience is a single `GOOGLE_CLIENT_ID`** (`google.ts:30-33`) | `@react-native-google-signin` configured with the **web** client ID as `webClientId` usually yields ID tokens with `aud` = web ID, so it works unchanged (verify). `expo-auth-session` with an iOS client ID yields `aud` = iOS ID, which gets **401**. | Accept a list (`GOOGLE_CLIENT_IDS`) and pass `audience: string[]` to `verifyIdToken`. Optionally check `azp`. | Yes |
| 8 | **Sign in with Apple is missing** | App Store guideline 4.8 generally requires an equivalent privacy-preserving login when Google login is offered. | Add `POST /auth/apple` (verify the Apple identity token, `aud` = bundle ID; link by `sub`, then email; handle private-relay emails). Add an `apple_id` column. Note that email to `privaterelay.appleid.com` addresses requires registering the sender with Apple. | Yes (additive) |
| 9 | **Turnstile is required on login and register** when the secret is set | Native apps can't render the widget natively, so email/password login and registration fail with 400 `"Please complete the human verification."`. | Options: (a) host the widget in a WebView on a hostname in the widget allowlist (no backend change; siteverify here doesn't check `hostname`); (b) add an alternative attestation path (Apple App Attest / DeviceCheck) accepted in place of `turnstileToken`, e.g. via an `X-App-Attest` header. Avoid a blanket "mobile skips" flag. `/auth/google` already has no Turnstile. Web preview: add the preview hostname in the Cloudflare widget settings. | Yes |
| 10 | **Email links are web URLs** (`${FRONTEND_ORIGIN}/verify-email?token=`, `/reset-password?token=`) | Links open the website, not the app. | **No backend change needed** if Universal Links are used: serve `/.well-known/apple-app-site-association` from the frontend host (Netlify serves static files before the SPA `/* /index.html 200` rewrite) claiming `/verify-email` and `/reset-password`. The app then calls the same confirm endpoints. Optional: an allowlisted `client`/`redirect` parameter for custom-scheme links. | Yes |
| 11 | **Verify-email confirm logs in whichever client opens the link** | Opening it on a desktop browser logs in there, not in the app. | Acceptable as is. Optionally add a `{ login: false }` body flag. | Yes |
| 12 | **Pagination**: listings default `limit=1000` with no cap; unstable ordering; `total` only at offset 0; chats, threads and conversations unpaginated | Large payloads on cellular; duplicate or missing rows in infinite scroll; long chats load everything. | Add an `id` tiebreaker to every `ORDER BY` (compatible). Add opt-in cursor params (`before`/`after` on threads; `cursor` on listings) and optional `limit` on conversations/threads. **Don't** cap or change the default `limit`: the web favourites and user-listings pages rely on it. | Yes, if opt-in |
| 13 | **No server-side ban enforcement** | The native client must replicate `BanGate` from `user.role`. Banned users can still hit the API. | Check role (DB or claim) in `requireAuth` for writes, refuse login/refresh for banned users, and revoke refresh tokens on ban. Return a distinct `code: "ACCOUNT_BANNED"`. | Behaviour change for banned users only; the web already shows a banned page |
| 14 | **No user blocking** (App Store guideline 1.2 for UGC: report **and** block) | Possible review rejection. Reporting exists; blocking does not. | `POST/DELETE /users/:id/block`; filter blocked users out of messages, conversations and listings. | Yes (additive) |
| 15 | **Status codes for bad input are 500** (invalid UUID, FK, CHECK, malformed JSON, file over 15 MB, unknown routes as HTML 404) | Native error handling can't tell "not found" from a server crash; deep links with malformed IDs show a crash state. | Validate UUIDs (→ 404 or 400), map body-parser and multer errors to 400/413 and pg `23503`/`23514` to 400/404, add a JSON 404 catch-all. Keep the `{ error }` shape. | Mostly. Status codes change, but the web only reads `error` |
| 16 | **Image uploads from RN `FormData`** | Works if the client appends `{ uri, name: "photo.jpg", type: "image/jpeg" }` under the field `file` and **does not set Content-Type manually** (the boundary must be generated). A missing `name` gives 400 "No file uploaded". iOS HEIC passes through unconverted (the web can't display it), and files over 15 MB give 500. | Client: compress or convert to JPEG (e.g. `expo-image-manipulator`), as the web does. Backend: optional image `fileFilter` and HEIC rejection or transcoding, and 413 for oversize. | Yes |
| 17 | **Refresh is non-atomic; no reuse detection** | Concurrent refreshes on resume can fork sessions (lenient today). If it is hardened later, a client that races refreshes would be logged out. | Atomic `UPDATE … WHERE revoked_at IS NULL RETURNING user_id`. Optional token families with a short grace window. Native client: single-flight refresh, as the web does, and store tokens in `expo-secure-store`. | Yes, if the grace window is kept |
| 18 | **Rate limits keyed by IP only; login and Google share one 10 per 15 min bucket** | Carrier-grade NAT means many iOS users share an IP, so lockouts are likely at scale. | Key on IP plus normalised email for login, separate Google limiter, consider a shared store (Redis) if scaling beyond one instance. | Yes |
| 19 | **Missing fields for a native UI** | Listing summary and detail have no `status`, so with `userId=` sold and removed listings are indistinguishable. Profiles lack `createdAt`. | Add `status` (and optionally `seller`/`category` on summaries). Adding fields is safe. | Yes (additive) |
| 20 | **No API versioning or min-version signal** | Shipped app binaries can't be force-upgraded when the contract changes. | Keep changes additive; optionally mount the same routers under `/v1` as an alias; add `GET /config` returning `minSupportedAppVersion` plus feature flags (e.g. Turnstile required). | Yes |
| 21 | **`GET /users/me` is not defined** (falls to `/:id`, returns 500) | Easy client mistake. | Use `/auth/me`. Optionally add an alias. | Yes |
| 22 | **Pre-account-hijack via Google auto-link** (§3.8) | Security issue, regardless of client. | When linking to an unverified password account, null `password_hash` (or require a password reset). | Mostly (affects only that edge case) |
| 23 | **Single instance, in-memory WS and rate-limit state; Render free-tier cold starts** | First request after idle can take several seconds, and sockets drop on spin-down. | Client: generous timeouts and retry/backoff, plus `GET /health` for warm-up. Backend: a paid instance, or a Redis pub/sub adapter if scaling out. | Yes |
| 24 | **Account deletion with more than 1000 files** returns 500 | Edge case for App Store-mandated in-app deletion. | Batch `DeleteObjectsCommand` in chunks of 1000. | Yes |
| 25 | **Report reasons**: listing reasons must be exactly `illegal`/`scam`/`inappropriate`/`other` (else 500); user reasons are free text (web uses `harassment`/`scam`/`fake_profile`/`other`) | The native client must reuse the exact strings. | Validate in the handler and return 400 with the allowed list. | Yes |

**Already mobile-friendly, no change needed**:
- Bearer tokens in headers, refresh token in the JSON body, no cookies.
- ISO timestamps and numeric prices.
- Public R2 image URLs.
- In-app account deletion exists (`DELETE /users/me`).
- Endpoints are stateless REST.
