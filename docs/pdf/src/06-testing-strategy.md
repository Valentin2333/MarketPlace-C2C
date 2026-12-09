---
title: "Testing strategy"
chapter: 6
summary: "Most tests are fast unit and component tests that run on every pull request. API tests run against a real Postgres database and check that responses match the shared schemas. End-to-end tests drive the web preview with Playwright now, and the iPhone app with Maestro on Expo's macOS cloud workers once builds are possible. Before each store release, a manual checklist and a TestFlight beta catch what automation cannot."
---

# 6 Testing strategy

This chapter summarises ADR 0011 and the QA plan. The test suites are **planned** and will be written during Phases 1 and 2. The existing web and API tests (29 and 38 tests) are live and must stay green.

## 6.1 The test pyramid

A **test pyramid** has many small, fast tests at the bottom and a few slow, broad tests at the top. Each layer catches a different kind of mistake.

```mermaid
flowchart TB
    E2E["End-to-end: few, slow<br>Playwright on the web preview<br>Maestro on iOS simulators, later"]
    INT["Integration and contract<br>Vitest + Supertest against real Postgres<br>responses parsed with strict shared zod schemas"]
    CMP["Component<br>jest-expo + React Native Testing Library<br>screens in their five states"]
    UNIT["Unit: many, fast<br>Vitest for shared, api-client and API logic"]
    MAN["Manual and beta<br>release checklist, VoiceOver,<br>TestFlight"]
    E2E --> INT
    INT --> CMP
    CMP --> UNIT
    MAN -.-> E2E
```

*Figure 6.1: Test layers, top to bottom. Manual testing and TestFlight sit above automation.*

| Layer | Tool | Scope | Where | Runs |
|---|---|---|---|---|
| **Unit** | Vitest 5.1.2 | `packages/shared` (schemas, formatting), `packages/api-client` (refresh single-flight, error mapping, WebSocket back-off), API helpers | `packages/*/src/**/*.test.ts` | Every pull request |
| **Component** | jest-expo ~58.0.16, Jest 30, React Native Testing Library 14.1.1 [S96](99-sources.md#s96) [S164](99-sources.md#s164) | Design-system components and feature screens in loading, empty, error, offline and success states; 44-pt target check | `apps/mobile/src/**/*.test.tsx` | Every pull request |
| **Integration (API)** | Vitest + Supertest | Every route against a real Postgres: auth, listings, uploads, chat, admin, the new block and report routes | `apps/api/tests/` | Every pull request (Postgres 16 service in CI) |
| **Contract** | Vitest + strict zod schemas from `@marketplace/shared` | Real API responses must match the shared schemas exactly; an unknown field fails | `apps/api/tests/contract/` | Every pull request |
| **End-to-end, web** | Playwright 1.65.2 | Journeys J1–J8 against the exported web preview and a local API with seeded data; also against the Vercel preview | `apps/mobile/e2e-web/` | Nightly and on demand |
| **End-to-end, iPhone** | Maestro on EAS Workflows [S84](99-sources.md#s84) [S165](99-sources.md#s165) | Smoke flows on an iOS simulator build | `apps/mobile/.maestro/` | Written now; run once EAS Workflows is set up |

**Why two test runners.** Vitest is the organisation default, but Expo's supported path for React Native components is jest-expo; Vitest has no official React Native support (D9).

**Local database.** API tests need a real Postgres: a local Postgres 16 or a Neon development branch on a developer machine, and a Postgres 16 service container in CI. Tests never touch the demo or production databases.

**Maestro status.** Expo documents Maestro on EAS Workflows with a simulator build profile (`withoutCredentials: true`, `ios.simulator: true`); the Maestro job is labelled **alpha** [S84](99-sources.md#s84) [S85](99-sources.md#s85), **as of 2026-12-09**. Simulator builds need no Apple Developer account [S82](99-sources.md#s82).

## 6.2 End-to-end flows mapped to journeys

| Journey | Playwright (web preview) | Maestro (iPhone, later) |
|---|---|---|
| J1 Find and contact | Browse → filter → detail → Message seller → sign-in sheet → chat opens | Yes (smoke) |
| J2 Sell | New listing with two photos → publish → listing visible in Browse and on the web app | Yes, with camera denied and library path |
| J3 Manage listings | Edit price, delete with confirm | — |
| J4 Favourites | Heart as guest → sign in → heart applied → Undo in Favorites | Yes |
| J5 Chat | Two browser contexts: send, receive in real time, "Seen"; WebSocket blocked → polling still delivers | — |
| J6 Account lifecycle | Sign up → verify link → log in → reset password → log out → delete account | Log in and log out |
| J7 Moderation | Report a listing as user A → admin dismisses → admin bans user B → B sees "Account suspended" | — |
| J8 Report and block | Report a message → block → the blocked user's listings disappear | Yes |
| Edge cases | Offline banner, 429 countdown, cold-start caption, update-required screen (mocked `/config`) | Offline banner |

## 6.3 Device and OS matrix

| Dimension | Range | Why |
|---|---|---|
| iOS version | **iOS 16.4** (Expo SDK 58 minimum [S69](99-sources.md#s69)) to **iOS 27.x** (27.2.1 current, 27.3 RC on 7 Dec 2026 [S9](99-sources.md#s9)) | Oldest and newest supported; Liquid Glass exists only on iOS 26+, so 16.4–18 must show solid fallbacks |
| Small screen | iPhone SE (4.7-inch) | Smallest layout; whether it runs iOS 27 is **unconfirmed**, so test on the newest iOS it supports |
| Standard | 6.1-inch "Dynamic Island, medium display" class | The screenshot class Apple requires [S12](99-sources.md#s12) |
| Large | Pro Max and iPhone Air ("large display" class) [S12](99-sources.md#s12) | Two-column grid stretch, landscape off |
| Folding | iPhone Duo (available since 23 Oct 2026) | Layouts follow size classes; Duo screenshots required from April 2027 for apps built with the iOS 27.1 SDK or later [S11](99-sources.md#s11) [S12](99-sources.md#s12) |
| iPad | Not supported in v1 (`supportsTablet: false`) | No iPad screenshots needed [S12](99-sources.md#s12) |
| Text size | Default, xxxLarge, AX5 | Dynamic Type |
| Appearance | Light, dark, Increase Contrast, Reduce Transparency | Design system checks |
| Network | Wi-Fi, slow 3G profile, offline, server waking | E1, E9 edge cases |
| Web preview | Safari (iOS), Chrome and Safari on desktop at phone width | The preview is a deliverable too |

## 6.4 Accessibility testing

| Check | How | When |
|---|---|---|
| Colour contrast | `check-contrast.ts` fails CI below 4.5 : 1 or 3 : 1 | Every pull request |
| Touch targets | Component test asserts ≥ 44 pt for every pressable | Every pull request |
| Labels and roles | Component tests query by accessible name and role (RNTL) | Every pull request |
| VoiceOver | Manual pass on every screen: order, labels, custom actions, focus on sheets | Before each store release |
| Dynamic Type | Every screen at xxxLarge and AX5; nothing clipped | Before each store release |
| Reduce Motion, Reduce Transparency, Increase Contrast | Manual pass | Before each store release |
| Web preview | Keyboard-only pass; 200 % zoom | Phase 4 and major releases |

App Store Connect has optional **Accessibility Nutrition Labels**; Apple says they will become required later but gives no date [S35](99-sources.md#s35) (**unconfirmed** date).

## 6.5 Performance testing

| Budget (chapter 3) | How it is measured |
|---|---|
| Cold start ≤ 2.5 s (p75) | Sentry app-start measurements on release builds |
| Frozen frames ≤ 0.5 % | Sentry mobile vitals |
| iPhone JS bundle ≤ 5 MB; web ≤ 500 kB gzip | `check-bundle-size.ts` in CI |
| Scrolling at 60 / 120 fps | Manual profiling of the Browse grid and chat on a device (needs a Mac for Instruments) |
| API p95 | Server timing logs on the demo API under a scripted load |
| Photo size ≤ 350 kB | Unit test on the compression helper; a device check that EXIF and GPS data are removed |

## 6.6 Beta testing: TestFlight and Google Play

**TestFlight** is Apple's beta-testing service, **as of 2026-12-09** [S29](99-sources.md#s29) [S30](99-sources.md#s30):

| | Internal testing | External testing |
|---|---|---|
| Who | Up to 100 App Store Connect users of the team | Up to 10,000 people, by email or a public link |
| Review | None | The first build sent to an external group goes through Beta App Review; later builds may not need a full review |
| Build lifetime | 90 days, then unavailable to testers | Same |
| Devices | Up to 30 per tester | Same |
| Plan for MarketPlace | Every production build | One public-link group as soon as Beta App Review passes, to catch Guideline 1.2 and 4.8 issues early |

The in-app rating prompt has no effect in TestFlight builds [S66](99-sources.md#s66).

**Google Play** (only if Android is added): internal, closed and open testing tracks. A new **personal** Play account must run a closed test with at least **12 testers opted in for 14 days** before it can publish to production [S102](99-sources.md#s102).

## 6.7 Manual QA and release checklist

| # | Check | Pass when |
|---|---|---|
| 1 | CI green on the release commit | All required jobs pass |
| 2 | Smoke test on the oldest and newest iOS | J1, J2, J5 and J6 complete without errors |
| 3 | Fresh install and upgrade install | Upgrading from the previous store version keeps the session and shows no update screen |
| 4 | Offline and slow network | Offline banner appears; nothing is lost; recovery works |
| 5 | Light, dark and large text | No clipped or unreadable text |
| 6 | VoiceOver pass on changed screens | Every control announced correctly |
| 7 | Review account | `demo@example.com` logs in on the target backend and has seeded listings and chats |
| 8 | Switches for review | Every user-facing feature in the build is enabled, nothing hidden (Guideline 2.5.19 [S1](99-sources.md#s1)) |
| 9 | Legal and support links | Terms, Privacy, Contact support open real pages, no placeholders |
| 10 | Crash-free rate of the previous release | ≥ 99.5 % in Sentry |
| 11 | Release notes | "What's New" written in plain language |
| 12 | Rollback plan | Previous update known; `eas update:rollback` tested on the preview channel |

## 6.8 CI pipeline

Every pull request runs the same jobs. A pull request cannot merge unless all blocking jobs pass.

```mermaid
flowchart TB
    PR["Push or pull request"]
    LINT["lint<br>biome ci"]
    TC["typecheck<br>all packages"]
    UNIT["unit<br>Vitest and jest-expo"]
    APIJ["api<br>Postgres 16, migrate,<br>build, test, contract"]
    WEBJ["web<br>existing tests and build"]
    AUD["audit<br>pnpm audit"]
    EXP["mobile-web-export<br>secret and size checks"]
    GATE{"All blocking<br>jobs green?"}
    MERGE["Merge to main"]
    E2E["e2e-web<br>Playwright, nightly"]
    EAS["EAS Workflows, later<br>simulator build and Maestro"]
    PR --> LINT
    PR --> TC
    PR --> UNIT
    PR --> APIJ
    PR --> WEBJ
    PR --> AUD
    TC --> EXP
    LINT --> GATE
    UNIT --> GATE
    APIJ --> GATE
    WEBJ --> GATE
    AUD --> GATE
    EXP --> GATE
    GATE -- "yes" --> MERGE
    MERGE -.-> E2E
    MERGE -.-> EAS
```

*Figure 6.2: CI on GitHub Actions, Node 24. The end-to-end jobs are not blocking per pull request; they run nightly and on demand.*

| Job | Blocks merge | Purpose |
|---|---|---|
| `lint` | Yes | Biome lint and format check |
| `typecheck` | Yes | TypeScript across the workspace, iPhone and web targets |
| `unit` | Yes | Vitest and jest-expo |
| `api` | Yes | API build, migrations, integration and contract tests on Postgres 16 |
| `web` | Yes | The existing web tests and build, unchanged |
| `mobile-web-export` | Yes | Builds the web preview, fails on secrets or a bundle over budget |
| `audit` | Yes, with documented exceptions | Known vulnerabilities in production dependencies |
| `e2e-web` | No (nightly) | Playwright journeys |
