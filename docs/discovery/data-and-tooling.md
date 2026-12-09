# Discovery: data layer and tooling

> **Scope:** read-only discovery of the current two-folder repo (`frontend/` is Vite + React, `backend/` is Express + `pg`), done before converting it to a pnpm monorepo (`apps/web`, `apps/api`, plus a new Expo iOS app).
> **Snapshot:** branch `feat/react-native-ios`, clean working tree, HEAD `81024de` ("Add CI workflow for frontend and backend (#69)").
> **Paths:** relative to the repo root `c:\VS Projects\SoftUni\React\Marketplace IOS`.
> **Not opened:** `.env*` files, including the tracked `backend/.env.example`, `backend/.env.test.example` and `frontend/.env.example`. Env var names come from code and READMEs. No `.env`, `.env.test`, `node_modules/` or `dist/` exists in either app folder on this machine.

## TL;DR

- **Schema:** 13 app tables plus a `schema_migrations` table that the runner creates.
  - Every table uses a uuid PK (`gen_random_uuid()`) except `categories` (identity integer) and `uploaded_files` (text key).
  - Value sets are `text` columns with `CHECK` constraints, not enums. There are no triggers, no `updated_at` columns and no full-text search.
  - Search is an unindexed `ILIKE '%q%'`. The root README's "Full-text search" claim is wrong.
- **Migrations:** a hand-written runner.
  - It finds `migrations/` relative to its own file, so the current directory doesn't matter.
  - Each file runs in its own transaction. There is no lock, checksum or down migration.
  - Migrations are **not** run on deploy.
- **No seed data:** nothing in the repo fills `categories` (only a test helper inserts one row), and nothing creates an admin.
- **Env vars:** 17 backend variables, 11 of which crash the server at startup if missing. 3 frontend `VITE_*` variables. `FRONTEND_ORIGIN` doesn't stop startup, but it is effectively required.
- **Tooling is split between the apps:**
  - TypeScript 5.9 in the API vs 6.0 in the web app; Vitest 2 vs 4.
  - Node is pinned nowhere except CI (22). npm with two separate lockfiles.
  - ESLint 10 flat configs; no Prettier or EditorConfig. CI does not run lint.
- **Biggest risks when moving folders:**
  - CI `working-directory` and npm cache paths.
  - Netlify base directory; Render root directory and build command.
  - `.env` loading that depends on the current directory (`dotenv/config`).
  - Ignored `.env` files left behind in the old folders on other clones.
  - The committed `backend/tsconfig.tsbuildinfo`.
  - How an API built with `rootDir: src` / NodeNext would use shared workspace code.

---

## Data layer

### 1. Schema (`backend/migrations/0001`–`0006`)

#### 1.1 What each migration does

| File | Changes |
| --- | --- |
| `0001_init.sql` | `CREATE EXTENSION IF NOT EXISTS pgcrypto` (for `gen_random_uuid()`; it is also built into PG13+). Creates `users`, `categories`, `listings`, `listing_images`, `messages`, `favorites`, `reports`, `chat_deletes`, `user_reports` and 9 secondary indexes. |
| `0002_refresh_tokens.sql` | `refresh_tokens` and an index on `user_id`. |
| `0003_password_reset_tokens.sql` | `password_reset_tokens` and an index on `user_id`. |
| `0004_uploaded_files.sql` | `uploaded_files` and an index on `user_id`. |
| `0005_email_verification.sql` | `ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT true`, `email_verification_tokens` and an index. Uses `IF NOT EXISTS` throughout. Git history (#53, then the revert in #57, then #58) shows an earlier version was applied and reverted. Comments removed in #66 said the `DEFAULT true` is deliberate: it marks existing users as verified, and new signups insert `false` explicitly. |
| `0006_google_auth.sql` | `users.password_hash DROP NOT NULL` (Google-only accounts have no password) and `ADD COLUMN IF NOT EXISTS google_id text UNIQUE`. |

#### 1.2 Tables (final state)

**`users`**

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | NOT NULL | `gen_random_uuid()` | PK |
| `email` | text | NOT NULL | — | UNIQUE (`users_email_key`). Case-sensitive in the DB; the app lowercases emails before every insert and lookup. |
| `password_hash` | text | **NULL** (since 0006) | — | bcryptjs with 12 rounds (`src/auth/password.ts`). NULL for Google-only users. |
| `name` | text | NULL | — | |
| `city` | text | NULL | — | |
| `avatar_url` | text | NULL | — | R2 public URL or Google picture URL |
| `role` | text | NOT NULL | `'user'` | `CHECK (role IN ('user','admin','banned'))`. Banning is a role value. |
| `created_at` | timestamptz | NOT NULL | `now()` | |
| `email_verified` | boolean | NOT NULL | **`true`** | 0005. Password signups insert `false` (`src/db/users.ts:100`); Google signups insert `true`. |
| `google_id` | text | NULL | — | UNIQUE (0006). Holds the Google `sub`. |

**`categories`**

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | integer | NOT NULL | `GENERATED ALWAYS AS IDENTITY` | PK. Because it is `ALWAYS`, inserting explicit ids needs `OVERRIDING SYSTEM VALUE`. |
| `name` | text | NOT NULL | — | |
| `slug` | text | NOT NULL | — | UNIQUE |

**`listings`**

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | NOT NULL | `gen_random_uuid()` | PK |
| `user_id` | uuid | NOT NULL | — | FK → `users(id)` **ON DELETE CASCADE** |
| `title` | text | NOT NULL | — | |
| `description` | text | NULL | — | |
| `price` | numeric | NULL | — | No precision or scale. Converted to a JS float on read (§3.1). |
| `category_id` | integer | NULL | — | FK → `categories(id)` with **no ON DELETE clause, so NO ACTION**: a category that is in use can't be deleted. |
| `city` | text | NULL | — | |
| `status` | text | NOT NULL | `'active'` | `CHECK (status IN ('active','sold','removed'))` |
| `created_at` | timestamptz | NOT NULL | `now()` | |

**`listing_images`**

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | NOT NULL | `gen_random_uuid()` | PK |
| `listing_id` | uuid | NOT NULL | — | FK → `listings(id)` ON DELETE CASCADE |
| `url` | text | NOT NULL | — | R2 public URL |
| `position` | smallint | NOT NULL | `0` | No unique constraint on `(listing_id, position)` |

**`messages`**

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | NOT NULL | `gen_random_uuid()` | PK |
| `listing_id` | uuid | NOT NULL | — | FK → `listings(id)` ON DELETE CASCADE |
| `sender_id` | uuid | NOT NULL | — | FK → `users(id)` ON DELETE CASCADE |
| `receiver_id` | uuid | NOT NULL | — | FK → `users(id)` ON DELETE CASCADE |
| `body` | text | NOT NULL | — | |
| `created_at` | timestamptz | NOT NULL | `now()` | |
| `read_at` | timestamptz | NULL | — | NULL means unread |

There is no `CHECK (sender_id <> receiver_id)`. Only the route enforces it (`src/messages/routes.ts:61`).

**`favorites`**: PK `(user_id, listing_id)`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `user_id` | uuid | NOT NULL | — | PK part; FK → `users(id)` CASCADE |
| `listing_id` | uuid | NOT NULL | — | PK part; FK → `listings(id)` CASCADE |
| `created_at` | timestamptz | NOT NULL | `now()` | |

**`reports`** (reports against listings): `UNIQUE (listing_id, reporter_id)`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | NOT NULL | `gen_random_uuid()` | PK |
| `listing_id` | uuid | NOT NULL | — | FK → `listings(id)` CASCADE |
| `reporter_id` | uuid | NOT NULL | — | FK → `users(id)` CASCADE |
| `reason` | text | NOT NULL | — | `CHECK (reason IN ('illegal','scam','inappropriate','other'))` |
| `created_at` | timestamptz | NOT NULL | `now()` | |
| `seen` | boolean | NOT NULL | `false` | Admin has opened it |
| `dismissed` | boolean | NOT NULL | `false` | Admin dismissed it (soft delete) |

**`chat_deletes`**: PK `(listing_id, user_id, other_id)`. Per-user soft delete for a conversation: messages created before `deleted_at` are hidden from `user_id` only.

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `listing_id` | uuid | NOT NULL | — | FK → `listings(id)` CASCADE |
| `user_id` | uuid | NOT NULL | — | FK → `users(id)` CASCADE (the user who deleted the chat) |
| `other_id` | uuid | NOT NULL | — | FK → `users(id)` CASCADE (the other participant) |
| `deleted_at` | timestamptz | NOT NULL | `now()` | Updated again on each re-delete |

**`user_reports`** (reports against users): `UNIQUE (reported_id, reporter_id)`

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | NOT NULL | `gen_random_uuid()` | PK |
| `reported_id` | uuid | NOT NULL | — | FK → `users(id)` CASCADE |
| `reporter_id` | uuid | NOT NULL | — | FK → `users(id)` CASCADE |
| `reason` | text | NOT NULL | — | **Free text, no CHECK** (unlike `reports.reason`) |
| `created_at` | timestamptz | NOT NULL | `now()` | |
| `seen` | boolean | NOT NULL | `false` | |
| `dismissed` | boolean | NOT NULL | `false` | |

**`refresh_tokens`**

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | uuid | NOT NULL | `gen_random_uuid()` | PK |
| `user_id` | uuid | NOT NULL | — | FK → `users(id)` CASCADE |
| `token_hash` | text | NOT NULL | — | UNIQUE. SHA-256 hex of 48 random bytes. |
| `expires_at` | timestamptz | NOT NULL | — | Set by the app to now + 30 days |
| `revoked_at` | timestamptz | NULL | — | Set when the token is rotated or on logout |
| `created_at` | timestamptz | NOT NULL | `now()` | |

**`password_reset_tokens`**: same shape as `refresh_tokens`, but uses `used_at` instead of `revoked_at`. Token is 32 random bytes; TTL 1 hour.

**`email_verification_tokens`**: same shape as `password_reset_tokens`. Token is 32 random bytes; TTL 24 hours.

**`uploaded_files`** (tracks R2 objects for the storage quota)

| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `key` | text | NOT NULL | — | PK. Format `<userId>/<uuid>.<ext>`. The public URL is `${R2_PUBLIC_URL}/${key}`. |
| `user_id` | uuid | NOT NULL | — | FK → `users(id)` CASCADE |
| `size_bytes` | bigint | NOT NULL | — | |
| `created_at` | timestamptz | NOT NULL | `now()` | |

There is no FK from `listing_images.url` or `users.avatar_url` to `uploaded_files`. They are linked only by the URL string convention.

**`schema_migrations`** (created by `src/migrate.ts:13-18`, not by a migration file): `filename text PRIMARY KEY`, `applied_at timestamptz NOT NULL DEFAULT now()`.

#### 1.3 Indexes

| Table | Index | Source |
| --- | --- | --- |
| users | PK `id`; UNIQUE `email`; UNIQUE `google_id` (allows multiple NULLs) | implicit |
| categories | PK `id`; UNIQUE `slug` | implicit |
| listings | PK; `listings_user_id_idx (user_id)`; `listings_category_id_idx (category_id)` | 0001 |
| listing_images | PK; `listing_images_listing_id_idx (listing_id)` | 0001 |
| messages | PK; `messages_listing_id_idx`, `messages_sender_id_idx`, `messages_receiver_id_idx` | 0001 |
| favorites | PK `(user_id, listing_id)`; `favorites_listing_id_idx (listing_id)` | 0001 |
| reports | PK; UNIQUE `(listing_id, reporter_id)`; `reports_listing_id_idx (listing_id)` | 0001. The plain index duplicates the UNIQUE index's leading column. |
| chat_deletes | PK `(listing_id, user_id, other_id)` | implicit |
| user_reports | PK; UNIQUE `(reported_id, reporter_id)`; `user_reports_reported_id_idx (reported_id)` | 0001. Same duplication as `reports`. |
| refresh_tokens | PK; UNIQUE `token_hash`; `refresh_tokens_user_id_idx` | 0002 |
| password_reset_tokens | PK; UNIQUE `token_hash`; `password_reset_tokens_user_id_idx` | 0003 |
| uploaded_files | PK `key`; `uploaded_files_user_id_idx` | 0004 |
| email_verification_tokens | PK; UNIQUE `token_hash`; `email_verification_tokens_user_id_idx` | 0005 |
| schema_migrations | PK `filename` | runner |

**Full-text search: none.** There is no `tsvector` column, GIN/GiST index or `pg_trgm`. Search is `title ILIKE '%q%' OR description ILIKE '%q%'`, which scans the whole table.

**Missing indexes** (for reference):
- `reports.reporter_id`, `user_reports.reporter_id`, and `chat_deletes.user_id` / `other_id` as leading columns. User-delete cascades will scan these tables.
- `listings (status, created_at)`, `listings.city`, `listings.price`. The feed query filters and sorts on these.

#### 1.4 Constraints, enums, triggers

- **FK ON DELETE:** every FK is `CASCADE` except `listings.category_id` (NO ACTION). Deleting a user removes:
  - their listings, and through those the listings' images, messages, favorites, reports and `chat_deletes` rows;
  - messages they sent or received, their favorites, reports they filed, `chat_deletes` rows on either side, and `user_reports` on either side;
  - all three token tables and `uploaded_files` rows. The route deletes the user's R2 objects first (`src/users/routes.ts:56-73`).
- **Unique:** `users.email`, `users.google_id`, `categories.slug`, `reports (listing_id, reporter_id)`, `user_reports (reported_id, reporter_id)`, `*_tokens.token_hash`. The app turns duplicate reports (error 23505) into HTTP 409.
- **Allowed-value lists (CHECK on text, no `CREATE TYPE`):**
  - `users.role`: `user | admin | banned`
  - `listings.status`: `active | sold | removed`
  - `reports.reason`: `illegal | scam | inappropriate | other`
  - Constraint names are Postgres defaults (`users_role_check`, `listings_status_check`, `reports_reason_check`, `*_fkey`, `*_key`).
- **Triggers, functions, views:** none. There are no `updated_at` columns and no CHECK on `price >= 0`.

#### 1.5 ER diagram (final schema)

```mermaid
erDiagram
    users {
        uuid id PK
        text email UK
        text password_hash "nullable since 0006"
        text name
        text city
        text avatar_url
        text role "user|admin|banned, default user"
        timestamptz created_at
        boolean email_verified "default true (0005)"
        text google_id UK "nullable (0006)"
    }
    categories {
        integer id PK "identity always"
        text name
        text slug UK
    }
    listings {
        uuid id PK
        uuid user_id FK
        text title
        text description
        numeric price
        integer category_id FK "nullable, NO ACTION"
        text city
        text status "active|sold|removed"
        timestamptz created_at
    }
    listing_images {
        uuid id PK
        uuid listing_id FK
        text url
        smallint position
    }
    messages {
        uuid id PK
        uuid listing_id FK
        uuid sender_id FK
        uuid receiver_id FK
        text body
        timestamptz created_at
        timestamptz read_at "null = unread"
    }
    favorites {
        uuid user_id PK, FK
        uuid listing_id PK, FK
        timestamptz created_at
    }
    reports {
        uuid id PK
        uuid listing_id FK "UK with reporter_id"
        uuid reporter_id FK
        text reason "illegal|scam|inappropriate|other"
        timestamptz created_at
        boolean seen
        boolean dismissed
    }
    chat_deletes {
        uuid listing_id PK, FK
        uuid user_id PK, FK
        uuid other_id PK, FK
        timestamptz deleted_at
    }
    user_reports {
        uuid id PK
        uuid reported_id FK "UK with reporter_id"
        uuid reporter_id FK
        text reason "free text"
        timestamptz created_at
        boolean seen
        boolean dismissed
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }
    password_reset_tokens {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    email_verification_tokens {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    uploaded_files {
        text key PK "userId/uuid.ext"
        uuid user_id FK
        bigint size_bytes
        timestamptz created_at
    }
    schema_migrations {
        text filename PK
        timestamptz applied_at
    }

    users ||--o{ listings : "owns (CASCADE)"
    categories |o--o{ listings : "categorizes (NO ACTION)"
    listings ||--o{ listing_images : "has (CASCADE)"
    listings ||--o{ messages : "thread (CASCADE)"
    users ||--o{ messages : "sends (CASCADE)"
    users ||--o{ messages : "receives (CASCADE)"
    users ||--o{ favorites : "saves (CASCADE)"
    listings ||--o{ favorites : "saved in (CASCADE)"
    listings ||--o{ reports : "reported (CASCADE)"
    users ||--o{ reports : "files (CASCADE)"
    listings ||--o{ chat_deletes : "(CASCADE)"
    users ||--o{ chat_deletes : "deleter user_id (CASCADE)"
    users ||--o{ chat_deletes : "other_id (CASCADE)"
    users ||--o{ user_reports : "reported_id (CASCADE)"
    users ||--o{ user_reports : "reporter_id (CASCADE)"
    users ||--o{ refresh_tokens : "(CASCADE)"
    users ||--o{ password_reset_tokens : "(CASCADE)"
    users ||--o{ email_verification_tokens : "(CASCADE)"
    users ||--o{ uploaded_files : "(CASCADE)"
```

### 2. How migrations run

**Runner: `backend/src/migrate.ts`.** Run with `npm run migrate` (`tsx src/migrate.ts`). It is also compiled to `dist/migrate.js`.

- **Location:** `path.join(__dirname, "..", "migrations")` (`:6-7`). `__dirname` comes from `import.meta.url`, so the path is **relative to the file, not the current directory**. It works from both `src/` (tsx) and `dist/` (node), since both are one level below `backend/`.
- **Tracking:** `CREATE TABLE IF NOT EXISTS schema_migrations (filename PK, applied_at)` (`:13-18`). It reads all applied filenames into a Set.
- **Ordering:** `readdirSync(...).filter(f => f.endsWith(".sql")).sort()` (`:25-27`), a plain string sort. Works because filenames use a 4-digit zero-padded prefix.
- **Transactions:** one checked-out client. For each pending file: `BEGIN` → run the whole file as one simple query (several statements, no parameters) → `INSERT INTO schema_migrations` → `COMMIT`. On error: `ROLLBACK`, rethrow, and `process.exit(1)` (`:35-47`, `:57-60`).
  - Postgres DDL is transactional, so a failed file leaves nothing behind.
  - Statements that can't run inside a transaction would fail (`CREATE INDEX CONCURRENTLY`, `VACUUM`, and before PG12 `ALTER TYPE ... ADD VALUE`).
- **Idempotency:** files already in `schema_migrations` are skipped, so reruns are safe.
  - No checksum, so edits to already-applied files go unnoticed. 0005 was edited after being applied (#66, comments only).
  - No advisory lock, so two concurrent runs could race.
  - No down migrations. Only 0005 and 0006 use `IF NOT EXISTS` defensively.
- **Cleanup:** `client.release()` and `pool.end()` in `finally`.
- **Environment:** imports `./db/pool.js`, which loads `.env` from the **current directory** (`import "dotenv/config"`, `pool.ts:2`). Only `DATABASE_URL` is needed.

**Test runner: `backend/scripts/migrateTest.ts`.** Run with `npm run migrate:test`.

- Calls `config({ path: path.resolve(__dirname, "..", ".env.test") })` (`:7`, relative to the file), then `await import("../src/migrate.js")` (`:9`).
- dotenv doesn't overwrite variables that are already set. When `pool.ts` later runs `dotenv/config`, `.env` only fills in keys that `.env.test` is missing.
- In CI there is no `.env.test`; dotenv quietly does nothing and the job-level `env:` supplies everything.

**Deploy:** Render's build and start commands don't run migrations. Production migrations are manual: run `npm run migrate` with a `.env` that points at the target DB, or `node dist/migrate.js`. The README describes `.env` as "your dev database". Tests run against a Neon branch, which is a one-time snapshot, so `migrate:test` must be run again after every new migration (`backend/README.md:47, 53-61`).

### 3. Query layer (`backend/src/db/*.ts` and the auth token stores)

#### 3.1 Pool (`src/db/pool.ts`)

- `types.setTypeParser(1700, parseFloat)` (`:4`): **NUMERIC is returned as a JS float** everywhere, so prices are floats. BIGINT (OID 20, e.g. `COUNT(*)`) stays a string, which is why the code uses `::int` casts and `Number(...)`.
- `DATABASE_URL` is required and the module throws when imported if it's missing (`:6-10`).
- **SSL** (`:15-20`): `ssl: false` if the URL matches `[?&]sslmode=disable` (CI service container); otherwise `{ rejectUnauthorized: false }` (Neon).
  - Caveat: in `pg` 8.x, settings parsed from the connection string override the explicit config. If the Neon URL contains `sslmode=require`, `pg-connection-string` sets `ssl = {}` (verifying), which replaces `rejectUnauthorized:false`. Recent `pg-connection-string` versions also print a deprecation/security warning for `sslmode=require`. Worth checking in logs.
- No pool tuning: pg defaults apply (`max` 10, `idleTimeoutMillis` 10s, no connection timeout, no `statement_timeout`). `pool.on("error")` only logs.
- No ORM or query builder. All values are passed as `$n` parameters. Dynamic SQL is limited to fixed fragments (WHERE clauses with placeholders, a whitelisted ORDER BY, the admin `banned` filter), so there is no injection risk.
- Express 5 (`^5.2.1`) forwards rejected async handlers to the global error handler (`src/app.ts:38-48`), which returns 500 `{ error: "Internal server error" }`. Constraint violations that aren't caught (CHECK 23514, an invalid uuid cast, a duplicate email in a race) end up as 500s.

#### 3.2 Functions by file

**`db/users.ts`**

| Function | SQL |
| --- | --- |
| `findUserByEmail(email)` | `SELECT * FROM users WHERE email=$1` |
| `findUserById(id)` | `SELECT * ... WHERE id=$1`. Loads `password_hash` into memory; `toPublicUser` strips it from responses. |
| `findPublicUserById(id)` | `SELECT id, name, city, avatar_url AS "avatarUrl", role` |
| `updateOwnProfile(userId, {name, city, avatarUrl})` | `UPDATE` with `COALESCE` for name and avatar, and `city = CASE WHEN $2 THEN $3 ELSE city END` so city can be set to NULL explicitly. `RETURNING` the public profile. |
| `updateUserRole(userId, 'user'\|'banned')` | `UPDATE users SET role ... RETURNING` |
| `deleteUser(userId)` | `DELETE FROM users` (cascades) |
| `createUser({email, passwordHash, name})` | `INSERT ... email_verified=false RETURNING *` |
| `findUserByGoogleId(googleId)` | `SELECT * WHERE google_id=$1` |
| `createGoogleUser({...})` | `INSERT (email, google_id, name, avatar_url, email_verified=true)`; `password_hash` is NULL |
| `linkGoogleId(userId, googleId)` | `UPDATE SET google_id, email_verified=true RETURNING *` |
| `updateUserPassword(userId, hash)` | `UPDATE password_hash` |
| `markEmailVerified(userId)` | `UPDATE email_verified=true` |

**`db/listings.ts`**

| Function | SQL |
| --- | --- |
| `listListings(filters)` | Feed, search, filters and pagination; see §3.3. Two queries: rows, plus a count when `offset===0`. |
| `getListingById(id)` | One query: `listings` LEFT JOIN `categories`, `users`, `listing_images`, with `json_build_object` for `category` and `seller` and `json_agg` of images ordered by position. **Doesn't filter by status**, so removed or sold listings can still be fetched by id. |
| `createListing(input)` | `INSERT ... status 'active' RETURNING id` |
| `updateListing(id, input)` | `UPDATE` all fields, `status = COALESCE($6, status)`. An invalid status hits the CHECK and returns 500. |
| `deleteListing(id)` | `DELETE` (cascades) |
| `getListingOwnerId(id)` | `SELECT user_id` (ownership check) |
| `replaceListingImages(listingId, images)` | `DELETE FROM listing_images WHERE listing_id`, then one multi-row `INSERT` |
| `listActiveCities()` | `SELECT DISTINCT city ... status='active' AND city IS NOT NULL ORDER BY city` |

**`db/messages.ts`**

| Function | SQL |
| --- | --- |
| `listConversations(userId)` | One query built from CTEs: `pair_messages` (adds `other_id`), `visible` (LEFT JOIN `chat_deletes`; hides messages older than `deleted_at`), `latest` (`DISTINCT ON (listing_id, other_id)` ordered by `created_at DESC`), `unread_counts` (`COUNT(*)::int` where `receiver=me AND read_at IS NULL`). Joins the listing (with a correlated subquery for the first image by `position`) and the other user as JSON. Ordered by last message. Unbounded. |
| `getThreadMessages(listingId, userId, otherId)` | Messages between the two users on a listing, newer than the caller's `chat_deletes.deleted_at`, ordered `ASC`. Unbounded, no pagination. |
| `sendMessage(...)` | `INSERT ... RETURNING` |
| `markThreadRead(listingId, receiverId, senderId)` | `UPDATE messages SET read_at=now() WHERE listing, sender, receiver AND read_at IS NULL` |
| `softDeleteChat(...)` | `INSERT INTO chat_deletes ... ON CONFLICT (pk) DO UPDATE SET deleted_at=now()` |
| `listUnread(userId)` | `SELECT listing_id, sender_id FROM messages WHERE receiver_id=$1 AND read_at IS NULL`. One row per unread message; **the client adds them up** for the navbar badge. **Ignores `chat_deletes`**, so it can disagree with `listConversations`. |

**`db/favorites.ts`**
- `listFavoriteIds(userId)`: listing ids ordered by `created_at DESC`.
- `addFavorite`: `INSERT ... ON CONFLICT DO NOTHING`.
- `removeFavorite`: `DELETE`.

**`db/categories.ts`**
- `listCategories()`: `SELECT id, name, slug ORDER BY name`.

**`db/reports.ts`** (listing reports)
- `createListingReport(...)`: `INSERT`. Catches `23505` and returns `{duplicate: true}`. A reason outside the CHECK list causes a 23514 that **isn't caught (500)**; the route accepts any non-empty string.
- `listGroupedListingReports()`: `GROUP BY` listing with `COUNT`, `COUNT FILTER (seen=false)`, `array_agg(DISTINCT reason)` and `MAX(created_at)`, where `dismissed=false`.
- `getListingReportDetail(listingId)`: two sequential queries (the listing, then the reports joined to reporters).
- `markListingReportsSeen` and `dismissListingReports`: bulk `UPDATE`.

**`db/userReports.ts`**: same as `reports.ts`, applied to `user_reports` (`createUserReport`, `listGroupedUserReports`, `getUserReportDetail`, `markUserReportsSeen`, `dismissUserReports`).

**`db/adminUsers.ts`**
- `listUsers(filter, limit, offset)`: `SELECT id, email, role, EXISTS(open user_reports) AS reported ... ORDER BY created_at DESC LIMIT/OFFSET`. The route defaults to `limit` 10 with no maximum.
- `searchUsers(q, filter)`: `email ILIKE '%q%' ... ORDER BY email LIMIT 20`.

**`db/uploadedFiles.ts`**
- `getTotalStorageBytes()`: `SUM(size_bytes)`.
- `recordUploadedFile`: `INSERT ON CONFLICT DO NOTHING`.
- `removeUploadedFiles(keys)`: `DELETE WHERE key = ANY($1)`.
- `listUserFileKeys(userId)`.

**Outside `db/` (these use `pool` directly):**
- `src/auth/refreshTokens.ts`: `issueRefreshToken`, `consumeRefreshToken` (SELECT a valid token, then a separate UPDATE `revoked_at`), `revokeRefreshToken`, `revokeAllRefreshTokensForUser`.
- `src/auth/passwordResetTokens.ts`: `issuePasswordResetToken`, `consumePasswordResetToken`.
- `src/auth/emailVerificationTokens.ts`: `issueEmailVerificationToken`, `consumeEmailVerificationToken`.
- All tokens are random bytes stored as SHA-256 hex.

#### 3.3 Notable queries

- **Feed, search and filters** (`listListings`, `db/listings.ts:44-131`; route `src/listings/routes.ts:47-68`). Query parameters: `q, category, city, min, max, sort, userId, ids, limit, offset`.
  - Status filter: defaults to `status = 'active'`. It is **skipped** when `userId` is given (the profile shows every status) or when `ids` is given (the favorites page passes comma-separated ids; an invalid uuid causes a 500).
  - `q`: `%q%` ILIKE on title OR description. `%` and `_` typed by the user are not escaped.
  - `category`: exact id. `city`: exact, case-sensitive `=`. `min`/`max`: inclusive price range.
  - `sort`: `newest` (default, `created_at DESC`), `oldest`, `price_asc` / `price_desc` (`NULLS LAST`). **No tie-breaker**, so OFFSET paging can repeat or skip rows when sort values are equal.
  - **Pagination:** `LIMIT/OFFSET`. `limit` defaults to **1000** with no maximum; `offset` defaults to 0. The web app uses `PAGE_SIZE = 10` (`frontend/src/features/listings/useListings.ts:32`). Negative or fractional values reach Postgres and return 500.
  - `total` is only computed on the first page (`offset === 0`); otherwise it is `null`. The count reuses the WHERE parameters minus limit and offset (`:121-128`).
  - Images come back as a `json_agg` array through a LEFT JOIN and `GROUP BY l.id`.
- **Unread counts** come from two places: per conversation in SQL (`listConversations.unread_counts`), and raw unread rows (`listUnread`) that the client aggregates. Live updates go over WebSocket: `message:new` and `message:read` via `sendToUser`.
- **N+1:** none in the strict sense. Every list endpoint is a single query (correlated subqueries for the first image and the `reported` EXISTS stay inside SQL). The two report-detail functions run two independent queries one after another.
- **Transactions:** **only `migrate.ts` uses them.** Multi-step writes that are not atomic:
  - `POST /listings`: `createListing` → `replaceListingImages` (DELETE + INSERT). A failure leaves a listing without images.
  - `PUT /listings/:id`: `getListingOwnerId` → `updateListing` → `replaceListingImages`. If the INSERT fails, images are lost.
  - Token consumption is SELECT then UPDATE, which is a **race**: two concurrent refreshes can both succeed with one refresh token. The same applies to reset and verification tokens. A single `UPDATE ... WHERE ... RETURNING user_id` would make it atomic.
  - Register is `findUserByEmail` → `createUser`. A race produces a unique violation (500).
  - `DELETE /users/me`: R2 delete → `removeUploadedFiles` → `deleteUser`, with no transaction.
  - Uploads: the storage cap is checked (`SUM`) before the PUT, so it is a soft cap under concurrency.
- **R2 cleanup is done by the client.** `DELETE /listings/:id` doesn't remove R2 objects or `uploaded_files` rows. The web app calls `DELETE /uploads` afterwards and ignores errors (`frontend/src/features/listings/ListingDetailPage.tsx:78-88`; also `EditListingModal.tsx:266`, `ProfilePage.tsx:157`).
  - `DELETE /uploads` only deletes keys under the caller's own `<userId>/` prefix (`src/uploads/routes.ts:76-80`). **When an admin deletes someone else's listing, the files are left orphaned** and still count toward the quota.
  - The iOS app must repeat this cleanup.

### 4. Seed data

- **There is no seed script or seed migration.** No migration inserts rows, and a repo-wide search for `INSERT INTO categories` or "seed" finds only the test helper.
- **Categories:** only `tests/helpers.ts:17-29` (`ensureTestCategory()` inserts `('Test Category', 'test-category')`). Production categories exist only in the live Neon DB and were added by hand. They are not reproducible from the repo. The web app reads them from `GET /categories` (`frontend/src/lib/listings/listingsApi.ts:129`) and has nothing hard-coded.
- **Admins:** there is no API or script to promote a user. It needs SQL (`UPDATE users SET role='admin'`); tests use `makeAdmin()` (`tests/helpers.ts:95-99`).
- **Follow-up:** a fresh DB (local dev, a new Neon branch, or the iOS app's dev backend) starts with no categories, and listing creation requires `categoryId`. Consider a separate, idempotent seed script (`INSERT ... ON CONFLICT (slug) DO NOTHING`) built from a dump of production `categories`.

### 5. Environment variables

#### Backend (`backend/`)

`.env` is loaded from the **current directory** by `import "dotenv/config"` in `src/index.ts:1`, `src/db/pool.ts:2` and `scripts/getGmailRefreshToken.ts:3`. `.env.test` is loaded relative to the file in `tests/env.setup.ts:7` and `scripts/migrateTest.ts:7`.

"Fatal at boot" means the module throws when imported, and `app.ts` imports every router. That chain is `routes → gmail.ts` and `uploads/users routes → r2.ts`.

| Variable | Required? | Default | Read at (file:line) | Purpose |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | **Required** (fatal at boot) | — | `src/db/pool.ts:6` (throws `:8-10`) | Postgres connection string (Neon). Add `?sslmode=disable` for a local Postgres without SSL (`:15`). Also the only variable `migrate` needs. |
| `PORT` | Optional | `4000` | `src/index.ts:5` | HTTP + WS listen port. Render sets it; the README says not to set it there. CI sets `4001` but tests never listen. |
| `FRONTEND_ORIGIN` | **Effectively required** (no startup check) | none | `src/app.ts:19` (CORS), `src/ws/server.ts:52` (WS Origin check), `src/auth/routes.ts:76` (verify-email link), `:253` (reset-password link) | The single allowed web origin. If unset: `cors({origin: undefined})` falls back to `*`; every browser WS upgrade that sends an Origin is destroyed; email links become `undefined/verify-email?...`. |
| `JWT_SECRET` | **Required** (fatal at boot) | — | `src/auth/jwt.ts:4` | HS256 signing key. Access tokens expire in `15m` (`:17`). Also used to authenticate WS `?token=`. |
| `GMAIL_USER` | **Required** (fatal at boot) | — | `src/email/gmail.ts:4` | Sender address (`From:`) |
| `GMAIL_CLIENT_ID` | **Required** (fatal at boot) | — | `src/email/gmail.ts:12`; `scripts/getGmailRefreshToken.ts:5` | OAuth client for the Gmail API (HTTPS, not SMTP) |
| `GMAIL_CLIENT_SECRET` | **Required** (fatal at boot) | — | `src/email/gmail.ts:20`; `scripts/getGmailRefreshToken.ts:6` | Same |
| `GMAIL_REFRESH_TOKEN` | **Required** (fatal at boot) | — | `src/email/gmail.ts:28` | Obtained with `npm run get-gmail-token`, which runs a local OAuth server on `http://localhost:3000/oauth2callback` (`scripts/getGmailRefreshToken.ts:7, 61`) |
| `GOOGLE_CLIENT_ID` | Required for Google sign-in (read lazily) | — | `src/auth/google.ts:7` | Audience for Google ID-token verification. If missing, `verifyGoogleIdToken` throws and the route returns **401** ("Invalid Google credential"); boot is not affected. Same value as the web's `VITE_GOOGLE_CLIENT_ID`. **The iOS app will produce ID tokens for an iOS client ID, which has a different audience**, so this check needs to accept several IDs. |
| `TURNSTILE_SECRET_KEY` | Optional | unset = off | `src/middleware/requireTurnstile.ts:9`, `src/turnstile/routes.ts:8`, `src/turnstile/verify.ts:13` | Cloudflare Turnstile secret. If blank, `/turnstile/verify` returns success and `requireTurnstile` (on `POST /auth/register` and `/auth/login`) lets every request through. **If set, native clients must send `turnstileToken`** on login and register. |
| `R2_ACCOUNT_ID` | **Required** (fatal at boot) | — | `src/storage/r2.ts:4` | Builds the endpoint `https://<id>.r2.cloudflarestorage.com` (`:45`), region `auto` |
| `R2_ACCESS_KEY_ID` | **Required** (fatal at boot) | — | `src/storage/r2.ts:12` | S3 credentials |
| `R2_SECRET_ACCESS_KEY` | **Required** (fatal at boot) | — | `src/storage/r2.ts:20` | S3 credentials |
| `R2_BUCKET_NAME` | **Required** (fatal at boot) | — | `src/storage/r2.ts:28` | Bucket |
| `R2_PUBLIC_URL` | **Required** (fatal at boot) | — | `src/storage/r2.ts:36` (trailing `/` removed) | Public base URL for image URLs; also used to map URLs back to keys on delete |
| `R2_STORAGE_LIMIT_GB` | Optional | `9.5` | `src/uploads/routes.ts:17-18` | Total storage cap (`Number(x) \|\| 9.5`, so `0` or an invalid value means 9.5). Upload returns 507 when exceeded. The per-file limit of 15 MB is hard-coded (`:16`). |
| `NODE_ENV` | Optional | — | `src/middleware/rateLimit.ts:3` | `test` turns off all four rate limiters. Vitest sets `NODE_ENV=test` when it isn't already set. |

Behaviour that isn't controlled by env: `app.set("trust proxy", 1)` (`src/app.ts:15`) so rate limits see the real client IP behind Render's proxy. CORS allows only the one origin string.

#### Frontend (`frontend/`, `import.meta.env`)

Values are baked in when Vite builds. There is no `vite-env.d.ts` / `ImportMetaEnv` type declaration, so every read is cast with `as string`.

| Variable | Required? | Default | Read at (file:line) | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | **Required** | none | `src/lib/api/client.ts:9`, `src/lib/auth/authApi.ts:1`, `src/lib/ws/wsClient.ts:4` | Base URL for REST, joined as `${API_URL}/path`, so no trailing slash. The WS URL is made by replacing a leading `http` with `ws`. `wsClient.ts` calls `.replace` when the module loads, so **if the variable is missing the app crashes at import time**. |
| `VITE_GOOGLE_CLIENT_ID` | Optional | unset = button hidden | `src/components/GoogleSignInButton/GoogleSignInButton.tsx:4` (checked at `:60`, `:109`) | Google Identity Services client ID |
| `VITE_TURNSTILE_SITE_KEY` | Optional | unset = gate and widgets skipped | `src/components/RobotCheckGate/turnstileScript.ts:1`; used in `RobotCheckGate.tsx:7`, `TurnstileWidget.tsx:32,61,92`, `features/auth/Login.tsx:47`, `features/auth/Register.tsx:36` | Turnstile site key that pairs with `TURNSTILE_SECRET_KEY` |

**CI env** (`.github/workflows/ci.yml:55-71`, backend job only): `DATABASE_URL` (service container, `sslmode=disable`), `PORT=4001`, `FRONTEND_ORIGIN=http://localhost:5173`, `JWT_SECRET`, dummy `GMAIL_*`, dummy `R2_*` (`R2_PUBLIC_URL=https://pub-dummy.r2.dev`), dummy `GOOGLE_CLIENT_ID`. `TURNSTILE_SECRET_KEY` and `R2_STORAGE_LIMIT_GB` are not set. The frontend job sets no `VITE_*`. The build still works, and the unit tests never import `wsClient`.

**Possible leak in tests:** `tests/env.setup.ts` loads `.env.test`, and then `pool.ts` runs `dotenv/config`, which loads `.env` from the current directory for any keys that are **missing** from `.env.test`. If a developer's `.env` has `TURNSTILE_SECRET_KEY` and `.env.test` doesn't define it (even as an empty value), Turnstile switches on during tests and register/login tests fail with 400. I couldn't check this without opening `.env.test.example`.

---

## Tooling

### 6. Package manager, Node, TypeScript

- **Package manager:** npm. Each app has its own `package-lock.json` (`lockfileVersion: 3`). There is no root `package.json`, no workspaces, no `packageManager` field and no `.npmrc`.
- **Node version:** there is **no `engines` field, no `.nvmrc` or `.node-version`**, and no Volta config.
  - CI uses `node-version: 22` (`ci.yml:25, 78`).
  - `frontend/README.md:9` says "Node.js 18 or newer", **which is out of date**. Engine ranges in the lockfiles:
    - vite 8.0.14, @vitejs/plugin-react 6.0.2 and rolldown 1.0.2 need `^20.19.0 || >=22.12.0`
    - eslint 10.x needs `^20.19.0 || ^22.13.0 || >=24`
    - react-router-dom 7.16.0 needs `>=20`
    - vitest 4.1.10 needs `^20 || ^22 || >=24`
  - The practical minimum is **Node 20.19 or 22.13**.
  - Netlify and Render use their platform default Node versions.
- **Resolved versions (from the lockfiles):**

| Package | backend | frontend |
| --- | --- | --- |
| typescript | 5.9.3 (`^5.7.2`) | 6.0.3 (`~6.0.2`) |
| vitest | 2.1.9 (`^2.1.8`, brings in vite 5.4.21) | 4.1.10 (`^4.1.10`, **listed under `dependencies`**, not devDependencies) |
| vite | (5.4.21, through vitest) | 8.0.14 |
| eslint / typescript-eslint | 10.10.0 / 8.70.0 | 10.4.0 / 8.60.0 |
| @types/node | 22.20.1 | 24.12.4 |
| tsx | 4.23.5 | — |
| express / pg / dotenv | 5.2.1 / 8.22.0 / 16.6.1 | — |
| react / react-router-dom | — | 19.2.6 / 7.16.0 |

- **Both apps are `"type": "module"`** (ESM).

**`backend/tsconfig.json`** (a single project, built with `tsc -b`):
- `target ES2022`, `lib ["ES2022"]`, `module NodeNext`, `moduleResolution NodeNext`, so relative imports must end in **`.js`**, and they do.
- `strict: true`, `esModuleInterop`, `skipLibCheck`, `forceConsistentCasingInFileNames`, `resolveJsonModule`.
- `outDir dist`, `rootDir src`, `include ["src"]`.
- **Not set:** `types` (so every `@types/*` is included automatically), `verbatimModuleSyntax`, `isolatedModules`, `composite`/`incremental`, `references`, `paths`/`baseUrl`, `declaration`, `sourceMap`, `noUncheckedIndexedAccess`.
- **`tests/`, `scripts/` and `vitest.config.ts` are outside `include`, so `tsc` never type-checks them.** tsx and vitest run them with types stripped and no checking.
- Because `outDir=dist` and `rootDir=src`, `tsc -b` writes its buildinfo to `dist/../tsconfig.tsbuildinfo`, which is `backend/tsconfig.tsbuildinfo` (see §12).

**`frontend/tsconfig.json`** is a solution-style file: `files: []` plus `references` to `./tsconfig.app.json` and `./tsconfig.node.json`. The build is `tsc -b && vite build`.
- **`tsconfig.app.json`** (`include ["src"]`, which also covers the `*.test.ts` files):
  - `target es2023`, `lib ["ES2023","DOM"]`, `module esnext`, `moduleResolution bundler`, `types ["vite/client"]`.
  - `allowImportingTsExtensions`, **`verbatimModuleSyntax: true`**, `moduleDetection force`, `noEmit`, `jsx react-jsx`.
  - `noUnusedLocals`, `noUnusedParameters`, **`erasableSyntaxOnly: true`** (no enums, namespaces or parameter properties), `noFallthroughCasesInSwitch`, `skipLibCheck`.
  - `tsBuildInfoFile ./node_modules/.tmp/tsconfig.app.tsbuildinfo`.
  - **There is no explicit `strict`.** TypeScript 6.0 made `strict` default to `true`, so the app should be strict in practice. Confirm with `npx tsc --showConfig -p tsconfig.app.json`. Under TS 5.x the same file would be non-strict.
- **`tsconfig.node.json`:** same flags but `lib ["ES2023"]`, `types ["node"]`, and `include ["vite.config.ts"]` **only**. `vitest.config.ts` isn't type-checked.
- Imports have no extensions (bundler resolution). There are no `paths` aliases; all imports are relative.

### 7. Lint and format

Both apps use ESLint 10 flat config (`eslint.config.js`, ESM) with `defineConfig` and `globalIgnores` from `eslint/config`. Both run `npm run lint` = `eslint .`. Neither is type-aware (no `parserOptions.project`).

- **`backend/eslint.config.js`:**
  - Ignores `dist`.
  - `files: ['**/*.ts']`.
  - `extends: [js.configs.recommended, tseslint.configs.recommended]`.
  - `globals: globals.node`.
  - Rules:
    - `no-empty: ['error', { allowEmptyCatch: true }]`
    - `@typescript-eslint/no-unused-vars: ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }]`
  - Added in #68.
- **`frontend/eslint.config.js`:**
  - Ignores `dist`.
  - `files: ['**/*.{ts,tsx}']`, which includes `vite.config.ts` and `vitest.config.ts`, linted with browser globals.
  - `extends: [js.configs.recommended, tseslint.configs.recommended, reactHooks.configs.flat.recommended (eslint-plugin-react-hooks ^7.1.1), reactRefresh.configs.vite (eslint-plugin-react-refresh ^0.5.2)]`.
  - `globals: globals.browser`.
  - Rules: `no-empty` with `allowEmptyCatch: true`.
- **Not present anywhere:** Prettier, EditorConfig, Biome, husky, lint-staged or commitlint.
- **CI doesn't run lint** (§9).
- The org tooling standard (Node 24, Biome instead of ESLint/Prettier) isn't followed yet. The monorepo move is a natural point to decide; doing so is outside this report.

### 8. Tests

**Backend: integration tests with Vitest 2.1.9 + Supertest against a real Postgres.**
- `backend/vitest.config.ts`:
  - `environment: "node"`
  - `setupFiles: ["./tests/env.setup.ts"]`
  - `testTimeout: 20000`, `hookTimeout: 20000`
  - **`fileParallelism: false`** (files share one DB)
  - Default include pattern, which matches `tests/*.test.ts`.
- `tests/env.setup.ts` loads `../.env.test` relative to the file, then `vi.mock("../src/email/gmail.js")` replaces `sendEmail` with a resolved `vi.fn()`.
- `tests/helpers.ts`:
  - `resetDatabase()` runs `TRUNCATE chat_deletes, user_reports, reports, favorites, messages, listing_images, listings, uploaded_files, password_reset_tokens, refresh_tokens, users RESTART IDENTITY CASCADE`.
    - `email_verification_tokens` isn't listed but is cleared through CASCADE from `users`.
    - `categories` and `schema_migrations` are kept.
    - Called in `beforeEach`.
  - `ensureTestCategory()`.
  - `registerTestUser()`: registers through the API, takes the token from the mocked email HTML, confirms it through `/auth/verify-email/confirm`, and returns the access and refresh tokens.
  - `makeAdmin()`.
- Tests import `app` directly (`supertest(app)`). No port is opened and the WebSocket server isn't started. `auth.test.ts` also mocks `../src/auth/google.js`. The pool is never closed explicitly.
- **Prerequisite:** the DB in `.env.test` has had `npm run migrate:test` run against it.
- **Commands:** `npm test` (`vitest run`), `npm run test:watch`.
- **Counts:** 2 files, **38 tests**.
  - `tests/auth.test.ts` has 26: register 4, login 3, Google 6, email verification 4, `/auth/me` 3, refresh 2, logout 1, password reset 3.
  - `tests/listings.test.ts` has 12: CRUD, ownership, 404, numeric price, city filter.
  - Not covered (per the README): favorites, messages, uploads, admin/reports, WebSocket.

**Frontend: unit tests with Vitest 4.1.10, pure logic only.**
- `frontend/vitest.config.ts`: `environment: "node"`, `include: ["src/**/*.test.ts"]`. No setup files, no jsdom, no component tests.
- Mocks use `vi.mock` and `vi.stubGlobal` (`fetch`, `localStorage`).
- **Commands:** `npm test`, `npm run test:watch`.
- **Counts:** 4 files, **29 tests**: `src/lib/api/client.test.ts` 13, `src/lib/auth/tokenStorage.test.ts` 5, `src/lib/authErrors.test.ts` 4, `src/lib/format.test.ts` 7.

### 9. CI (`.github/workflows/ci.yml`)

- **Triggers:** `push` to `main`, and every `pull_request`. Concurrency group `ci-${workflow}-${ref}` with `cancel-in-progress: true`.
- **Job `frontend`** ("Frontend (test · build)"):
  - `ubuntu-latest`, `defaults.run.working-directory: frontend`.
  - Steps: `actions/checkout@v4` → `actions/setup-node@v4` (`node-version: 22`, `cache: npm`, `cache-dependency-path: frontend/package-lock.json`) → `npm ci` → `npm test` → `npm run build`. No `VITE_*` env.
- **Job `backend`** ("Backend (test · build)"):
  - `working-directory: backend`.
  - Service `postgres:16` (`POSTGRES_USER/PASSWORD=postgres`, `POSTGRES_DB=marketplace_test`, port `5432:5432`, health check `pg_isready -U postgres` every 10s, 5 retries).
  - Job env listed in §5.
  - Steps: checkout → setup-node 22 (npm cache, `backend/package-lock.json`) → `npm ci` → `npm run migrate:test` → `npm test` → `npm run build`.
- **Not done:**
  - lint
  - type-checking of backend `tests/` and `scripts/`
  - path filters (both jobs run on every change)
  - artifacts and deploy steps (Netlify and Render deploy on their own from git)
- The jobs run in parallel with no dependency between them.
- The root README's roadmap still says "no automated test run on push/PR yet" (`README.md:72`). That is out of date since #69.

### 10. Deployment

- **Netlify (frontend):** live at `https://marketplacec2c.netlify.app/`. Configured only in the Netlify UI; there is no `netlify.toml`.
  - From `frontend/README.md:125-131` and `README.md:64`: base directory `frontend`, build command `npm run build`, publish directory `frontend/dist` (or `dist` relative to the base).
  - Env vars: `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`. The README **leaves out `VITE_TURNSTILE_SITE_KEY`**. Changes need a "Clear cache and deploy site".
  - `frontend/public/_redirects` holds `/*    /index.html   200` (SPA fallback). Vite copies `public/` into `dist/`.
- **Render (backend):** configured only in the dashboard; there is no `render.yaml`.
  - From `backend/README.md:75-84`: New > Web Service, **Root Directory `backend`**, build `npm install && npm run build`, start `npm start` (`node dist/index.js`).
  - Every env var from the table, except `PORT`, which Render provides.
  - Free tier sleeps after about 15 minutes idle (cold starts).
  - WebSockets are served by the same service at `/ws` (upgrade handled in `src/ws/server.ts`).
  - Migrations aren't part of the deploy.
- **Neon (Postgres):** the production DB through `DATABASE_URL`, with SSL (§3.1). Tests use a **Neon branch**, which is a snapshot taken when it is created, so migrations must be applied to it separately with `migrate:test`. The production Postgres version isn't recorded anywhere; CI uses 16.
- **Cloudflare R2:** S3-compatible client (`@aws-sdk/client-s3`), endpoint built from `R2_ACCOUNT_ID`.
  - Uploads: `multer.memoryStorage`, 15 MB per file. Key `<userId>/<uuid>.<ext>`, and the extension comes from the original filename (defaults to `jpg`).
  - Public URL `R2_PUBLIC_URL/key`.
  - Total cap 9.5 GB, just under R2's 10 GB free tier.
- **Email:** Gmail API over HTTPS with OAuth2, because Render's free tier blocks SMTP.
- **Bot check:** Cloudflare Turnstile, optional.
- **IaC:** none. No Terraform, `render.yaml`, `netlify.toml`, Dockerfile or docker-compose. All platform settings live in dashboards.

### 11. Points from the READMEs

- **`backend/README.md`:**
  - **Setup:** copy `.env.example` → `.env`, `npm install`, `npm run migrate`, `npm run dev` (port 4000, REST + `/ws`, `tsx watch`).
  - **Scripts:** `dev`, `build` (type-check and compile to `dist/`), `start`, `migrate`, `migrate:test`, `get-gmail-token`, `test`, `test:watch`. `lint` exists in `package.json` but isn't listed.
  - **Adding a migration:** use the next number; run both `migrate` and `migrate:test`; never edit an applied migration. Forgetting `migrate:test` causes 500s in tests ("`registerTestUser` failing with 'Internal server error' almost always means this").
  - **Testing:** a separate DB is mandatory (a Neon branch). `.env.test` keeps dummy R2/Gmail values because every router validates its config at import.
  - **Render** steps (§10). The Google client ID needs the frontend origins under "Authorized JavaScript origins". The Gmail OAuth client needs `http://localhost:3000/oauth2callback` as a redirect URI.
- **`frontend/README.md`:**
  - Node 18+ (out of date, §6). `.env` example values `VITE_API_URL=http://localhost:4000`, `VITE_GOOGLE_CLIENT_ID`, `VITE_TURNSTILE_SITE_KEY`.
  - Scripts `dev`, `build`, `preview`, `lint`, `test`. Tests are pure logic only.
  - Layout is by feature (`components/`, `features/`, `lib/`), with the Context + Provider + Hook pattern.
  - Netlify settings (§10).
- **Root `README.md`:**
  - Already calls the repo a "monorepo" (two folders, no workspace tooling). Includes a demo account (`test@test.com`).
  - "Full-text search" is wrong (it's ILIKE). "CI – no automated test run yet" is out of date.
  - The deployment section repeats the Netlify and Render settings, so it needs updating after the move.

### 12. Git

- **No root `.gitignore`.**
- **`backend/.gitignore`:** `node_modules`, `dist`, `.env`, `.env.test`. It doesn't ignore `*.tsbuildinfo`, `.env.local`, `.env.production` or logs.
- **`frontend/.gitignore`** (Vite default): logs and `*.log`, `node_modules`, `dist`, `dist-ssr`, `*.local` (covers `.env.local`), `.env`, `.vscode/*` except `extensions.json`, `.idea`, `.DS_Store`, etc. `.env.production` and `.env.development` are **not** ignored.
- **Tracked env templates:** `backend/.env.example`, `backend/.env.test.example`, `frontend/.env.example`.
- **`backend/tsconfig.tsbuildinfo` is tracked and not ignored** (`git check-ignore` matches nothing). It was added in #66 and updated in #69.
  - Content: about 958 bytes, a non-incremental `tsc -b` buildinfo (`{"root":[...36 lowercased ./src paths...],"version":"5.9.3"}`), generated on Windows (hence the lowercase paths).
  - `tsc -b` uses this file to decide whether the project is up to date. A committed copy can make a fresh clone on a case-insensitive filesystem skip emitting `dist/`. On Linux (CI, Render) the lowercased root paths probably don't match and force a rebuild.
  - Either way it's build output and should be ignored (`*.tsbuildinfo`) and removed with `git rm --cached`.
  - The frontend's buildinfo goes to `node_modules/.tmp/`, which is already ignored.
- **`docs/`** contains empty folders `adr/`, `architecture/`, `discovery/`, `product/`, `research/`. They're untracked because git doesn't track empty directories.

---

### 13. Monorepo migration notes (`frontend/` → `apps/web`, `backend/` → `apps/api`, pnpm workspace)

**Checked and safe:** the two apps never import each other's code. The only cross-reference is a string in `scripts/getGmailRefreshToken.ts:11` ("backend/.env"). Every bare import in both apps is declared in that app's own `package.json`, so pnpm's strict `node_modules` won't expose undeclared dependencies. No `package.json` script calls `npm run`, so the scripts need no changes for pnpm.

| # | Risk | Where | How to keep it working |
| --- | --- | --- | --- |
| 1 | **CI paths and npm** | `ci.yml:17-19, 36-38` (`working-directory: frontend\|backend`), `:23-29, 76-82` (`cache: npm`, `cache-dependency-path: */package-lock.json`, `npm ci`) | Add `pnpm/action-setup@v4` (reads `packageManager`) before `actions/setup-node@v4` with `cache: pnpm` and `cache-dependency-path: pnpm-lock.yaml`. Run `pnpm install --frozen-lockfile` once; in the api job, `--filter <api>...` avoids installing Expo dependencies. Then set `working-directory: apps/api` / `apps/web` and use `pnpm run migrate:test\|test\|build`, or use `pnpm --filter`. The Postgres service and env block stay as they are. Fix the comment at `ci.yml:56` that points to `src/db/pool.ts`. Optional: path filters, a lint job, a mobile typecheck job. |
| 2 | **Two lockfiles become one; versions may drift** | `*/package-lock.json` | Create `pnpm-lock.yaml` at the root. `pnpm import` may not merge two per-package npm lockfiles, so expect a fresh resolution and compare key versions with the table in §6 (all ranges are `^`, except `typescript ~6.0.2`). Delete both `package-lock.json` files. Move web's `vitest` to `devDependencies`. Consider a pnpm `catalog:` for typescript, vitest, eslint and @types/node. |
| 3 | **Netlify base directory** | Netlify UI (base `frontend`, publish `frontend/dist`); `frontend/README.md:127-129`; `README.md:64` | Point it at `apps/web`. Either use base `/` with package directory `apps/web`, build `pnpm --filter <web> build` and publish `apps/web/dist`, or keep base `apps/web` and confirm Netlify finds the workspace root and pnpm. Record this in a `netlify.toml`. `_redirects` moves with `public/` and still ends up in `dist/`. Pin Node (`NODE_VERSION` or `.nvmrc`) and pnpm (`packageManager`). Add an ignore-build rule so commits that only touch mobile or api don't redeploy web. Add `VITE_TURNSTILE_SITE_KEY` to the docs. |
| 4 | **Render root directory and build command** | Render dashboard (root `backend`, build `npm install && npm run build`, start `npm start`); `backend/README.md:79-81`; `README.md:65` | Root directory `apps/api`. Build, for example `corepack enable && pnpm install --frozen-lockfile --filter <api>... && pnpm run build`; check pnpm/corepack availability on Render. The start command `node dist/index.js` doesn't change (cwd is `apps/api`). Render only auto-deploys on changes inside the root directory, so add build filters for `pnpm-lock.yaml` and `packages/**` if the api uses shared packages. Consider a `render.yaml`. Production migrations are still manual. |
| 5 | **`.env` loading depends on the current directory** | `import "dotenv/config"` at `src/index.ts:1`, `src/db/pool.ts:2`, `scripts/getGmailRefreshToken.ts:3` | `pnpm --filter`, `pnpm -C apps/api` and turbo run scripts inside the package directory, so this keeps working. It breaks if anything starts api code from the repo root (a root script like `tsx apps/api/src/index.ts`, or a root-level Vitest `projects` run). Either keep commands scoped to the package, or load explicitly, e.g. `config({ path: fileURLToPath(new URL("../.env", import.meta.url)) })` or `node --env-file`. `.env.test` loading (`tests/env.setup.ts:7`, `scripts/migrateTest.ts:7`) is relative to the file and safe. |
| 6 | **Ignored local files are left behind on other clones** | `backend/.env`, `backend/.env.test`, `frontend/.env`, `node_modules/`, `dist/` | On the machine doing the move, `git mv frontend apps/web` renames the folder on disk, so ignored files usually move with it (check). On every other clone, `git pull` moves only tracked files, so the old `backend/` and `frontend/` folders remain with `.env*`, `node_modules` and `dist`. Tell collaborators to move their `.env` files and delete the old folders. |
| 7 | **Finding `migrations/`** | `src/migrate.ts:6-7` | Relative to the file: `<file dir>/../migrations`. This works unchanged as long as `migrations/` stays next to `src/` and `dist/` in `apps/api`. Update it if migrations move to a `packages/db`, or if the api is bundled to a different depth (e.g. `dist/server/index.js`). |
| 8 | **`tsc -b` and shared code** | `backend/tsconfig.json` (`rootDir: src`, `include: ["src"]`, NodeNext, no `references` or `composite`); `frontend/tsconfig.json` references `./tsconfig.app.json` and `./tsconfig.node.json` | The web references are relative and move intact. The api **can't import a shared package's `.ts` source**: files outside `rootDir` are a compile error, and `node dist/index.js` can't run TS from a dependency. Give shared packages (e.g. API types for web and mobile) their own build (`composite: true`, plus `references` from api, or `exports` pointing at built JS with `.js` extensions for NodeNext). Web (Vite) and Expo (Metro) can use the TS source directly. If a root solution `tsconfig.json` is added, reference `apps/web` and `apps/api`. |
| 9 | **Committed `tsconfig.tsbuildinfo`** | `backend/tsconfig.tsbuildinfo` | Don't carry it into `apps/api`. Add `*.tsbuildinfo` to the root `.gitignore` and `git rm --cached` it (see §12 for why it can skip emitting `dist/`). |
| 10 | **Vitest config paths and versions** | `backend/vitest.config.ts` (`setupFiles: ["./tests/env.setup.ts"]`, `fileParallelism: false`); `frontend/vitest.config.ts` (`include: ["src/**/*.test.ts"]`) | Paths resolve from each config's directory, so per-package runs keep working. `vi.mock("../src/...")` paths are relative to the test files and also safe. A root Vitest `projects` config needs **one** Vitest version (api is on 2.x, web on 4.x), so upgrade api first, keep `fileParallelism: false` (one shared DB), and set each project's `root` to its package. |
| 11 | **ESLint** | per-app `eslint.config.js` with `globalIgnores(['dist'])` | Per-package `pnpm -r lint` keeps working. ESLint 10 looks for the config starting from each file's directory, so a root run would pick up the nearest config, but ESLint must be installed where it runs. The Expo app needs its own config (e.g. `eslint-config-expo`). This is also the point to decide on the org's Biome standard. |
| 12 | **Node and pnpm not pinned** | none today; CI 22; `frontend/README.md:9` says 18+ | Add a root `.nvmrc`/`.node-version` (the org default is Node 24; the minimum that works is 20.19 or 22.13), `engines`, and `"packageManager": "pnpm@<ver>"`. Use them in CI (`node-version-file`), Netlify and Render. Check the Node minimum for the chosen Expo SDK. |
| 13 | **TypeScript versions differ** | api 5.9.3, web 6.0.3 | Expo SDK templates pin their own TS version (check; probably 5.9.x). If api moves to TS 6, add `"types": ["node"]`, because TS 6 defaults `types` to `[]` and api relies on automatic `@types` inclusion. A shared package should compile under the lowest TS version in use; align with a catalog. |
| 14 | **React duplication with Expo** | web has react 19.2.6; Expo pins its own React / React Native pair | Isolated pnpm installs tolerate two React versions. Hoisting (`node-linker=hoisted`, which some Expo/RN setups need depending on the SDK) can cause duplicate-React "invalid hook call" errors. Check the Expo monorepo guide for the chosen SDK before setting `.npmrc`; `node-linker` applies to the whole workspace. |
| 15 | **Hard-coded paths in docs and messages** | `README.md:9, 50-51, 58-59, 64-65`; `frontend/README.md:4, 10, 127-129`; `backend/README.md:4-6, 79`; `scripts/getGmailRefreshToken.ts:11`; `ci.yml:56` | Update links (`../frontend` → `../web`, etc.) and the deployment instructions. |
| 16 | **No root `.gitignore`** | — | Add one for root `node_modules/`, `*.tsbuildinfo`, `.env*` with `!*.example`, `.turbo/`, and the Expo entries (`.expo/`, `ios/` and `android/` if using CNG, `*.jks`, `*.p8`, `*.p12`, `*.mobileprovision`). The per-app `.gitignore` files keep working after the move because their patterns are relative to their own folder. |
| 17 | **Package names in filters** | `frontend/package.json` `"name": "marketplace-c2c"`, `backend/package.json` `"name": "marketplace-c2c-api"` | Choose the final names (e.g. `@marketplace/web`, `@marketplace/api`) before writing `--filter` commands into CI, Netlify and Render. |
| 18 | **API assumptions the iOS client will hit** (not caused by the move, but related) | `FRONTEND_ORIGIN` at `src/app.ts:19`, `src/ws/server.ts:52`, `src/auth/routes.ts:76, 253`; `GOOGLE_CLIENT_ID` audience at `src/auth/google.ts:30-33`; Turnstile at `requireTurnstile.ts`; WS auth via `?token=` | Native `fetch` ignores CORS. If the iOS WebSocket sends an `Origin` other than `FRONTEND_ORIGIN`, the upgrade is destroyed; check on a device. Expo web dev (`localhost:8081`) would be rejected. Email verify and reset links point to web routes, so mobile needs universal links or a web fallback. Google ID tokens from an iOS client ID won't match a single `audience`. With Turnstile on, native login and register get 400s. R2 image cleanup after deleting a listing must be done by the client (§3.3). |

**Couldn't verify here:**
- Contents of the `.env*.example` files (not opened by instruction).
- Netlify and Render dashboard settings beyond what the READMEs say.
- Neon's Postgres version and whether all six migrations are applied in production.
- The production `categories` rows.
