---
title: "Release and maintenance"
chapter: 8
summary: "After launch, MarketPlace ships on a two-week release train, with phased App Store releases and a separate hotfix path. Small JavaScript fixes can go over the air without App Review; anything that changes native code or adds a feature needs a store release. App Store binaries cannot be rolled back, so the plan relies on phased releases, over-the-air rollbacks and fast hotfixes. A yearly calendar covers Apple's cycle, Expo upgrades, certificates and renewals."
---

# 8 Release and maintenance

This chapter is the **planned** operating model after the first store release. Commands refer to the Expo and Apple tooling **as of 2026-12-09**.

## 8.1 Release rhythm

### Two-week release train

A **release train** leaves on a fixed schedule; whatever is ready and tested goes, the rest waits for the next one. This keeps releases small and predictable.

```mermaid
gantt
    title Two-week release train (indicative working days)
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    excludes weekends
    section Cycle 1
    Build on main                       :c1, 2027-02-01, 7d
    Release candidate cut               :milestone, f1, after c1, 0d
    QA and TestFlight beta              :q1, after c1, 2d
    Submit and App Review               :r1, after q1, 1d
    Phased release over 7 days          :p1, after r1, 5d
    section Cycle 2
    Build on main                       :c2, after c1, 7d
    Release candidate cut               :milestone, f2, after c2, 0d
    QA and TestFlight beta              :q2, after c2, 2d
    Submit and App Review               :r2, after q2, 1d
    Phased release over 7 days          :p2, after r2, 5d
    section Any day
    Hotfix when needed                  :h1, 2027-02-15, 1d
```

*Figure 8.1: Two overlapping cycles. Development never stops; the release candidate is cut from `main` on day 8. Dates are illustrative.*

| Day | Activity |
|---|---|
| 1–7 | Features and fixes merge to `main` behind green CI |
| 8 | Release candidate: version bumped, production build started, release notes drafted |
| 8–9 | QA checklist (chapter 6) and TestFlight beta |
| 10 | Submit for review with notes; phased release once approved |
| 10 + 7 days | Phased release reaches 100 % unless paused |

### Hotfix path

```mermaid
flowchart TB
    BUG["Critical bug in production"]
    Q{"JavaScript-only fix?<br>same native fingerprint"}
    OTA1["Publish an over-the-air update<br>to the preview channel"]
    OTA2["Verify, then publish the same commit<br>to production at 10 percent"]
    OTA3["Widen to 100 percent<br>if crash-free holds"]
    NB["Hotfix branch from the release tag"]
    BLD["Production build and TestFlight"]
    EXP["Submit with an expedited<br>review request"]
    REL["Release, then merge<br>the fix back to main"]
    BUG --> Q
    Q -- "yes" --> OTA1
    OTA1 --> OTA2
    OTA2 --> OTA3
    Q -- "no" --> NB
    NB --> BLD
    BLD --> EXP
    EXP --> REL
```

*Figure 8.2: Hotfix path. Expedited review is available for critical bug fixes [S27](99-sources.md#s27). Staged over-the-air rollouts use `eas update --rollout-percentage` [S75](99-sources.md#s75).*

## 8.2 Versioning

| Number | Example | Who sets it | Rule |
|---|---|---|---|
| **App version** (`version`, shown in the store) | `1.4.0` | A person, in `app.config.ts` | **Semantic versioning (semver)**: MAJOR for breaking changes users notice, MINOR for new features, PATCH for fixes. One per store release. |
| **Build number** (`ios.buildNumber`) | `57` | EAS, automatically | `appVersionSource: "remote"` and `autoIncrement: true` on the production profile; never edited by hand [S78](99-sources.md#s78) |
| **Runtime version** | A hash | EAS, automatically | `fingerprint` policy: changes whenever anything that may affect the native runtime changes [S73](99-sources.md#s73) [S74](99-sources.md#s74) |
| **Minimum supported version** | `1.2.0` | API environment variable | Below it, the app shows SYS-05 Update required (ADR 0018) |
| **Crash-report release** | `com.marketplacec2c.app@1.4.0+57` | Derived | Ties crashes to the exact build |

Expo recommends the remote version source; `autoIncrement` covers the build number, not the app version [S78](99-sources.md#s78).

**Release notes and changelog.** Commit messages follow Conventional Commits (chapter 9), so a `CHANGELOG.md` is generated from them at each release. The App Store "What's New" text (up to 4,000 characters, required after the first version [S63](99-sources.md#s63)) is written by hand in plain language from that changelog.

## 8.3 Over-the-air updates vs store releases

An **over-the-air (OTA) update** replaces the app's JavaScript and images without going through the App Store. Expo's EAS Update delivers them; updates cover non-native pieces only, and Expo says changes to native code, permissions or the SDK version are not suitable for OTA [S72](99-sources.md#s72).

**Apple's rules.** The Developer Program License Agreement allows downloaded interpreted code only if it does not change the app's primary purpose [S5](99-sources.md#s5). Guideline 2.5.2 forbids downloaded code that "introduces or changes features or functionality", and 2.5.19 forbids hidden, dormant or undocumented features [S1](99-sources.md#s1) [S2](99-sources.md#s2).

**Our policy (ADR 0016).** OTA only for bug fixes, crash fixes, copy and small visual tweaks within the reviewed purpose. Everything else goes through App Review.

```mermaid
flowchart TB
    CHG["A change is ready"]
    Q1{"Native code, a native dependency,<br>permissions, entitlements<br>or the Expo SDK?"}
    Q2{"A new feature or screen<br>App Review has not seen?"}
    Q3{"Turns on a hidden<br>or dormant feature?"}
    Q4{"Needs an API change that<br>older app versions cannot handle?"}
    STORE["Store release<br>new build and App Review"]
    APIP["Ship the API change additively first<br>raise the minimum version<br>only after a store release"]
    OTA["Over-the-air update<br>staged rollout"]
    CHG --> Q1
    Q1 -- "yes" --> STORE
    Q1 -- "no" --> Q2
    Q2 -- "yes" --> STORE
    Q2 -- "no" --> Q3
    Q3 -- "yes" --> STORE
    Q3 -- "no" --> Q4
    Q4 -- "yes" --> APIP
    Q4 -- "no" --> OTA
```

*Figure 8.3: "Do I need a store release?" When in doubt, choose the store release.*

| Mechanism | Command or setting | Source |
|---|---|---|
| Runtime compatibility | `runtimeVersion: { policy: "fingerprint" }`, set explicitly | [S73](99-sources.md#s73) |
| Channels | `development`, `preview`, `production`, one per build profile | [S72](99-sources.md#s72) |
| Promotion | Publish the **same commit** again for production; never copy a preview update (different bundle ID and settings) | ADR 0016 |
| Staged rollout | `eas update --rollout-percentage=10`; change with `eas update:edit`; undo with `eas update:revert-update-rollout`; one rollout at a time per branch, platform and runtime | [S75](99-sources.md#s75) |
| Rollback | `eas update:rollback`: republish a previous update, or tell clients to run the update embedded in the build | [S76](99-sources.md#s76) |
| Client behaviour | Check on launch, apply on the next launch; no forced reloads mid-session except critical crash fixes | ADR 0016 |
| Source maps | Uploaded to Sentry after every update | ADR 0012 |

## 8.4 Rollback reality on the App Store

**A store binary cannot be un-released.** Once users have installed version 1.4.0, there is no button to put 1.3.0 back on their phones. The plan therefore has four lines of defence:

| Defence | What it does | Limits |
|---|---|---|
| **Phased release** | Spreads an update over 7 days (1 % to 100 % of automatic-update users) and can be paused for up to 30 days in total [S28](99-sources.md#s28) | Anyone can still download manually; pausing does not remove the version |
| **OTA rollback** | Sends affected builds back to the previous JavaScript or to the bundle embedded in the binary [S76](99-sources.md#s76) | Only fixes JavaScript problems on the same runtime |
| **Server-side switches** | Turn off a reviewed feature that misbehaves (for example the content filter) | Never used to turn **on** unreviewed features (2.5.19) |
| **Hotfix release** | A new version with the fix, with expedited review [S27](99-sources.md#s27) | Usually takes hours to a day or two |

```mermaid
flowchart TB
    ALERT["Alert: crash-free below 99.5 percent,<br>error spike or user reports"]
    TRI["Triage and assign severity"]
    CAUSE{"Where is the cause?"}
    SRV["API, database or config"]
    JSB["App JavaScript"]
    NTV["App native code"]
    FIXS["Fix forward or roll back<br>the API deploy"]
    RBK["OTA rollback<br>or revert the rollout"]
    PAU["Pause the phased release"]
    HFX["Hotfix build<br>expedited review"]
    COM["Tell the owner and<br>reply to affected reviews"]
    PMR["Post-incident review<br>and follow-up tasks"]
    ALERT --> TRI
    TRI --> CAUSE
    CAUSE --> SRV
    CAUSE --> JSB
    CAUSE --> NTV
    SRV --> FIXS
    JSB --> RBK
    NTV --> PAU
    PAU --> HFX
    FIXS --> COM
    RBK --> COM
    HFX --> COM
    COM --> PMR
```

*Figure 8.4: Incident response. Developers can reply publicly to App Store reviews; one response per review is shown [S65](99-sources.md#s65).*

## 8.5 Monitoring after launch

| What | Where | Target or action |
|---|---|---|
| Crash-free sessions | Sentry release health | ≥ 99.5 %; alert below it over 24 h |
| Crash-free users | Sentry | ≥ 99.0 % |
| New error types | Sentry alerts | Triage within one working day |
| Contract errors | Sentry | 0; alert above 10 per hour |
| API errors and latency | API logs and Render | 5xx below 1 %; p95 budgets in chapter 3 |
| Hosting limits | Render, Neon and R2 dashboards | Alert before free-tier limits (chapter 10) |
| Store crashes, downloads, ratings | App Store Connect | Weekly review |
| Reviews | App Store Connect | Reply to actionable reviews [S65](99-sources.md#s65) |
| Rating prompt | StoreKit | At most three prompts per 365 days, never from a button tap [S66](99-sources.md#s66) |

## 8.6 Scheduled maintenance

| Task | Cadence | Detail |
|---|---|---|
| **Dependency updates** | Weekly | Renovate opens grouped pull requests; Expo packages are updated together with `npx expo install --fix`; new releases wait 24 hours before adoption, like pnpm's default |
| **Security patches** | As published | `pnpm audit` in CI blocks high-severity issues; security updates are merged ahead of the train |
| **Expo SDK upgrade** | Three times a year | "New Expo SDK versions are released three times each year"; Expo Go supports only the latest SDK; EAS keeps supporting older SDKs for longer, "but not forever" [S83](99-sources.md#s83). Policy: upgrade within one or two trains of a new SDK, on a branch, with a full regression pass and new store builds (native change). |
| **Apple's yearly cycle** | Yearly | WWDC in June (WWDC26 was 8–12 June 2026 [S67](99-sources.md#s67)), new iOS in September (iOS 27.0 on 14 Sep 2026 [S9](99-sources.md#s9)), a new minimum SDK each April (iOS 26 SDK since April 2026 [S6](99-sources.md#s6), iOS 27 SDK from April 2027 [S7](99-sources.md#s7)) |
| **Guideline changes** | Several times a year | Apple revised its guidelines in Nov 2025, Feb 2026, Jun 2026 and Oct 2026 [S2](99-sources.md#s2) [S4](99-sources.md#s4); check the news page monthly |
| **Certificates and profiles** | About yearly | Certificates "typically a year", profiles "typically not more than a year" [S52](99-sources.md#s52) [S53](99-sources.md#s53); EAS regenerates them on the next build [S79](99-sources.md#s79); live apps are not affected [S51](99-sources.md#s51) |
| **Apple membership renewal** | Yearly | If it lapses, the app is removed from sale and no updates can be submitted, but installed copies keep working [S57](99-sources.md#s57) [S58](99-sources.md#s58) |
| **API compatibility** | Every API change | Additive changes only; `/config` returns `minSupportedAppVersion`; raising it shows SYS-05 Update required on older builds, and is only done after the new version has been in the store long enough (ADR 0018) |
| **Privacy label review** | Every release with new data | App Privacy answers can be updated without an app update [S15](99-sources.md#s15) |
| **Secret rotation** | Yearly or after any leak | Runbook in `environments.md` §4 |

### Maintenance calendar for 2027

| When | Item | Source |
|---|---|---|
| Every 2 weeks | Release train | — |
| Every week | Renovate pull requests; Sentry triage | — |
| Every month | Check Apple Upcoming Requirements and developer news; review hosting usage | [S6](99-sources.md#s6) |
| By 12 Jan 2027 | Answer the new age-rating descriptors | [S21](99-sources.md#s21) |
| Early 2027 | Expo SDK 59 expected (date **unconfirmed**); plan the upgrade | [S83](99-sources.md#s83) |
| 15 Mar 2027 | R2 Standard storage price rises from $0.015 to $0.0185 per GB-month for subscriptions started before 1 Jan 2027 | [S139](99-sources.md#s139) |
| 1 Apr 2027 | Gmail API "Scaled Tier" charges start (the default Standard Tier stays free) | [S147](99-sources.md#s147) |
| April 2027 | iOS 27 SDK required for uploads; iPhone Duo screenshots required for iOS 27.1 SDK builds | [S7](99-sources.md#s7) [S11](99-sources.md#s11) |
| June 2027 | WWDC (expected from the yearly pattern): review new HIG guidance and betas | — |
| July–August 2027 | Test the app on the iOS 28 betas (expected) | — |
| September 2027 | New iOS release (expected): compatibility release | — |
| Yearly, enrollment anniversary | Renew the Apple membership; check certificate and profile expiry | [S57](99-sources.md#s57) [S52](99-sources.md#s52) |
| Yearly | Accessibility audit; security review against MASVS; secret rotation | [S155](99-sources.md#s155) |

## 8.7 Who does what (RACI)

**RACI** assigns, for each activity, who is **R**esponsible (does it), **A**ccountable (owns the outcome), **C**onsulted and **I**nformed.

| Activity | Owner (client) | Senior developer | QA | Designer | Support and moderation |
|---|---|---|---|---|---|
| Release scope and dates | A | R | C | C | I |
| Code review and merge | I | A, R | C | C | — |
| Build, submit, App Review replies | I | A, R | C | — | — |
| Release notes and store text | A | R | C | C | I |
| OTA hotfix | I | A, R | C | — | I |
| Incident response | I | A, R | C | — | C |
| Monitoring and alerts | I | A, R | C | — | I |
| Dependency and SDK upgrades | I | A, R | C | — | — |
| Certificates, profiles, keys | I | A, R | — | — | — |
| Apple membership and payments | A, R | C | — | — | — |
| Legal pages, age rating, trader status | A, R | C | — | — | I |
| Screenshots and store visuals | A | C | C | R | — |
| Report handling (24 h target) | A | C | — | — | R |
| Accessibility audit | I | A | R | R | — |
