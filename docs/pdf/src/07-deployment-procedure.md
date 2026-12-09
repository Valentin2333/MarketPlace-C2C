---
title: "Deployment procedure"
chapter: 7
summary: "Getting MarketPlace onto the App Store takes six stages: open the Apple account, set up signing (Expo's EAS does most of it), create the App Store Connect record with privacy, age-rating and compliance answers, build with the current Xcode, send the build through TestFlight, and pass App Review. Apple reviews most submissions within 48 hours. This chapter is a step-by-step procedure with a final checklist, all as of 2026-12-09."
---

# 7 Deployment procedure

Everything in this chapter is a **procedure to follow later**: no Apple account exists yet, so none of these steps has been done. Rules, fees and times are **as of 2026-12-09**; check the cited pages again before acting.

## 7.1 The whole path at a glance

```mermaid
flowchart TB
    subgraph DEV["Developer"]
        D1["Set version, merge<br>the release commit"]
        D2["Start a production build<br>eas build"]
        D3["Submit the build<br>eas submit or auto-submit"]
        D4["Test in TestFlight"]
        D5["Metadata, privacy answers,<br>review notes, demo account"]
        D6["Submit for review"]
        D7["Release: manual,<br>automatic or phased"]
    end
    subgraph EASL["Expo EAS"]
        E1["Create or reuse certificate<br>and provisioning profile"]
        E2["Increment build number"]
        E3["Build on macOS<br>with the Xcode 27 image"]
        E4["Upload to<br>App Store Connect"]
    end
    subgraph APPL["Apple"]
        A1["Process the build<br>usually 10 to 15 min"]
        A2["TestFlight"]
        A3["App Review"]
        A4{"Approved?"}
        A5["Rejection with<br>guideline numbers"]
        A6["Live on the App Store"]
    end
    D1 --> D2
    D2 --> E1
    E1 --> E2
    E2 --> E3
    E3 --> D3
    D3 --> E4
    E4 --> A1
    A1 --> A2
    A2 --> D4
    D4 --> D5
    D5 --> D6
    D6 --> A3
    A3 --> A4
    A4 -- "yes" --> D7
    D7 --> A6
    A4 -- "no" --> A5
    A5 --> D1
```

*Figure 7.1: Release swimlanes. Build processing time is from Expo's documentation [S81](99-sources.md#s81).*

## 7.2 Stage 1: Accounts

### Apple Developer Program

The program costs **99 USD per membership year**; prices may vary by region [S23](99-sources.md#s23), **as of 2026-12-09**.

| | Individual | Organization |
|---|---|---|
| Who | One person with an Apple Account (two-factor authentication on), of legal age | A legal entity; the person enrolling needs legal binding authority |
| Seller name on the App Store | The person's legal name [S23](99-sources.md#s23) | The organization's legal name |
| Extra requirements | None | A **D-U-N-S Number**, a work email on the organization's domain and a public website [S23](99-sources.md#s23) |
| D-U-N-S timing | Not needed | Free from D&B; allow up to **5 business days** to get the number, then up to **2 business days** for Apple to receive it [S24](99-sources.md#s24) |
| EU trader contact details (if a trader) | The person's address, phone and email are published in the EU [S17](99-sources.md#s17) | The organization's D-U-N-S address, phone and email |
| Fit for MarketPlace | Fast, but personal details become public if declared a trader | **Recommended** if a company owns the brand; avoids the "submitted by incorrect entity" rejection [S27](99-sources.md#s27) |

- **Apple's own review of the enrollment** has no published timeline (**unconfirmed**).
- **Fee waivers** exist only for nonprofits, accredited schools and government bodies, and not for individuals or single-person businesses [S25](99-sources.md#s25), so they are unlikely to apply.
- **Capabilities that need the paid account:** Associated Domains (Universal Links) and Sign in with Apple are not available to free accounts [S26](99-sources.md#s26).

### Google Play Console (only if Android is added)

A **US$25 one-time** fee [S101](99-sources.md#s101). New personal accounts must run a 14-day closed test with at least 12 testers before publishing [S102](99-sources.md#s102). See chapter 5.

### Expo

An Expo account is needed for EAS Build, Submit and Update. The free plan includes 15 iOS builds a month at low priority (chapter 10) [S94](99-sources.md#s94).

## 7.3 Stage 2: Certificates, identifiers and profiles

iOS only runs apps signed by Apple-issued credentials. Four pieces matter:

```mermaid
flowchart TB
    TEAM["Apple Developer team"]
    APPID["App ID<br>com.marketplacec2c.app<br>with capabilities"]
    CERT["Apple Distribution certificate<br>typically about 1 year"]
    PROF["App Store provisioning profile<br>typically up to 1 year"]
    APNS["APNs key (.p8)<br>does not expire"]
    ASCK["App Store Connect API key<br>used by EAS Submit"]
    IPA["Signed app build"]
    STORE["App Store re-signs<br>the approved app"]
    TEAM --> APPID
    TEAM --> CERT
    TEAM --> APNS
    TEAM --> ASCK
    APPID --> PROF
    CERT --> PROF
    PROF --> IPA
    CERT --> IPA
    IPA --> STORE
```

*Figure 7.2: Signing credentials and how they relate.*

| Credential | What it is | Lifetime and limits | Source |
|---|---|---|---|
| **App ID (bundle ID)** | `com.marketplacec2c.app` (placeholder, D12) with capabilities: Associated Domains, Sign in with Apple; Push Notifications later | Permanent; hard to change after the first upload | [S26](99-sources.md#s26) |
| **Distribution certificate** | Proves the build comes from our team | "Typically a year"; Apple allows only one of each distribution type per team; Expo says up to 3 per account (the sources disagree) | [S51](99-sources.md#s51) [S52](99-sources.md#s52) [S80](99-sources.md#s80) |
| **Provisioning profile** | Ties App ID, certificate and capabilities together | "Typically not more than a year"; regenerate when capabilities change or it expires; Expo says 12 months | [S53](99-sources.md#s53) [S54](99-sources.md#s54) [S80](99-sources.md#s80) |
| **APNs key** | Lets the server send push notifications (roadmap) | Does not expire, can be revoked, can be downloaded only once; Expo allows 2 per account | [S55](99-sources.md#s55) [S56](99-sources.md#s56) [S80](99-sources.md#s80) |
| **App Store Connect API key** | Lets EAS Submit upload builds without a password | Until revoked | [S81](99-sources.md#s81) |

**What expiry means for users.** If a certificate expires or is revoked while the membership is valid, apps already on the App Store are not affected; you just cannot upload new builds signed with it [S51](99-sources.md#s51). App Store apps are re-signed by Apple, so credentials only need to be valid at submission [S52](99-sources.md#s52).

**How EAS manages credentials.** On the first `eas build`, EAS offers to generate the distribution certificate, provisioning profile and push key and stores them on Expo's servers [S79](99-sources.md#s79). The team keeps that default (managed credentials). The App Store Connect API key for EAS Submit cannot be set up in non-interactive CI mode, so it is created once by hand [S81](99-sources.md#s81).

## 7.4 Stage 3: App Store Connect setup

### App record

Creating an app needs the Account Holder, Admin or App Manager role, and the Account Holder must have signed the latest agreement [S61](99-sources.md#s61).

| Field | Value for MarketPlace |
|---|---|
| Platform | iOS |
| Name | "MarketPlace" (2 to 30 characters [S62](99-sources.md#s62)); availability of the name is **unconfirmed** until the record is created |
| Primary language | English (U.S.), the language v1 ships in |
| Bundle ID | `com.marketplacec2c.app` |
| SKU | An internal ID, for example `marketplace-ios-001` |
| User access | Full access for the team |
| Price | Free |
| Availability | Countries chosen by the owner; the EU needs a trader status (below) |

### App Privacy ("nutrition label")

Apple requires every collected data type to be declared, including data collected by third-party SDKs [S15](99-sources.md#s15). Planned answers:

| Data type | Collected? | Linked to the user | Used for tracking | Purpose |
|---|---|---|---|---|
| Contact info: Name | Yes | Yes | No | App functionality |
| Contact info: Email address | Yes | Yes | No | App functionality |
| Identifiers: User ID | Yes | Yes | No | App functionality |
| User content: Photos | Yes (listing photos, avatar) | Yes | No | App functionality |
| User content: Emails or text messages | Yes (in-app chat counts here [S15](99-sources.md#s15)) | Yes | No | App functionality |
| User content: Other user content | Yes (listing text and city, reports) | Yes | No | App functionality |
| Diagnostics: Crash data, performance data, other diagnostic data | Yes (Sentry) | **No** (v1 attaches no user to crash reports, ADR 0012) | No | App functionality |
| Location | **No** (city is typed text) | — | — | — |
| Usage data, advertising data | **No** | — | — | — |

Whether a typed city should also be declared as "Coarse location" is a judgement call for the owner (**unconfirmed**). Answers can be changed at any time without an app update [S15](99-sources.md#s15). Tracking is "No", so no App Tracking Transparency prompt is needed [S16](99-sources.md#s16).

### Privacy manifest

A **privacy manifest** (`PrivacyInfo.xcprivacy`) is a file inside the app listing collected data and the reasons for using certain system APIs [S13](99-sources.md#s13). It is generated from `app.config.ts` [S86](99-sources.md#s86):

- `NSPrivacyTracking: false`.
- Required-reason APIs, for example UserDefaults with reason `CA92.1`, plus any Apple reports by email after the first upload.
- Third-party SDKs on Apple's list (for example Google Sign-In and Hermes) ship their own manifests and signatures; keep them up to date [S14](99-sources.md#s14).
- Do an early TestFlight upload to surface missing reasons.

### Age rating

| Fact | Source |
|---|---|
| The rating scale is 4+, 9+, 13+, 16+ and 18+; a developer may choose a higher rating than the questionnaire gives | [S19](99-sources.md#s19) |
| User-generated content and messaging are declared as capabilities; on their own they do not raise the rating | [S18](99-sources.md#s18) |
| The social-media question has been mandatory for submissions since September 2026; "Yes" means at least 13+ | [S20](99-sources.md#s20) [S22](99-sources.md#s22) |
| New "Shared Location" and "Dating and Relationships" descriptors must be answered by **12 January 2027** | [S21](99-sources.md#s21) |

**Planned answers:** user-generated content Yes; messaging and chat Yes; shared location No; dating No; social media No (there are no public likes, comments or feeds; record the reasoning). **Recommended rating: 18+**, because the web Terms require users to be 18 or older and the app connects strangers who meet in person. The owner must confirm the minimum age so the Terms and the rating match.

### Export compliance

Apps must declare whether they use encryption. Using only the encryption built into iOS (for example HTTPS) is typically exempt from export documentation [S59](99-sources.md#s59).

- `app.config.ts` sets `ITSAppUsesNonExemptEncryption: false`, so App Store Connect stops asking at every submission [S60](99-sources.md#s60).
- Apple notes that apps using exempt encryption "might alternatively be required to submit a year-end self-classification report to the U.S. government" [S59](99-sources.md#s59). Whether this applies to MarketPlace is a legal question (**unconfirmed**).

### EU Digital Services Act (DSA) trader status

Every developer must declare whether they are a "trader", even without EU distribution. Apple cannot decide it for you. Traders' address, phone and email are published on the EU product page [S17](99-sources.md#s17). Apps without a status have been removed from the EU App Store since 17 Feb 2025 [S6](99-sources.md#s6). This is a legal decision for the owner before the first submission.

### Screenshots and metadata

| Item | Requirement | Source |
|---|---|---|
| Required screenshots | At least one for "iPhone with Dynamic Island (medium display)": 1179 × 2556 or 1206 × 2622 px | [S12](99-sources.md#s12) |
| Large iPhones | "Dynamic Island (large display)" 1260 × 2736, 1290 × 2796 or 1320 × 2868 px; otherwise Face ID large display 1284 × 2778 or 1242 × 2688 px | [S12](99-sources.md#s12) |
| iPad | Only if the app runs on iPad (it does not in v1) | [S12](99-sources.md#s12) |
| iPhone Duo | From **April 2027**, required for apps built with the iOS 27.1 SDK or later: 1398 × 2034 (outer) and 2007 × 2853 (inner) | [S11](99-sources.md#s11) [S12](99-sources.md#s12) |
| Format | 1 to 10 per size; JPEG or PNG; no transparency | [S12](99-sources.md#s12) |
| Name, subtitle | 30 characters each | [S62](99-sources.md#s62) |
| Promotional text | 170 characters | [S63](99-sources.md#s63) |
| Description | 4,000 characters, required | [S63](99-sources.md#s63) |
| Keywords | 100 bytes, required | [S63](99-sources.md#s63) |
| What's New | 4,000 characters; required for every version after the first | [S63](99-sources.md#s63) |
| Support URL | Required | [S63](99-sources.md#s63) |
| Privacy Policy URL | Required for iOS apps | [S62](99-sources.md#s62) |

Screenshots must come from the real build: "inaccurate screenshots" is one of Apple's common rejection reasons [S27](99-sources.md#s27).

### Demo account and review notes

If an app requires a login, App Review needs a working demo account, entered in **App Review Information**; it must not expire, and the backend must be live during review [S27](99-sources.md#s27) [S63](99-sources.md#s63).

- **Account:** `demo@example.com` (pre-verified, seeded with listings, favourites and a chat), plus a second account the reviewer can chat with.
- **Notes:** how to report and block, where Moderation is (admin only, explained), that Sign in with Apple is enabled, and that no feature is hidden behind a remote switch (Guideline 2.5.19).
- **Backend during review:** the free demo server sleeps after 15 minutes idle (chapter 10). For review, point the build at a backend that does not sleep, or upgrade the demo instance for the review window.

## 7.5 Stage 4: Build requirements

| Requirement | Detail | Source |
|---|---|---|
| Current upload rule | Since 28 Apr 2026: built with **Xcode 26 or later** using the **iOS 26 SDK** | [S6](99-sources.md#s6) |
| Deployment target | Since 9 Sep 2026: apps must target iOS 13 or later (ours is 16.4) | [S6](99-sources.md#s6) |
| Next rule | From **April 2027**: built with the **iOS 27 SDK** or later; exact day **unconfirmed** (not yet on the Upcoming Requirements page) | [S7](99-sources.md#s7) [S8](99-sources.md#s8) |
| Expo SDK 58 | Needs Xcode 26.4+, supports iOS 16.4+ | [S69](99-sources.md#s69) |
| EAS build image | `macos-tahoe-26.6-xcode-27.1`, aliased `latest` and `sdk-58` | [S77](99-sources.md#s77) |

Building on EAS with the Xcode 27 image satisfies today's rule and the April 2027 rule. No local Mac is needed for store builds.

## 7.6 Stage 5: Build, submit and TestFlight

| Step | Command or action | Notes |
|---|---|---|
| 1. Version | Set `version` (for example `1.0.0`) in `app.config.ts` | The build number is managed remotely by EAS: `appVersionSource: "remote"`, `autoIncrement: true` on the production profile [S78](99-sources.md#s78) |
| 2. Build | `eas build --platform ios --profile production` | Runs on EAS macOS workers |
| 3. Submit | `eas submit --platform ios`, or `eas build --auto-submit` | Needs a paid account, the `ascAppId` and an App Store Connect API key [S81](99-sources.md#s81) |
| 4. Processing | Automatic | The build appears in TestFlight after processing, usually 10–15 minutes [S81](99-sources.md#s81) |
| 5. Internal test | Internal testers install from TestFlight | Up to 100 team members [S30](99-sources.md#s30) |
| 6. External test | Public link group | First build goes through Beta App Review [S30](99-sources.md#s30) |
| 7. Submit for review | Attach the build to the version, complete metadata, press Submit | — |

### Release options

| Option | When to use | Source |
|---|---|---|
| Manually release this version | v1.0, so launch can be announced | [S64](99-sources.md#s64) |
| Automatically release after approval | Routine updates | [S64](99-sources.md#s64) |
| Automatically release, no earlier than a date | Coordinated launches | [S64](99-sources.md#s64) |
| **Phased release** | Every update: over 7 days, 1 %, 2 %, 5 %, 10 %, 20 %, 50 %, 100 % of users with automatic updates; can be paused for up to 30 days in total; anyone can still download manually | [S28](99-sources.md#s28) |

After a manual release, it may take up to 24 hours to appear on the App Store; Apple emails a reminder if a version waits in "Pending Developer Release" for more than 30 days [S64](99-sources.md#s64).

## 7.7 Stage 6: App Review

### Guidelines that apply to MarketPlace

| Guideline | What it requires | How MarketPlace complies |
|---|---|---|
| **1.2** User-generated content | A filter for objectionable material, a way to report with timely responses, the ability to block abusive users, published contact information [S1](99-sources.md#s1) [S3](99-sources.md#s3) | Content filter (D3), report listing, user and message, block and Blocked users, Contact support; a 24-hour response target is proposed (Apple sets no number, **unconfirmed**) |
| **1.4.3, 1.1.3** | No facilitating the sale of controlled substances or tobacco; no facilitating the purchase of firearms or ammunition [S1](99-sources.md#s1) | "What you can't sell" page (INF-04), keyword filter, moderation |
| **2.1** App completeness | No crashes or placeholders; a demo account and a live backend [S1](99-sources.md#s1) | Release checklist; review account; non-sleeping backend for review |
| **2.5.2, 2.5.19** | No downloaded code that changes features; no hidden, dormant or undocumented features [S1](99-sources.md#s1) [S2](99-sources.md#s2) | Over-the-air updates only for fixes (ADR 0016); every switch on in review builds |
| DPLA **3.3.1(B)** | Interpreted code may be downloaded only if it does not change the app's primary purpose [S5](99-sources.md#s5) | Same policy (chapter 8) |
| **3.1.3(e)** | Physical goods must use payment methods other than in-app purchase [S1](99-sources.md#s1) | No payments at all; buyers and sellers pay each other offline |
| **4.2** Minimum functionality | More than a repackaged website [S1](99-sources.md#s1) | Fully native UI, camera, chat, haptics, sheets, share sheet |
| **4.8** Login services | Third-party login (Google) needs an equivalent privacy-focused option [S1](99-sources.md#s1) | Sign in with Apple (D3, ADR 0017), button as large as Google's [S48](99-sources.md#s48) |
| **5.1.1(i)** Privacy policy | Link in App Store Connect and inside the app [S1](99-sources.md#s1) | Settings → Privacy, sign-up screen, App Store Connect |
| **5.1.1(v)** Account deletion | In-app deletion if accounts can be created [S1](99-sources.md#s1) [S31](99-sources.md#s31) | PRO-06; Apple tokens revoked on deletion [S34](99-sources.md#s34) |

### Common rejection reasons and how we avoid them

Apple lists the issues it sees most; over 40 % of unresolved issues relate to Guideline 2.1 [S27](99-sources.md#s27).

| Apple's common issue | How MarketPlace avoids it |
|---|---|
| Crashes and bugs | CI quality gates, TestFlight beta, crash-free target ≥ 99.5 % |
| Broken links | Release checklist opens every link (Terms, Privacy, Support) |
| Placeholder content | Legal placeholders replaced before submission (risk R10); realistic demo data |
| Incomplete information | Review notes, demo account, backend awake |
| Privacy policy issues | Policy in the app and in App Store Connect, naming every processor |
| Unclear data access requests | Only the camera is requested, after an explainer, with a specific purpose string |
| Inaccurate screenshots | Screenshots captured from the submitted build |
| Substandard user interface | Native components, design review against the HIG (milestone M4) |
| Web clippings, content aggregators, collections of links | Native app, not a WebView; the only WebView is the bot check |
| Repeated submission of similar apps | One app only |
| Copycats | Own name and icon; no other brands |
| Misleading users | Description lists only shipped features |
| Not enough lasting value | Camera listing flow, live chat, favourites, moderation |
| Submitted by incorrect entity | Enroll as the entity that owns the brand |

### Review times, rejections and appeals

- **Review times.** Apple typically reviews at least 50 % of submissions in under 24 hours and 90 % in under 48 hours [S27](99-sources.md#s27), **as of 2026-12-09**.
- **Expedited review.** Can be requested for extenuating circumstances such as fixing a critical bug or timing a release with an event; for bug fixes include the steps to reproduce [S27](99-sources.md#s27).
- **Responding to a rejection.** Read the cited guideline numbers, answer questions in the App Review section of App Store Connect, fix and resubmit with notes. A 30-minute "Meet with App Review" call can be booked [S27](99-sources.md#s27).
- **Appeal.** If Apple misunderstood the app or the decision seems unfair, appeal to the **App Review Board** with specific reasons; one appeal per submission [S27](99-sources.md#s27).

## 7.8 Store submission checklist

| # | Item | Owner | Status |
|---|---|---|---|
| 1 | Apple Developer Program active (individual or organization decided) | Owner | Open |
| 2 | D-U-N-S number (organization only) | Owner | Open |
| 3 | Agreements signed in App Store Connect | Account Holder | Open |
| 4 | Bundle ID and capabilities registered | Developer | Open |
| 5 | App Store Connect API key created for EAS Submit | Developer | Open |
| 6 | App record created, `ascAppId` in `eas.json` | Developer | Open |
| 7 | Legal pages complete, no placeholders; minimum age decided | Owner | Open |
| 8 | Support mailbox monitored; report response target agreed | Owner | Open |
| 9 | App Privacy answers entered | Developer and owner | Open |
| 10 | Privacy manifest reasons complete after first upload | Developer | Open |
| 11 | Age rating questionnaire answered (by 12 Jan 2027 for existing apps) | Owner | Open |
| 12 | Export compliance key set (`ITSAppUsesNonExemptEncryption: false`) | Developer | Planned in config |
| 13 | EU trader status declared | Owner | Open |
| 14 | Screenshots (Dynamic Island medium; Duo from April 2027) | Designer | Open |
| 15 | Name, subtitle, description, keywords, support and privacy URLs | Owner | Open |
| 16 | Demo account and second chat account seeded; review notes written | Developer | Open |
| 17 | Backend for review does not sleep | Developer | Open |
| 18 | Sign in with Apple, blocking, message reports and filter enabled in the review build | Developer | Open |
| 19 | Release checklist (chapter 6) passed; TestFlight beta done | QA | Open |
| 20 | Release option chosen (manual for v1.0, phased for updates) | Owner | Open |
