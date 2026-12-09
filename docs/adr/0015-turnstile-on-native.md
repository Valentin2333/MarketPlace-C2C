# 0015. Cloudflare Turnstile on native: a hosted page in a WebView

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [auth.md](../architecture/auth.md), [backend-changes.md](../architecture/backend-changes.md) BC-08, BC-11, [0013](0013-demo-hosting.md) |
| Amended | 2026-12-09, before owner review: **production** hosts the page on the production web domain (lead decision, `MIGRATION_PLAN.md` §5). The Vercel preview hosts it for the demo only |

## Context

**Backend** ([backend.md](../discovery/backend.md) §7):
- `POST /auth/login` and `POST /auth/register` require a body field `turnstileToken`. `/auth/google` does not.
- siteverify checks only `success`: not `hostname`, and with no timeout.
- With no `TURNSTILE_SECRET_KEY`, the check is skipped.
- `POST /turnstile/verify` issues nothing that later requests need.

**Web app** ([frontend.md](../discovery/frontend.md) §1.2):
- A full-screen `RobotCheckGate` runs once per session.
- It is **advisory only**: nothing on the server checks it.

**Cloudflare** ([stack-and-hosting.md](../research/stack-and-hosting.md) §9):
- No native SDK; "you use a WebView… to load a webpage that contains the Turnstile widget."
- The WebView needs JavaScript, DOM storage, persisted cookies and a stable User-Agent.
- Widget hostnames are FQDNs, and "adding a hostname automatically authorizes all of its subdomains". The free plan allows 10 hostnames.
- Tokens are single-use and live 300 s.
- Dummy site key `1x00000000000000000000AA` always passes.
- `react-native-webview` 14.0.1 is bundled with SDK 58.

## Options considered

| | A. Hosted page in a WebView (chosen) | B. Server flag that skips Turnstile for app requests | C. App Attest / DeviceCheck instead | D. Inline HTML with `baseUrl` |
|---|---|---|---|---|
| Documented by Cloudflare | Yes | No; a policy hole anyone can spoof | n/a (Apple) | Unconfirmed |
| Bot protection kept | Yes | No | Yes, different signal | Unknown |
| Backend change | Hostname check (BC-08) | Yes | New endpoint + paid Apple account | None |
| UX | Small inline widget; may show a challenge | None | Invisible | Same as A |

## Decision

| Item | Rule |
|---|---|
| Page | One static `turnstile.html`, hosted in two places. **Production:** `apps/web/public/turnstile.html` (an additive static file in the existing web app), served at `https://marketplacec2c.netlify.app/turnstile.html`. Netlify should serve the file before the SPA rewrite `/* /index.html 200` (verify after the first deploy). **Demo:** `apps/mobile/public/turnstile.html`, deployed with the web preview at `https://marketplace-mobile.vercel.app/turnstile.html`; Vercel Hobby is non-commercial, so it never serves production. The URL is `EXPO_PUBLIC_TURNSTILE_PAGE_URL`, set per EAS profile. The app passes the site key as a query parameter (`?sitekey=<key>`), so preview and production can use different widgets with one page. The page accepts only a key matching Cloudflare's key format |
| Bridge | The page calls `window.ReactNativeWebView.postMessage(JSON.stringify({type, token}))` for `success`, `error` and `expired` |
| WebView | `react-native-webview` 14.0.1, with JS and DOM storage on and the default User-Agent. Navigation is limited to the page origin and `challenges.cloudflare.com` (plus `about:blank`/`about:srcdoc`) |
| Token use | One token per login/register attempt. A fresh widget run on every retry and after 300 s |
| Hostname allowlist | **Exact FQDNs** only: `marketplacec2c.netlify.app` on the production widget and API, `marketplace-mobile.vercel.app` on the demo widget and API. **Never** `netlify.app` or `vercel.app`, which would authorize every site on those platforms. The API checks the siteverify `hostname` against `TURNSTILE_ALLOWED_HOSTNAMES` (BC-08) |
| Keys | Site key from `GET /config` → `turnstile.siteKey` (BC-11, lead decision 7); fallback: the build-time `EXPO_PUBLIC_TURNSTILE_SITE_KEY` when `/config` fails or the server is older. Demo, per-PR previews and local dev: Cloudflare's always-pass **test keys** (site key `1x00000000000000000000AA` + the matching test secret on the demo API), so the widget and token flow are exercised but real bot protection exists only in production ([environments.md](../architecture/environments.md), lead decision 2026-12-09) |
| Web preview | Renders the normal widget in the form. The WebView is native-only (`TurnstileField.native.tsx` / `.web.tsx`) |
| Feature switch | Detection via `GET /config` → `turnstile.required` (BC-11, lead decision 7). Hidden when it is `false`. If `/config` fails, Turnstile is required iff the build-time site key is set (mirrors the web) |
| Robot gate | **Dropped** in the Expo app on iOS and on the web preview. The server never relied on it |
| Google / Apple sign-in | No Turnstile, matching the API |

```mermaid
sequenceDiagram
    participant App as iOS app
    participant WV as WebView (turnstile.html)
    participant CF as Cloudflare
    participant API as API
    App->>API: GET /config
    API-->>App: turnstile required and siteKey
    App->>WV: load EXPO_PUBLIC_TURNSTILE_PAGE_URL with sitekey param
    WV->>CF: run widget
    CF-->>WV: token (single use, 300 s)
    WV-->>App: postMessage success + token
    App->>API: POST /auth/login with turnstileToken
    API->>CF: siteverify (10 s timeout)
    CF-->>API: success + hostname
    API-->>App: 200 tokens, or 400 verification failed
```

## Consequences

**Positive**
- The same bot protection as the web, with no server-side bypass.
- No extra hosting: the page ships with the existing web app (production) and with the web preview (demo).
- Native login in production doesn't depend on the Vercel Hobby preview.

**Negative**
- A visible widget on the login and register screens, and occasional interactive challenges.
- Two copies of one small file: CI should check that `apps/web/public/turnstile.html` and `apps/mobile/public/turnstile.html` are identical.
- `apps/web` gets one additive file. Nothing else in the web app changes.
- Inline-HTML loading (D) stays unverified and unused.

**Follow-ups**
- App Attest / DeviceCheck (C) can be revisited once an Apple account exists.

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §9
- [backend.md](../discovery/backend.md) §7, [frontend.md](../discovery/frontend.md) §1.2
- https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/ (checked 2026-12-09)
- https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/ (checked 2026-12-09)
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ (checked 2026-12-09)
- https://developers.cloudflare.com/turnstile/troubleshooting/testing/ (checked 2026-12-09)
