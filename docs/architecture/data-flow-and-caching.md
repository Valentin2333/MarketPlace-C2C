# Data flow and caching

> All server data goes through TanStack Query 5 via `@marketplace/api-client/query`. This doc defines the query keys, freshness, invalidation, optimistic updates, the offline and mutation policy (§7), retries and 429 handling (§8), and the Render cold-start UX (§12).
> The WebSocket writes into the same cache ([realtime.md](realtime.md)). Only a small allowlist of public data is persisted to disk.
> Status: **Accepted** ([ADR 0003](../adr/0003-tanstack-query-and-client-state.md)). Values marked *tune* are starting points to adjust after measuring.

## 1. Overview

```mermaid
flowchart LR
    SCR["Feature screen"] --> HK["hooks and queryOptions<br>@marketplace/api-client/query"]
    HK --> QC["QueryClient cache"]
    QC <--> PER["Persister<br>AsyncStorage native · localStorage web"]
    HK --> CORE["api-client core<br>fetch · timeout · single-flight refresh<br>zod parse · ApiError"]
    CORE --> TS["tokenStore<br>platform/secure-store"]
    CORE -- "HTTPS JSON" --> API["Express API"]
    WS["Realtime client<br>api-client"] -- "WSS events" --> RTL["data/realtime<br>applyRealtimeEvent"]
    API -- "WSS" --> WS
    RTL --> QC
    NET["NetInfo"] --> OM["onlineManager"]
    APP["AppState"] --> FM["focusManager"]
    OM --> QC
    FM --> QC
```

| Piece | Lives in | Responsibility |
|---|---|---|
| Core client | `packages/api-client/src/` | `createApiClient({ baseUrl, tokenProvider, timeoutMs, onEvent })`. Endpoint functions with route templates; `ApiError` ([error-handling.md](error-handling.md) §2); single-flight refresh; zod parsing with `@marketplace/shared` schemas ([api-contract.md](api-contract.md) §4). |
| Query layer | `packages/api-client/src/query/` (`/query` entry) | `queryKeys` factory (§3), `queryOptions` builders, query and mutation hooks with their invalidation (§5), `applyRealtimeEvent` (§10) |
| App glue | `apps/mobile/src/data/` | Client instance wired to `tokenStore` and `/config`, `QueryClient` defaults (§2), persister (§11), realtime lifecycle, warm-up (§12), session snapshot |

## 2. QueryClient defaults

| Option | Value | Why |
|---|---|---|
| `queries.staleTime` | 30 s; per key in §4 | Avoid refetch storms on tab switches |
| `queries.gcTime` | 10 min; **24 h for persisted keys** | TanStack's persist docs say `gcTime` must be ≥ the persister `maxAge`, or restored data is dropped |
| `queries.retry` | `(n, e) => isRetryable(e) && n < 3` | §8 |
| `queries.retryDelay` | Full-jitter exponential, honours `retryAfterMs` | §8 |
| `queries.networkMode` | `"online"` (default) | Queries pause offline and keep showing cached data (`screen-inventory.md` §1, Offline row) |
| `queries.refetchOnWindowFocus` | `true` (driven by `focusManager` ← AppState). `false` for infinite feeds (§9). | |
| `queries.refetchOnReconnect` | `true`; `false` for infinite feeds (§9) | |
| `queries.throwOnError` | `false` | Screens render `ErrorState` from `error`. Boundaries are for render crashes only ([error-handling.md](error-handling.md) §3). |
| `mutations.retry` | `0`; exceptions in §8 | |
| `mutations.networkMode` | `"always"`, so writes fail fast; `"online"` only for the queueable keys in §7 | A non-queueable write must never sit silently paused |
| `QueryCache.onError` / `MutationCache.onError` | Breadcrumb or Sentry per error kind; default toast for mutations unless `meta.handlesError` | [error-handling.md](error-handling.md) §4 |
| Screen focus | `useRefetchOnFocus(query)` built on expo-router `useFocusEffect` for INB-01, FAV-01 and SEL-01 | Tabs stay mounted, so AppState focus alone misses tab switches (`screen-inventory.md` §1, Refreshing row) |

## 3. Query-key factory

```ts
// packages/api-client/src/query/keys.ts (illustrative)
export const queryKeys = {
  config: () => ["config"] as const,
  auth: { me: () => ["auth", "me"] as const },
  categories: () => ["categories"] as const,
  listings: {
    all: () => ["listings"] as const,
    cities: () => ["listings", "cities"] as const,
    feed: (f: FeedFilters) => ["listings", "feed", normalizeFilters(f)] as const,
    detail: (id: string) => ["listings", "detail", id] as const,
    byUser: (userId: string) => ["listings", "byUser", userId] as const,
    byIds: (ids: readonly string[]) => ["listings", "byIds", ids] as const,
  },
  favorites: { ids: () => ["favorites", "ids"] as const },
  users: { detail: (id: string) => ["users", "detail", id] as const },
  messages: {
    conversations: () => ["messages", "conversations"] as const,
    unread: () => ["messages", "unread"] as const,
    thread: (listingId: string, otherId: string) => ["messages", "thread", listingId, otherId] as const,
  },
  blocks: () => ["blocks"] as const,
  admin: { /* see table */ },
} as const;
```

`normalizeFilters` trims `q`, drops empty values and fixes the key order, so equal filters give an equal key.

**Page size (lead decision 19):** every listings and admin-users request sends `limit=20` explicitly. The app never relies on the API's default `limit` (1000 for `/listings`, 10 for `/admin/users`).

| Key | Endpoint | Notes | Screens |
|---|---|---|---|
| `['config']` | `GET /config` (BC-11) | A 404 means "all features false" (older server) | SYS-01, SYS-05 Update required, all feature gates |
| `['auth','me']` | `GET /auth/me` | Enabled when signed in. Seeds the SecureStore session snapshot (§11). | SYS-01, PRO-01, PRO-03 |
| `['categories']` | `GET /categories` | | BRW-02, SEL-02/03/04 |
| `['listings','cities']` | `GET /listings/cities` | | BRW-02, SEL-02, PRO-02 |
| `['listings','feed', filters]` | `GET /listings?q&category&city&min&max&sort` | Infinite. Uses `pagination=cursor&limit=20` when `/config.features.cursorPagination` (BC-09), else `limit=20&offset=N` (§9). | BRW-01 |
| `['listings','detail', id]` | `GET /listings/:id` | Not fetched for non-UUID ids (`flows.md` §22) | BRW-03, SEL-03, INB-02 header |
| `['listings','byUser', userId]` | `GET /listings?userId=&sort=newest&limit=20` | Infinite, same paging as the feed. Doesn't rely on the server's default `limit` of 1000 (`frontend.md` §13.3). | SEL-01, BRW-06 |
| `['listings','byIds', ids]` | `GET /listings?ids=<≤20 ids>&limit=20` | One key per chunk of 20 favourite ids, in favourites order | FAV-01 |
| `['favorites','ids']` | `GET /favorites` | `select` → `Set<string>` for hearts | Hearts everywhere, FAV-01 |
| `['users','detail', id]` | `GET /users/:id` | | BRW-05, BRW-06, INB-02 |
| `['messages','conversations']` | `GET /messages/conversations` | | INB-01 |
| `['messages','unread']` | `GET /messages/unread` | The raw response has one row per unread message. `select` → `{ byThread: Record<"listingId::senderId", number>, threads: number }`. `threads` is the Inbox tab badge. | Tab badge, INB-01, INB-02 |
| `['messages','thread', listingId, otherId]` | `GET /messages/:listingId/:otherId` | With `cursorPagination`: infinite, `?limit=20&before=<cursor>` (BC-09, page size 20 like every list, lead decision 19). Otherwise the full thread, wrapped as a single page so the shape stays the same. | INB-02 |
| `['blocks']` | `GET /users/me/blocks` (BC-22) | Enabled only when `features.userBlocking` | PRO-04, block states |
| `['admin','reports']` | `GET /admin/reports` | Admin only (`enabled: isAdmin`) | ADM-01, PRO-01 badge |
| `['admin','reports', listingId]` | `GET /admin/reports/:listingId` | | ADM-02 |
| `['admin','userReports']` | `GET /admin/user-reports` | | ADM-01, PRO-01 badge |
| `['admin','userReports', userId]` | `GET /admin/user-reports/:userId` | | ADM-03 |
| `['admin','messageReports']` | `GET /admin/message-reports` (BC-23) | When `features.messageReports` | ADM-01 Messages segment |
| `['admin','messageReports', reportId]` | `GET /admin/message-reports/:reportId` (BC-23) | | ADM-04 |
| `['admin','users', filter]` | `GET /admin/users?filter=all\|banned&limit=20&offset=N` | Infinite, offset | ADM-01 Users |
| `['admin','users','search', q, filter]` | `GET /admin/users/search?q&filter` | `q` ≥ 2 chars, debounced 300 ms. The server returns a fixed 20 (no `limit` param). | ADM-01 search |

## 4. Freshness

| Key | `staleTime` | `gcTime` | Extra refetch triggers | Persisted (§11) |
|---|---|---|---|---|
| `config` | 5 min (matches `Cache-Control: max-age=300`, BC-11) | 24 h | Launch, foreground | Yes |
| `auth.me` | 60 s | 10 min | Foreground when the last check was > 60 s ago (`flows.md` §2) | No (snapshot in SecureStore instead) |
| `categories` | 24 h | 24 h | — | Yes |
| `listings.cities` | 1 h | 24 h | After create/update/delete listing | Yes |
| `listings.feed` | 30 s | 10 min (default-feed key: 24 h) | Pull to refresh, "New listings" pill | First page of the default feed only |
| `listings.detail` | 60 s | 10 min | Screen focus | No |
| `listings.byUser` | 30 s | 10 min | SEL-01 focus | No |
| `listings.byIds` | 60 s | 10 min | FAV-01 focus | No |
| `favorites.ids` | 5 min | 24 h | Login, foreground | Yes |
| `users.detail` | 5 min | 10 min | — | No |
| `messages.conversations` | 0 | 10 min | INB-01 focus, WS gap recovery | No |
| `messages.unread` | 30 s | 10 min | Foreground, WS gap recovery, polling fallback | No |
| `messages.thread` | 30 s | 5 min | WS gap recovery, polling fallback | No |
| `blocks` | 5 min | 10 min | — | No |
| `admin.*` | 30 s | 5 min | `report:new` (WS), ADM-01 focus | No |

## 5. Invalidation matrix

| Mutation | Endpoint | Direct cache writes | Invalidate (prefix match) |
|---|---|---|---|
| Create listing | `POST /listings` (client duplicate check on ambiguous failure, §7; `flows.md` §10) | — | `listings.feed`, `listings.byUser(me)`, **`listings.cities`**. The web's facets cache never refreshes; invalidating cities fixes that. |
| Update listing | `PUT /listings/:id` | — | `listings.detail(id)`, `listings.feed`, `listings.byUser(me)`, `listings.byIds`, `listings.cities` |
| Delete listing (owner or admin) | `DELETE /listings/:id` | `removeQueries(listings.detail(id))`; drop the id from `favorites.ids` | `listings.feed`, `listings.byUser`, `listings.byIds`, `listings.cities`, `messages.conversations`; admin: `admin.reports` |
| Favorite add / remove | `POST` / `DELETE /favorites/:listingId` | Optimistic `favorites.ids` (§6) | `listings.byIds` on settle (`flows.md` §14) |
| Send message | `POST /messages/:l/:o` | Optimistic bubble in `messages.thread(l,o)`, replaced by the server message (§6) | `messages.conversations` |
| Mark thread read | `PATCH /messages/:l/:o/read` | `messages.unread`: drop `l::o` rows; conversation row `unread = 0` (a count) | `messages.unread` on settle |
| Delete chat | `DELETE /messages/:l/:o` only. **No implicit `PATCH …/read` first** (lead decision 9: no "Seen" side effect). | Remove the row from `messages.conversations`; `removeQueries(messages.thread(l,o))` | `messages.unread`, `messages.conversations`. The badge is corrected server-side by BC-27; until it is deployed the badge can over-count deleted chats, exactly as on the web today. |
| Report listing / user / message | `POST /listings/:id/reports`, `POST /users/:id/reports`, `POST /messages/:messageId/reports` (BC-23) | — | — (admins get `report:new`) |
| Block / unblock (**Proposed**, BC-22) | `POST` / `DELETE /users/:id/block` | `blocks` add/remove | `messages.conversations`, `messages.unread`, `messages.thread` (predicate `otherId === id`), `listings.feed`, `users.detail(id)` |
| Profile update | `PATCH /users/me` | `setQueryData(auth.me, user)` and update the SecureStore snapshot. Fixes the web's stale user (`frontend.md` §13.3). | `users.detail(me)`, `listings.detail` (predicate `seller.id === me`) |
| Avatar change | `POST /uploads` → `PATCH /users/me {avatarUrl}` → `DELETE /uploads` (old, best-effort) | Same as profile update | Same as profile update |
| Delete account | `DELETE /users/me` | Same as logout | — |
| Login, verify, Google, Apple, account switch | `/auth/*` | If the user id differs from the snapshot: `queryClient.clear()` + `persister.removeClient()`. Then `setQueryData(auth.me)`. | `config`, `favorites.ids` |
| Logout | `POST /auth/logout` (best-effort) | `queryClient.clear()` + `persister.removeClient()`; clear tokens and snapshot; stop WS | — |
| Admin ban / unban | `PATCH /users/:id/role` | `users.detail(id).role` | `admin.users`, `admin.userReports` |
| Admin mark seen | `PATCH /admin/{reports\|user-reports\|message-reports}/:id/seen` | List row `unseenCount=0` (optimistic) | That list on settle |
| Admin dismiss | `DELETE /admin/{reports\|user-reports\|message-reports}/:id` | Remove the row; `removeQueries(detail)` | That list |

## 6. Optimistic updates

| Mutation | `onMutate` | Success | Error |
|---|---|---|---|
| Favorite add/remove | `cancelQueries(favorites.ids)`, snapshot, toggle the id; Selection haptic. Serialised per listing with the mutation option `scope: { id: "favorite:" + listingId }`. | Invalidate `listings.byIds` | Roll back + error haptic + toast. A 404 (BC-10), or a 500 from the FK error on older servers, means the listing is gone: remove it from all caches and toast `gone.listing` (`flows.md` §14). |
| Mark thread read | Zero the thread's unread rows and the conversation's `unread` flag | — | Roll back silently, log a breadcrumb |
| Send message | Append `{ id: tmpId, status: "sending", body, sender_id: me, created_at: now }`. `tmpId` is a client UUID per attempt (local id only; ready for BC-17 later). | Replace the temp bubble with the server message. If a WS echo (BC-05) already added the server id, drop the temp bubble instead. | Ambiguous failure (timeout, network lost after sending): run the **duplicate check** (§7) before showing Retry. Definite failure: mark the bubble `failed` ("Not delivered · Retry", `copy:chat.notSent`); for 400 `CONTENT_REJECTED` (BC-24), put the text back in the composer |

```mermaid
sequenceDiagram
    participant UI as INB-02 composer
    participant QC as Query cache
    participant AC as api-client
    participant API
    participant WS as Realtime
    UI->>QC: append temp bubble, id tmp-uuid, status sending
    UI->>AC: send body, local id tmp-uuid
    AC->>API: POST /messages/l/o
    par echo may arrive first
        API-)WS: message:new to sender sockets, BC-05
        WS->>QC: append if server id not present
    and HTTP response
        API-->>AC: 201 message
        AC->>QC: replace temp with server message, or drop temp if id exists
    end
    Note over UI,API: On timeout or lost connection, first refetch the thread or wait for the echo. A message of mine with the same body created after the attempt started means sent. Otherwise the bubble shows Retry
```

## 7. Mutation policy and offline queue

The product rule is that writes are **disabled while offline** (`screen-inventory.md` §1). The queue below doesn't change what the user sees. It covers two cases: writes the app makes **automatically**, and favourite toggles that were already in flight when the connection dropped. Both are idempotent.

| Mutation | Offline at start | Connection lost mid-flight | Survives restart | Duplicate protection |
|---|---|---|---|---|
| Favorite add / remove | Blocked: toast `offline.action` (`flows.md` §14) | **Paused, resumed on reconnect** | Yes | Set-to-state. A duplicate POST or DELETE has no extra effect (*verify* in contract tests). |
| Mark thread read (automatic on INB-02) | **Queued** | Paused, resumed | Yes | Naturally idempotent |
| Admin mark seen (automatic on ADM-02/03/04) | **Queued** | Paused, resumed | Yes | Naturally idempotent |
| Send message | Bubble goes straight to `failed` | Duplicate check first: refetch `messages.thread(l,o)` (or wait up to 5 s for the BC-05 echo) and look for **my** message with the **identical body** created after the attempt started. Found → mark sent. Not found → `failed` bubble + Retry (a new POST). | **No.** Failed bubbles live only in memory because message bodies never touch disk (§11). | Client duplicate check. `Idempotency-Key` (BC-17) is roadmap (lead decision 8). |
| Create listing | Publish disabled, form kept | Ambiguous failure (timeout or network error after sending): `GET /listings?userId=<me>&sort=newest&limit=5`. Same title and price created in the last 10 min → treat as success. Otherwise the Retry banner re-sends the **same body** (`flows.md` §10). A 5xx goes straight to the Retry banner. | Orphan photo URLs are persisted and deleted on next launch | Client duplicate check (lead decision 8). Publish is disabled while a request is in flight. |
| Edit listing (`PUT`, full replace) | Save disabled | 1 retry on timeout, then a banner | No | `PUT` is idempotent |
| Everything else (delete listing/chat/account, report, block, profile, auth) | Disabled | Fails fast, error shown | No | — |

| Mechanism | Detail |
|---|---|
| Queueable keys | `["favorites","toggle"]`, `["messages","markRead"]`, `["admin","markSeen"]`. These use `networkMode: "online"`; all other mutations use `"always"`. |
| Restart survival | `queryClient.setMutationDefaults(key, { mutationFn })` is registered for each queueable key **before** the cache is restored. Functions can't be serialised, so the defaults supply them. `PersistQueryClientProvider onSuccess={() => queryClient.resumePausedMutations()}`. |
| What gets persisted | `shouldDehydrateMutation: m => m.state.isPaused && QUEUEABLE.has(m.options.mutationKey[0])`. Variables are ids only (no PII). |
| Create listing | Upload first: compress → `POST /uploads` × n → **one** `POST /listings` with `images`. This removes the web's create-then-upload-then-update orphan and duplicate bug (`frontend.md` §13.3). |

```mermaid
flowchart TD
    A["Write requested"] --> B{"Automatic and queueable?<br>mark read, mark seen"}
    B -->|"yes"| Q["networkMode online<br>pauses offline, persisted, resumed"]
    B -->|"no"| C{"Online now?"}
    C -->|"no"| D["Blocked in UI<br>copy offline.action"]
    C -->|"yes"| E["Send. networkMode always"]
    E --> F{"Outcome"}
    F -->|"2xx"| G["Success"]
    F -->|"lost connection, favourites"| Q
    F -->|"timeout or lost connection on create or send"| H["Duplicate check<br>recent listings or refetched thread"]
    H -->|"found"| G
    H -->|"not found"| R["Retry banner or failed bubble<br>user tap re-sends the same body"]
    F -->|"other error"| I["Fail fast<br>error-handling.md"]
```

## 8. Retries, backoff and 429

| Error kind ([error-handling.md](error-handling.md) §1) | Queries | Mutations |
|---|---|---|
| `network` (online), `timeout` | Up to 3 retries | 0. Exception: idempotent writes (`PUT /listings/:id`, `PATCH …/read`, favourites `POST`/`DELETE`) get 1 retry on timeout. Create listing and send message never auto-retry; they run the duplicate check (§7). |
| `server` 502 / 503 / 504 | Up to 3 retries | Same as above |
| `server` 500 on GET | Up to 3 retries | 0 |
| `rate_limited` 429 | Retry once after `retryAfterMs`, only if ≤ 30 s; otherwise show the error | **Never auto-retried.** Auth forms show `error.rateLimited` with an mm:ss countdown and disable submit until it ends. |
| `unauthorized` 401 | Not a retry. api-client refreshes once (single-flight) and replays the request once ([auth.md](auth.md)). | Same |
| Any other 4xx, `contract` | 0 | 0 |
| `offline` | Paused (`networkMode`), not retried | §7 |

| Rule | Value |
|---|---|
| Backoff | Full jitter: `delay = random(0, min(30 000, 1 000 × 2^attempt))` ms |
| `Retry-After` | When present, `delay = max(retryAfterMs, jitter)`. Fallback: `RateLimit-Reset`. If neither header is readable, show the server message without a countdown. |
| Header visibility | Native fetch can always read the headers. The web preview can read them only once BC-01 exposes `Retry-After`, `RateLimit-Reset` and `RateLimit-Remaining` via CORS. |
| Where 429 happens | Only `/auth/login`, `/auth/google`, `/auth/register`, `/auth/password-reset/request`, `/auth/verify-email/resend` and `/turnstile/verify` are rate-limited (`backend.md` §8), so 429 is a form concern |
| Cold start | Timeouts while the server is waking don't use up retries (§12) |
| Supersedes | `flows.md` §23 assumed "reads auto-retry once"; this section allows up to 3 |

## 9. Infinite queries

| List | Page param | `getNextPageParam` | Notes |
|---|---|---|---|
| Feed BRW-01, byUser SEL-01/BRW-06 (cursor mode) | `{ cursor: string \| null }` | `last.nextCursor ?? undefined` | BC-09 keyset `(created_at, id)` or `(price, id)` gives no duplicates or gaps |
| Same lists (offset fallback) | `{ offset: number }` | `loaded < total ? offset + 20 : undefined` | New inserts shift offsets, so `select` **de-duplicates by id** across pages |
| Thread INB-02 | `{ before: string \| null }` | `last.nextCursor ?? undefined` (older messages) | Pages hold ascending messages; the display list is the pages reversed and flattened |
| Admin users | `{ offset }` | `page.users.length === 20 ? offset + 20 : undefined` | |
| Favorites FAV-01 | chunk index | `index + 1 < chunks.length ? index + 1 : undefined` | Chunks of 20 ids from `favorites.ids` |

| Rule | Detail |
|---|---|
| No auto refetch of the feed | TanStack refetches **every loaded page** of an infinite query in sequence. The feed therefore sets `refetchOnWindowFocus: false` and `refetchOnReconnect: false`. Pull to refresh and the "New listings" pill call `resetQueries(feedKey)`, which refetches page 1 only. |
| `maxPages` | Not used in v1. It needs `getPreviousPageParam`, and the cursor API has no backward cursor. FlashList recycling keeps 10+ pages cheap. *tune* |
| "New listings" pill | WS `listing:new` sets a `newListingsAvailable` flag in `src/data/realtime`. It's skipped for listings this device created in the last 60 s. Tap → `resetQueries`, scroll to top, clear the flag. Guests don't connect the WS ([realtime.md](realtime.md) §3), so they rely on pull to refresh. |
| Load-more failure | Inline row `copy:error.loadMore`. Loaded pages are never replaced (`screen-inventory.md` §1). |
| Chat list | FlashList v2 has two documented patterns: `inverted`, and `maintainVisibleContentPosition: { startRenderingFromBottom: true }` (https://shopify.github.io/flash-list/docs/usage, checked 2026-12-09). Default to `inverted` with newest-first data, and confirm in a device spike. "Load earlier" fetches the next `before` page. |

## 10. WebSocket → cache (summary)

[realtime.md](realtime.md) §6 has the details, and `applyRealtimeEvent(queryClient, event, ctx)` in `/query` implements them.

| Event | Cache effect |
|---|---|
| `listing:new` | Sets the "New listings" flag; no refetch |
| `message:new` (incoming) | Append to the cached thread (dedupe by id); bump or invalidate `messages.conversations`; add an unread row unless the thread is focused (then mark read) |
| `message:new` (echo of my own, BC-05) | Append to the thread if absent; bump the conversation row |
| `message:read` | Set `read_at` on my messages in that thread ("Sent" → "Seen") |
| `report:new` | Invalidate the matching `admin.*` list (and its detail if cached) |
| Socket (re)open | Gap recovery: invalidate conversations, unread, active threads and admin lists |

## 11. Offline and persistence

| Concern | Wiring |
|---|---|
| Online state | `onlineManager.setEventListener(set => NetInfo.addEventListener(s => set(s.isConnected !== false)))` in `src/platform/network`. On web, TanStack's default listens to the browser `online`/`offline` events. |
| Focus | `focusManager.setEventListener(set => AppState.addEventListener("change", s => set(s === "active")))` on native. On web, the browser visibility default. |
| Persister | `PersistQueryClientProvider` + `createAsyncStoragePersister({ storage, key: "mp-query-cache", throttleTime: 1000, serialize })`. `storage` is AsyncStorage on native and a promise wrapper over `localStorage` on web (`src/platform/storage`). Packages come from the same TanStack 5.108.x line via the pnpm catalog. |
| `buster` | `${appVersion}:${runtimeVersion}:${CACHE_SCHEMA_VERSION}`. A new binary, an OTA with a new fingerprint, or a manual schema bump discards the cache ([ADR 0016](../adr/0016-eas-update-runtime-version-policy.md)). |
| `maxAge` | 24 h |
| Allowlist | `shouldDehydrateQuery: q => q.state.status === "success" && q.meta?.persist === true` |
| Default feed | Custom `serialize` trims the persisted default-feed entry to its **first page**, so restarts show the grid immediately |

| Persisted | Not persisted, and why |
|---|---|
| `config`, `categories`, `listings.cities`, first page of the default feed (`sort=newest`, no filters), `favorites.ids` | `auth.me`: holds the email. A minimal snapshot `{ id, role, name, avatarUrl }` goes to SecureStore instead (SYS-01 renders from it). |
| Paused queueable mutations (§7) | `messages.*`: message bodies and counterpart names stay off disk |
| | `blocks`, `admin.*`, `users.*`: personal or moderation data |
| | `listings.detail`: may embed seller data. Offline detail works only from the in-memory cache. |

| Event | Action |
|---|---|
| Logout, account deletion, refresh 401 (session ended), user id differs at login | `queryClient.clear()` + `persister.removeClient()` + clear the snapshot |
| Ban detected (SYS-02) | Same as logout once the user taps Log out. Until then, queries stop because screens unmount. |
| First launch after install | Keychain may survive uninstall: clear tokens and snapshot (`flows.md` §1) |

## 12. Render cold start

The demo API runs on Render free. It spins down after 15 idle minutes and takes "about one minute" to wake. Neon suspends compute after 5 idle minutes (`stack-and-hosting.md` §7; [ADR 0013](../adr/0013-demo-hosting.md)).

```mermaid
sequenceDiagram
    participant App
    participant W as data/warmup
    participant API as API on Render
    App->>W: launch, or foreground after more than 10 min idle
    W->>API: GET /health?deep=1, timeout 60 s
    Note over W: older servers ignore deep=1 and answer /health
    alt answer within 4 s
        API-->>W: 200
    else still pending at 4 s
        W->>App: serverWaking = true
        App->>App: skeletons + caption copy coldStart
        API-->>W: 200 within 60 s
        W->>App: serverWaking = false, refetch active queries
    else no answer at 60 s
        W->>App: ErrorState error.timeout + Try again, flows.md section 1
    end
```

| Setting | Value |
|---|---|
| Splash (SYS-01) | Held for **at most 3 s** (lead decision 4). The app starts from the cached user (the SecureStore session snapshot `{ id, role, name, avatarUrl }`, §11) and revalidates `GET /auth/me` in the background, so a 30–60 s Render wake never freezes the splash. A `banned` role in the snapshot renders SYS-02 at once; a ban found by the background check swaps to SYS-02 then. |
| Default request timeout | 15 s (`AbortController` in api-client). `flows.md` §23 and `journeys.md` E9 use the same values. |
| Timeout while `serverWaking` | 60 s, for every request. These timeouts don't use up retries. |
| Caption | `copy:coldStart` ("Waking up the server") once any request has been pending for 4 s (`screen-inventory.md` §1), shown over skeletons after the splash has gone |
| Give up | 60 s → `ErrorState` (E9) with Try again, which re-runs the warm-up |
| Warm-up triggers | App launch; foreground after > 10 min since the last successful response (*tune*) |
| `deep=1` | Wakes Neon as well as Render (BC-16). A 503 `degraded` keeps `serverWaking` on and polls every 5 s until 60 s have passed. |
