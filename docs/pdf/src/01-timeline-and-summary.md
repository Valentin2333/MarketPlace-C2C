---
title: "Timeline and executive summary"
chapter: 1
summary: "The MarketPlace web app was built between May and September 2026. On 2026-12-09 a plan to rebuild it as a native iPhone app was written and approved. If the Apple account is ready in time, the app could reach the App Store in late January 2027 (indicative). After launch it moves to a release every two weeks. This chapter covers the dates, what is being built, the decisions behind it and what 'done' means."
---

# 1 Timeline and executive summary

## 1.1 The timeline at a glance

The first picture is the long view: where the product came from and the fixed outside dates that shape the next year. The second picture zooms into the delivery plan.

```mermaid
timeline
    title MarketPlace, from web app to iPhone app
    section Web app (live)
        29 May 2026 : Web app development starts
        10 Sep 2026 : Web app complete, 67 commits
    section iPhone project
        9 Dec 2026 : iOS plan written and approved
                   : Phase 1 Foundation starts
        Dec 2026 : M1 Foundation
                 : M2 Features
                 : M3 Demo live
        5 Jan 2027 : M4 Hardened
                   : M5 Delivered
    section Store launch (indicative)
        12 Jan 2027 : Apple age-rating questions deadline
        Jan 2027 : Apple enrollment
                 : TestFlight and App Review
        Late Jan 2027 : App Store launch
        Feb 2027 onwards : Release every two weeks
    section Outside dates in 2027
        Apr 2027 : iOS 27 SDK required for uploads
                 : iPhone Duo screenshots required
        Jun 2027 : WWDC, expected from the yearly pattern
        Sep 2027 : iOS 28, expected from the yearly pattern
```

*Figure 1.1: Long-view timeline. Dates after 2026-12-09 are indicative.*

How to read the outside dates:

- **12 Jan 2027.** Every app must answer Apple's new age-rating questions by this date [S21](99-sources.md#s21), **as of 2026-12-09**.
- **April 2027.** New uploads must be built with the iOS 27 SDK [S7](99-sources.md#s7) [S8](99-sources.md#s8). Apps built with the iOS 27.1 SDK or later must also include iPhone Duo screenshots [S11](99-sources.md#s11) [S12](99-sources.md#s12). Apple has not published the exact day (**unconfirmed**).
- **June and September 2027.** WWDC (Apple's developer conference) and the next iOS release follow Apple's yearly pattern: WWDC26 ran 8–12 June 2026 [S67](99-sources.md#s67) and iOS 27.0 shipped on 14 Sep 2026 [S9](99-sources.md#s9). The 2027 dates are **not announced**.
- **Expo SDK 59.** Expo releases a new SDK three times a year [S83](99-sources.md#s83). The SDK 59 date is **unconfirmed**, so it is not on the chart.

```mermaid
gantt
    title Delivery plan (indicative working-day durations)
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    excludes weekends
    section Plan
    Plan approved (M0)                 :milestone, m0, 2026-12-09, 0d
    section Build
    Phase 1 Foundation                 :p1, 2026-12-10, 3d
    M1 Foundation                      :milestone, m1, after p1, 0d
    Phase 2 Parallel build             :p2, after p1, 10d
    Docs and PDF (in parallel)         :d1, after p1, 12d
    M2 Features                        :milestone, m2, after p2, 0d
    Phase 3 Demo deploy                :p3, after p2, 2d
    M3 Demo live                       :milestone, m3, after p3, 0d
    Phase 4 Hardening and design review :p4, after p3, 4d
    M4 Hardened and M5 Delivered       :milestone, m4, after p4, 0d
    section Store launch (needs an Apple account)
    Apple enrollment and accounts      :s1, after p4, 7d
    Store build and TestFlight and App Review :s2, after s1, 10d
    App Store release                  :milestone, s3, after s2, 0d
    section Maintenance
    Release train cycle 1              :r1, after s2, 10d
    Release train cycle 2              :r2, after r1, 10d
```

*Figure 1.2: Delivery plan. Durations are working days after approval, from the migration plan. Weekends are excluded; public holidays are not, so late-December dates will slip in practice.*

| Milestone | Indicative date | Exit criteria (what must be true) |
|---|---|---|
| **M0 Plan approved** | 2026-12-09 (done) | The owner accepted decisions D1–D14 |
| **M1 Foundation** | ≈ 14 Dec 2026 | One repository (monorepo) with the web app and API moved in and still green. An empty iPhone app runs and type-checks. CI is green. Team standards are in place. |
| **M2 Features** | ≈ 28 Dec 2026 | Every screen built with its loading, empty, error, offline and success states. Backend changes merged with tests. Design system done. All test layers pass. |
| **M3 Demo live** | ≈ 30 Dec 2026 | Web preview, demo API and demo database online and seeded. Data created in the preview appears in the web app, and the other way round. |
| **M4 Hardened** | ≈ 5 Jan 2027 | Offline, performance, security and accessibility checks done. Design review issues fixed. Screenshots captured. |
| **M5 Delivered** | ≈ 5 Jan 2027 | Pull request open with green CI and the preview link. This PDF built and reviewed. Final report written. |
| **Store launch** | ≈ late Jan 2027 | Apple account active, build approved by App Review and released (chapter 7) |

The store-launch dates depend on the Apple Developer account. An organization account needs a D-U-N-S number first, which can take up to 5 business days from D&B plus up to 2 business days to reach Apple [S24](99-sources.md#s24), **as of 2026-12-09**. Apple does not publish how long its own enrollment review takes (**unconfirmed**).

## 1.2 What the app is and who it is for

MarketPlace is a **second-hand marketplace between people** (C2C, consumer to consumer). Sellers list things they no longer need, with photos, a price and a city. Buyers browse, save favourites and message the seller. The two meet and pay each other offline. The app never handles money.

| Who | What they want | What the app gives them |
|---|---|---|
| **Guest** ("Lina, just looking") | See what is for sale without signing up | Browse, search, filter, view listings and seller profiles |
| **Buyer** ("Georgi, hunting a bargain") | Find a good deal and contact the seller fast | Favourites, one-tap "Message seller", live chat |
| **Seller** ("Maria, decluttering the flat") | List an item in a minute and manage replies | Camera or photo library, a guided listing form, an inbox |
| **Moderator** ("Niki, keeps the place clean") | Act on reports quickly | A Moderation section, visible only to admins |

Buyer and seller are the same account. There is no mode switch. Chapter 2 describes every journey.

## 1.3 What is being built

```mermaid
flowchart TB
    subgraph NEW["New in this project"]
        IOS["iPhone app<br>Expo SDK 58, React Native 0.88"]
        PREV["Web preview<br>the same app in a browser, on Vercel"]
        PKG["Shared code packages<br>data schemas and API client"]
    end
    subgraph LIVE["Live today"]
        WEB["Existing web app<br>React, on Netlify"]
        API["Express API and realtime chat<br>on Render"]
        DB[("Postgres database<br>on Neon")]
        IMG[("Photo storage<br>Cloudflare R2")]
    end
    IOS --> PKG
    PREV --> PKG
    PKG -- "HTTPS and WebSocket" --> API
    WEB -- "HTTPS and WebSocket" --> API
    API --> DB
    API --> IMG
```

*Figure 1.3: The iPhone app and the web preview talk to the same API as the live web app, so all three see the same listings, chats and accounts.*

| Deliverable | Description | Where it runs |
|---|---|---|
| **iPhone app** | A native app with Apple's current look (Liquid Glass tab bar, large titles, sheets, haptics). Every web feature has an iPhone equivalent, plus the safety features Apple requires (block, report a message, content filter, Sign in with Apple). | App Store (after chapter 7) |
| **Web preview** | The same code compiled for the browser, shown in an iPhone frame on desktop. It lets anyone try the app before it is in the store. | Vercel |
| **Demo backend** | A separate copy of the API with its own database and photo bucket, filled with sample data. Production data is never used. | Render, Neon, R2 |
| **Backend changes** | Additive changes to the existing API so a phone can use it safely (for example a list of allowed origins, ban enforcement, user blocking). The web app keeps working unchanged. | Existing API |
| **Documentation** | Product, architecture and decision records in the repository, and this PDF | Repository |

**Explicitly not in v1** (on the roadmap): push notifications (D14), an Android app (chapter 5), in-app payments (not needed, chapter 7), image moderation (an open question, chapter 11).

## 1.4 Where the project stands

| Phase | Status | What it produced |
|---|---|---|
| **Phase 0: Discovery and plan** | Done (2026-12-09) | A map of the existing web app and API; research on the tech stack and Apple's rules; personas, journeys, 42 screens, 29 flow diagrams; 15 architecture documents and 18 decision records; the migration plan |
| **Approval** | Done (2026-12-09) | All 14 decisions (D1–D14) approved as recommended |
| **Phase 1: Foundation** | **In progress** | Monorepo, shared packages, CI, team standards, an empty Expo app |
| **Phase 2: Parallel build** | Planned | All screens, backend changes, design system, tests |
| **Phase 3: Demo deploy** | Planned | Web preview and demo backend online |
| **Phase 4: Hardening** | Planned | Offline, performance, security, accessibility and design review |
| **Store launch** | Planned, needs an Apple account | Chapter 7 |

Nothing of the iPhone app is released yet. The existing web app and API are live and must keep working throughout.

## 1.5 Key decisions

All fourteen were approved on 2026-12-09. The technical reasoning is in chapter 3 (ADR summary).

| ID | Decision | In plain language |
|---|---|---|
| D1 | Styling with **Uniwind + Tailwind 4** | The library that turns design tokens into styles. Chosen because the requested option (NativeWind) is not yet stable on Expo SDK 58. NativeWind 4 stays as a fallback. |
| D2 | Demo API on **Render free**, new Neon database, separate R2 bucket | The demo can never touch real users' data. The free tier sleeps after 15 minutes idle, so the app shows a "waking the server" state. |
| D3 | **App Store safety features** built in Phase 2, behind switches | Block a user, report a message, a content filter (off in production until enabled) and Sign in with Apple. Apple requires them (chapter 7). |
| D4 | **Three security fixes** in the API | Banned users can no longer post; an account-takeover gap in Google sign-in is closed; session renewal becomes atomic. |
| D5 | Web-preview tokens in memory and `sessionStorage` with a strict content policy | Safer than today's web app. The iPhone uses the Keychain. |
| D6 | **One repository** for web, API and iPhone | Shared code, one CI. Two hosting settings must change on merge day. |
| D7 | The web app adopts the shared API client **later** | Protects the live web app. |
| D8 | **Biome** for lint and format | Organisation standard, one fast tool. |
| D9 | **jest-expo** for app component tests | Expo's supported runner; vitest everywhere else. |
| D10 | **TypeScript 6** | TypeScript 7 lacks the compiler API that Expo and other tools need. |
| D11 | **Moderation on iPhone** for admins | Faster response to reports, which Apple expects. |
| D12 | Name "MarketPlace", bundle ID `com.marketplacec2c.app` (placeholder), link scheme `marketplace` | The bundle ID is hard to change after the first upload. |
| D13 | Demo email via the owner's **Gmail API** credentials | Verify-email and reset-password work end to end in the demo. |
| D14 | **Push notifications on the roadmap** | They need an Apple account to build and test. Chat updates live while the app is open. |

## 1.6 What "done" means

| Level | Definition |
|---|---|
| **Feature done** | Built for the screen's five states (loading, empty, error, offline, success); works with VoiceOver and large text; has tests; passes lint, type-check and CI; reviewed. |
| **Project done (M5)** | Milestones M1–M4 met; pull request open with green CI and a working preview link; documentation and this PDF complete; every item that could not be checked without a Mac or an Apple account is listed as "verify on device". |
| **Store-ready** | Apple account active; legal pages complete (no placeholders); App Privacy answers, age rating, export compliance and EU trader status set; screenshots and review notes ready; a demo account that never expires (chapter 7 checklist). |
| **Launched** | Version 1.0 approved and released (phased over 7 days); crash-free sessions at or above 99.5 %; the release train running (chapter 8). |

## 1.7 Cost and risk in one paragraph

The cheapest workable launch year costs about **99 USD** (the Apple Developer Program [S23](99-sources.md#s23)), with every other service on a free tier. A more robust setup (paid build service, paid hosting, error monitoring) costs about **1,143 USD** in the first year (chapter 10), **as of 2026-12-09**. The biggest risks are an App Review rejection, the missing Mac and Apple account during development, and legal pages that still contain placeholders (chapter 11).
