# MarketPlace C2C → iOS (React Native / Expo): Migration Plan

| | |
|---|---|
| **Status** | **Approved 2026-12-09 (D1–D14 as recommended).** Phase 1 in progress: 1a (monorepo, tooling, CI, standards) done; 1b (shared packages, api-client, Expo skeleton) next. |
| **Branch** | `feat/react-native-ios` |
| **Date** | 2026-12-09 |
| **Plan owner** | Tech lead (Claude). Decisions marked *Proposed* need your sign-off. |

**What this is.** This plan rebuilds the MarketPlace C2C web app as a native-feeling iOS app with Expo SDK 58 and React Native 0.88. It also ships a web preview on Vercel and a technical-documentation PDF. Web and iOS share the **same Express API and Postgres database**. The mobile app never touches the database directly.

**Start here:** the [decisions that need your approval](#1-decisions-that-need-your-approval). Everything else in the plan follows from them.

---

## Contents

1. [Decisions that need your approval](#1-decisions-that-need-your-approval)
2. [Chosen versions](#2-chosen-versions-checked-2026-12-09)
3. [What discovery found](#3-what-discovery-found)
4. [Product plan (Phase 0.2)](#4-product-plan-phase-02)
5. [Architecture (Phase 0.3)](#5-architecture-phase-03)
6. [API contract](#6-api-contract)
7. [Backend changes](#7-backend-changes)
8. [Demo hosting plan](#8-demo-hosting-plan)
9. [Risks](#9-risks)
10. [Timeline and milestones](#10-timeline-and-milestones)
11. [Task breakdown, owners and dependencies](#11-task-breakdown-owners-and-dependencies)
12. [What I need from you](#12-what-i-need-from-you)
13. [Document map](#13-document-map)

---

## 1. Decisions that need your approval

Each row has a recommendation. Reply with the IDs you accept or change, e.g. "approve all" or "D1: NativeWind, D4: defer".

| ID | Decision | Recommendation | Alternatives | Why it matters |
|---|---|---|---|---|
| **D1** | **Styling library** | **Uniwind 1.14.1 + Tailwind CSS 4.** Same `className` approach as NativeWind, built on tokens ([ADR-0004](docs/adr/)). | (a) NativeWind 4.2.7 + Tailwind **3**.4.19. (b) NativeWind 5.0.0-rc.2. | You asked for NativeWind, but its stable release (4.2.7) needs Tailwind v3 and officially supports only Expo SDK **57**, with open memory-leak issues on SDK 58. NativeWind 5 is a release candidate its docs mark "not intended for production use". Uniwind is MIT-licensed, stable on React Native 0.88 and matches our Tailwind 4 standard ([research §3](docs/research/stack-and-hosting.md)). |
| **D2** | **Demo API host** | **Render (free, in a separate workspace from production) + a new Neon project + a separate R2 bucket.** | (a) Vercel, which needs Redis pub/sub for chat fan-out and reconnects every 300 s on Hobby. (b) Render Starter (paid, no spin-down). | Vercel can now run WebSockets, but our realtime layer keeps sockets in memory on one instance and Hobby closes sockets at 300 s. Render runs the API **unchanged**. Free tier cost: about 1 min of cold start after 15 min idle; the app shows a "waking the server" state ([research §6–7](docs/research/stack-and-hosting.md)). |
| **D3** | **App Store compliance features** (backend + DB migrations) | **Build them in Phase 2**, each behind config so the web is unaffected until you enable it: user **blocking**, **report a chat message**, a **prohibited-items / objectionable-content filter** (off by default in production), and **Sign in with Apple** behind a flag. | Defer all of them to a "pre-store" phase after the demo. | Apple guideline 1.2 requires filter + report + **block** + contact info (verified verbatim). Guideline 4.8 requires an *equivalent privacy-focused login* alongside Google; Sign in with Apple is the practical way to meet it. Without these the app will be rejected ([Apple research](docs/research/apple-policy-and-hig.md)). Three of these items need **new tables** (draft SQL is in [backend-changes.md](docs/architecture/backend-changes.md), not applied). |
| **D4** | **Auth and security fixes** (behaviour changes) | **Do all three:** (1) server-side ban enforcement on *writes* (403 `ACCOUNT_BANNED`), keeping login and `/auth/me` working so both clients still show the "suspended" screen; (2) close the Google auto-link **account pre-hijack** hole; (3) make refresh-token rotation atomic. | Leave as is; document only. | All three are real issues today on the web too (see [backend discovery §3](docs/discovery/backend.md)). None changes what a well-behaved web user sees. |
| **D5** | **Web-preview token storage** | Access token **in memory**; refresh token in **`sessionStorage`**, with a strict CSP. This is equal to or better than today's web app, which uses `localStorage` for both. | An HttpOnly refresh cookie via a same-site Vercel proxy plus an opt-in cookie mode on the API. This is an auth change, and Render cold starts (about 1 min) may exceed the proxy's timeout (*assumption, to verify*). | `expo-secure-store` doesn't exist on web. Native iOS uses the Keychain either way ([ADR-0006](docs/adr/)). |
| **D6** | **Monorepo move** | `frontend/` → `apps/web`, `backend/` → `apps/api`, with pnpm 12 workspaces + Turborepo. | Keep the `frontend/` and `backend/` folder names. | After merge, **you must update the Netlify base directory and the Render root directory and build command** (a runbook will be provided). A failed build keeps the previous deploy live (confirmed for Render; *assumed* for Netlify, to verify before merge), so production doesn't go down, but auto-deploys stop until the settings are updated. |
| **D7** | **Web app adopting the shared `api-client`** | **Defer to a follow-up PR.** In this PR the web only gets moved and linted. | Migrate the web to TanStack Query + `api-client` now. | It protects the "don't break the web app" rule. The client is built framework-agnostic so the web can adopt it later. |
| **D8** | **Lint and format** | **Biome** for every package. ESLint rules are ported with `biome migrate eslint`, then ESLint is removed. Formatting of the existing code is **one mechanical commit**, listed in `.git-blame-ignore-revs`. | Biome only for new packages; keep ESLint in web and api. | Org standard and your brief both say Biome. |
| **D9** | **Mobile test runner** | **jest-expo + Jest 30 + React Native Testing Library 14** for React Native component tests; **vitest 5** for the API, `shared` and `api-client`; **Playwright** for end-to-end tests against the web preview. | vitest for React Native, which isn't officially supported. | This deviates from the org's vitest default, but only for React Native components ([research §5](docs/research/stack-and-hosting.md)). |
| **D10** | **TypeScript version** | **~6.0.3 everywhere.** The API moves up from 5.9. | TypeScript 7.0.2 (the native compiler). | TS 7.0 has no compiler API. Expo's SDK 58 template pins 6.0, and typescript-eslint and ts-jest reject 7 ([research §2](docs/research/stack-and-hosting.md)). |
| **D11** | **Admin moderation on iOS** | **Include it** as a Profile → Moderation section, visible to admins only. | Keep moderation web-only. | "Every web feature has an iOS equivalent". It also gives admins on mobile a timely way to respond to reports (guideline 1.2). |
| **D12** | **App identity** | Name **"MarketPlace"**, bundle ID **`com.marketplacec2c.app`** (placeholder), URL scheme `marketplace`. | Your preferred reverse-DNS ID. | The bundle ID is hard to change after the first store upload. |
| **D13** | **Demo email** | The demo API sends real email through **your Gmail API credentials**, set as Render env vars, so verify and reset flows work end to end. | Add a demo-only "auto-verify" flag; the demo account is pre-verified anyway. | Gmail credentials are a secret only you can provide. |
| **D14** | **Push notifications** | **Roadmap, not in this PR.** They need APNs and therefore an Apple Developer account. Until then the app updates in realtime while open and refreshes when it returns to the foreground. | Build the device-token table and endpoints now. | They can't be tested without an Apple account. |

---

## 2. Chosen versions (checked 2026-12-09)

Sources: the npm registry (`npm view <pkg> dist-tags/version/time`) and Expo SDK 58's `bundledNativeModules.json`, which is the authoritative list of versions compatible with the SDK. Versions marked `~` are pinned by the SDK and installed with `npx expo install`.

### Mobile (apps/mobile)

| Package | Version | Note |
|---|---|---|
| expo | **58.1.2** | SDK 58.0.0 released 2026-09-29; `next` = 58.0.11, canary = 59. |
| react-native | **0.88.2** (SDK pin) | 0.89.0 shipped today and isn't supported by Expo yet. |
| react / react-dom | **19.3.0** (SDK pin) | npm `latest` is 19.3.1. |
| react-native-web | **~0.21.4** | 0.22 is a release candidate, ESM-only and breaking. |
| expo-router | **~58.0.35** | NativeTabs (stable), typed routes, Liquid Glass headers. |
| react-native-reanimated / react-native-worklets | **4.7.1 / 0.13.0** (SDK pins) | npm latest is 4.8.1 / 0.14.1, not SDK-validated yet. |
| react-native-gesture-handler | **~3.3.0** | |
| react-native-screens / safe-area-context | **~4.31.0 / ~5.11.1** | |
| @shopify/flash-list | **~2.3.2** | |
| expo-image / expo-symbols / expo-haptics / expo-blur / expo-glass-effect | ~58.0.19 / ~58.0.5 / ~58.0.8 / ~58.0.6 / ~58.0.6 | `expo-glass-effect` needs iOS 26+ and falls back to a plain `View`. |
| expo-secure-store | **~58.0.4** | |
| expo-image-picker / expo-image-manipulator | ~58.0.10 / ~58.0.16 | |
| react-native-webview | **14.0.1** | Used for Turnstile on native. |
| expo-updates / expo-dev-client | ~58.0.23 / ~58.0.22 | |
| expo-localization / expo-linking / expo-constants / expo-web-browser | ~58.0.5 / ~58.0.17 / ~58.0.16 / ~58.1.0 | |
| @react-native-community/netinfo | **12.0.1** | |
| react-native-keyboard-controller | **1.22.7** (SDK pin) | |
| @react-native-google-signin/google-signin | **17.0.0** | Not listed by the SDK. `expo-auth-session`'s Google provider is deprecated. |
| expo-apple-authentication | ~58.0.3 | Behind a flag (D3). |
| @sentry/react-native | **~8.28.1** (SDK pin) | npm latest is 8.38.0. |
| @tanstack/react-query | **5.108.7** | |
| zustand | **5.1.0** | Only if real client state appears. |
| react-hook-form / @hookform/resolvers / zod | **7.93.0 / 7.0.12 / 4.6.7** | |
| uniwind + tailwindcss | **1.14.1 + 4.3.5** | Pending D1. The fallback is nativewind 4.2.7 + tailwindcss 3.4.19. |
| i18next / react-i18next | 27.2.11 / 18.0.3 | |

### Tooling and test

| Tool | Version | Note |
|---|---|---|
| Node | **24.14.0** (local) | Expo SDK 58 accepts `^22.13 \|\| ^24.3 \|\| ^26`. CI and EAS are pinned to 24. |
| pnpm | **12.28.0** (via corepack) | Blocks dependency build scripts by default (`allowBuilds` needed) and delays new releases by 24 h. |
| turbo | **2.11.14** | |
| TypeScript | **~6.0.3** | D10. The npm latest, 7.0.2, is rejected. |
| @biomejs/biome | **2.6.10** | |
| vitest | **5.1.2** | API, shared, api-client. The web stays on its current 4.x until a separate upgrade. |
| tsx | **^4.23.5** (catalog; lockfile 4.23.5) | Runs every repository script and the API in dev. It was already an API devDependency and is now also a root devDependency. npm latest is 4.23.15. Checked 2026-12-09. |
| @types/node | **24.19.4** (catalog) | Matches Node 24. Under TS 6, `types` defaults to `[]`, so the Node configs list `"node"` explicitly. Checked 2026-12-09. |
| lefthook | **2.3.2** | Git hooks: pre-commit and commit-msg. Its own postinstall is denied in `allowBuilds`; the root `prepare` script installs the hooks instead. Checked 2026-12-09. |
| @commitlint/cli / @commitlint/config-conventional | **21.3.0 / 21.3.0** | The commit-msg hook. Checked 2026-12-09. |
| embedded-postgres | **16.16.0-beta.19** | The API's `test:local`, on PostgreSQL 16 like CI. Its platform packages are allowed in `allowBuilds`. npm latest is 19.0.0-beta.20 (PostgreSQL 19). Checked 2026-12-09. |
| jest / jest-expo / @testing-library/react-native | **30.5.2 / ~58.0.16 / 14.1.1** | React Native components (D9). |
| @playwright/test | **1.65.2** | End-to-end tests against the web preview, plus PDF printing. |
| @mermaid-js/mermaid-cli | **12.2.0** | PDF diagrams. |
| eas-cli | **28.2.0** | EAS images default to Node 22.23 / pnpm 11.28, so both are pinned per profile. |
| express (API, unchanged major) | 5.x (npm latest 5.3.0) | No API framework change. |

### Apple toolchain (as of 2026-12-09)

| Item | Value | Source |
|---|---|---|
| Current upload requirement | Xcode 26+ with the iOS 26 SDK (since 2026-04-28); target iOS 13+ (since 2026-09-09) | [developer.apple.com/news/upcoming-requirements](https://developer.apple.com/news/upcoming-requirements/), verified verbatim |
| Announced | iOS 27 SDK required from April 2027 (exact day not published). iPhone Duo screenshots required from April 2027. | [developer.apple.com/ios/submit](https://developer.apple.com/ios/submit/), [news ?id=kkphp5qo](https://developer.apple.com/news/?id=kkphp5qo) |
| Expo SDK 58 floor | iOS 16.4+, Xcode 26.4+. The EAS sdk-58 image ships Xcode 27.1 RC. | [research](docs/research/stack-and-hosting.md) |

---

## 3. What discovery found

Full reports: [frontend](docs/discovery/frontend.md), [backend](docs/discovery/backend.md), [data and tooling](docs/discovery/data-and-tooling.md).

- **The existing app.** Vite + React 19 web app (19 routes, CSS Modules, react-hook-form, 9 context providers) and an Express 5 API: 46 REST routes plus one raw `ws` WebSocket, on Postgres (Neon) with raw SQL through `pg` and 6 migrations. Images go to Cloudflare R2, email through the Gmail API. Sign-in is email/password or Google. Cloudflare Turnstile guards login and registration. Built 2026-05-29 → 2026-09-10 (67 commits).
- **Auth is already mobile-friendly.** Bearer JWT access tokens (15 min), opaque rotating refresh tokens (30 days) sent in the JSON body, and **no cookies**. iOS needs **no new token mechanism**.
- **Blockers for iOS.**
  - The WebSocket origin check probably rejects React Native's default `Origin` header, which would break realtime chat.
  - CORS allows exactly one origin, which blocks the web preview.
  - Google sign-in accepts one audience (the web client ID).
  - Turnstile blocks native login and registration whenever its secret is set.
  - Verify and reset email links point at web URLs.
- **App Store gaps.** No user blocking, no message reporting, no content filter, no Apple sign-in. The legal pages contain placeholders such as `[Company Name]`.
- **Pre-existing issues.**
  - Bans are enforced only in the browser.
  - Google sign-in auto-links to unverified password accounts, so someone who pre-registers your email keeps a working password.
  - Refresh rotation isn't atomic.
  - Bad input often returns 500.
  - `GET /listings` defaults to `limit=1000` with no stable sort. **The web relies on that default, so it can't change.**
  - Search is an unindexed `ILIKE`.
  - There is no seed data for categories.
- **Tooling.** npm with two lockfiles, TypeScript 5.9 (API) vs 6.0 (web), Vitest 2 vs 4, ESLint 10, CI on Node 22 (tests + build, no lint).

## 4. Product plan (Phase 0.2)

Full docs: [docs/product/](docs/product/README.md). They cover [personas](docs/product/personas.md), [journeys](docs/product/journeys.md), the [screen inventory](docs/product/screen-inventory.md), the [navigation map](docs/product/navigation-map.md), [flows](docs/product/flows.md) (29 diagrams), [permissions](docs/product/permissions.md), [wireframes](docs/product/wireframes.md), the [web→iOS mapping](docs/product/web-to-ios-mapping.md) and [copy & tone](docs/product/copy-and-tone.md).

- **Personas:** guest browser, buyer, seller (often the same person), and admin/moderator. "Banned" is an account state, not a persona.
- **Browse-first.**
  - Guests can browse listings, profiles and info pages.
  - Favorite, message, sell, report and block open an **auth sheet**, then **resume** the action.
- **Tabs: Browse · Favorites · Sell · Inbox (unread badge) · Profile.**
  - Built on NativeTabs, with a floating Liquid Glass tab bar that minimizes on scroll.
  - Sell is a section ("Your listings" + "List an item" opening the create sheet), not an action tab.
  - Moderation sits under Profile, for admins only.
- **42 screens and sheets:** 36 core (including SYS-05 Update required), 4 proposed (Blocked users, What you can't sell, Report message, Message-report details) and 2 roadmap (notifications).
  - Every screen defines its loading (skeleton), empty, error, offline and success states, and is cold-start aware.
  - URLs mirror the web routes, so the same links work in the browser, the preview and later as Universal Links.
- **Native patterns:**
  - large titles that collapse on scroll, native stacks with swipe-back, sheets with detents instead of modals and drawers;
  - context menus on listing cards, pull-to-refresh, SF Symbols (web fallbacks), haptics on key actions, the share sheet.
- **Flows fixed relative to the web:**
  - Listing creation is atomic for the user: compress → upload all photos → one create call, with per-photo retry and orphan cleanup.
  - No silent failures.
  - Chat sends are optimistic, with a polling fallback when the WebSocket is down.
- **Permissions:** nothing at launch.
  - The photo picker (PHPicker) needs no prompt.
  - Camera is requested just in time, after an explainer.
  - No location, contacts or App Tracking Transparency.
  - Push notifications are on the roadmap, hidden until they ship (guideline 2.5.19).
- **Web → iOS mapping:**
  - Dropped: the on-load robot gate, the footer (→ Settings › About), hover states and the theme toggle (→ system theme plus an override).
  - Merged: the modals become sheets.
  - Added: compliance items, share, context menus.
- **Product questions:** the agent asked 23. The lead answered them in [docs/product/README.md › Lead decisions](docs/product/README.md#lead-decisions-on-the-questions-above-2026-12-09); the content and policy ones are in §12.

## 5. Architecture (Phase 0.3)

Full docs: [docs/architecture/](docs/architecture/README.md) (15 docs) and [18 ADRs](docs/adr/README.md).

```mermaid
flowchart LR
    IOS["iOS app (apps/mobile)"] --> AC["@marketplace/api-client (+ /query)"]
    PREV["Web preview (same Expo app on Vercel)"] --> AC
    AC --> SH["@marketplace/shared (zod, types, constants)"]
    API["Express API + ws (apps/api)"] --> SH
    WEB["Existing web (apps/web)"] -. "adopts later" .-> AC
    IOS -- "HTTPS + WSS" --> API
    PREV -- "HTTPS + WSS" --> API
    WEB -- "HTTPS + WSS" --> API
    API --> DB[("Postgres / Neon")]
    API --> R2[("R2 images")]
```

| Area | Decision | Doc |
|---|---|---|
| C4 | Context, containers (production vs demo), mobile components with screen IDs | [c4.md](docs/architecture/c4.md) |
| Monorepo | `@marketplace/{web,api,mobile,shared,api-client}`, plus `tooling/tsconfig`. Bundlers (Metro, Vite) read TS source through an export condition; the API uses `tsc -b` output. Turbo tasks `lint · typecheck · test · build · docs:pdf`. **Merge-day runbook** for Netlify/Render. | [monorepo.md](docs/architecture/monorepo.md), [ADR-0007/0008](docs/adr/README.md) |
| Layers | `app/` routes → `src/features/*` → `src/ui` + `src/theme` → `@marketplace/api-client` → `src/platform/*`. Import rules are enforced by Biome `noRestrictedImports` and a TypeScript check script. Platform splits use `.native.ts` / `.web.ts`. | [mobile-layers.md](docs/architecture/mobile-layers.md) |
| Data and caching | A query-key factory for every endpoint, staleTime per resource, an invalidation matrix, optimistic favorites/read/send. Offline: NetInfo → `onlineManager` and AppState → `focusManager`; a persisted cache busted by app version; writes fail fast offline (no hidden queue). Retries: reads 3×, writes 0×, 429 honours `Retry-After`. Request timeout 15 s; cold start handled. | [data-flow-and-caching.md](docs/architecture/data-flow-and-caching.md) |
| Auth | 11 sequence and state diagrams (login + Turnstile, verify, Google, Apple, single-flight refresh, logout, expiry, ban, reset, delete) and a threat table. | [auth.md](docs/architecture/auth.md) |
| Realtime | WebSocket only in the foreground; closes on background; token refreshed before every connect; backoff up to 30 s; events write to the query cache; polling fallback. | [realtime.md](docs/architecture/realtime.md) |
| Errors | Taxonomy → UI treatment → retry policy → Sentry level. Global and per-route boundaries. No PII in logs. | [error-handling.md](docs/architecture/error-handling.md) |
| Environments | local / demo / staging (future) / production. Env var matrix for all 3 apps, including new vars. EAS profiles `development · preview · production`; bundle-id variants `.dev` / `.preview`. | [environments.md](docs/architecture/environments.md) |
| Security | Checklist mapped to OWASP **MASVS v2.1.0** (version as cited from mas.owasp.org in security.md), plus API controls and a CI check that greps the web bundle for secrets. | [security.md](docs/architecture/security.md) |
| Performance | Budgets for cold start, 60/120 fps transitions, FlashList scrolling, bundle size, images and API p95, each with a measurement method. | [performance.md](docs/architecture/performance.md) |
| Accessibility and i18n | Measured contrast of brand colors (2 token fixes proposed), Dynamic Type, VoiceOver, 44 pt targets, i18next + expo-localization (en-US ships). | [accessibility-i18n.md](docs/architecture/accessibility-i18n.md) |
| Observability | ≥ 99.5 % crash-free sessions, release health, alerts. | [observability.md](docs/architecture/observability.md) |
| Backend | BC-01…BC-27, mapped to B1–B18 in §0, plus **draft** SQL for migrations 0007–0011 (not applied). | [backend-changes.md](docs/architecture/backend-changes.md) |

**Lead decisions on the architecture open questions (2026-12-09):**

- **Keychain:** use `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, so tokens never migrate to a new device or backup. Users log in again after a device transfer (MASVS-STORAGE).
- **Atomic refresh (BC-21):** keep the 10 s grace window so multi-tab web users aren't logged out.
- **Ban (BC-19):** revoke tokens once when the ban is applied, and return 403 `ACCOUNT_BANNED` on writes. Login, refresh, `/auth/me` and account deletion stay open, so both clients can show the suspended screen.
- **Turnstile page for native:** **production** hosts it on the production web domain, as a static file in `apps/web/public` (additive). The Vercel preview hosts it for the demo only, because Vercel Hobby is non-commercial.
- **Google sign-in on the web preview:** only on the stable preview alias. Per-PR previews hide the button, because Google OAuth JavaScript origins are exact matches (*assumption*: no wildcard support; verify in Google Cloud Console in Phase 3).
- **Dates and prices** follow the device locale (EUR). `apps/web` keeps its de-DE formatting untouched.
- **Re-authentication before account deletion:** v1 uses an explicit type-to-confirm step. A recent-login re-auth (MASVS-AUTH) goes on the roadmap.
- **Crash reporting and privacy:** v1 doesn't call `Sentry.setUser`, so crash data is declared "not linked to user" in App Privacy ([ADR-0012](docs/adr/0012-monitoring-and-analytics-abstraction.md)).
- **Demo Turnstile:** the demo, per-PR previews and local dev use Cloudflare's always-pass test keys. Real bot protection runs only in production ([ADR-0015](docs/adr/0015-turnstile-on-native.md)).
- **Access token:** kept in memory only on every platform. Only the refresh token is persisted (Keychain on iOS) ([ADR-0006](docs/adr/0006-auth-token-storage-and-web-fallback.md)).
- **ADR edits before approval:** ADRs 0006 and 0015 were amended in place with a dated "Amended" row. After approval, changes supersede instead.
- **Forced update:** the **SYS-05 Update required** screen is driven by `/config.minSupportedAppVersion` (added to the screen inventory).

## 6. API contract

The full contract, with request and response shapes, is in [docs/architecture/api-contract.md](docs/architecture/api-contract.md); the ground truth is [backend discovery §1](docs/discovery/backend.md). Summary, with the iOS screens that use each route:

| # | Method · Path | Auth | iOS usage | Planned change |
|---|---|---|---|---|
| 1 | `GET /health` | – | Cold-start warm-up | – |
| 2 | `POST /auth/register` | Turnstile | Sign up | – |
| 3 | `POST /auth/login` | Turnstile | Log in | – |
| 4 | `POST /auth/google` | – | Google sign-in | Audience **list** (`GOOGLE_CLIENT_IDS`); pre-hijack fix (D4) |
| 5 | `POST /auth/refresh` | – | api-client single-flight refresh | Atomic rotation (D4) |
| 6 | `POST /auth/logout` | – | Log out | – |
| 7 | `GET /auth/me` | Bearer | Session restore | – |
| 8–9 | `POST /auth/password-reset/request · /confirm` | – | Forgot / reset password | – |
| 10–11 | `POST /auth/verify-email/confirm · /resend` | – | Verify email (link) / resend | Optional `EMAIL_LINK_BASE_URL` |
| 12 | `GET /listings/cities` | – | Filter sheet | – |
| 13 | `GET /listings` | – | Browse, Favorites, user listings | **Opt-in** cursor + `id` tiebreaker; default `limit` unchanged |
| 14 | `GET /listings/:id` | – | Listing detail | 404 for malformed id |
| 15–17 | `POST /listings`, `PUT · DELETE /listings/:id` | Bearer | Sell, edit, delete | Content filter (D3, flagged) |
| 18 | `POST /listings/:id/reports` | Bearer | Report listing | 400 on bad reason (was 500) |
| 19 | `GET /categories` | – | Browse, filter, sell | – |
| 20–21 | `PATCH · DELETE /users/me` | Bearer | Edit profile, delete account | Apple token revoke on delete (D3) |
| 22 | `PATCH /users/:id/role` | Admin | Moderation: ban/unban | Revoke refresh tokens on ban (D4) |
| 23 | `GET /users/:id` | – | Public profile | – |
| 24 | `POST /users/:id/reports` | Bearer | Report user | – |
| 25–26 | `POST · DELETE /uploads` | Bearer | Photo upload / cleanup | Image-only filter; 413 for oversize files |
| 27–29 | `GET /favorites`, `POST · DELETE /favorites/:listingId` | Bearer | Favorites tab, heart | – |
| 30–31 | `GET /messages/conversations · /unread` | Bearer | Inbox, tab badge | Blocked users filtered (D3) |
| 32–35 | `GET · POST · PATCH(read) · DELETE /messages/:listingId/:otherId` | Bearer | Chat thread | Opt-in cursor; echo `message:new` to the sender's other devices |
| 36–45 | `/admin/*` (users, search, listing reports, user reports) | Admin | Moderation section (D11) | Message reports added (D3) |
| 46 | `POST /turnstile/verify` | – | *Not used on iOS* (on-load gate dropped) | – |
| WS | `GET /ws?token=` | Optional JWT | Realtime: new listings banner, chat, read receipts, admin reports | Origin allowlist incl. native; heartbeat; opt-in strict auth |
| **New** | `GET /config` | – | Startup: min supported app version, feature flags | Additive |
| **New** | `POST · DELETE /users/:id/block`, `GET /users/me/blocks` | Bearer | Block / unblock, blocked list | Additive + migration (D3) |
| **New** | `POST /messages/:messageId/reports` | Bearer | Report a message | Additive + migration (D3) |
| **New** | `POST /auth/apple` | – | Sign in with Apple (flagged) | Additive + migration (D3) |

## 7. Backend changes

Detail, rationale, test plans and **draft migration SQL (not applied)**: [docs/architecture/backend-changes.md](docs/architecture/backend-changes.md).

Rules:
- Every change is **additive or opt-in**.
- The web's tests and build must stay green.
- **No migration runs against any shared database** until you've reviewed its SQL.
- Migrations are additive only: new tables, nullable columns and indexes. Drafts: `0007` blocks (B14), `0008` message reports (B15), `0009` Apple ID (B17), `0010` pagination indexes (B6), `0011` refresh-token `revoked_reason` (B11/B13).

| # | Change | Compatible? | Needs approval? |
|---|---|---|---|
| B1 | `CORS_ORIGINS` allowlist (falls back to `FRONTEND_ORIGIN`), `Vary: Origin` | Yes | – |
| B2 | WebSocket origin allowlist that also accepts native clients; 30 s heartbeat; `message:new` to the sender's other sockets; opt-in strict WebSocket auth (close codes 4401/4403) | Yes | – |
| B3 | `GOOGLE_CLIENT_IDS` (web + iOS audiences) | Yes | – |
| B4 | `EMAIL_LINK_BASE_URL` (optional; defaults to `FRONTEND_ORIGIN`) | Yes | – |
| B5 | Turnstile `hostname` check against `TURNSTILE_ALLOWED_HOSTNAMES` (optional) | Yes | – |
| B6 | Opt-in cursor pagination (listings, chat thread) + `id` tiebreaker; **default `limit` unchanged** | Yes | – |
| B7 | Proper 400/404/413 instead of 500; JSON 404 catch-all; same `{ error }` shape | Yes (the web reads only `error`) | – |
| B8 | `GET /config` (min app version, feature flags) | Yes (new) | – |
| B9 | Image-only upload filter + 413 | Yes | – |
| B10 | Demo seed + reset scripts, categories seed, demo user | Yes (scripts only) | – |
| B11 | Server-side ban enforcement on writes; revoke tokens on ban | Yes for normal users | **D4** |
| B12 | Google auto-link pre-hijack fix | Edge case only | **D4** |
| B13 | Atomic refresh rotation | Yes | **D4** |
| B14 | User blocking + filtering (migration `0007`) | Yes (new) | **D3** |
| B15 | Report a chat message (migration `0008`) | Yes (new) | **D3** |
| B16 | Prohibited-items / objectionable-content filter (env flag, **off in prod by default**) | Yes while off | **D3** |
| B17 | Sign in with Apple endpoint + `apple_id` column (migration `0009`), feature-flagged | Yes (new) | **D3** |
| B18 | **Bug fix:** `GET /messages/unread` counts messages in chats the user deleted (`listUnread` ignores `chat_deletes`). Exclude them. | Yes (corrects the web badge too) | – |

## 8. Demo hosting plan

```
iOS preview (Vercel, Expo web export, iPhone frame on desktop)
        │  HTTPS + WSS
        ▼
Demo API (Render free web service, apps/api, Node 24)
        │
        ├── Demo Postgres: NEW Neon free project (never a branch of production: no production PII)
        ├── Demo images: NEW R2 bucket (separate from production)
        └── Email: Gmail API (D13), Turnstile: Cloudflare *test* keys or off
Existing web app (Netlify) can be pointed at the demo API for the "both clients share data" check
via a Netlify deploy preview with VITE_API_URL = demo API.
```

- **Seed:** realistic categories, about 40 listings with photos, 5 users including **`demo@example.com`** (pre-verified) and a demo admin, plus conversations and favorites.
- **Reset:** `pnpm --filter @marketplace/api demo:reset` truncates the **demo** database only. It refuses to run unless `DEMO_MODE=true` and the database host matches the demo allowlist.
- **CORS / WebSocket origins:** the Vercel production URL and the preview-URL pattern, `http://localhost:8081`, and the existing Netlify origin.
- **Vercel:** Git integration, so every PR gets a preview deployment. `web.output: "single"` with SPA rewrites.
  - **Note:** the Vercel connector in this session may belong to **your organization's** team. I won't deploy a personal project there without your explicit choice (see §12).
- **Cold starts:** the app pings `/health` at launch and shows a "Waking up the demo server…" state with a 60 s timeout instead of an error.

## 9. Risks

| # | Risk | Likelihood / Impact | Mitigation |
|---|---|---|---|
| R1 | **No macOS and no Apple account.** Native-only behaviour (Keychain, the WebSocket `Origin` header, haptics, Liquid Glass, Google iOS sign-in) can't be verified on a simulator or device now. | High / Medium | Platform code goes behind `.native` / `.web` boundaries with unit tests. EAS **simulator builds** don't need an Apple account (to confirm in Phase 1). Maestro flows are written now and run later on EAS macOS workers. Every item is listed in the final report as "verify on device". |
| R2 | App Review rejection: 1.2 (UGC), 4.8 (login), 4.2 (minimum functionality), 2.5.19 (hidden features) | Medium / High | D3 features. A clearly native UI (tabs, sheets, haptics, share sheet, camera). Feature flags **on** for review builds. A review demo account with seeded data. |
| R3 | Styling library maturity (Uniwind is young, and it's unverified whether it works with Expo's Metro **web export**; NativeWind 4 leaks on SDK 58) | Medium / Medium | **Phase 1 spike, an exit criterion:** a themed component renders identically on iOS (type-check plus a jest snapshot) and in `expo export -p web`. If it fails, fall back to NativeWind 4.2.7 + Tailwind 3. Tokens-first design system; components wrap the library, so swapping is local ([ADR-0004/0005](docs/adr/)). |
| R4 | Render free cold start (about 1 min) makes the demo feel broken | High / Low | `/health` warm-up plus a friendly waking state, or upgrade to Render Starter (D2). |
| R5 | Monorepo move breaks production auto-deploys until Netlify/Render settings change | Certain / Low | Merge-day runbook. Failed builds keep the previous deploy live. You flip two settings. |
| R6 | Google Sign-In on iOS: token audience behaviour with `webClientId` unconfirmed; needs a dev build | Medium / Medium | Multi-audience backend (B3); verified on the web preview now and on device later. |
| R7 | Turnstile through a WebView on native: user experience and the hostname allowlist | Medium / Medium | A tiny static page (`turnstile.html`): on the **production web domain** for production, on the Vercel preview for the demo. Cloudflare always-pass test keys in the demo, so real bot protection exists only in production. |
| R8 | Web-preview token storage is weaker than the Keychain | Low / Medium | D5: memory + sessionStorage + strict CSP; cookie-proxy upgrade path documented. |
| R9 | Realtime is single-instance and in-memory (WebSocket registry, rate limits) | Low now / Medium at scale | Documented. A Redis adapter is the scale-out path. |
| R10 | Legal pages contain placeholders; a privacy policy URL is required for store submission | Certain / High (store) | Flagged for you. The app links to the real pages once they're filled in. |
| R11 | Apple's 2027 changes: iOS 27 SDK required; iPhone Duo (foldable) layouts and screenshots | Certain / Medium | Layouts adapt to size classes, not device types. Duo screenshots are in the store checklist. |
| R12 | pnpm 12 strictness (blocked build scripts, 24 h release delay) and Expo autolinking with isolated installs | Medium / Low | `allowBuilds` list; `nodeLinker: hoisted` fallback scoped to the repo ([ADR-0007](docs/adr/)). |
| R13 | Scope: compliance features add migrations and endpoints | Medium / Medium | Behind flags. Separate commits so each can be reverted alone. |
| R14 | Expo SDK cadence (SDK 59 is already published under npm's `canary` tag) | Certain / Low | Pin SDK 58 for this project. The upgrade procedure is in the maintenance plan. |

## 10. Timeline and milestones

Day counts are working days after approval and assume no blocking dependencies. Phases 3–4 depend on the accounts in §12.

```mermaid
gantt
  title MarketPlace iOS: delivery plan (indicative)
  dateFormat  YYYY-MM-DD
  axisFormat  %d %b
  section History
  Web app built (67 commits)          :done, h1, 2026-05-29, 2026-09-10
  section This project
  Phase 0 Discovery + plan            :done, p0, 2026-12-09, 1d
  Owner approval                      :milestone, m0, after p0, 0d
  Phase 1 Foundation (monorepo, CI)   :p1, after m0, 3d
  Phase 2 Parallel build              :p2, after p1, 10d
  Docs + PDF (parallel)               :d1, after p1, 12d
  Phase 3 Demo deploy                 :p3, after p2, 2d
  Phase 4 Hardening + design review   :p4, after p3, 4d
  PR open (green CI + preview link)   :milestone, m1, after p4, 0d
  section Store launch (needs Apple account)
  Apple enrollment + accounts         :s1, after m1, 7d
  Store build, TestFlight, review     :s2, after s1, 10d
  section Maintenance
  Bi-weekly release train             :s3, after s2, 30d
```

| Milestone | Exit criteria |
|---|---|
| **M0 Plan approved** | Your answers to D1–D14 |
| **M1 Foundation** | pnpm/Turbo monorepo. Web and API moved and green (tests + build unchanged). An empty Expo app runs on web and type-checks. CI green. Standards in place (PR template, CODEOWNERS, commit lint, hooks, Renovate). |
| **M2 Features** | Every screen in the inventory built with its 5 states. Backend changes merged with tests. Design system done. Unit, component and end-to-end tests pass. |
| **M3 Demo live** | Vercel preview + Render demo API + Neon demo database seeded; the demo login works; data created in iOS-web shows up in the web app and the other way round. |
| **M4 Hardened** | Offline, performance, security and accessibility checks done. Design review issues fixed. Screenshots in `docs/assets/screens/`. |
| **M5 Delivered** | PR open with green CI and the preview link. PDF built with `pnpm docs:pdf` and reviewed. Final report written. |

## 11. Task breakdown, owners and dependencies

| ID | Task | Owner | Depends on | Isolation | Status |
|---|---|---|---|---|---|
| T0 | Discovery, research, product docs, architecture docs, this plan | Lead + 7 agents | – | read-only / docs | ✅ done, approved 2026-12-09 |
| T1 | Foundation: monorepo, move apps, Biome, TypeScript 6, CI, standards, `packages/shared`, `packages/api-client` core (token provider, single-flight refresh), Expo skeleton (`app.config.ts`, EAS profiles, versioning, runtime policy) | Lead + foundation agents | M0 | branch | 🟡 1a done (pnpm/Turbo monorepo, TS 6.0, Biome, no-comments check, embedded Postgres tests, CI, standards, runbook); 1b in progress |
| T2 | Backend agent: B1–B18 with tests (vitest + supertest) | Backend agent | T1 | worktree; owns `apps/api` | ⏳ |
| T3 | Design-system agent: tokens, theme, core components, states (goes first among the UI agents) | Design-system agent | T1 | worktree; owns `apps/mobile/src/ui`, `src/theme` | ⏳ |
| T4a | Feature agent: Session and account (restore, suspended, update gate, login, register, verify, reset, Google, Apple flag, Turnstile WebView, profile, settings, delete, info pages) | Feature agent A | T1, T3 (core), T2 (B3, B8, B17) | worktree; owns `src/features/{session,auth,profile,info}` and their `app/` routes | ⏳ |
| T4b | Feature agent: Browse, filters, listing detail, photo viewer, public profile, user listings, Favorites, share | Feature agent B | T1, T3 | worktree; owns `src/features/{listings,favorites}` and their `app/` routes | ⏳ |
| T4c | Feature agent: Sell section, create, edit, delete, photo pipeline, duplicate check | Feature agent C | T1, T3, T2 (B9, B16) | worktree; owns `src/features/selling` and its `app/` routes | ⏳ |
| T4d | Feature agent: Inbox, chat thread, realtime cache integration, unread badge, polling fallback | Feature agent D | T1, T3, T2 (B2, B18) | worktree; owns `src/features/messages` and its `app/` routes (the WebSocket client itself lives in `packages/api-client`, owned by T1) | ⏳ |
| T4e | Feature agent: Report (listing, user, message), block/unblock and Blocked users, admin moderation | Feature agent E | T1, T3, T2 (B14, B15) | worktree; owns `src/features/moderation` and its `app/` routes | ⏳ |
| T5 | QA agent: test strategy; unit tests (shared, api-client), component tests, Playwright end-to-end tests per journey; Maestro flows (written, run later) | QA agent | T1 (strategy now); T4* (tests) | worktree; owns `e2e/`, `**/__tests__` | ⏳ |
| T6 | Docs agent: PDF source (Markdown + Mermaid), TypeScript build pipeline (`pnpm docs:pdf`), store and maintenance chapters with cited sources | Docs agent | T1 | worktree; owns `docs/pdf/` | 🟡 chapter sources done (14 files, 50 diagrams, 165 sources); TypeScript build pipeline pending |
| T7 | Demo deployment: Render API, Neon database, R2 bucket, seed, Vercel preview with iPhone frame | Lead + you (accounts) | T2, T4*, §12 | branch | ⏳ |
| T8 | Hardening: offline, performance budgets, security checklist, accessibility audit | Lead + reviewer agent | T7 | – | ⏳ |
| T9 | Design review: screenshots of every screen in light and dark, critique against the HIG, fixes | Fresh reviewer agent → feature agents | T7 | – | ⏳ |
| T10 | PDF review (rendered pages), README, GIF, PR | Fresh reviewer agent + Lead | T6, T9 | – | ⏳ |

**Review gate for every agent branch:**
1. The lead or a fresh reviewer subagent reviews the diff.
2. `biome check`, `typecheck` and `test` pass across the workspace, plus the web and API test suites.
3. Merge.

The lead resolves conflicts in `packages/*`.

## 12. What I need from you

**Now (to start Phase 1):**
1. Your decisions on **D1–D14**.
2. **GitHub:** can I push `feat/react-native-ios` to `Valentin2333/MarketPlace-C2C` and open a PR at the end? The GitHub CLI (`gh`) isn't installed on this machine; I can install it (`winget install GitHub.cli`) if you run `gh auth login`, or you open the PR from the pushed branch.

**Before Phase 3 (demo):**
3. **Render:** a new web service for the demo API, ideally in a **separate Render workspace**. Free services share 750 instance-hours per workspace per month, and your production API is on the free tier too, so a busy demo could use up production's hours.
4. **Neon:** a **new** free project for the demo database (connection string as a Render env var).
5. **Cloudflare R2:** a **new** bucket plus a scoped API token for demo images. Optionally Turnstile test keys or a new widget for the preview domain.
6. **Vercel:** which account or team should host the web preview? The Vercel connector in this session may be your organization's team; I'll only use the account you name. Connect the GitHub repo for PR previews.
7. **Google Cloud:** add the preview origin to the web OAuth client's JavaScript origins. Later, create an iOS OAuth client.
8. **Gmail credentials** on the demo service (D13).

**Later (store launch, documented only):**
9. Apple Developer Program enrollment (individual or organization; an organization needs a D-U-N-S number). Sentry and Expo accounts are optional.
10. Fill in the legal placeholders (company name, address, contact) in the Terms and Privacy pages. Choose the minimum age to match the App Store age rating (the Terms say 18+).
11. Confirm that **`support@marketplace.bg`** (on the Privacy page) is real and monitored. Guideline 1.2 needs "timely responses" to reports; I propose a 24 h target.
12. Accept, or not, that v1 has **no image moderation**: text filter, reports and admin review only.

## 13. Document map

| Area | Location |
|---|---|
| Discovery (frontend, backend, data and tooling) | [docs/discovery/](docs/discovery/) |
| Research (stack and hosting; Apple policy and HIG) with sources | [docs/research/](docs/research/) |
| Product: personas, journeys, screens, navigation, flows, permissions, wireframes, web→iOS mapping | [docs/product/](docs/product/README.md) |
| Architecture: C4, monorepo, layers, data and caching, auth, realtime, errors, environments, security, performance, accessibility and i18n, observability, API contract, backend changes | [docs/architecture/](docs/architecture/README.md) |
| Architecture Decision Records | [docs/adr/](docs/adr/README.md) |
