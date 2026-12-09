---
title: "iOS vs Android"
chapter: 5
summary: "Version 1 is iPhone only, but Expo builds Android from the same code, so most of the work is already shared. An Android version would need platform-specific work on the back button, look and feel, permissions, deep links and the Play Store's own rules, plus about two weeks of mandatory closed testing for a new personal Play account. Our estimate: roughly 23 to 30 working days of engineering."
---

# 5 iOS vs Android

**Android is not in scope for version 1.** This chapter explains what would change for an Android version, so the owner can decide when to add it. Rules and versions are **as of 2026-12-09**. Effort figures are our own **indicative** estimates.

## 5.1 What is shared and what is not

```mermaid
flowchart TB
    SRC["One Expo codebase"]
    subgraph SAME["Same on both platforms"]
        S1["Screens, flows, business rules"]
        S2["API client, cache, realtime"]
        S3["Design tokens, copy, tests"]
    end
    subgraph IOS["iPhone specific"]
        I1["Liquid Glass, SF Symbols"]
        I2["Keychain, APNs push"]
        I3["Universal Links"]
        I4["Sign in with Apple"]
    end
    subgraph ANDR["Android specific"]
        A1["Material 3 look and icons"]
        A2["Keystore, FCM push"]
        A3["App Links and assetlinks.json"]
        A4["Back gesture, edge-to-edge"]
    end
    SRC --> SAME
    SRC --> IOS
    SRC --> ANDR
```

*Figure 5.1: Expo compiles the same TypeScript to both platforms. Platform-specific code is kept in `.ios.tsx` / `.android.tsx` / `.native.ts` files behind the same interfaces.*

## 5.2 Side-by-side comparison

| Topic | iPhone (iOS) | Android | Impact for us |
|---|---|---|---|
| Minimum OS with Expo SDK 58 | iOS 16.4 [S69](99-sources.md#s69) | Android 7 [S69](99-sources.md#s69) | Android range is wider, so more devices to test |
| Latest OS | iOS 27.2.1; 27.3 RC on 7 Dec 2026 [S9](99-sources.md#s9) | Android 17 (API 37) stable; Android 18 in beta [S108](99-sources.md#s108) [S109](99-sources.md#s109) | — |
| Build target | iOS 26 SDK or later since 28 Apr 2026 [S6](99-sources.md#s6) | New apps and updates must target API 36 [S106](99-sources.md#s106); Expo SDK 58 targets 36 [S69](99-sources.md#s69) | Both satisfied by SDK 58 today |
| Design language | HIG and Liquid Glass [S37](99-sources.md#s37) | Material 3 and M3 Expressive [S114](99-sources.md#s114) | Different chrome; same content |
| Back navigation | Swipe from the left edge; Back button in the navigation bar | System back gesture or button, with predictive back animations [S113](99-sources.md#s113) | Every screen and sheet must handle system back |
| Edge-to-edge | Safe areas around the notch and Dynamic Island | Edge-to-edge enforced when targeting API 35+; no opt-out at API 36 [S110](99-sources.md#s110) [S111](99-sources.md#s111) | Safe-area handling on every screen |
| Photo access | System picker (PHPicker), no prompt | System photo picker, no permission; partial access on Android 14 [S116](99-sources.md#s116) [S117](99-sources.md#s117) | Same strategy works |
| Push | APNs, key from the Apple account [S55](99-sources.md#s55) | FCM, `google-services.json` and an FCM V1 key [S93](99-sources.md#s93); runtime permission since Android 13 [S119](99-sources.md#s119) | Both are roadmap (D14) |
| Deep links | Universal Links, `apple-app-site-association` file [S32](99-sources.md#s32) | App Links, `assetlinks.json` file [S120](99-sources.md#s120) | Two files on the web host |
| Secure storage | Keychain | Android Keystore (through `expo-secure-store`) [S98](99-sources.md#s98) | Same API in our code |
| Social login rule | Third-party login requires an equivalent privacy-focused option (Guideline 4.8) [S1](99-sources.md#s1) | No equivalent Play rule found | Sign in with Apple needed on iOS only |
| In-app purchase | Physical goods must **not** use in-app purchase (3.1.3(e)) [S1](99-sources.md#s1) | Play Billing must **not** be used for physical goods [S129](99-sources.md#s129) | No payments in either app |
| User content rules | Filter, report, block, contact info (1.2) [S1](99-sources.md#s1) | In-app reporting **and** blocking; terms accepted before posting [S128](99-sources.md#s128) | D3 features cover both |
| Account deletion | In-app deletion required [S1](99-sources.md#s1) [S31](99-sources.md#s31) | In-app path **and** a web link [S127](99-sources.md#s127) | Android also needs a public web deletion page |
| Privacy disclosure | App Privacy label [S15](99-sources.md#s15) | Data safety form, needs a privacy policy [S126](99-sources.md#s126) | Two forms, same facts |
| Developer fee | 99 USD per year [S23](99-sources.md#s23) | US$25 once [S101](99-sources.md#s101) | — |
| Review time | 50 % in under 24 h, 90 % in under 48 h [S27](99-sources.md#s27) | "up to seven days or longer in exceptional cases" [S122](99-sources.md#s122) | Plan a week for Play |
| Gradual release | Phased release over 7 days [S28](99-sources.md#s28) | Staged rollout, manual percentages, updates only [S130](99-sources.md#s130) | — |
| Beta testing | TestFlight [S29](99-sources.md#s29) | Internal, closed and open testing tracks; 12 testers for 14 days for new personal accounts [S102](99-sources.md#s102) | Adds calendar time on Android |
| Package format | Signed `.ipa` built on macOS | Android App Bundle (AAB), required for new apps since Aug 2021 [S124](99-sources.md#s124) | EAS builds both |

## 5.3 Navigation and the back button

- **iPhone.** Back is a swipe from the left edge or the Back button in the navigation bar. Sheets close with a downward swipe.
- **Android.** Back is a system gesture (swipe from either edge) or a button. Since Android 13, **predictive back** shows a preview of where Back will go before the user lets go.
- **What changed recently.** For apps targeting Android 16 (API 36), the predictive back system animations are on by default and `onBackPressed` is no longer called [S111](99-sources.md#s111). Apps can opt out temporarily with `android:enableOnBackInvokedCallback="false"` [S113](99-sources.md#s113).
- **Expo.** The app-config switch `android.predictiveBackGestureEnabled` defaults to false [S91](99-sources.md#s91); Expo disabled it by default from SDK 54 [S89](99-sources.md#s89).
- **What we would do.** Test system back on every stack, sheet and modal. Make sure the New listing sheet asks before discarding when the user presses Back, exactly as it does on swipe-down on iPhone. Then turn predictive back on.
- **Tabs.** Five tabs fits Material's bottom navigation bar, so the tab structure can stay.

## 5.4 Design language: HIG vs Material 3

| Element | iPhone (HIG, Liquid Glass) | Android (Material 3, M3 Expressive) |
|---|---|---|
| Tab bar | Floating glass tab bar that minimizes on scroll [S38](99-sources.md#s38) | Bottom navigation bar with Material styling |
| Titles | Large titles that collapse [S39](99-sources.md#s39) | Top app bar |
| Icons | SF Symbols [S47](99-sources.md#s47) | Material Symbols (SF Symbols are Apple-only) |
| Surfaces | Glass for controls, solid content [S37](99-sources.md#s37) | Tonal surfaces; no Liquid Glass |
| Touch feedback | Highlight and haptics [S45](99-sources.md#s45) | Ripple and haptics |
| Sheets | Detents and a grabber [S40](99-sources.md#s40) | Bottom sheets with a drag handle |
| Status | Liquid Glass is current; no new language for iOS 27 [S36](99-sources.md#s36) | M3 Expressive "complements the Android 16 visual style"; Compose Material 3 1.5.0 is stable (18 Nov 2026), some Expressive APIs still experimental [S114](99-sources.md#s114) [S115](99-sources.md#s115) |

React Native draws with native views, so we would not adopt Compose itself; Material 3 is the reference for spacing, icon choice and feedback.

## 5.5 Permissions

| Capability | iPhone | Android |
|---|---|---|
| Choose photos | PHPicker, no prompt | Photo picker on Android 11+, backported to older versions through Google Play services, no permission needed [S116](99-sources.md#s116) |
| Partial library access | Limited library (not needed with PHPicker) | "Selected Photos Access" since Android 14 [S117](99-sources.md#s117) |
| Full library access | Not requested | **Avoid.** Play allows `READ_MEDIA_IMAGES` only if system pickers are not sufficient, with a Play Console declaration; enforced since 2025 [S118](99-sources.md#s118) |
| Camera | Just in time, after an explainer | Same; runtime permission |
| Notifications | Roadmap | Runtime permission `POST_NOTIFICATIONS` on Android 13+; off by default on new installs [S119](99-sources.md#s119) |

## 5.6 Push notifications: APNs vs FCM

Push is on the roadmap (D14) for both platforms.

| | iPhone | Android |
|---|---|---|
| Service | Apple Push Notification service (APNs) | Firebase Cloud Messaging (FCM) |
| Credential | A `.p8` signing key that does not expire but can be revoked, and can be downloaded only once [S55](99-sources.md#s55) [S56](99-sources.md#s56) | `google-services.json` in the app plus an FCM V1 service-account key uploaded to Expo [S93](99-sources.md#s93) |
| Through Expo | Expo's push service sends to both [S92](99-sources.md#s92) | Same |

## 5.7 Deep links: Universal Links vs App Links

| | Universal Links (iPhone) | App Links (Android) |
|---|---|---|
| File on the website | `/.well-known/apple-app-site-association`, HTTPS, no redirects [S32](99-sources.md#s32) | `/.well-known/assetlinks.json`, served as `application/json`, HTTPS, no redirects [S120](99-sources.md#s120) |
| App side | Associated Domains capability (paid account) [S26](99-sources.md#s26) | Intent filter with `android:autoVerify="true"` [S121](99-sources.md#s121) |
| Verification | Apple's CDN fetches the file within 24 hours [S32](99-sources.md#s32) | Android 15+ re-verifies periodically; changes can take up to seven days to propagate [S121](99-sources.md#s121) |
| Paths | `/listings/*`, `/users/*`, verify and reset links; not `/admin/*` | Same paths |

## 5.8 Edge-to-edge and safe areas

- **Android 15.** Apps targeting API 35 draw edge-to-edge by default on Android 15: the status bar and gesture bar become transparent and content runs underneath [S110](99-sources.md#s110) [S112](99-sources.md#s112).
- **Android 16.** For apps targeting API 36 the opt-out is deprecated and disabled [S111](99-sources.md#s111).
- **Expo.** Since SDK 54 edge-to-edge is always on in Android apps [S89](99-sources.md#s89); SDK 55 removed the `edgeToEdgeEnabled` setting [S90](99-sources.md#s90). Screens must use safe areas so content does not sit under system bars [S88](99-sources.md#s88).
- **For us.** The iPhone layouts already use safe-area insets for the Dynamic Island and home indicator, so the work is mostly testing with 3-button and gesture navigation.

## 5.9 Keyboard, background work, fonts and haptics

| Topic | iPhone | Android | Our approach |
|---|---|---|---|
| Keyboard | Keyboard slides over content | Window resizing varies by device and setting | `react-native-keyboard-controller` (already in the stack) on both |
| Background work | The WebSocket closes when the app goes to the background | Same design | No background tasks in v1, so platform limits do not apply |
| Fonts | SF Pro with Dynamic Type | The system font, which scales with the user's font size | Text styles map to each platform's scale |
| Haptics | Rich system patterns [S45](99-sources.md#s45) | Varies a lot by device | Keep haptics as an extra, never the only feedback |

## 5.10 In-app purchases

Neither store wants its billing used here. Apple: physical goods "consumed outside of the app" must use other payment methods (3.1.3(e)) [S1](99-sources.md#s1). Google: Play's billing "must not be used" when payment is for physical goods [S129](99-sources.md#s129). MarketPlace takes no payment at all, so neither applies. If paid digital extras are ever added (for example "boost my listing"), both stores would require their own billing for those.

## 5.11 Fragmentation

Android runs on many more device models, screen sizes and OS versions than iPhone. A realistic Android test matrix would cover: a small and a large phone; Android 7 (minimum) through Android 17; gesture and 3-button navigation; at least one Samsung device (custom skin); and one low-memory device for the performance budgets (chapter 3).

## 5.12 Store rules that differ

| Topic | App Store | Google Play |
|---|---|---|
| Developer account | 99 USD per year; organizations need a D-U-N-S number [S23](99-sources.md#s23) [S24](99-sources.md#s24) | US$25 once; organizations need a D-U-N-S number [S101](99-sources.md#s101) [S103](99-sources.md#s103) |
| New-account testing | None required | Personal accounts created after 13 Nov 2023: a closed test with **at least 12 testers opted in for 14 days** before production [S102](99-sources.md#s102) |
| Target level | iOS 26 SDK now, iOS 27 SDK from April 2027 [S6](99-sources.md#s6) [S7](99-sources.md#s7) | API 36 for new apps and updates (deadline was 31 Aug 2026, extensions to 1 Nov 2026); existing apps need API 35+ to stay visible to new users [S106](99-sources.md#s106) [S107](99-sources.md#s107). Next deadline: **unconfirmed** (none announced) |
| Developer verification | Not applicable | From 30 Sep 2026 in Brazil, Indonesia, Singapore and Thailand; global in 2027. Play "automatically registers 99% of apps" [S104](99-sources.md#s104) [S105](99-sources.md#s105) |
| Signing | Apple distribution certificate | Play App Signing with Google-generated keys, automatic enrollment [S125](99-sources.md#s125) |
| Review time | Most within 48 h [S27](99-sources.md#s27) | Up to 7 days or longer [S122](99-sources.md#s122) [S123](99-sources.md#s123) |
| Publish control | Manual or automatic release [S64](99-sources.md#s64) | Managed publishing holds changes until you publish [S123](99-sources.md#s123) |

## 5.13 Android enablement estimate

| # | Work item | Working days (indicative) |
|---|---|---|
| 1 | Play Console account, identity verification, app record | 1–2 (plus waiting time) |
| 2 | Android app config, EAS Android profiles, upload key managed by EAS | 1 |
| 3 | Navigation: system back on every stack and sheet, then predictive back | 2–3 |
| 4 | Visuals: Material icons instead of SF Symbols, no glass, ripple feedback | 3–4 |
| 5 | Edge-to-edge, safe areas, keyboard on Android | 2 |
| 6 | Google sign-in Android client and backend audience | 1 |
| 7 | Sign in with Apple on Android: the Expo module is iOS-only [S87](99-sources.md#s87), so Apple-created accounts need a web sign-in flow or an email fallback | 0.5–1 |
| 8 | Photo picker check (no `READ_MEDIA_IMAGES`) | 0.5 |
| 9 | Turnstile WebView on Android | 1 |
| 10 | Secure storage and backup exclusion | 1 |
| 11 | App Links and `assetlinks.json` on the web host | 1 |
| 12 | Push with FCM (only if push exists by then) | 2–3 |
| 13 | Store listing: Data safety, content rating, public account-deletion page, screenshots | 2 |
| 14 | QA on the Android device matrix | 3–4 |
| 15 | Maestro end-to-end flows on Android emulators | 1–2 |
| 16 | CI and EAS Submit to the Play internal track | 1 |
| | **Total engineering** | **≈ 23–30 working days** |
| | Closed test for a new personal Play account | **14 calendar days** (waiting, not engineering) |
| | Play review | Up to 7 days [S122](99-sources.md#s122) |

```mermaid
gantt
    title Android enablement (indicative working days)
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    excludes weekends
    section Accounts
    Play Console account and app record   :a1, 2027-03-01, 2d
    section Engineering
    Config and EAS profiles and signing   :e1, after a1, 1d
    Back navigation and predictive back   :e2, after e1, 3d
    Material visuals and icons            :e3, after e2, 4d
    Edge-to-edge and keyboard             :e4, after e3, 2d
    Sign-in and Turnstile and links       :e5, after e4, 5d
    Push with FCM (optional)              :e6, after e5, 3d
    section Quality
    Device matrix QA and Maestro          :q1, after e6, 6d
    Store listing and Data safety         :q2, after e6, 2d
    section Play testing and release
    Closed test with 12 testers for 14 days :t1, after q1, 10d
    Play review (up to 7 days)            :t2, after t1, 5d
    Production release                    :milestone, t3, after t2, 0d
```

*Figure 5.2: Android enablement, assuming a start on 1 March 2027 for illustration only. The 14-day closed test is about 10 working days. The test can overlap with fixes found during QA.*
