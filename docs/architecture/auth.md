# Authentication and session architecture

> The app keeps the existing API auth unchanged: a Bearer JWT access token (HS256, 15 min) plus an opaque rotating refresh token (30 days, sliding) sent in JSON bodies, never cookies. iOS stores tokens in the Keychain via `expo-secure-store`, refreshes single-flight, retries once, then shows a re-auth sheet. The web preview keeps the access token in memory and the refresh token in `sessionStorage` behind a strict CSP (**Proposed**, [ADR 0006](../adr/0006-auth-token-storage-and-web-fallback.md)).
> Sources: `backend.md` §3 and §1.2, `frontend.md` §5, product `flows.md` §2–§9, §19, §21, lead decisions in `docs/product/README.md`, and [backend-changes.md](backend-changes.md).

## 1. Token model and session states

| Item | Value today (unchanged) | Client handling | Source |
|---|---|---|---|
| Access token | JWT HS256, 15 min, claims `sub`, `role` (`user`/`admin`/`banned`), `iat`, `exp`. No `iss`/`aud`/email. | Kept in memory only, on native too; re-obtained by refresh on cold start ([ADR 0006](../adr/0006-auth-token-storage-and-web-fallback.md)). Decoded locally (no verification) for `exp` and `role`. | `backend.md` §3.1 |
| Refresh token | 96 hex chars (48 random bytes), stored server-side as SHA-256 hash, 30 days, rotated on every refresh (sliding) | Native: Keychain. Web preview: `sessionStorage` (**Proposed**). Never logged, never in AsyncStorage, never in the query cache. | `backend.md` §3.2 |
| Transport | `Authorization: Bearer <access>`; refresh and logout send `{ refreshToken }` in the JSON body; WS sends `?token=` (BC-06 adds the `bearer` subprotocol) | `@marketplace/api-client` adds the header; tokens come from a `TokenStore` interface | `backend.md` §5 |
| Verification / reset tokens | 64 hex, SHA-256-hashed, 24 h / 1 h, single use | Read from the deep link, sent once, never stored | `backend.md` §3.6, §3.7 |
| Session snapshot | – (new, client only) | `{ id, role, name, avatarUrl }` in SecureStore so the app can render "as the cached user" before the network answers. **No email** on disk. | lead decision 4 |

```mermaid
stateDiagram-v2
    [*] --> Restoring: launch with refresh token
    [*] --> Guest: no refresh token
    state "Authenticated offline" as AuthOffline
    Restoring --> Authenticated: refresh and me OK
    Restoring --> AuthOffline: network error, cached snapshot
    Restoring --> Guest: refresh 401 or me 404
    Restoring --> Suspended: role banned
    AuthOffline --> Authenticated: reconnect, refresh OK
    Authenticated --> Refreshing: 401 or exp within 60 s
    Refreshing --> Authenticated: new pair
    Refreshing --> Expired: refresh 401
    Expired --> Authenticated: re-auth sheet success, replay
    Expired --> Guest: sheet dismissed or background only
    Authenticated --> Suspended: role banned seen
    Authenticated --> Guest: log out or account deleted
    Suspended --> Guest: log out
    Guest --> Authenticated: login, verify, Google, Apple
```

The state lives in `src/features/session` (a React context over a small reducer; Zustand is not needed, [ADR 0003](../adr/0003-tanstack-query-and-client-state.md)). Route guards (`Stack.Protected`) only shape navigation; the API enforces access ([ADR 0002](../adr/0002-expo-router.md)).

## 2. Email login with Turnstile (AUT-01)

```mermaid
sequenceDiagram
    actor U as User
    participant App as iOS app AUT-01
    participant TS as Turnstile WebView page
    participant CF as Cloudflare
    participant API
    App->>API: GET /config (cached 5 min)
    API-->>App: turnstile.required and siteKey
    U->>App: email and password, taps Log in
    alt Turnstile required
        App->>TS: open turnstile.html with sitekey
        TS->>CF: run widget, usually invisible
        CF-->>TS: token, single use, valid 300 s
        TS-->>App: postMessage token
    end
    App->>API: POST /auth/login with email, password, turnstileToken
    API->>CF: siteverify, plus hostname check with BC-08
    alt 200
        API-->>App: user, accessToken, refreshToken
        App->>App: store tokens, write snapshot, role check, connect WS
        App->>U: dismiss sheet, replay the pending intent
    else 403 EMAIL_NOT_VERIFIED
        API-->>App: error with code
        App->>U: push AUT-03 Check your email with Resend
    else 401 or 400
        API-->>App: error text
        App->>U: inline error, Turnstile resets for the next attempt
    else 429
        API-->>App: Retry-After
        App->>U: countdown, no auto retry
    end
```

| Rule | Detail |
|---|---|
| Detection | `/config.turnstile.required` and `siteKey` (BC-11, lead decision 7). If `/config` fails: required iff the build has `EXPO_PUBLIC_TURNSTILE_SITE_KEY`. |
| Fresh token per attempt | Tokens are single-use and expire after 300 s, so every submit gets a new one ([ADR 0015](../adr/0015-turnstile-on-native.md)). |
| Not used | `POST /turnstile/verify` (the web's on-load robot gate issues nothing; dropped on iOS). |
| Rate limits | `loginLimiter` 10 / 15 min per IP, shared with Google today (`backend.md` §8); BC-26 proposes IP + email keys. |

## 3. Register → verify email (AUT-02, AUT-03, AUT-06): app vs web link

```mermaid
sequenceDiagram
    actor U as User
    participant App as iOS app
    participant API
    participant Mail as Mail app
    participant Web as Browser page
    U->>App: AUT-02 form, Turnstile token
    App->>API: POST /auth/register with email, password, name, turnstileToken
    API-->>App: 201 user, emailVerified false, no tokens
    App->>U: AUT-03 Check your email, email prefilled
    API->>Mail: link to EMAIL_LINK_BASE_URL/verify-email?token=...
    alt v1 without Universal Links
        U->>Web: taps the link, opens in Safari
        Web->>API: POST /auth/verify-email/confirm
        API-->>Web: user and tokens, browser session only
        U->>App: returns, taps Log in on AUT-03
        App->>API: POST /auth/login, email prefilled
        API-->>App: user and tokens
    else later with Universal Links R-02
        Mail->>App: /verify-email?token=...
        App->>API: POST /auth/verify-email/confirm
        API-->>App: user and tokens, signed in on the device
    end
```

| Environment | `EMAIL_LINK_BASE_URL` (BC-02) | Link opens | Result |
|---|---|---|---|
| Production | unset → `FRONTEND_ORIGIN` (Netlify web app) | The existing web app's `/verify-email` page | Verified and signed in **on the web**; the iOS user logs in on AUT-03 |
| Demo | `https://marketplace-mobile.vercel.app` | The Expo web preview's AUT-06 route | Verified and signed in in the browser preview; the iOS user logs in |
| Later (R-02, paid account) | same host + AASA + Associated Domains | The app (AUT-06 in the auth sheet) | Signed in on the device |

- Confirm signs in **wherever the link opens** (`backend.md` gap #11). A login-less confirm (`{ login: false }`) is roadmap R-06.
- `POST /auth/register` can return 500 after creating the user (Gmail failure): the app still pushes AUT-03 with a "resend" note (`flows.md` §5).
- Resend: `POST /auth/verify-email/resend`, always 204, `emailActionLimiter` 5 / h shared with password reset.

## 4. Google sign-in (native and web preview)

```mermaid
sequenceDiagram
    actor U as User
    participant App as iOS app
    participant GSI as Google Sign-In SDK
    participant API
    U->>App: Continue with Google
    App->>GSI: signIn with iosClientId and webClientId
    GSI-->>App: idToken for the Google account
    App->>API: POST /auth/google with credential idToken
    alt 200
        API-->>App: user, accessToken, refreshToken
        App->>App: store tokens, snapshot, role check
    else 401 Invalid Google credential
        API-->>App: error
        App->>U: generic sign-in error, Sentry warning tag aud_mismatch
    else 403 Google email not verified
        API-->>App: error text shown
    end
```

| Topic | Decision |
|---|---|
| Library | `@react-native-google-signin/google-signin` with its config plugin (`iosUrlScheme`); needs a development build, not Expo Go ([ADR 0001](../adr/0001-expo-managed-workflow-cng.md)). |
| Audience | Native ID tokens may carry the iOS client ID as `aud` (unconfirmed, research §10). BC-07 `GOOGLE_CLIENT_IDS` accepts web + iOS client IDs. Until BC-07 ships, iOS Google sign-in may fail with 401; the button stays visible because the server is the source of truth (`/config.features.googleSignIn`). |
| No Turnstile | `/auth/google` has none today (`backend.md` §1.2). |
| Web preview | Google Identity Services button on the **stable alias** only; Authorized JavaScript origins have no wildcards, so per-PR previews hide the button (unconfirmed, [environments.md](environments.md) §9). |
| Account linking risk | An unverified password account with the same email is linked automatically today; BC-20 (**Proposed**) clears its password. |

## 5. Sign in with Apple (**Proposed — pending owner approval**, BC-25)

```mermaid
sequenceDiagram
    actor U as User
    participant App as iOS app
    participant AID as Apple ID sheet
    participant API
    participant Apple as appleid.apple.com
    App->>App: raw nonce, sha256 of it
    U->>App: Sign in with Apple
    App->>AID: signInAsync with name and email scopes and the hashed nonce
    AID-->>App: identityToken, authorizationCode, fullName on first time only
    App->>API: POST /auth/apple with identityToken, authorizationCode, raw nonce, fullName
    API->>Apple: JWKS check of the token, aud, exp, nonce hash
    API->>Apple: exchange the code for an Apple refresh token
    API-->>App: user, accessToken, refreshToken
```

| Topic | Decision |
|---|---|
| Visibility | **Build-time** flag `EXPO_PUBLIC_APPLE_SIGN_IN`: on in every App Review build, off in the web preview until a paid account exists (lead decision 5). The button also hides if `/config.features.appleSignIn` is `false`. |
| Store gate | With Block (BC-22), a **launch blocker for the store**, not for the demo ([ADR 0017](../adr/0017-sign-in-with-apple.md)). |
| UI | `expo-apple-authentication` system button, no smaller or lower than Google's (Guideline 4.8, HIG). |
| Relay email | `@privaterelay.appleid.com` accepted; Gmail sender registration with Apple's relay is unconfirmed (BC-25). |
| Deletion | The server revokes the Apple token before deleting the account (§11). |

## 6. Refresh: single-flight, retry once, then re-auth

```mermaid
sequenceDiagram
    participant A as Request A
    participant B as Request B
    participant C as api-client
    participant TS as TokenStore
    participant API
    participant UI as Re-auth sheet
    A->>C: GET /messages/conversations
    C->>API: Bearer access
    API-->>C: 401
    B->>C: POST /favorites/:id
    C->>C: join the in-flight refresh promise
    C->>TS: read refresh token
    C->>API: POST /auth/refresh
    alt 200 new pair
        API-->>C: accessToken, refreshToken
        C->>TS: save both before anything else
        C->>C: decode role, banned goes to section 9
        C->>API: replay A once and B once
    else 401
        API-->>C: Invalid or expired refresh token
        C->>TS: clear tokens and snapshot
        C->>UI: user-initiated request pending, so show Your session expired
        UI-->>C: login OK, replay once
    else network error or timeout
        C-->>A: offline error, tokens kept, not a logout
    end
```

| Rule | Why |
|---|---|
| One refresh per process (`Promise` shared by all callers) | Concurrent refreshes would fork the rotation; the server's refresh isn't atomic (`backend.md` §3.2, BC-21). |
| Proactive refresh when `exp` is within 60 s (HTTP) or 120 s (before a WS connect) | Avoids a guaranteed 401 round-trip; the WS can't refresh mid-handshake ([realtime.md](realtime.md) §5). |
| Retry each request **once**; a second 401 with a fresh token = session over | Prevents loops. |
| Never refresh for `/auth/refresh`, `/auth/logout`, `/auth/login`, `/auth/google`, `/auth/apple` | They are the auth calls themselves. |
| Persist the new pair **before** replaying | A crash between rotation and storage would strand the old (now revoked) token. |
| Re-auth sheet only for user-initiated requests; background-only failures drop to guest with a toast | `flows.md` §8. Form state stays in memory under the sheet. |
| Unlike the web, a failed refresh clears the snapshot and query cache too | No stale private data on screen ([data-flow-and-caching.md](data-flow-and-caching.md) §11). |

## 7. Logout

```mermaid
sequenceDiagram
    actor U as User
    participant App as iOS app
    participant API
    U->>App: Log out in PRO-01
    App->>App: disconnect WS, cancel queries
    App->>API: POST /auth/logout with refreshToken, best effort, 5 s timeout
    App->>App: clear Keychain tokens and snapshot
    App->>App: queryClient.clear and persister.removeClient
    App->>App: Sentry and analytics reset
    App->>U: Browse tab as guest, toast Logged out
```

- Local wipe happens even if the request fails (logout is always 204 server-side; the access token stays valid ≤ 15 min, `backend.md` §1.2).
- Account switch = logout + login; every cache key is user-scoped by being cleared, never by mixing users.

## 8. Session restore and expiry while backgrounded

```mermaid
sequenceDiagram
    participant OS as iOS
    participant App as iOS app
    participant KC as Keychain
    participant API
    OS->>App: launch, or foreground after 2 days
    App->>KC: read tokens and snapshot
    alt snapshot present
        App->>App: hide splash, render as the cached user
    else tokens but no snapshot
        App->>App: hold splash, at most 3 s
    end
    App->>API: GET /health?deep=1 warm-up if idle over 10 min
    App->>API: POST /auth/refresh, access expired after 15 min
    alt 200
        API-->>App: new pair
        App->>API: GET /auth/me
        API-->>App: user with current role
        App->>App: update snapshot, connect WS, invalidate stale queries
    else 401 refresh older than 30 days or revoked
        API-->>App: error
        App->>App: clear session, guest, toast You were logged out
    else network error or Render waking
        App->>App: keep cached session read-only, Waking up the server caption
    end
```

| Rule | Detail |
|---|---|
| Splash | Held for **at most 3 s**; starts from the cached snapshot and revalidates in the background (lead decision 4). |
| Foreground check | `/auth/me` on foreground when the last check is older than 60 s (`flows.md` §2): catches bans and role changes. |
| Background | No token work in the background; the WS disconnects ([realtime.md](realtime.md) §1). iOS may kill the app; the Keychain keeps the session. |
| Sliding expiry | Each refresh starts a new 30-day token, so a weekly user never logs in again. |
| Server waking | A refresh that times out while Render spins up is **not** a logout ([data-flow-and-caching.md](data-flow-and-caching.md) §12). |

## 9. Banned user

```mermaid
sequenceDiagram
    participant Admin as Admin device
    participant API
    participant App as Banned user's app
    Admin->>API: PATCH /users/:id/role to banned
    API->>API: BC-19 when approved, revoke the user's refresh tokens
    App->>API: any write
    API-->>App: 403 ACCOUNT_BANNED with BC-19, today the write succeeds
    App->>API: POST /auth/refresh
    alt tokens revoked with BC-19
        API-->>App: 401, app goes to guest
        App->>API: user logs in again
        API-->>App: user with role banned
    else today
        API-->>App: new access token with role banned
    end
    App->>App: dismiss sheets, clear intents, disconnect WS, stop polling
    App->>App: SYS-02 Account suspended, Log out and Contact support
```

| Detection point | Source |
|---|---|
| `GET /auth/me` on launch/foreground; `user.role` in login, Google, Apple and verify responses | `flows.md` §21 |
| `role` claim of every refreshed access token (local decode, no extra request) | `backend.md` §3.1 |
| `403 code: ACCOUNT_BANNED` on any request; WS close `4403` | BC-19, BC-06 (**Proposed**) |

SYS-02 offers **Log out** and **Contact support** (mailto, lead decision 15). Today the gate is UX only: the server accepts a banned user's writes until BC-19 is approved.

## 10. Password reset (AUT-04, AUT-05)

```mermaid
sequenceDiagram
    actor U as User
    participant App as iOS app
    participant API
    participant Web as Browser page
    U->>App: Forgot password, email
    App->>API: POST /auth/password-reset/request
    API-->>App: 204 always, generic message
    U->>Web: opens the emailed link, v1 opens the web
    Web->>API: POST /auth/password-reset/confirm with token and new password
    API->>API: revoke every refresh token of the user
    API-->>Web: 204
    App->>API: next refresh on the device
    API-->>App: 401
    App->>U: re-auth sheet, logs in with the new password
```

- With Universal Links (R-02) the link opens AUT-05 in the auth sheet instead; after 204 the app clears its local session and pushes AUT-01 (`flows.md` §9).
- Logged-in "Change password" in PRO-03 reuses the request endpoint with the user's email from `/auth/me` (in memory, never on disk).

## 11. Account deletion (PRO-06, Guideline 5.1.1(v))

```mermaid
sequenceDiagram
    actor U as User
    participant App as iOS app
    participant API
    participant R2
    participant Apple as appleid.apple.com
    U->>App: types DELETE in the confirm field, taps Delete account
    App->>API: DELETE /users/me
    API->>Apple: revoke Apple token if linked, BC-25
    API->>R2: delete the user's files in chunks of 1000, BC-14
    API->>API: delete user, rows cascade, tokens gone
    API-->>App: 204
    App->>App: disconnect WS, wipe Keychain, cache, persister, intents
    App->>U: Browse as guest, toast Your account has been deleted
```

- Online only; 401 → re-auth sheet then retry; 500 → error with the support address, nothing cleared locally (`flows.md` §19).
- **Confirm step (lead decision):** v1 uses type-to-confirm: the destructive button enables only after the user types `DELETE`. A recent-login re-auth before deletion (MASVS-AUTH, [security.md](security.md) AUTH-3) is **roadmap**; the API doesn't require it today.
- Allowed for banned users too (BC-19 keeps `DELETE /users/me` open).

## 12. Token storage per platform

| | iOS (native) | Web preview (**Proposed**, ADR 0006) | Upgrade path (R-03) |
|---|---|---|---|
| Module | `apps/mobile/src/platform/secure-store/tokenStore.native.ts` | `…/tokenStore.web.ts` | same interface |
| Access token | Memory only (refresh on cold start, ADR 0006) | Memory only (lost on reload → refresh on start) | Memory only |
| Refresh token | Keychain (`expo-secure-store`) | `sessionStorage` (per tab, survives reload, cleared when the tab closes) | HttpOnly `SameSite=Strict` cookie set by a same-site Vercel rewrite proxy; API opt-in cookie transport |
| Snapshot | SecureStore | `sessionStorage` | `sessionStorage` |
| XSS exposure | n/a | Refresh token readable by injected script → mitigated by strict CSP, no inline scripts, no third-party scripts beyond Turnstile/Google ([security.md](security.md) §4) | Not readable by script |

The `TokenStore` interface (`get()`, `set(pair)`, `clear()`) lives in `@marketplace/api-client`; the app injects the platform implementation. `expo-secure-store` throws on web, hence the split file (research §12).

### Keychain details

| Topic | Decision |
|---|---|
| Accessibility | `keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (**decided**, lead 2026-12-09, ADR 0006): readable after the first unlock since boot, so a future background task or push handler can refresh, and never migrated to a new device or backup. Users log in again after a device transfer or restore (MASVS-STORAGE). |
| Not chosen | `AFTER_FIRST_UNLOCK` (the same, but the item can move to a new device through an encrypted backup). |
| Not chosen | `WHEN_UNLOCKED` (default; breaks any future background refresh), biometrics-gated items (no step-up auth in scope; MASVS AUTH-2 N/A). |
| Reinstall | iOS can keep Keychain items after uninstall. On first launch the app checks an AsyncStorage `installId`; if it's missing, it wipes the Keychain items before restoring (behaviour to verify on a device). |
| Size | JWT (~250 B) and refresh token (96 B) are far below SecureStore's documented value limits. |
| Never | Tokens in AsyncStorage, the persisted query cache, logs, Sentry breadcrumbs or analytics ([error-handling.md](error-handling.md) §5). |

## 13. Threats and mitigations

| # | Threat | Mitigation | Owner / ref |
|---|---|---|---|
| T1 | Token theft from a lost or backed-up device | Keychain storage, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (§12); refresh revocable by logout, reset, deletion | app, ADR 0006 |
| T2 | XSS steals the web preview's refresh token | Access in memory, refresh in `sessionStorage`, strict CSP, no inline scripts; cookie transport later (R-03) | security.md §4 |
| T3 | Refresh replay / concurrent rotation race | Single-flight per process; BC-21 atomic consume with a 10 s grace window (**Proposed**) | BC-21 |
| T4 | Credential stuffing / brute force | `loginLimiter`; Turnstile on login/register; BC-26 per-IP+email keys (**Proposed**) | `backend.md` §8 |
| T5 | Turnstile token replay or use from a foreign page | Single-use 300 s tokens; BC-08 `hostname` allowlist; exact-FQDN widget hostnames | ADR 0015 |
| T6 | Google token minted for another app | `aud` must be one of our client IDs (BC-07); `email_verified` required | BC-07 |
| T7 | Pre-registration account hijack via Google auto-link | BC-20 clears the unverified account's password on link (**Proposed**) | BC-20 |
| T8 | Banned user keeps writing | Client gate (SYS-02) now; BC-19 403 + token revoke (**Proposed**) | BC-19 |
| T9 | Deleted or reset account keeps a session | Server revokes refresh tokens; access tokens die within 15 min; `/auth/me` 404 → logout | `backend.md` §3 |
| T10 | Malicious deep link (`/reset-password?token=…`, `/messages/<id>/<id>`) | Params validated with zod (UUID / 64-hex) before any call; tokens never auto-submitted without a user tap | security.md §2 |
| T11 | Token leaks through logs or URLs | BC-15 redaction; WS token via subprotocol (BC-06); Sentry scrubbing of `Authorization` and `token=` | error-handling.md §5 |
| T12 | MITM | ATS on, HTTPS/WSS only; pinning not implemented (rationale in security.md §2) | security.md |
| T13 | Session fixation via a verification link opened on another device | Confirm returns tokens only to the opener; R-06 login-less confirm later | `backend.md` gap #11 |

## 14. Implementation map

| Piece | Location | Notes |
|---|---|---|
| Auth endpoints + refresh coordinator | `packages/api-client/src/auth/*` | Framework-agnostic; single-flight `refresh()`; `getFreshAccessToken(minTtlSeconds)` used by HTTP and WS |
| Hooks (`useLogin`, `useGoogleLogin`, `useAppleLogin`, `useLogout`, `useMe`) | `packages/api-client/src/query/*` | TanStack mutations; `['auth','me']` query |
| Session provider, ban gate, update gate | `apps/mobile/src/features/session/*` | Splash control, snapshot, SYS-02 Account suspended, SYS-05 Update required |
| Screens AUT-01…06, Turnstile, Google/Apple buttons | `apps/mobile/src/features/auth/*` | Auth sheet resumes the pending intent (`flows.md` §3) |
| Token stores | `apps/mobile/src/platform/secure-store/tokenStore.{native,web}.ts` | §12 |
| Contract | [api-contract.md](api-contract.md) §2 rows 2–11 and `POST /auth/apple` | Schemas `AuthUser`, `AuthTokens` in `@marketplace/shared` |
