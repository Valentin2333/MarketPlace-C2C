# 0003. TanStack Query for server state; Zustand only when needed

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [data-flow-and-caching.md](../architecture/data-flow-and-caching.md), [realtime.md](../architecture/realtime.md), [0014](0014-realtime-on-mobile.md) |

## Context

- The web app keeps all state in Context providers plus three module-level caches ([frontend.md](../discovery/frontend.md) §4). The gaps it documents:
  - `UnreadProvider` refetches on **every** route change.
  - `facetsCache` is never invalidated.
  - A profile edit doesn't update `AuthContext.user`.
  - After a failed refresh, the user stays "logged in" until reload.
- Nearly all mobile state is **server state**: listings, favorites, conversations, unread counts and admin reports. WS events must update it in place ([realtime.md](../architecture/realtime.md)).
- Mobile needs offline awareness (NetInfo), foreground refetch (AppState), infinite lists, optimistic favorites and mark-read, and a persisted cache for fast cold starts.

## Options considered

| | A. TanStack Query 5.108.7 (chosen) | B. RTK Query | C. SWR | D. Hand-rolled Context (today's web) |
|---|---|---|---|---|
| Infinite queries | `useInfiniteQuery` with cursor | Supported (newer API) | `useSWRInfinite` | Manual |
| Optimistic update + rollback | `onMutate` / `onError` context | Supported | Manual | Manual (FavoritesProvider does it ad hoc) |
| RN online / focus | `onlineManager` + `focusManager` hooks | Manual listeners | Config providers | None |
| Persistence | Official persister plugins, per-query allowlist | redux-persist | Custom | None |
| Extra runtime | Query client only | Redux store + RTK | Small | None |
| Fit with a shared `api-client` | Hooks + key factory exported from `@marketplace/api-client/query` | Tied to a Redux store | OK | n/a |

- **B** brings a Redux store the app doesn't otherwise need.
- **C** is lighter but leaves mutations, rollback and RN lifecycle to us.
- **D** repeats the web gaps listed above.

## Decision

1. **TanStack Query 5.108.7** is the only server-state cache.
   - Query hooks, the query-key factory and mutation helpers live in `@marketplace/api-client/query`, so the web app can adopt them later ([monorepo.md](../architecture/monorepo.md) §9).
   - Keys, freshness, invalidation, persistence and retries follow [data-flow-and-caching.md](../architecture/data-flow-and-caching.md).
2. **Zustand 5.1.0 is not added at first.** Client state stays in React state/context, or in a `useSyncExternalStore` module (session/token store).
3. **Trigger to adopt Zustand:** two or more cross-screen client-state stores exist that context handles poorly. Likely candidates are the pending auth intent (guest-first resume, [flows.md](../product/flows.md)) and a multi-step draft listing (SEL-02). Adopting it is a one-line ADR amendment, not a new ADR.
4. **Persistence outside the query cache:**

| Data | Where | Why |
|---|---|---|
| Refresh token | Keychain (`expo-secure-store`) | Secret ([0006](0006-auth-token-storage-and-web-fallback.md)) |
| Session snapshot `{id, role, name, avatarUrl}` | Keychain (`expo-secure-store`) | Instant signed-in shell on cold start; no email or other PII in plain storage |
| Theme preference (`system`/`light`/`dark`) | AsyncStorage | Not sensitive |
| Allowlisted queries (config, categories, cities, first feed page, favorite ids) | Query persister on AsyncStorage; buster = app version + runtime version | Fast cold start; no message bodies or PII persisted |

## Consequences

**Positive**
- One cache drives screens, badges and WS updates. Fixes the web's stale-user and over-fetching problems by construction.
- The `onlineManager`/`focusManager` integration gives offline pause and foreground refetch with a few lines in `src/platform/`.

**Negative**
- The team must learn query-key discipline. A wrong key means stale UI. The key factory and invalidation matrix are mandatory reading.
- The persister and `@tanstack/react-query-persist-client` add dependencies. Pin them to the same TanStack line at scaffold time.

**Follow-ups**
- Record the Zustand decision in this ADR if the trigger is met.

## Links

- [frontend.md](../discovery/frontend.md) §4 (state management), §6 (realtime)
- [data-flow-and-caching.md](../architecture/data-flow-and-caching.md), [realtime.md](../architecture/realtime.md)
- https://tanstack.com/query/latest (official docs; not covered in the research docs, version taken from the lead's pin)
