# 0006. Auth token storage on iOS, and the web-preview fallback

| Field | Value |
|---|---|
| Status | **Native part: Accepted.** **Web-preview part: Proposed — pending owner approval** |
| Date | 2026-12-09 |
| Deciders | Tech lead (native); tech lead + product owner (web) |
| Related | [auth.md](../architecture/auth.md), [security.md](../architecture/security.md), [backend-changes.md](../architecture/backend-changes.md) R-03 |
| Amended | 2026-12-09, before owner review: the Keychain class is `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (lead decision, `MIGRATION_PLAN.md` §5). It replaces the draft `AFTER_FIRST_UNLOCK` |

## Context

- **API (unchanged by this ADR)** ([backend.md](../discovery/backend.md) §3):
  - Access token: HS256 JWT, 15 min, sent as `Authorization: Bearer`.
  - Refresh token: opaque, 96 hex characters, 30 days, rotated on every `/auth/refresh`.
  - Both travel **in the JSON body**. There are no cookies anywhere.
- **Web app today:** both tokens in `localStorage` (`mp_access_token`, `mp_refresh_token`), with single-flight refresh per tab ([frontend.md](../discovery/frontend.md) §5.2).
- **`expo-secure-store`** on web is `export default {}`, so calls **throw a TypeError** ([stack-and-hosting.md](../research/stack-and-hosting.md) §12). On iOS it uses the Keychain; keep values small.
- **OWASP HTML5 cheat sheet:** "Do not store session identifiers in local storage"; "A single Cross Site Scripting can be used to steal all the data" (§12).
- Lead constraint: **no new token mechanism** now.

## Options considered

**Native (iOS)**

| | Keychain via `expo-secure-store` (chosen) | AsyncStorage | Memory only |
|---|---|---|---|
| At-rest protection | Hardware-backed Keychain | Plain file in the sandbox | n/a |
| Survives restart | Yes | Yes | No (sign in every launch) |

**Web preview** (same Expo app, `tokenStore.web.ts`)

| | A. `localStorage` (today's web) | B. Access in memory + refresh in `sessionStorage` + strict CSP (proposed) | C. HttpOnly `SameSite=Strict` refresh cookie via same-site Vercel proxy (R-03) | D. Memory only |
|---|---|---|---|---|
| XSS can read refresh token | Yes, for 30 days, from any tab | Yes, while that tab lives; CSP lowers XSS odds | **No** | No |
| Survives reload | Yes | Yes | Yes | No |
| Shared across tabs | Yes | No (per-tab session) | Yes | No |
| Backend change | None | None | Cookie transport on `/auth/refresh` + `/auth/logout` (auth change, approval) | None |
| Hosting change | None | CSP header in `vercel.json` | Vercel rewrite `/api/*` → API; WS still direct to the API | None |
| Caveat | OWASP says no | Weaker than C | Render cold start (~1 min) vs proxy timeout: **unconfirmed** | Re-login on every reload |

## Decision

**Native: Accepted.**

| Item | Rule |
|---|---|
| Interface | `TokenStore` interface in `@marketplace/api-client`. Implementations `apps/mobile/src/platform/secure-store/tokenStore.native.ts` and `tokenStore.web.ts` |
| Refresh token | Keychain via `expo-secure-store`, `keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (lead decision) |
| Access token | Memory only; re-obtained by refresh on cold start |
| Session snapshot | `{id, role, name, avatarUrl}` in the Keychain ([0003](0003-tanstack-query-and-client-state.md)) |
| Refresh | Single-flight; retry the failed request once; if refresh fails, show the re-auth sheet ([auth.md](../architecture/auth.md)) |
| Logout / deletion | `POST /auth/logout`, then delete Keychain items and clear the query cache and persister |
| Reinstall | iOS Keychain items can outlive an uninstall (verify on device). A first-launch flag in AsyncStorage wipes stale Keychain entries |

**Web preview: Proposed B.**
- Keep the access token in memory and the refresh token in `sessionStorage`.
- Serve a strict CSP from `vercel.json`: no inline scripts; script and frame sources limited to self, `challenges.cloudflare.com` and Google Identity; `connect-src` limited to the API, the WS host and Sentry. The final list is in [environments.md](../architecture/environments.md).
- **Option C is the documented upgrade path** (R-03) if the preview becomes production-grade or the main web app adopts this client.

## Consequences

**Positive**
- No API change. Web, iOS and the existing web app share one token protocol.
- On iOS, tokens never touch plain storage.
- On the web preview, a closed tab ends the session, and the 30-day `localStorage` exposure of the current web app is not repeated.

**Negative**
- B still exposes the refresh token to XSS inside a live tab. CSP is the main mitigation.
- B signs the user out per tab, so a new tab means a new sign-in. That is acceptable for a demo.
- `..._THIS_DEVICE_ONLY` keeps tokens off backups and new devices, so users log in again after a device transfer or a restore (MASVS-STORAGE). The exact backup and restore behaviour is Apple-documented, not in `docs/research`: verify on device.

**Decided (lead, 2026-12-09):** `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, not `AFTER_FIRST_UNLOCK` ([auth.md](../architecture/auth.md) §12).

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §12
- [backend.md](../discovery/backend.md) §3, [frontend.md](../discovery/frontend.md) §5
- https://docs.expo.dev/versions/latest/sdk/securestore/ (checked 2026-12-09)
- https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html (checked 2026-12-09)
