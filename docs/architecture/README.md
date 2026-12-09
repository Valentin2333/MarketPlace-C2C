# Architecture: MarketPlace iOS (Expo) rebuild

> **Status update (2026-12-09):** the owner approved every decision in `MIGRATION_PLAN.md` (D1–D14) as recommended. Items marked **Proposed** in this folder are now **approved scope**, unless they are also marked **Roadmap** or **Deferred**. Migrations still need the owner to review the SQL before they run on any shared or demo database.


> Planning docs for an iOS-first React Native (Expo SDK 58) client of the existing MarketPlace C2C marketplace, built in a pnpm + Turborepo monorepo next to the existing web app and Express API. The mobile app talks to Postgres **only** through the existing API, the web app keeps working unchanged, and every API change is additive.
> Date: 2026-12-09. Status words: **Accepted** (tech lead decided) and **Proposed — pending owner approval** (needs the product owner). Inputs: `docs/discovery/*`, `docs/research/*`, `docs/product/*`.

## 1. At a glance

```mermaid
flowchart LR
    subgraph Clients
        IOS["iOS app<br>Expo SDK 58 · RN 0.88<br>apps/mobile"]
        PREV["Web preview<br>same Expo app, expo export -p web<br>Vercel"]
        WEB["Existing web app<br>Vite + React 19<br>apps/web · Netlify"]
    end
    subgraph Shared["Workspace packages"]
        SH["@marketplace/shared<br>zod schemas · types · constants"]
        AC["@marketplace/api-client<br>typed fetch · refresh · WS<br>/query: TanStack hooks"]
    end
    API["Express 5 API + ws<br>apps/api · Render"]
    DB[("Postgres<br>Neon")]
    R2[("Cloudflare R2<br>public images")]
    IOS --> AC
    PREV --> AC
    AC --> SH
    API --> SH
    WEB -. "adopts api-client later (follow-up PR)" .-> AC
    IOS -- "HTTPS JSON + WSS" --> API
    PREV -- "HTTPS JSON + WSS" --> API
    WEB -- "HTTPS JSON + WSS" --> API
    API --> DB
    API --> R2
    IOS -- "GET images" --> R2
```

| Concern | Decision | Where |
|---|---|---|
| App framework | Expo SDK 58 managed workflow + CNG, New Architecture (always on), React Compiler on | [ADR 0001](../adr/0001-expo-managed-workflow-cng.md) |
| Navigation | Expo Router 58: NativeTabs (Browse · Favorites · Sell · Inbox · Profile; moderation under Profile), native stacks, sheets, typed routes, `Stack.Protected` | [ADR 0002](../adr/0002-expo-router.md), `docs/product/navigation-map.md` |
| Server state | TanStack Query 5 via `@marketplace/api-client/query`; Zustand only if real client state appears | [ADR 0003](../adr/0003-tanstack-query-and-client-state.md), [data-flow-and-caching.md](data-flow-and-caching.md) |
| Styling | **Proposed:** Uniwind 1.14.1 + Tailwind 4 (vs NativeWind 4.2.7 / 5 rc) | [ADR 0004](../adr/0004-styling-uniwind-vs-nativewind.md) |
| Design tokens | One typed token module generates the Tailwind theme and JS constants | [ADR 0005](../adr/0005-design-tokens.md) |
| Auth | Existing Bearer JWT (15 min) + rotating refresh (30 d); Keychain on iOS; **Proposed** web-preview fallback | [ADR 0006](../adr/0006-auth-token-storage-and-web-fallback.md), [auth.md](auth.md) |
| Monorepo | pnpm 12.28.0 workspaces + Turborepo 2.11.14 | [ADR 0007](../adr/0007-monorepo-pnpm-turborepo.md), [monorepo.md](monorepo.md) |
| Package consumption | Bundlers read TS source via an export condition; the API reads `tsc -b` output | [ADR 0008](../adr/0008-internal-package-build-strategy.md) |
| TypeScript | ~6.0.3 everywhere (not 7.x) | [ADR 0009](../adr/0009-typescript-6-not-7.md) |
| Lint/format | Biome 2.6.10, one root config; ESLint removed | [ADR 0010](../adr/0010-biome-replaces-eslint.md) |
| Tests | vitest 5 (packages, api); jest-expo + Jest 30 + RNTL 14 (mobile); Playwright (web preview); Maestro later | [ADR 0011](../adr/0011-testing-stack.md) |
| Monitoring | Sentry (`@sentry/react-native` ~8.28.1) + a thin analytics interface | [ADR 0012](../adr/0012-monitoring-and-analytics-abstraction.md), [observability.md](observability.md) |
| Demo hosting | **Proposed:** API on Render free + own Neon project + own R2 bucket; web preview on Vercel | [ADR 0013](../adr/0013-demo-hosting.md), [environments.md](environments.md) |
| Realtime | Foreground-only WS, refresh token before every connect, backoff, events write to the query cache | [ADR 0014](../adr/0014-realtime-on-mobile.md), [realtime.md](realtime.md) |
| Turnstile | WebView page `turnstile.html`: production on the production web domain (static file in `apps/web/public`), demo on the Vercel preview (native); normal widget (web); `/config` → `turnstile.required` + `siteKey`, build-time key as fallback | [ADR 0015](../adr/0015-turnstile-on-native.md) |
| OTA updates | EAS Update with runtime version policy `fingerprint`; fixes only | [ADR 0016](../adr/0016-eas-update-runtime-version-policy.md) |
| Sign in with Apple | **Proposed:** required by Guideline 4.8; build-time flag, on in every App Review build, hidden in the web preview until a paid account exists | [ADR 0017](../adr/0017-sign-in-with-apple.md) |
| API evolution | Additive only, `GET /config` min version, contract tests | [ADR 0018](../adr/0018-api-evolution-and-versioning.md), [api-contract.md](api-contract.md) |

## 2. Document index

| Doc | What it answers |
|---|---|
| [c4.md](c4.md) | System context, containers (demo vs production), mobile components |
| [monorepo.md](monorepo.md) | Layout, package graph, build/consumption, pnpm/Turbo/Biome/tsconfig, CI, merge-day runbook |
| [mobile-layers.md](mobile-layers.md) | Layers inside `apps/mobile`, import rules and how they're enforced, platform files |
| [data-flow-and-caching.md](data-flow-and-caching.md) | Query keys, freshness, invalidation, optimistic updates, offline, retries, cold start |
| [auth.md](auth.md) | Every auth sequence, token storage per platform, threat table |
| [realtime.md](realtime.md) | WS lifecycle state machine, events, backoff, cache integration |
| [error-handling.md](error-handling.md) | Error taxonomy → UI treatment → retry → Sentry level; boundaries; logging rules |
| [environments.md](environments.md) | Environments, env var matrix, secrets, `app.config.ts`, EAS profiles and channels |
| [security.md](security.md) | OWASP MASVS v2.1.0 checklist + API-side controls |
| [performance.md](performance.md) | Budgets and how each is measured |
| [accessibility-i18n.md](accessibility-i18n.md) | Contrast numbers, Dynamic Type, VoiceOver, i18n layer, formatting |
| [observability.md](observability.md) | Crash-free target, metrics, alerts, release health, dashboards |
| [api-contract.md](api-contract.md) | Every endpoint with the mobile screens that use it, WS events, planned changes |
| [backend-changes.md](backend-changes.md) | BC-01…BC-27 with rationale, compatibility, tests, approval flags, draft SQL; `MIGRATION_PLAN.md` B1–B18 ↔ BC mapping in §0 |
| [../adr/README.md](../adr/README.md) | ADR index |

## 3. Shared names used across these docs

| Thing | Name |
|---|---|
| Workspace packages | `@marketplace/web` (`apps/web`), `@marketplace/api` (`apps/api`), `@marketplace/mobile` (`apps/mobile`), `@marketplace/shared` (`packages/shared`), `@marketplace/api-client` (`packages/api-client`, plus the `@marketplace/api-client/query` entry), `@marketplace/tsconfig` (`tooling/tsconfig`) |
| Backend change IDs | `BC-01` … `BC-27` (plan IDs B1–B18 map to them in [backend-changes.md](backend-changes.md) §0), roadmap `R-01` … `R-10`; BC-13 and BC-17 are deferred |
| Screen IDs | `BRW-01`, `SEL-02`, `INB-02`, … from `docs/product/screen-inventory.md` |
| App identity | Name **MarketPlace**; bundle id `com.marketplacec2c.app` (placeholder until the owner confirms), variants `.preview` / `.dev`; URL scheme `marketplace` |
| Mobile env | `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`, `EXPO_PUBLIC_WEB_URL`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_TURNSTILE_SITE_KEY` (fallback), `EXPO_PUBLIC_TURNSTILE_PAGE_URL`, `EXPO_PUBLIC_APPLE_SIGN_IN`, `EXPO_PUBLIC_ANALYTICS` ([environments.md](environments.md) §3) |
| Placeholder hosts | Demo API `https://marketplace-api-demo.onrender.com`; web preview `https://marketplace-mobile.vercel.app`; production web `https://marketplacec2c.netlify.app` (real) |
| Demo / App Review account | `demo@example.com` (pre-verified, seeded by BC-18 with listings and a conversation) |
| Draft migrations | `0007` user blocks (BC-22), `0008` message reports (BC-23), `0009` Sign in with Apple (BC-25), `0010` pagination indexes (BC-09), `0011` refresh-token `revoked_reason` (BC-21) |

## 4. Non-negotiables (from the org and the tech lead)

| Rule | How these docs honour it |
|---|---|
| TypeScript strict, Node 24, Biome, zod, no Python | [monorepo.md](monorepo.md) §4–§8; scripts are `tsx` TypeScript |
| Mobile reaches the DB only through the API; no secrets in client bundles | [c4.md](c4.md); CI bundle-secret check in [security.md](security.md) §3 |
| Don't break the web app | Only the folder move, Biome and one additive static file (`apps/web/public/turnstile.html`, ADR 0015) touch `apps/web` now; api-client adoption is a follow-up ([monorepo.md](monorepo.md) §9); every BC is additive |
| Raw `pg` SQL, no ORM | All BCs use hand-written SQL |
| No Apple account yet | Signing, TestFlight and App Store steps are documented only; features needing a paid account (Sign in with Apple, Universal Links, device installs) are flagged |

## 5. Proposed items (pending owner approval)

| Item | Doc |
|---|---|
| Styling library (Uniwind recommended) | ADR 0004 |
| Web-preview token fallback (`sessionStorage` refresh token behind a strict CSP) | ADR 0006 |
| Demo hosting (Render + Neon + R2, Vercel for the preview) | ADR 0013 |
| Sign in with Apple (BC-25) | ADR 0017 |
| Backend BC-19 … BC-26 and migrations 0007–0011 (BC-22 Block and BC-25 Apple are store launch blockers) | [backend-changes.md](backend-changes.md) |
| Admin moderation in iOS v1 (product decision 3) | `docs/product/navigation-map.md` |

## 6. Lead decisions applied (2026-12-09)

From `docs/product/README.md` "Lead decisions" and the lead's follow-up. All docs here follow them.

| Topic | Decision | Where |
|---|---|---|
| Tabs | NativeTabs **Browse · Favorites · Sell · Inbox · Profile**; Sell is a section tab; moderation lives under Profile; no search tab | [mobile-layers.md](mobile-layers.md), `navigation-map.md` |
| Page size | 20, always sent explicitly; never rely on the API default `limit` (1000) | [data-flow-and-caching.md](data-flow-and-caching.md) §3 |
| Prices | EUR in the **device locale** via `Intl.NumberFormat`, in `packages/shared`, unit-tested | [accessibility-i18n.md](accessibility-i18n.md) §9 |
| Sign in with Apple | Build-time flag `EXPO_PUBLIC_APPLE_SIGN_IN`: on in every App Review build, hidden in the web preview until a paid account exists | [ADR 0017](../adr/0017-sign-in-with-apple.md) |
| Push | Fully hidden until it ships (no dead toggle; Guideline 2.5.19) | R-01 |
| Splash | Held for at most 3 s; start from the cached user and revalidate in the background; "Waking up the server" for cold starts | [data-flow-and-caching.md](data-flow-and-caching.md) §12 |
| Mark as sold | Deferred (BC-13 on the roadmap) | [backend-changes.md](backend-changes.md) |
| Create/send duplicates | Client duplicate check in v1 (`flows.md` §10); `Idempotency-Key` (BC-17) on the roadmap | [data-flow-and-caching.md](data-flow-and-caching.md) §7 |
| Deleted chats in the unread badge | Server fix B18 = **BC-27**; no implicit read receipt before delete | [backend-changes.md](backend-changes.md) |
| `GET /config` | `{ minSupportedAppVersion, turnstile: { required, siteKey }, features: { appleSignIn, contentFilter, … } }` | BC-11 |
| Block | `POST`/`DELETE /users/:id/block`, `GET /users/me/blocks` and server-side filtering, as in `flows.md` §25 #1 | BC-22 |
| Suspended screen | Adds a "Contact support" (mailto) action | [error-handling.md](error-handling.md) |
| Images | Listing photos 1280 px JPEG 0.72; avatars 1024 px JPEG 0.8 | [mobile-layers.md](mobile-layers.md) §2.2 |
| Keychain | `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: tokens never migrate to a new device or backup | [ADR 0006](../adr/0006-auth-token-storage-and-web-fallback.md), [auth.md](auth.md) §12 |
| Refresh rotation | BC-21 keeps the 10 s grace window so multi-tab web users aren't logged out | [backend-changes.md](backend-changes.md) BC-21 |
| Ban enforcement | BC-19 revokes tokens once on ban and returns 403 `ACCOUNT_BANNED` on writes; login, refresh, `/auth/me` and account deletion stay open | [backend-changes.md](backend-changes.md) BC-19 |
| Turnstile page | Production: static `apps/web/public/turnstile.html` on the production web domain. Demo only: the Vercel preview (Hobby is non-commercial) | [ADR 0015](../adr/0015-turnstile-on-native.md), [environments.md](environments.md) §3.4 |
| Google on web previews | Only on the stable preview alias; per-PR previews hide the button | [environments.md](environments.md) |
| Account deletion | Type-to-confirm in v1; recent-login re-auth is roadmap | [auth.md](auth.md) §11, [security.md](security.md) AUTH-3 |
| Forced update | SYS-05 Update required, driven by `/config.minSupportedAppVersion` | `screen-inventory.md` SYS-05, [ADR 0018](../adr/0018-api-evolution-and-versioning.md) |

## 7. Open questions for the owner

1. **Bundle id and Apple team:** confirm `com.marketplacec2c.app`, individual vs organisation enrolment (D-U-N-S lead time, research §4.1), and EU trader status.
2. **Render free-hour pool:** the existing production API is also on Render free. Free services share **750 instance-hours per workspace per month** (research §7), so an always-busy demo can starve production. Put the demo API in a **separate Render workspace** (assumed to get its own 750 h; unconfirmed) or accept the risk.
3. **Approval of BC-19 … BC-26**, especially ban enforcement semantics, the content filter's extra terms, retention of reported message text (BC-23), and accepting that there is **no image moderation**.
4. ~~Keychain accessibility~~ **Decided (lead, 2026-12-09):** `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (§6, [auth.md](auth.md) §12).
5. ~~Google sign-in on per-PR web previews~~ **Decided (lead, 2026-12-09):** only the stable preview alias offers Google sign-in; per-PR previews hide the button (§6). The premise that Google OAuth origins must match exactly is still unconfirmed in the research docs ([environments.md](environments.md)).
6. **Production categories list** for the seed script (BC-18), the Terms/Privacy placeholders (`[Company Name]`, `frontend.md` §10) and the age rating before submission.
7. **Support mailbox:** confirm `support@marketplace.bg` is real and monitored, and the internal response target for reports (proposed 24 h).
