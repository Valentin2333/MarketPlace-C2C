# Security

> Trust boundaries, the OWASP MASVS v2.1.0 checklist for the iOS app (and where it applies, the web preview), API-side controls including the CI check that keeps secrets out of client bundles, and the web-preview hardening (token handling + CSP).
> The API stays the only security boundary: client-side route guards are UX. Items marked **Proposed** need owner approval; statuses are **By design** (part of the planned implementation), **Planned** (scheduled work), **Gap** (known, not yet planned) or **N/A** (with the reason).

## 1. Scope and trust boundaries

| Asset | Where it lives | Main threat |
|---|---|---|
| Refresh token (opaque, 30 d, rotating) | iOS Keychain; web preview `sessionStorage` (**Proposed**) | theft → account takeover until rotation or logout |
| Access token (JWT HS256, 15 min) | Memory only, native and web preview ([ADR 0006](../adr/0006-auth-token-storage-and-web-fallback.md)) | theft → 15 min of access |
| Personal data (email, name, avatar, messages, photos) | API + Postgres + R2; cached in memory | leakage via logs, cache, telemetry |
| Server secrets (`JWT_SECRET`, DB URL, R2, Gmail, Turnstile, Apple key) | Render env only | leakage into git or a client bundle |

```mermaid
flowchart LR
    subgraph PHONE["iPhone, untrusted"]
        APP["MarketPlace app<br>JS bundle + native modules"]
        KC[("Keychain<br>tokens + session snapshot")]
        ASTORE[("AsyncStorage<br>allowlisted query cache, no tokens")]
        WV["WebView<br>Turnstile page only"]
    end
    subgraph BROWSER["Browser, untrusted"]
        PREV["Web preview<br>access token in memory<br>refresh in sessionStorage"]
    end
    subgraph THIRD["Third parties"]
        CF["Cloudflare Turnstile"]
        GOO["Google Sign-In"]
        SEN["Sentry"]
        R2[("R2 public images")]
    end
    subgraph SERVER["Trusted zone"]
        API["Express API<br>authn, authz, validation, rate limits"]
        DB[("Postgres")]
    end
    APP --> KC
    APP --> ASTORE
    APP -- "TB1 HTTPS + WSS, Bearer" --> API
    PREV -- "TB1 HTTPS + WSS, Bearer" --> API
    APP -- "TB2 postMessage, validated" --> WV
    WV --> CF
    APP -- "TB3 SDKs" --> GOO
    APP -- "TB3 scrubbed events" --> SEN
    APP -- "GET images" --> R2
    API -- "TB4 SQL, server secrets" --> DB
```

| Boundary | Control summary |
|---|---|
| TB1 client ↔ API | TLS only, Bearer tokens, server-side authorization on every route, rate limits, zod on both sides |
| TB2 app ↔ WebView | Origin allowlist, navigation blocking, schema-checked messages (PLATFORM-2) |
| TB3 app ↔ SDKs | Only Google, Apple, Sentry and Turnstile; no ad/attribution SDKs; PII scrubbed before send |
| TB4 API ↔ DB/R2 | Secrets only in Render env; raw parameterised `pg` SQL |

## 2. OWASP MASVS checklist

Mapped to **MASVS v2.1.0**, the latest release per the GitHub releases API (tag `v2.1.0`, published 2024-01-18; https://api.github.com/repos/OWASP/owasp-masvs/releases/latest and https://mas.owasp.org/MASVS/, checked 2026-12-09). v2.1.0 added the MASVS-PRIVACY group. The control titles below are as published in v2.x; the JS-rendered site could not be re-fetched verbatim, so **verify the wording** at mas.owasp.org before quoting them elsewhere.

| ID | Control | Our implementation | Status | Verification |
|---|---|---|---|---|
| STORAGE-1 | The app securely stores sensitive data. | Refresh token and the session snapshot `{id, role, name, avatarUrl}` in the Keychain via `expo-secure-store` with `keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (lead decision, [auth.md](auth.md) §12); the access token stays in memory. Persisted TanStack cache (AsyncStorage) holds an **allowlist** only: config, categories, cities, first feed page, favorite ids; no tokens, messages or email ([data-flow-and-caching.md](data-flow-and-caching.md) §11). Keychain items can outlive app deletion (verify on device), so the first launch after install (no install marker in AsyncStorage) wipes stored tokens. Logout and account deletion clear Keychain, cache and persisted cache | By design | Unit test on the persister allowlist; inspect the simulator app container (`xcrun simctl get_app_container`) after login, logout and reinstall |
| STORAGE-2 | The app prevents leakage of sensitive data. | No tokens, emails, passwords or message bodies in logs, breadcrumbs or analytics ([error-handling.md](error-handling.md), [observability.md](observability.md) §3); Sentry `beforeSend`/`beforeBreadcrumb` scrub `Authorization`, `?token=`, `password`, `refreshToken`, `accessToken`; `secureTextEntry` + `textContentType="password"` on password fields; no autocorrect on email/password; optional privacy overlay on chat screens when the app goes inactive (app-switcher snapshot) | By design (overlay: Planned, optional) | Send a test error with a seeded token/email and confirm it is scrubbed in Sentry; code review checklist |
| CRYPTO-1 | The app employs current strong cryptography and uses it according to industry best practices. | No custom cryptography in the app; TLS from the OS; Sign in with Apple nonce hashed with SHA-256 via `expo-crypto` (BC-25); server: HS256 JWT, refresh tokens stored hashed, AES-GCM for Apple refresh tokens (BC-25) | By design | Code review: no hand-rolled crypto, no `Math.random` for security values |
| CRYPTO-2 | The app performs key management according to industry best practices. | No keys in the app or its bundles; server keys only in Render env; `JWT_SECRET` ≥ 32 random bytes; rotation runbook in [environments.md](environments.md) §4 | By design | CI bundle-secret check (§3.1) |
| AUTH-1 | The app uses secure authentication and authorization protocols and follows the relevant best practices. | Existing Bearer JWT (15 min) + rotating opaque refresh (30 d); single-flight refresh; atomic rotation with a 10 s grace (BC-21); server-side ID-token verification for Google (multiple audiences, BC-07) and Apple (nonce, `jose`, BC-25); ban enforcement (BC-19); `Stack.Protected` is UX only, the API authorizes every request | By design (BC-19/21/25 Proposed) | API tests per BC; [auth.md](auth.md) sequences |
| AUTH-2 | The app performs local authentication securely according to the platform best practices. | No biometric unlock in v1. If added: Keychain item with access control bound to biometry, not a boolean check | N/A (no local auth) | – |
| AUTH-3 | The app secures sensitive operations with additional authentication. | Account deletion (PRO-06) uses type-to-confirm (the user types `DELETE`); password change needs an explicit confirm step; the API does **not** re-authenticate for `DELETE /users/me` today | **Decided (lead):** type-to-confirm in v1; a recent-login re-auth (password re-entry or a fresh sign-in) for deletion and password change is **roadmap** | – |
| NETWORK-1 | The app secures all network traffic according to the current best practices. | HTTPS + WSS only in demo and production; App Transport Security stays on; **no `NSAllowsArbitraryLoads`** in production builds; dev builds reach the LAN API through local-networking exceptions only; the zod env schema rejects `http:`/`ws:` URLs unless `EXPO_PUBLIC_APP_ENV=local` | By design | CI: `APP_VARIANT=production npx expo config --type introspect` (or `npx expo prebuild -p ios --no-install` + grep `Info.plist`) fails on `NSAllowsArbitraryLoads` |
| NETWORK-2 | The app performs identity pinning for all remote endpoints under the developer's control. | Not pinned. Render, Vercel, R2 and Sentry use platform-managed certificates that rotate outside our control; a stale pin would brick the app. Revisit with a custom API domain and SPKI pins (with backups) | N/A (with rationale) | – |
| PLATFORM-1 | The app uses IPC mechanisms securely. | Deep links (`marketplace://`, later Universal Links R-02) go through `+native-intent.tsx`; every route param is parsed with zod (UUID ids, token formats); invalid → in-place "gone" state or SYS-03; links never trigger a write without a user tap; no pasteboard reads; share sheet is outbound only | By design | Unit tests for param schemas; manual `xcrun simctl openurl` with malformed links |
| PLATFORM-2 | The app uses WebViews securely. | One WebView, Turnstile only ([ADR 0015](../adr/0015-turnstile-on-native.md)): `originWhitelist` = the page origin + `https://challenges.cloudflare.com`; `onShouldStartLoadWithRequest` blocks every other navigation; `onMessage` checks `nativeEvent.url` origin and parses `{type:"turnstile", token}` with zod (length-capped); no `injectedJavaScript` carrying app data; no file access. Info pages are native screens, not WebViews | By design | Component test of the message validator; manual test navigating away inside the WebView |
| PLATFORM-3 | The app uses the user interface securely. | Secure text entry; destructive actions confirmed; sensitive values never in notifications (push is roadmap; previews without message text by default); system share sheet only | By design | Review |
| CODE-1 | The app requires an up-to-date platform version. | Minimum iOS 16.4 (Expo SDK 58); built with the Xcode 27 SDK on EAS (apple-policy-and-hig.md §2) | By design | `expo config` deployment target |
| CODE-2 | The app has a mechanism for enforcing app updates. | `/config` `minSupportedAppVersion` (BC-11) → blocking update-required screen; EAS Update delivers JS fixes to the same runtime (fingerprint, [ADR 0016](../adr/0016-eas-update-runtime-version-policy.md)) | Planned (SYS-05 Update required in the screen inventory) | Integration test with a stubbed `/config` |
| CODE-3 | The app only uses software components without known vulnerabilities. | Renovate (grouped Expo SDK updates applied with `npx expo install --fix`, 24 h release age like pnpm's `minimumReleaseAge`); `pnpm audit --prod --audit-level high` in CI; GitHub dependency alerts | By design | CI `audit` job ([monorepo.md](monorepo.md) §8) |
| CODE-4 | The app validates and sanitizes all untrusted inputs. | zod on every API response (strip objects → `ContractError`, [api-contract.md](api-contract.md) §4), WS events, deep-link params, WebView messages and env; forms with RHF + zod mirroring the web rules; user content rendered as plain text (no HTML/markdown rendering); image URLs must be `https:` | By design | Contract tests in the api; unit tests of schemas |
| RESILIENCE-1 | The app validates the integrity of the platform. | No jailbreak detection | N/A for the demo: no payments, no high-value secrets on the device, the server enforces all authorization; detection adds false positives. Revisit for payments (App Attest as the first step) | – |
| RESILIENCE-2 | The app implements anti-tampering mechanisms. | App Store code signing only | N/A (same reason) | – |
| RESILIENCE-3 | The app implements anti-static analysis mechanisms. | Hermes bytecode is not treated as obfuscation | N/A (same reason; nothing secret in the bundle by design) | – |
| RESILIENCE-4 | The app implements anti-dynamic analysis techniques. | None | N/A (same reason) | – |
| PRIVACY-1 | The app minimizes access to sensitive data and resources. | System photo picker (no library permission); camera only on tap; no location, contacts, microphone or tracking identifiers; uploads re-encoded to JPEG (1280 px, q 0.72), which should drop EXIF/GPS (**verify** on a device photo) | By design | Inspect an uploaded R2 object for EXIF |
| PRIVACY-2 | The app prevents identification of the user. | No IDFA, no ATT prompt, `NSPrivacyTracking: false`, no fingerprinting; Sentry `sendDefaultPii: false`, user context `{ id }` only, "prevent storing IP addresses" enabled in the Sentry project; analytics events carry ids/enums/counts only | By design | Event catalogue review ([observability.md](observability.md) §8) |
| PRIVACY-3 | The app is transparent about data collection and usage. | In-app Privacy screen (INF-03) and Terms (INF-02); App Privacy label declares contact info, user id, photos, messages, other user content, crash and performance data; processors named in the policy: Sentry, Cloudflare (Turnstile, R2), Google (sign-in), Apple (sign-in), Render, Neon; privacy manifest in `app.config.ts` | Planned (policy placeholders, README §7 Q6) | Pre-submission checklist §5 |
| PRIVACY-4 | The app offers user control over their data. | Edit profile, delete listings, delete chats, block users (BC-22), report (BC-23), in-app account deletion PRO-06 (Guideline 5.1.1(v)) with Apple token revocation (BC-25), sign out | By design (BC-22/23/25 Proposed) | Flow tests in [auth.md](auth.md) |

## 3. API-side controls

| Control | Today (`backend.md`) | Change | BC | Status |
|---|---|---|---|---|
| Rate limits | login+Google share 10 / 15 min per IP; register 5 / h; email actions 5 / h; Turnstile 30 / 15 min (§8) | key login by IP + email, separate Google/Apple limiter, IP ceiling 50 / 15 min; clients honour `Retry-After` | BC-26 | Proposed |
| CORS allowlist | one origin `FRONTEND_ORIGIN` | list + one anchored regex for Vercel previews; `Vary: Origin` | BC-01 | Compatible |
| WebSocket origin and auth | origin must equal `FRONTEND_ORIGIN`; `?token=` | allowlist (absent origin allowed for native); `strict=1` close codes 4401/4403; `bearer` subprotocol | BC-03, BC-06 | Compatible |
| Input validation and error mapping | hand-written; some 500s on bad input | 400/404/413 mapping, JSON 404; new endpoints validate with zod | BC-10 | Compatible |
| Ban enforcement | role checked only at refresh | 403 `ACCOUNT_BANNED` on writes | BC-19 | Proposed |
| Upload filter | any file type | `image/*` only, extension from MIME | BC-12 | Compatible |
| Log redaction | full errors logged (passwords in body-parser errors) | redact; access log with route templates | BC-15 | Compatible |
| Google account linking | auto-links unverified accounts | null password hash + revoke tokens on link | BC-20 | Proposed |
| Refresh token reuse | non-atomic consume | atomic consume + grace window + `revoked_reason` | BC-21 | Proposed |
| Turnstile hostname | not checked | `TURNSTILE_ALLOWED_HOSTNAMES` + 10 s siteverify timeout | BC-08 | Compatible |
| `JWT_SECRET` strength | not checked | ≥ 32 random bytes; boot warning if shorter (part of BC-15 hardening, optional) | – | Planned |
| Dependency scanning | none | Renovate + `pnpm audit` in CI | – | Planned |
| Secret scanning | none | GitHub secret scanning + push protection (free on public repos; private repos need GitHub Secret Protection) or `gitleaks` in CI as the fallback | – | Planned |
| **No secrets in client bundles** | – | §3.1 | – | Planned |

### 3.1 CI bundle-secret check

`tooling/scripts/check-bundle-secrets.ts` (run with `tsx` in the `mobile-web-export` job, [monorepo.md](monorepo.md) §8) fails the build if a client bundle could contain a server secret.

| Input | How produced |
|---|---|
| Web preview export | `expo export -p web` → `apps/mobile/dist` |
| iOS JS bundle | `expo export -p ios --no-bytecode --output-dir dist-ios` (plain JS is easier to scan than Hermes bytecode; **verify the flag** on SDK 58) |
| Mobile source and config | `apps/mobile/src/**`, `app.config.ts` |

| Check | Rule | On match |
|---|---|---|
| Server-only names | `JWT_SECRET`, `DATABASE_URL`, `R2_SECRET_ACCESS_KEY`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `TURNSTILE_SECRET_KEY`, `APPLE_PRIVATE_KEY`, `APPLE_CREDENTIALS_ENC_KEY`, `SENTRY_AUTH_TOKEN`, `DEMO_USER_PASSWORD` | fail |
| Patterns | `-----BEGIN [A-Z ]*PRIVATE KEY-----`, `postgres(ql)?://` | fail |
| Real values | only values already present in the job's environment; never copy production secrets into GitHub just for this check | fail |
| Public-variable allowlist | every `EXPO_PUBLIC_[A-Z0-9_]+` referenced in source must be one of the eleven names in [environments.md](environments.md) §3.4 (stops `EXPO_PUBLIC_SOMETHING_SECRET`) | fail |
| Inline scripts | `dist/index.html` must contain no `<script>` without `src` (keeps the CSP in §4 strict) | fail |
| Output | file, byte offset and **rule name only**; the matched text is never printed | – |

## 4. Web preview hardening

| Topic | Decision |
|---|---|
| Token storage | **Proposed** ([ADR 0006](../adr/0006-auth-token-storage-and-web-fallback.md)): access token in memory; refresh token in `sessionStorage` (per tab, cleared when the tab closes; a new tab starts signed out). `tokenStore.web.ts` vs `tokenStore.native.ts` |
| Why not `localStorage` | Any XSS can read either store; `sessionStorage` limits the token's lifetime to the tab and the CSP below limits XSS (research §12, OWASP HTML5 cheat sheet) |
| Upgrade path | HttpOnly `Secure` `SameSite` refresh cookie through a Vercel rewrite proxy to the API (roadmap R-03) |
| Desktop presentation | CSS phone frame / 480 px column around the app, never an iframe, so `frame-ancestors 'none'` holds |

Headers in `apps/mobile/vercel.json` (all routes):

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com/gsi/client; connect-src 'self' https://marketplace-api-demo.onrender.com wss://marketplace-api-demo.onrender.com https://*.ingest.sentry.io https://accounts.google.com/gsi/; img-src 'self' data: blob: https://<r2-public-host> https://lh3.googleusercontent.com; frame-src https://challenges.cloudflare.com https://accounts.google.com/gsi/; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Strict-Transport-Security` | `max-age=63072000` |

| CSP note | Detail |
|---|---|
| `'unsafe-inline'` for styles | react-native-web and the styling library inject `<style>` rules and inline `style` attributes at runtime |
| No `'unsafe-inline'` for scripts | Expo's single-page export loads scripts by `src`; the §3.1 check fails the build if an inline script appears |
| Google paths | Google Identity Services script, iframe, XHR and stylesheet paths; confirm against Google's current CSP guidance when Google sign-in is wired up |
| Sentry host | Adjust to the project's ingest host (EU projects use a regional host) |

## 5. Pre-submission security checklist

| # | Check | Owner |
|---|---|---|
| 1 | Production `Info.plist` has no `NSAllowsArbitraryLoads`; ATS on | CI |
| 2 | Bundle-secret check green on the exact commit being built | CI |
| 3 | `pnpm audit --prod` has no unaccepted high/critical findings | CI |
| 4 | Privacy manifest present; a TestFlight upload produced no missing-reason e-mail (apple-policy-and-hig.md §3.1) | dev |
| 5 | App Privacy label answers match §2 PRIVACY-3; Privacy Policy URL set and placeholders filled | owner |
| 6 | Sentry scrubbing verified with a seeded test event; IP storage disabled | dev |
| 7 | Logout, account deletion and reinstall leave no tokens in the Keychain | QA |
| 8 | Block, report and filter flows work (Guideline 1.2) and the review demo account `demo@example.com` exists with seeded data | QA |
| 9 | The review build has `EXPO_PUBLIC_APPLE_SIGN_IN=true` and the API has BC-22 and BC-25 on (store launch blockers, lead decision 5); account deletion revokes Apple tokens (BC-25); no push UI is present until push ships (2.5.19) | QA |
| 10 | `EXPO_PUBLIC_APP_ENV=production` build points only at `https://` / `wss://` production hosts | CI (env schema) |
