# Realtime (WebSocket) on mobile

> One WebSocket per signed-in, foregrounded, online app. The access token is refreshed before every (re)connect. Reconnects use jittered backoff (1 s → 30 s), and a generation counter means stale sockets can't deliver duplicate events.
> Events write straight into the TanStack Query cache. Every (re)open triggers gap recovery, and three failed connects in a row switch to polling.
> Status: **Accepted** ([ADR 0014](../adr/0014-realtime-on-mobile.md)). Server-side pieces are BC-03…BC-06 and BC-23 ([backend-changes.md](backend-changes.md)).

## 1. Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Connecting: signed in and foreground and online
    Connecting --> Open: OPEN
    Connecting --> Backoff: CLOSE or handshake error
    Connecting --> Stopped: token refresh returned 401
    Open --> Backoff: CLOSE 1001 1006 1011 1012
    Open --> Connecting: CLOSE 4401, first time
    Open --> Stopped: CLOSE 4403 or second 4401
    Backoff --> Connecting: timer fires
    Backoff --> Degraded: third failure in a row
    Degraded --> Connecting: timer fires, polling stays on
    Open --> Paused: APP_BACKGROUND
    Backoff --> Paused: APP_BACKGROUND
    Degraded --> Paused: APP_BACKGROUND
    Paused --> Connecting: APP_FOREGROUND
    Open --> Offline: NET_OFFLINE
    Backoff --> Offline: NET_OFFLINE
    Degraded --> Offline: NET_OFFLINE
    Offline --> Connecting: NET_ONLINE
    Open --> Idle: AUTH_CHANGED signed out
    Backoff --> Idle: AUTH_CHANGED signed out
    Stopped --> Idle: AUTH_CHANGED
```

| State | Meaning | Polling (§8) |
|---|---|---|
| `Idle` | Guest, or signed out | Off |
| `Connecting` | Refresh the token if needed (§5), then open the socket | Off (Degraded keeps it on) |
| `Open` | Events flowing. Gap recovery has run (§7). | Off |
| `Backoff` | Waiting for the next attempt (§4) | Off |
| `Degraded` | 3 failed connects in a row (`flows.md` §15e, E11). Still retrying on the backoff timer. | **On** |
| `Paused` | App in background. Socket closed with 1000. | Off |
| `Offline` | NetInfo says no connection | Off (queries pause too) |
| `Stopped` | 4403 (banned, BC-06 + BC-19), or the session ended. Waits for the auth state to change. | Off |

**Background:** the socket closes as soon as AppState becomes `background`. `inactive` (Control Center, system sheets) is ignored. There is no grace period: JS timers don't run once iOS suspends the app, so a grace timer can't be relied on (`flows.md` §15e follows this).

## 2. Events (server → client)

Frames are text JSON `{ "event": string, "payload": object }`. The client sends nothing; every write goes through REST (`backend.md` §5). Schemas live in `@marketplace/shared` (`src/schemas/ws.ts`).

| Event | Payload | Schema | Who receives it | Cache effect (§6) |
|---|---|---|---|---|
| `listing:new` | `{ listingId }` | `listingNewEventSchema` | All sockets | Set the "New listings" flag; no refetch |
| `message:new` | `{ listingId, message: { id, sender_id, receiver_id, body, created_at, read_at } }` | `messageNewEventSchema` (reuses `messageSchema`) | The receiver's sockets; also the sender's after BC-05 | Thread append, conversation bump, unread or mark read |
| `message:read` | `{ listingId, readerId }` | `messageReadEventSchema` | The other party's sockets | `read_at` on my messages → "Seen" |
| `report:new` | `{ kind: "listing", listingId }` \| `{ kind: "user", reportedId }` \| `{ kind: "message", reportId }` (BC-23) | `reportNewEventSchema` (discriminated on `kind`) | Admin sockets | Invalidate the matching `admin.*` list and detail |

| Parsing rule | Behaviour |
|---|---|
| Envelope | `wsFrameSchema` (`{ event: string, payload: unknown }`). Non-JSON frames are dropped. |
| Unknown `event` | Ignored, so newer servers can add events |
| Payload fails its schema | Dropped. One Sentry warning per event type per session, with the schema name and issue paths only ([error-handling.md](error-handling.md) §5). |

## 3. Connection policy

| Condition | Connect? |
|---|---|
| Guest | **No.** Guests use pull to refresh. The web connects anonymously to get `listing:new`; the iOS guest feed doesn't get the "New listings" pill. |
| Signed in + foreground + online | Yes, exactly one socket |
| Background, offline, banned (SYS-02), signed out | No |

| Server capability (`/config.features`) | URL | Protocols |
|---|---|---|
| `wsStrictAuth: true` (BC-06 deployed) | `${EXPO_PUBLIC_WS_URL}/ws?strict=1` | `["bearer", accessToken]`. The token stays out of proxy logs. |
| `wsStrictAuth` false, or `/config` missing | `${EXPO_PUBLIC_WS_URL}/ws?strict=1&token=<accessToken>` (servers without BC-06 ignore `strict`) | none |

Request the `bearer` subprotocol **only** when the server says it supports it. A browser (and, by the same rule, React Native) fails the handshake when it asks for a subprotocol the server doesn't echo back.

**Native origin:** before BC-03, the server only accepts `Origin` equal to `FRONTEND_ORIGIN`. The iOS socket's `Origin` may be rejected (`backend.md` §4, verify on device). If so, it fails with 1006 and ends up in `Degraded` (polling) until BC-03 ships.

## 4. Reconnect and backoff

| Parameter | Mobile | Web app today |
|---|---|---|
| First delay | 1 s | 1 s |
| Growth | ×2 with **full jitter**: `random(0, min(30 s, 1 s × 2^n))` | ×2, no jitter |
| Cap | **30 s** | 15 s (`frontend.md` §6) |
| Reset | After 30 s of stable `Open` (not on `onopen`, so flapping servers don't reset it) | On `onopen` |
| Immediate attempt | On `APP_FOREGROUND` and `NET_ONLINE` (counter reset) | — |
| Switch to Degraded | 3 consecutive failures | — |

| Close code | Typical cause | Action |
|---|---|---|
| 1000 | We closed it (background, logout, user switch) | None |
| 1001 | Server going away (deploy, Render restart; `stack-and-hosting.md` §7) | Backoff |
| 1006 | Network drop, rejected handshake (origin before BC-03), heartbeat termination (BC-04) | Backoff |
| 1011 / 1012 | Server error / restart (Fly-style proxies send 1012) | Backoff |
| 4401 `token_invalid` (BC-06, strict) | Token expired or invalid at connect | Force a refresh, reconnect at once. A second 4401 in a row → session-expired flow ([auth.md](auth.md)), `Stopped`. |
| 4403 `forbidden` (BC-06 + BC-19) | Banned user | `Stopped`; refetch `/auth/me` → SYS-02 |
| Any code while signed out | — | No reconnect |

**One socket only (fixes the web duplicate-socket race, `frontend.md` §6):** every `connect()` increments `generation`. Handlers capture their own generation and return early if it's no longer current. The old socket's listeners are removed before `close(1000)`, so its late `onclose` can't null the new socket or schedule another connect.

## 5. Token before every (re)connect

| Step | Detail |
|---|---|
| `getFreshAccessToken({ minValiditySec: 120 })` | From api-client. Shares the HTTP single-flight refresh, so a WS refresh and a 401 refresh never race. |
| Expiry check without clock skew | When a token is stored, api-client records `receivedAt`. It treats the token as expiring at `receivedAt + (exp − iat)`, read from the decoded payload (base64url decode only, no signature check). Device clock errors therefore don't matter. |
| Why | The server checks the token **once**, at connect. In non-strict mode an expired token silently connects as anonymous and gets no `message:*` events (`backend.md` §5, gap #3). |
| After connect | The server never re-checks expiry, so an open socket outlives its 15-minute token. Ban latency is covered by `/auth/me` on foreground and by 4403 on the next connect. |
| Refresh fails with 401 | `Stopped` + session-expired flow. Network failure → `Backoff`. |

```mermaid
sequenceDiagram
    participant LC as data/realtime
    participant AC as api-client
    participant API
    participant WS as WS server
    participant QC as Query cache
    LC->>AC: getFreshAccessToken, min 120 s
    alt token expires within 120 s
        AC->>API: POST /auth/refresh, single-flight
        API-->>AC: new access and refresh tokens
    end
    AC-->>LC: access token
    LC->>WS: open /ws?strict=1, generation g
    WS-->>LC: open
    LC->>QC: gap recovery, invalidate conversations, unread, active threads, admin lists
    WS-)LC: message:new frame
    LC->>LC: parse with messageNewEventSchema, check generation is still g
    LC->>QC: applyRealtimeEvent, append to thread, bump conversation, unread or mark read
```

## 6. Cache integration

`applyRealtimeEvent(queryClient, event, ctx)` is exported from `@marketplace/api-client/query`. `ctx` holds `{ meId, isAdmin, focusedThread, recentlyCreatedListingIds }`.

| Event | Condition | Cache operation |
|---|---|---|
| `message:new` | `receiver_id === me` (incoming) | 1. `setQueryData(thread(listingId, sender_id))`: append if cached and the id isn't present.<br>2. If `focusedThread` matches and the app is active → mark-read mutation (queueable, [data-flow-and-caching.md](data-flow-and-caching.md) §7). No unread change.<br>3. Otherwise → append `{ listing_id, sender_id }` to the raw `unread` data (the badge updates through `select`).<br>4. `conversations`: update the row (`lastBody`, `lastAt`, `lastFromMe: false`, `unread: unread + 1`; `unread` is a count, `backend.md` §1) and move it to the top. If there's no row → `invalidateQueries(conversations)`. |
| `message:new` | `sender_id === me` (echo, BC-05) | Append to `thread(listingId, receiver_id)` if the id is absent; bump the conversation row (`lastFromMe: true`). No unread change. Pending temp bubbles are reconciled by the send mutation (data-flow §6). |
| `message:read` | `readerId` is the other party | In `thread(listingId, readerId)`, set `read_at = now` on my messages where `read_at` is null |
| `listing:new` | `listingId` not in `recentlyCreatedListingIds` | `newListingsAvailable = true` |
| `report:new` | `isAdmin` | `kind: listing` → invalidate `['admin','reports']` and `['admin','reports', listingId]`. `user` → `['admin','userReports']` and `['admin','userReports', reportedId]`. `message` → `['admin','messageReports']`. |
| Any | Sender is in `blocks` (an older server without BC-22 filtering) | Ignore |

Ordering: events apply in arrival order. Duplicates are harmless because every append de-duplicates by `message.id`.

## 7. Gap recovery

Events sent while no socket was open are lost: the server keeps no backlog (`backend.md` §5). On **every** transition to `Open`:

| Invalidate | `refetchType` |
|---|---|
| `['messages','conversations']`, `['messages','unread']` | `active` (inactive ones are only marked stale) |
| `['messages','thread']` (prefix) | `active`, so only threads on screen refetch |
| `['admin', …]` lists (admins) | `active` |
| `['listings','feed']` | **Not invalidated.** Missed `listing:new` events stay missed, and the user can pull to refresh. |

## 8. Polling fallback

| Trigger | Polls (foreground only, `refetchIntervalInBackground: false`) | Stops when |
|---|---|---|
| `Degraded` (3 failed connects; e.g. origin rejected before BC-03, `flows.md` §15e) | `messages.unread` every 30 s; the focused thread every 10 s; `messages.conversations` every 30 s while INB-01 is focused; admin lists every 60 s while ADM-01 is focused | The socket reaches `Open` |

## 9. Web preview

| Topic | Behaviour |
|---|---|
| Lifecycle | react-native-web's `AppState` follows page visibility, so a hidden tab behaves like `background` and closes the socket. Visible again → reconnect + gap recovery. |
| Network | NetInfo web follows `navigator.onLine` and the `online`/`offline` events |
| Origin | The preview origin must be on the BC-01 allowlist for BC-03 to accept it. Otherwise → `Degraded`. |
| Auth | Browsers can't set headers on WebSocket, so the `bearer` subprotocol (with `wsStrictAuth`) is the only way to keep the token out of the URL |
| Multiple tabs | One socket per tab. The server supports many sockets per user (`backend.md` §5). |

## 10. Testing

| Level | Tool | Cases |
|---|---|---|
| api-client realtime client | vitest + a real `ws` server on port 0 + fake timers | Backoff bounds and jitter; reset after 30 s stable; generation counter (logout → login within 50 ms leaves exactly one live socket); 4401 → one refresh + reconnect; second 4401 → `sessionExpired`; 4403 → stopped; subprotocol only when `wsStrictAuth` |
| `applyRealtimeEvent` | vitest with a real `QueryClient` | Dedupe by id; focused thread → mark read, no unread; echo handling; `report:new` per kind; unknown event ignored; bad payload dropped |
| Mobile lifecycle wiring | jest-expo with mocked AppState and NetInfo | Background → close 1000; foreground → refresh + connect; offline/online; guest never connects |
| API | `apps/api/tests/ws.test.ts` (vitest + `ws`; [backend-changes.md](backend-changes.md) §7) | BC-03 origins, BC-04 heartbeat, BC-05 echo, BC-06 strict close codes and subprotocol, BC-22 suppression |
| End to end | Playwright, two browser contexts on the web preview | A sends → B sees the bubble and the badge; B opens the thread → A sees "Seen"; kill the network → Degraded → polling delivers |
| Device (later, needs a Mac/EAS) | Maestro on EAS Workflows | Background/foreground reconnect; native `Origin` check against BC-03 |
