---
title: "Architecture"
chapter: 3
summary: "One Expo codebase becomes both the iPhone app and a web preview. Both use a shared, typed API client to talk to the existing Express API, which keeps serving the live web app unchanged. Sessions use short-lived tokens in memory and a refresh token in the iPhone Keychain. The design is recorded in 18 architecture decision records and checked against the OWASP mobile security standard."
---

# 3 Architecture

This chapter summarises `docs/architecture/` (15 documents) and `docs/adr/` (18 decision records). It describes the **planned** system. The existing web app, API and database are live; everything for the iPhone is being built.

## 3.1 The big picture in plain words

- **One app, two outputs.** The iPhone app is written once in TypeScript with React Native and Expo. The same code also compiles to a website (the "web preview"), so people without an iPhone can try it.
- **One backend for everyone.** The live web app, the iPhone app and the preview all talk to the same API and database. An item listed on the phone appears on the website at once.
- **The phone never touches the database.** It only calls the API over HTTPS, and receives live chat events over a secure WebSocket.
- **Shared rules in shared code.** The shape of every API response is defined once (with the zod library) and checked in the app, the API and the tests, so a change on one side cannot silently break the other.

## 3.2 System context (C4 level 1)

The **C4 model** describes software at four zoom levels: context, containers, components and code. This document uses the first three.

```mermaid
flowchart TB
    PER["People<br>guests, buyers, sellers"]
    MODP["Moderators<br>admins"]
    SYS["MarketPlace system<br>iPhone app, web preview,<br>web app, API, database"]
    APL["Apple<br>App Store, TestFlight,<br>Sign in with Apple"]
    GOO["Google<br>Sign-In, Gmail API"]
    CLF["Cloudflare<br>Turnstile, R2 storage"]
    EAS["Expo EAS<br>cloud builds and updates"]
    SEN["Sentry<br>crash and error reports"]
    PER --> SYS
    MODP --> SYS
    SYS --> APL
    SYS --> GOO
    SYS --> CLF
    SYS --> EAS
    SYS --> SEN
```

*Figure 3.1: System context. Every outside service on the right is a vendor account; chapter 10 lists their costs.*

## 3.3 Containers (C4 level 2)

```mermaid
flowchart TB
    subgraph CLIENTS["Clients"]
        IOS["iPhone app<br>Expo SDK 58"]
        PREV["Web preview<br>Expo web export on Vercel"]
        WEB["Web app (live)<br>Vite and React on Netlify"]
    end
    subgraph BACK["Backend on Render (live, extended)"]
        API["Express 5 API<br>REST and JSON"]
        WSS["WebSocket server<br>same process"]
    end
    DB[("Postgres on Neon")]
    R2[("Cloudflare R2<br>listing photos")]
    TSV["Cloudflare Turnstile<br>bot check"]
    GML["Gmail API<br>verify and reset emails"]
    IDP["Google and Apple<br>identity token checks"]
    SNT["Sentry"]
    IOS -- "HTTPS" --> API
    IOS -- "WSS" --> WSS
    PREV -- "HTTPS and WSS" --> API
    WEB -- "HTTPS and WSS" --> API
    API --> DB
    API --> R2
    API --> TSV
    API --> GML
    API --> IDP
    IOS -. "crash reports" .-> SNT
```

*Figure 3.2: Containers. The demo environment is an exact copy with its own Render service, Neon project and R2 bucket (decision D2), so demo users never see production data.*

| Container | Technology | Hosting | Status |
|---|---|---|---|
| iPhone app | Expo SDK 58.1.2, React Native 0.88.2, React 19.3, Expo Router 58 | App Store (later) | Planned |
| Web preview | Same code, `expo export -p web`, single-page output | Vercel | Planned |
| Web app | Vite, React 19 | Netlify | Live, unchanged |
| API and WebSocket | Express 5, `ws`, raw SQL through `pg` | Render | Live, extended additively |
| Database | Postgres | Neon | Live |
| Photo storage | Cloudflare R2 | Cloudflare | Live |

## 3.4 Components of the iPhone app (C4 level 3)

```mermaid
flowchart TB
    subgraph MOB["apps/mobile"]
        RT["Routes<br>tabs, stacks, sheets"]
        SES["Session<br>restore, ban and update gates"]
        AUF["Auth<br>login, sign-up, Turnstile view"]
        LST["Listings and favorites"]
        SEL["Selling<br>photo pipeline"]
        MSG["Messages<br>inbox and thread"]
        MDR["Moderation<br>report, block, admin"]
        DSY["Design system<br>ui and theme"]
        DAT["Data layer<br>query cache, persister,<br>realtime lifecycle"]
        PLT["Platform services<br>Keychain, haptics, images,<br>network, monitoring"]
    end
    ACL["api-client package<br>fetch, refresh, WebSocket client"]
    SHR["shared package<br>zod schemas and types"]
    RT --> SES
    RT --> AUF
    RT --> LST
    RT --> SEL
    RT --> MSG
    RT --> MDR
    LST --> DSY
    SEL --> DAT
    MSG --> DAT
    DAT --> ACL
    DAT --> PLT
    ACL --> SHR
```

*Figure 3.3: Main components. Each feature module owns its screens' logic; the routes stay thin.*

## 3.5 Monorepo layout and dependencies

A **monorepo** keeps several apps and packages in one repository so they can share code and one CI pipeline. The tools are **pnpm 12** workspaces (package manager) and **Turborepo** (task runner with caching) [S160](99-sources.md#s160) [S161](99-sources.md#s161).

| Folder | Package | What it is |
|---|---|---|
| `apps/web` | `@marketplace/web` | The live web app (moved from `frontend/`) |
| `apps/api` | `@marketplace/api` | The live API (moved from `backend/`) |
| `apps/mobile` | `@marketplace/mobile` | The iPhone app and web preview (new) |
| `packages/shared` | `@marketplace/shared` | zod schemas, types, enums, limits. Its only runtime dependency is zod. |
| `packages/api-client` | `@marketplace/api-client` | Typed fetch client, single-flight token refresh, WebSocket client; `/query` entry with TanStack Query hooks |
| `tooling/tsconfig` | `@marketplace/tsconfig` | Shared TypeScript settings |
| `tooling/scripts` | — | TypeScript checks run with `tsx`: import boundaries, secrets in the web bundle, bundle size |
| `docs/pdf` | `@marketplace/docs-pdf` | The source of this document |

```mermaid
flowchart TB
    subgraph APPS["apps"]
        MOB["@marketplace/mobile"]
        API["@marketplace/api"]
        WEB["@marketplace/web"]
    end
    subgraph PKGS["packages"]
        ACL["@marketplace/api-client"]
        SHR["@marketplace/shared"]
    end
    TSC["@marketplace/tsconfig"]
    MOB --> ACL
    MOB --> SHR
    ACL --> SHR
    API --> SHR
    WEB -. "later (D7)" .-> ACL
    MOB --> TSC
    API --> TSC
    ACL --> TSC
    SHR --> TSC
```

*Figure 3.4: Package dependencies. Packages never import from apps, so there are no cycles.*

| Rule | Why |
|---|---|
| `packages/*` never import from `apps/*` | No cycles; packages stay reusable |
| `api-client` core imports no React, React Native or Expo code; storage is injected | The same client serves iPhone, web preview and, later, the web app |
| Only `api-client/query` imports TanStack Query | The core stays framework-free |
| No `enum`, `namespace` or parameter properties in packages | Every bundler (Metro, Vite, Node type stripping) can read the source directly |

## 3.6 Layers inside the iPhone app and import rules

```mermaid
flowchart TB
    R["app/<br>routes and layouts, thin"]
    F["src/features/*<br>one module per area"]
    UI["src/ui<br>design-system components"]
    TH["src/theme<br>tokens and generated CSS"]
    D["src/data<br>client, query cache, realtime"]
    AC["@marketplace/api-client"]
    P["src/platform/*<br>secure store, haptics, images,<br>network, analytics, monitoring"]
    SH["@marketplace/shared"]
    R --> F
    R --> UI
    F --> UI
    F --> D
    F --> P
    UI --> TH
    UI --> P
    D --> AC
    D --> P
    AC --> SH
    P --> SH
```

*Figure 3.5: Imports only flow downwards. Biome's `noRestrictedImports` rule flags violations in the editor; a `tsx` script enforces them in CI.*

| Layer | Must stay |
|---|---|
| Routes (`app/`) | Thin: parse route parameters with zod, render one feature screen. No fetching, no business rules. |
| Features | The only place that combines data, UI and platform services for a screen |
| Design system | No data fetching; no knowledge of features |
| Data | The only place that creates the API client and query cache |
| Platform | Wraps device APIs. Code that differs between iPhone and web lives in `.native.ts` / `.web.ts` files. |

## 3.7 Data flow and caching

Server data is cached with **TanStack Query 5**, the only server-state cache in the app (ADR 0003). Each kind of data has its own freshness rule.

```mermaid
flowchart TB
    SCR["Feature screen"]
    HK["Query hooks<br>api-client/query"]
    QC["Query cache"]
    PER["Persisted cache<br>survives restarts, busted by app version"]
    CORE["api-client core<br>timeout, refresh, zod check"]
    TOK["Token store<br>Keychain on iPhone"]
    API["Express API"]
    WSC["WebSocket client"]
    RTL["Realtime handler<br>writes events into the cache"]
    NET["Network status"]
    FOC["App foreground status"]
    SCR --> HK
    HK --> QC
    QC <--> PER
    HK --> CORE
    CORE --> TOK
    CORE -- "HTTPS JSON" --> API
    API -- "WSS events" --> WSC
    WSC --> RTL
    RTL --> QC
    NET --> QC
    FOC --> QC
```

*Figure 3.6: Data flow. Screens never call `fetch` directly.*

| Data | Fresh for | Refetched when | Kept across restarts |
|---|---|---|---|
| App config (`/config`) | 5 min | Launch, foreground | Yes |
| Categories | 24 h | — | Yes |
| Listing feed | 30 s | Pull to refresh, "New listings" pill | First page only |
| Listing detail | 60 s | Screen focus | No |
| Favourite IDs | 5 min | Login, foreground | Yes |
| Conversations | Always refetched | Inbox focus, after a realtime gap | No |
| Unread count | 30 s | Foreground, realtime gap, polling | No |

| Policy | Rule |
|---|---|
| Retries | Reads up to 3 times with randomised ("full jitter") back-off; writes never retried automatically; 429 waits for `Retry-After` |
| Timeouts | 15 s per request; 60 s while the demo server is waking up |
| Offline | Reads pause and show cached data; writes fail fast with a visible message; nothing is silently queued |
| Optimistic updates | Favourite heart, mark as read, send message: shown at once, rolled back on error |
| Persistence | Only non-sensitive keys are persisted; the persisted cache is discarded when the app version changes |

### Realtime chat

The WebSocket is open only while a signed-in user has the app in the foreground (ADR 0014). The access token is refreshed before every connect.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Connecting: signed in, app in foreground
    Connecting --> Open: connected
    Connecting --> Backoff: failed
    Open --> Backoff: dropped
    Backoff --> Connecting: wait 1 s, doubling up to 30 s
    Backoff --> Degraded: 3 failures in a row
    Degraded --> Connecting: keep trying, poll meanwhile
    Open --> Paused: app goes to background
    Paused --> Connecting: app returns
    Open --> Offline: network lost
    Offline --> Connecting: network back
    Open --> Stopped: log out or ban
    Stopped --> [*]
```

*Figure 3.7: Realtime connection states. In "Degraded" the app polls the open thread every 10 s and the unread count every 30 s.*

## 3.8 Authentication

The existing API already suits a phone: a **JWT access token** valid for 15 minutes and an opaque **refresh token** valid for 30 days, both sent in the JSON body, no cookies. The iPhone app adds no new token mechanism.

| Item | Where it lives | Why |
|---|---|---|
| Access token | Memory only, on every platform | Never written to disk |
| Refresh token (iPhone) | Keychain, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` | Encrypted by iOS; never copied to backups or a new phone |
| Refresh token (web preview) | `sessionStorage`, with a strict Content Security Policy | `expo-secure-store` has no web version [S98](99-sources.md#s98); safer than the live web app's `localStorage` (D5) [S156](99-sources.md#s156) |
| Session snapshot (`id`, `role`, `name`, `avatarUrl`) | Keychain | Shows the right screen instantly on launch |

### Login (email and password with Turnstile)

```mermaid
sequenceDiagram
    actor U as User
    participant App as iPhone app
    participant WV as Turnstile web view
    participant CF as Cloudflare
    participant API as API
    participant KC as Keychain
    U->>App: email and password
    App->>WV: open the hosted Turnstile page
    WV->>CF: run the challenge
    CF-->>WV: one-time token
    WV-->>App: token via postMessage
    App->>API: POST /auth/login with email, password and token
    API->>CF: verify token and hostname
    CF-->>API: success
    API-->>App: access token, refresh token, user
    App->>KC: save refresh token and snapshot
    App->>App: keep access token in memory
    App-->>U: signed in, pending action replayed
```

*Figure 3.8: Login. Turnstile runs in a WebView that loads a small page from the web domain, because Cloudflare's widget needs a real web origin [S141](99-sources.md#s141) [S142](99-sources.md#s142). The demo uses Cloudflare's always-pass test keys [S143](99-sources.md#s143).*

### Refresh (single-flight, atomic rotation)

```mermaid
sequenceDiagram
    participant S as Screens
    participant C as api-client
    participant KC as Keychain
    participant API as API
    S->>C: requests A and B
    C->>API: A with access token
    API-->>C: 401 token expired
    C->>C: start one refresh, B waits
    C->>KC: read refresh token
    C->>API: POST /auth/refresh
    alt rotation succeeds
        API-->>C: new token pair, old refresh token revoked
        C->>KC: store new refresh token
        C->>API: replay A, send B
        API-->>C: 200
        C-->>S: data
    else refresh rejected
        API-->>C: 401
        C->>KC: clear tokens
        C-->>S: session expired event
    end
```

*Figure 3.9: Refresh. With decision D4 the server rotates the token atomically, with a 10-second grace window so two browser tabs do not log each other out.*

### Logout

```mermaid
sequenceDiagram
    actor U as User
    participant App as iPhone app
    participant API as API
    participant KC as Keychain
    U->>App: Log out
    App->>API: POST /auth/logout with refresh token, best effort
    App->>KC: delete refresh token and snapshot
    App->>App: drop access token, clear cache, close WebSocket
    App-->>U: browsing as guest
    API-->>App: 204 or an error, ignored
```

*Figure 3.10: Logout always succeeds on the device, even offline.*

Other flows documented in `auth.md`: registration and email verification, Google sign-in (the server accepts several audiences, one per client), Sign in with Apple (behind a switch, D3), session restore on launch, ban detection, password reset and account deletion, plus a threat table (T1–T13).

## 3.9 Error handling

Every request goes through one pipeline in the API client, so every screen behaves the same way.

```mermaid
flowchart TB
    REQ["Screen requests data"]
    ON{"Online?"}
    CCH["Show cached data<br>offline banner"]
    SND["Send with a timeout"]
    RES{"Response"}
    VAL{"Body matches<br>the schema?"}
    OKR["Show data"]
    CTR["Contract error<br>generic message, Sentry error"]
    REF["401: refresh once<br>and replay"]
    INL["400, 403, 404, 409<br>inline, toast or gone state"]
    CDN["429: countdown"]
    RTY["5xx or timeout<br>reads retried 3 times"]
    ERS["Error state<br>Try again"]
    REQ --> ON
    ON -- "no" --> CCH
    ON -- "yes" --> SND
    SND --> RES
    RES -- "2xx" --> VAL
    VAL -- "yes" --> OKR
    VAL -- "no" --> CTR
    RES -- "401" --> REF
    RES -- "4xx" --> INL
    RES -- "429" --> CDN
    RES -- "5xx" --> RTY
    RTY --> ERS
```

*Figure 3.11: Request pipeline.*

| Kind | Example | What the user sees | Sentry level |
|---|---|---|---|
| Offline | Airplane mode | Banner; cached data read-only | Breadcrumb |
| Timeout | Demo server waking | Skeleton, then "Waking up the server…", then Try again | Breadcrumb |
| Validation (400) | Title too short | Inline field error | Breadcrumb |
| Unauthorized (401) | Expired token | Nothing (silent refresh) or the sign-in sheet | Breadcrumb |
| Banned (403) | Banned user writes | "Account suspended" screen | Info |
| Not found (404) | Deleted listing | In-place "no longer available" | Breadcrumb |
| Rate limited (429) | Too many logins | Countdown | Info |
| Server (5xx) | Crash on the server | Error state or toast, never raw text | Error |
| Contract | Response shape changed | Generic error | **Error** (schema name only, no values) |
| Update required | App version too old | Full-screen SYS-05 | Info |
| Render crash | Bug in a screen | Route error boundary with Try again | Error |

**No personal data in logs.** Tokens, emails, passwords and message text are never logged; Sentry's `beforeSend` scrubs them. In v1 the app does not attach a user to crash reports, so crash data can be declared "not linked to the user" in App Privacy (ADR 0012).

## 3.10 Environments

```mermaid
flowchart TB
    subgraph LOC["Local"]
        LDV["Dev build or simulator<br>and web preview"]
        LAP["API on localhost"]
        LDB[("Local Postgres 16<br>or a Neon dev branch")]
    end
    subgraph DEM["Demo"]
        DIO["iPhone preview build<br>EAS channel preview"]
        DVC["Vercel web preview"]
        DAP["Render free API"]
        DDB[("Own Neon project<br>and R2 bucket")]
    end
    subgraph PRD["Production"]
        PIO["App Store build<br>needs Apple account"]
        PWB["Netlify web app"]
        PAP["Render API"]
        PDB[("Neon and R2 production")]
    end
    LDV --> LAP
    LAP --> LDB
    DIO --> DAP
    DVC --> DAP
    DAP --> DDB
    PIO --> PAP
    PWB --> PAP
    PAP --> PDB
```

*Figure 3.12: Environments. A staging environment (a Neon branch of production on a paid Render instance) is planned for when production has real users.*

| | Local | Demo | Staging (future) | Production |
|---|---|---|---|---|
| Purpose | Development | Public demo and App Review account | Pre-release checks | Live marketplace |
| iPhone build profile | `development`, `development-simulator` | `preview`, `preview-simulator` | — | `production` |
| Bundle ID | `com.marketplacec2c.app.dev` | `com.marketplacec2c.app.preview` | — | `com.marketplacec2c.app` |
| Update channel | `development` | `preview` | — | `production` |
| Turnstile | Test keys | Test keys (always pass) | Real keys | Real keys |
| Data | Seeded locally | Seeded, resettable (guarded by `DEMO_MODE` and a host allowlist) | Copy of production | Real users |

### Environment variables (names only)

Values are never written in documents. Variables starting with `EXPO_PUBLIC_` are compiled into the app bundle and are **never secret**; CI checks the web bundle for anything that looks like a secret.

| Group | Variable names |
|---|---|
| API, existing (17) | `DATABASE_URL`, `PORT`, `FRONTEND_ORIGIN`, `JWT_SECRET`, `GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GOOGLE_CLIENT_ID`, `TURNSTILE_SECRET_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`, `R2_STORAGE_LIMIT_GB`, `NODE_ENV` |
| API, new: access and clients | `CORS_ORIGINS`, `CORS_ORIGIN_REGEX`, `EMAIL_LINK_BASE_URL`, `WS_HEARTBEAT_MS`, `GOOGLE_CLIENT_IDS`, `TURNSTILE_ALLOWED_HOSTNAMES`, `TURNSTILE_SITE_KEY`, `LOG_LEVEL` |
| API, new: app versions | `MIN_SUPPORTED_APP_VERSION`, `LATEST_APP_VERSION` |
| API, new: demo | `DEMO_MODE`, `DEMO_USER_PASSWORD`, `DEMO_DATABASE_HOSTS` |
| API, new: switches (D3, D4) | `BAN_ENFORCEMENT_ENABLED`, `REFRESH_ROTATION_GRACE_SECONDS`, `USER_BLOCKING_ENABLED`, `MESSAGE_REPORTS_ENABLED`, `CONTENT_FILTER_ENABLED`, `CONTENT_FILTER_EXTRA_TERMS`, `APPLE_SIGN_IN_ENABLED` |
| API, new: Sign in with Apple | `APPLE_BUNDLE_IDS`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_CREDENTIALS_ENC_KEY` |
| API, deferred | `IDEMPOTENCY_TTL_SECONDS` |
| Web app (unchanged) | `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_TURNSTILE_SITE_KEY` |
| Mobile, public | `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`, `EXPO_PUBLIC_WEB_URL`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_TURNSTILE_SITE_KEY`, `EXPO_PUBLIC_TURNSTILE_PAGE_URL`, `EXPO_PUBLIC_APPLE_SIGN_IN`, `EXPO_PUBLIC_ANALYTICS` |
| Mobile, build time (not public) | `APP_VARIANT`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `GOOGLE_IOS_URL_SCHEME`, `EAS_PROJECT_ID` |
| CI only | `VERCEL_AUTOMATION_BYPASS_SECRET`, `EXPO_TOKEN`, `SENTRY_AUTH_TOKEN` |

| Key variable | Local | Demo | Production | Secret? |
|---|---|---|---|---|
| `DATABASE_URL` | Local or dev branch | Demo Neon project | Production Neon | Yes |
| `JWT_SECRET` | Local only | Demo only | Production only | Yes |
| `TURNSTILE_SECRET_KEY` | Test key | Test key | Real key | Yes |
| `CORS_ORIGINS` | Local web and preview origins | Vercel alias and previews, Netlify | Netlify and app origins | No |
| `MIN_SUPPORTED_APP_VERSION` | Unset | Set per release | Set per release | No |
| `APPLE_SIGN_IN_ENABLED` | Off | On for review builds | On at store launch | No |
| `EXPO_PUBLIC_API_URL` | Localhost | Demo API | Production API | No |

## 3.11 Security: OWASP MASVS summary

The **OWASP MASVS** (Mobile Application Security Verification Standard, v2.1.0) is the industry checklist for mobile app security [S155](99-sources.md#s155). Each control below is **planned**; the column "How we check" says how it will be verified.

| Group | Controls | Our approach | How we check |
|---|---|---|---|
| STORAGE-1, 2 | Store secrets securely; prevent leaks | Keychain for the refresh token; access token in memory; no tokens, emails or messages in logs | Code review; Sentry scrubbing tests |
| CRYPTO-1, 2 | Strong crypto; key management | No custom crypto in the app; OS TLS; server keys only in Render environment variables | CI bundle-secret check |
| AUTH-1, 2, 3 | Secure auth; local auth; sensitive operations | Rotating refresh tokens, single-flight refresh, server checks of Google and Apple tokens; no biometric lock in v1; type-to-confirm before account deletion | Auth flow tests |
| NETWORK-1, 2 | Secure traffic; pinning | HTTPS and WSS only, App Transport Security on. **No certificate pinning**: the hosts rotate certificates outside our control. | Build config review |
| PLATFORM-1, 2, 3 | Deep links, WebViews, UI | Every link parameter validated with zod; one WebView (Turnstile) locked to two origins; destructive actions confirmed | Unit tests |
| CODE-1, 2, 3, 4 | Up-to-date platform; forced updates; dependencies; input validation | iOS 16.4 minimum; SYS-05 update gate driven by `/config`; Renovate and `pnpm audit`; zod on every response, event and parameter | CI `audit` job; contract tests |
| RESILIENCE-1 to 4 | Jailbreak, tamper, analysis | **Not applicable** for v1: no payments and nothing secret on the device; the server enforces all permissions | Revisit if payments are added |
| PRIVACY-1 to 4 | Minimise, anonymise, be transparent, give control | System photo picker; no tracking; in-app privacy policy; edit, delete, block, report, delete account | App Privacy review (chapter 7) |

## 3.12 Performance budgets

| Area | Budget |
|---|---|
| Cold start (time to first screen, p75) | ≤ 2.5 s; warm start ≤ 1.0 s |
| Animation | 60 fps (120 fps on ProMotion screens); frozen frames ≤ 0.5 %, slow frames ≤ 5 % |
| iPhone JS bundle | ≤ 5 MB |
| Web preview initial JS | ≤ 500 kB gzip; any PR may grow it by at most 5 % |
| Web vitals | LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 |
| Photos | Listing uploads ≤ 1280 px, JPEG quality 0.72 (≤ 350 kB); avatars 1024 px, quality 0.8 |
| Memory | ≤ 300 MB |
| API p95 | `GET /listings` 300 ms, listing detail 200 ms, writes 400 ms, refresh 250 ms |
| Realtime | Message delivery ≤ 1 s |

**p75 / p95** mean "75 % / 95 % of measurements are at or below this value".

## 3.13 Observability

**Observability** means being able to tell, from the outside, whether the app is healthy. Sentry collects crashes and errors; it is only enabled when a DSN is set and never in development (ADR 0012) [S145](99-sources.md#s145).

| Signal | Target | Alert when |
|---|---|---|
| Crash-free sessions | ≥ 99.5 % | Below 99.5 % over 24 h |
| Crash-free users | ≥ 99.0 % | — |
| App hangs | ≤ 0.5 % of sessions | — |
| API 5xx rate | < 1 % | Error spike of 3× the baseline |
| Contract errors | 0 | More than 10 per hour |
| New error type | — | Any new issue in a release |
| Hosting | — | Render deploy failed; R2 close to its storage cap; Neon compute hours running out |

Each build reports its release as `com.marketplacec2c.app@<version>+<build>`, so a crash can be tied to the exact build and over-the-air update.

## 3.14 Architecture decision records (ADRs)

An **ADR** is a short document that records one decision, the options considered and why one was chosen. All 18 were approved with decisions D1–D14 on 2026-12-09.

| ADR | Decision | One-line summary |
|---|---|---|
| 0001 | Expo managed workflow with CNG | Native folders are generated, not committed; iOS builds run only on EAS |
| 0002 | Expo Router | Five NativeTabs; URLs mirror the website; protected routes are UX only, the server enforces access |
| 0003 | TanStack Query and client state | One server-state cache; a client store only if real cross-screen state appears |
| 0004 | Styling: Uniwind | Uniwind 1.14.1 with Tailwind 4, after a Phase 1 spike; NativeWind 4 as fallback (D1) |
| 0005 | Design tokens | `tokens.ts` is the single source; a script generates the theme CSS; CI fails if it is stale |
| 0006 | Token storage | Keychain on iPhone; memory and `sessionStorage` on the web preview (D5) |
| 0007 | Monorepo with pnpm and Turborepo | pnpm 12 workspaces, Turbo caching for lint, type-check, test, build and PDF |
| 0008 | Internal package build | Bundlers read package source through an export condition; the API uses compiled output |
| 0009 | TypeScript 6, not 7 | TypeScript 7.0 ships without the JavaScript compiler API that tools need [S157](99-sources.md#s157) (D10) |
| 0010 | Biome replaces ESLint | One config, one formatting commit, ESLint removed [S159](99-sources.md#s159) (D8) |
| 0011 | Testing stack | Vitest for packages and API; jest-expo and RNTL for the app; Playwright for the web preview; Maestro later (D9) |
| 0012 | Monitoring and analytics | Sentry only with a DSN and outside development, no personal data; analytics behind an interface, no vendor yet |
| 0013 | Demo hosting | Render free in its own workspace, own Neon and R2; web preview on Vercel (D2) |
| 0014 | Realtime on mobile | Foreground-only WebSocket for signed-in users; back-off 1–30 s; events update the cache |
| 0015 | Turnstile on native | A hosted page in a WebView; exact hostnames; test keys outside production |
| 0016 | Update runtime policy | `fingerprint` runtime versions; over-the-air updates for fixes only (chapter 8) |
| 0017 | Sign in with Apple | Added for Guideline 4.8, behind a build-time switch that is on in every review build (D3) |
| 0018 | API evolution | Additive-only REST changes, `/config` minimum app version, strict contract tests |
