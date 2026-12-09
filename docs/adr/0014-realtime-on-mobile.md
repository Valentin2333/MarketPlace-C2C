# 0014. Realtime on mobile: foreground-only WebSocket that writes to the query cache

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [realtime.md](../architecture/realtime.md), [data-flow-and-caching.md](../architecture/data-flow-and-caching.md), [0003](0003-tanstack-query-and-client-state.md), [backend-changes.md](../architecture/backend-changes.md) BC-03…BC-06 |

## Context

**Server** ([backend.md](../discovery/backend.md) §5):
- `wss://<api>/ws?token=<access JWT>`, receive-only JSON frames `{event, payload}`.
- Events: `listing:new` (all sockets), `message:new` (receiver), `message:read` (original sender) and `report:new` (admins).
- An invalid or expired token is **silently downgraded to anonymous**. The token is never re-checked after connect.
- No heartbeat. No close codes. The upgrade is destroyed if `Origin` ≠ `FRONTEND_ORIGIN`.
- One in-memory registry, on a single instance.

**Web client** ([frontend.md](../discovery/frontend.md) §6):
- Backoff from 1 s to 15 s, with a refresh before reconnect.
- A **duplicate-socket race**: the old socket's `onclose` nulls the new socket's reference and schedules another connect.

**iOS:**
- Suspends background sockets.
- Whether native sends an `Origin` header is unverified ([data-and-tooling.md](../discovery/data-and-tooling.md) §13 #18).

**Planned server changes** (Phase 1, compatible):

| ID | Change |
|---|---|
| BC-03 | Origin allowlist; a missing origin is allowed |
| BC-04 | Heartbeat |
| BC-05 | Echo `message:new` to the sender's other sockets |
| BC-06 | Opt-in `?strict=1`, which closes with 4401/4403 instead of downgrading; `bearer` subprotocol |

Push notifications are roadmap item R-01.

## Options considered

| | A. Foreground-only WS (chosen) | B. Keep the socket alive in the background | C. Polling only | D. Server-Sent Events |
|---|---|---|---|---|
| Works with iOS lifecycle | Yes | No (iOS suspends the app) | Yes | Same as A |
| Latency in foreground | Instant | Instant | Interval | Instant |
| Server changes | Additive (BC-03…BC-06) | Same + background modes | None | New endpoint + transport |
| Battery / data | Low | High | Medium | Low |
| Reuses the web protocol | Yes | Yes | n/a | No |

## Decision

| Rule | Detail |
|---|---|
| When to connect | Only when **signed in**, **foreground** (`AppState` `active`) and **online** (NetInfo). Guests never connect; Browse uses pull-to-refresh |
| When to disconnect | Background, offline, sign-out, or a user change |
| Auth | Get a fresh access token (single-flight refresh) **before every (re)connect**. Use `?token=` + `strict=1`. Switch to the `bearer` subprotocol only when `/config.features.wsStrictAuth` is `true` |
| Backoff | Exponential with jitter: 1 s, doubling, capped at 30 s. Resets after a stable open. Close 4401 → refresh, then reconnect once; a second 4401 → re-auth sheet. 4403 → stop |
| Race fix | A **generation counter**: handlers from an old socket do nothing if `gen !== current` |
| Cache integration | Events patch or invalidate TanStack Query keys. Mapping in [realtime.md](../architecture/realtime.md) |
| Gap recovery | On every open (first or re-), invalidate `['messages','unread']`, `['messages','conversations']`, the open thread and admin report keys |
| Fallback | If the socket keeps failing, poll the unread count and the open thread while foreground (intervals in [realtime.md](../architecture/realtime.md)) |
| Owner | One `RealtimeProvider` under the query client in `app/_layout.tsx`; the socket itself lives in `@marketplace/api-client` |

## Consequences

**Positive**
- Correct on the iOS lifecycle, with no wasted background work.
- Fixes the web's duplicate-socket and stale-identity problems.
- No breaking server change. The web keeps its protocol.

**Negative**
- No delivery while the app is backgrounded. New messages show on the next foreground (gap recovery) until push notifications (R-01) exist.
- The single-instance registry means the API can't scale horizontally without pub/sub (also R-09 Redis).
- Close codes and subprotocol auth depend on BC-06 being deployed. Until then, a bad token looks like an anonymous socket, and the client relies on refresh-before-connect.

## Links

- [backend.md](../discovery/backend.md) §5, [frontend.md](../discovery/frontend.md) §6
- [realtime.md](../architecture/realtime.md), [backend-changes.md](../architecture/backend-changes.md) BC-03…BC-06, R-01, R-09
- https://render.com/docs/websocket (checked 2026-12-09)
