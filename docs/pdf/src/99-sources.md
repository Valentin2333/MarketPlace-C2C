---
title: "Sources"
chapter: 99
summary: "Every external fact in this document links to a row in this table. All pages were checked on 2026-12-09. Store rules, prices and tool versions change often, so check the live page again before you rely on a number."
---

# 99 Sources

## 99.1 How to read this list

- **Citations.** In the text a citation looks like [S12](99-sources.md#s12). The ID points to one row below.
- **Official sources only.** Every row is a page published by the vendor or standards body that owns the rule or price: Apple, Google, Expo, Vercel, Render, Neon, Cloudflare, Sentry, OWASP, or the maintainers of a tool we use.
- **Date checked.** Every page was opened on **2026-12-09**. Most Apple and Google help pages show no "last updated" date, so we record the date we read them.
- **Volatile facts.** In the chapters, facts that change often (fees, review times, SDK deadlines, prices) are marked **as of 2026-12-09**.
- **Unconfirmed.** If no official page settled a point, the text says **unconfirmed** and does not cite a source. The open items are listed in `docs/pdf/README.md`.

```mermaid
flowchart TB
    Q["A claim about a rule, fee, date or version"]
    P{"Is there an official page<br>from the owner of the rule?"}
    R["Read the page on 2026-12-09"]
    V{"Does it change often?"}
    C1["Cite it, e.g. S12"]
    C2["Cite it and mark<br>'as of 2026-12-09'"]
    U["Write 'unconfirmed'<br>and list it in the README"]
    Q --> P
    P -- "yes" --> R
    P -- "no" --> U
    R --> V
    V -- "no" --> C1
    V -- "yes" --> C2
```

*Figure 99.1: How a fact gets into this document.*

## 99.2 Apple: App Review, agreements and requirements

| ID | Title | URL | Publisher | Checked |
|---|---|---|---|---|
| <a id="s1"></a>S1 | App Review Guidelines (last updated 16 Oct 2026) | https://developer.apple.com/app-store/review/guidelines/ | Apple | 2026-12-09 |
| <a id="s2"></a>S2 | News: Updated App Review Guidelines now available (16 Oct 2026) | https://developer.apple.com/news/?id=92th7e5i | Apple | 2026-12-09 |
| <a id="s3"></a>S3 | News: Strengthening the App Review Guidelines (16 Oct 2026) | https://developer.apple.com/news/?id=vvzx6cul | Apple | 2026-12-09 |
| <a id="s4"></a>S4 | News: Updated App Review Guidelines (6 Feb 2026) | https://developer.apple.com/news/?id=d75yllv4 | Apple | 2026-12-09 |
| <a id="s5"></a>S5 | Apple Developer Program License Agreement (§3.3.1(B)) | https://developer.apple.com/support/terms/apple-developer-program-license-agreement/ | Apple | 2026-12-09 |
| <a id="s6"></a>S6 | Upcoming Requirements | https://developer.apple.com/news/upcoming-requirements/ | Apple | 2026-12-09 |
| <a id="s7"></a>S7 | Submit your iOS apps to the App Store | https://developer.apple.com/ios/submit/ | Apple | 2026-12-09 |
| <a id="s8"></a>S8 | News: App Store submissions now open for the latest OS releases (9 Sep 2026) | https://developer.apple.com/news/?id=k1mtkt1k | Apple | 2026-12-09 |
| <a id="s9"></a>S9 | Releases (OS and Xcode release list) | https://developer.apple.com/news/releases/ | Apple | 2026-12-09 |
| <a id="s10"></a>S10 | Xcode support (SDK and deployment table) | https://developer.apple.com/support/xcode/ | Apple | 2026-12-09 |
| <a id="s11"></a>S11 | News: Prepare and submit your apps for iPhone Duo (5 Oct 2026) | https://developer.apple.com/news/?id=kkphp5qo | Apple | 2026-12-09 |
| <a id="s12"></a>S12 | Screenshot specifications | https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/ | Apple | 2026-12-09 |
| <a id="s13"></a>S13 | Privacy manifest files | https://developer.apple.com/documentation/bundleresources/privacy-manifest-files | Apple | 2026-12-09 |
| <a id="s14"></a>S14 | Third-party SDK requirements | https://developer.apple.com/support/third-party-SDK-requirements/ | Apple | 2026-12-09 |
| <a id="s15"></a>S15 | App privacy details on the App Store | https://developer.apple.com/app-store/app-privacy-details/ | Apple | 2026-12-09 |
| <a id="s16"></a>S16 | User privacy and data use (App Tracking Transparency) | https://developer.apple.com/app-store/user-privacy-and-data-use/ | Apple | 2026-12-09 |
| <a id="s17"></a>S17 | Manage EU Digital Services Act trader requirements | https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/ | Apple | 2026-12-09 |
| <a id="s18"></a>S18 | Age ratings values and definitions | https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/ | Apple | 2026-12-09 |
| <a id="s19"></a>S19 | News: Updated age ratings in App Store Connect (24 Jul 2025) | https://developer.apple.com/news/?id=ks775ehf | Apple | 2026-12-09 |
| <a id="s20"></a>S20 | News: Age rating questionnaire now includes social media questions (9 Jul 2026) | https://developer.apple.com/news/?id=tlur8uvi | Apple | 2026-12-09 |
| <a id="s21"></a>S21 | News: Upcoming new age rating content descriptors (2 Nov 2026) | https://developer.apple.com/news/?id=yxkh08us | Apple | 2026-12-09 |
| <a id="s22"></a>S22 | WWDC26 App Store guide | https://developer.apple.com/wwdc26/guides/app-store/ | Apple | 2026-12-09 |
| <a id="s23"></a>S23 | Enroll in the Apple Developer Program | https://developer.apple.com/programs/enroll/ | Apple | 2026-12-09 |
| <a id="s24"></a>S24 | D-U-N-S Number | https://developer.apple.com/help/account/membership/D-U-N-S/ | Apple | 2026-12-09 |
| <a id="s25"></a>S25 | Fee waivers | https://developer.apple.com/help/account/membership/fee-waivers/ | Apple | 2026-12-09 |
| <a id="s26"></a>S26 | Supported capabilities (iOS) | https://developer.apple.com/help/account/reference/supported-capabilities-ios/ | Apple | 2026-12-09 |
| <a id="s27"></a>S27 | App Review (review times, appeals, expedited review, common issues) | https://developer.apple.com/distribute/app-review/ | Apple | 2026-12-09 |
| <a id="s28"></a>S28 | Release a version update in phases | https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/ | Apple | 2026-12-09 |
| <a id="s29"></a>S29 | TestFlight | https://developer.apple.com/testflight/ | Apple | 2026-12-09 |
| <a id="s30"></a>S30 | TestFlight overview | https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/ | Apple | 2026-12-09 |
| <a id="s31"></a>S31 | Offering account deletion in your app | https://developer.apple.com/support/offering-account-deletion-in-your-app/ | Apple | 2026-12-09 |
| <a id="s32"></a>S32 | Supporting associated domains (Universal Links) | https://developer.apple.com/documentation/xcode/supporting-associated-domains | Apple | 2026-12-09 |
| <a id="s33"></a>S33 | Sign in with Apple: Verifying a user | https://developer.apple.com/documentation/signinwithapple/verifying-a-user | Apple | 2026-12-09 |
| <a id="s34"></a>S34 | Sign in with Apple REST API: Revoke tokens | https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens | Apple | 2026-12-09 |
| <a id="s35"></a>S35 | Overview of Accessibility Nutrition Labels | https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels/ | Apple | 2026-12-09 |

## 99.3 Apple: design (Human Interface Guidelines)

| ID | Title | URL | Publisher | Checked |
|---|---|---|---|---|
| <a id="s36"></a>S36 | Design: What's new | https://developer.apple.com/design/whats-new/ | Apple | 2026-12-09 |
| <a id="s37"></a>S37 | HIG: Materials (Liquid Glass) | https://developer.apple.com/design/human-interface-guidelines/materials | Apple | 2026-12-09 |
| <a id="s38"></a>S38 | HIG: Tab bars | https://developer.apple.com/design/human-interface-guidelines/tab-bars | Apple | 2026-12-09 |
| <a id="s39"></a>S39 | HIG: Toolbars | https://developer.apple.com/design/human-interface-guidelines/toolbars | Apple | 2026-12-09 |
| <a id="s40"></a>S40 | HIG: Sheets | https://developer.apple.com/design/human-interface-guidelines/sheets | Apple | 2026-12-09 |
| <a id="s41"></a>S41 | HIG: Typography | https://developer.apple.com/design/human-interface-guidelines/typography | Apple | 2026-12-09 |
| <a id="s42"></a>S42 | HIG: Color | https://developer.apple.com/design/human-interface-guidelines/color | Apple | 2026-12-09 |
| <a id="s43"></a>S43 | HIG: Layout | https://developer.apple.com/design/human-interface-guidelines/layout | Apple | 2026-12-09 |
| <a id="s44"></a>S44 | HIG: Motion | https://developer.apple.com/design/human-interface-guidelines/motion | Apple | 2026-12-09 |
| <a id="s45"></a>S45 | HIG: Playing haptics | https://developer.apple.com/design/human-interface-guidelines/playing-haptics | Apple | 2026-12-09 |
| <a id="s46"></a>S46 | HIG: Accessibility | https://developer.apple.com/design/human-interface-guidelines/accessibility | Apple | 2026-12-09 |
| <a id="s47"></a>S47 | HIG: SF Symbols | https://developer.apple.com/design/human-interface-guidelines/sf-symbols | Apple | 2026-12-09 |
| <a id="s48"></a>S48 | HIG: Sign in with Apple | https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple | Apple | 2026-12-09 |
| <a id="s49"></a>S49 | HIG: App icons | https://developer.apple.com/design/human-interface-guidelines/app-icons | Apple | 2026-12-09 |
| <a id="s50"></a>S50 | HIG: Context menus | https://developer.apple.com/design/human-interface-guidelines/context-menus | Apple | 2026-12-09 |

## 99.4 Apple: signing, App Store Connect and the yearly cycle

| ID | Title | URL | Publisher | Checked |
|---|---|---|---|---|
| <a id="s51"></a>S51 | Certificates overview | https://developer.apple.com/help/account/certificates/certificates-overview | Apple | 2026-12-09 |
| <a id="s52"></a>S52 | TN3161: Inside Code Signing, Certificates | https://developer.apple.com/documentation/technotes/tn3161-inside-code-signing-certificates | Apple | 2026-12-09 |
| <a id="s53"></a>S53 | TN3125: Inside Code Signing, Provisioning Profiles | https://developer.apple.com/documentation/technotes/tn3125-inside-code-signing-provisioning-profiles | Apple | 2026-12-09 |
| <a id="s54"></a>S54 | Edit, download, or delete provisioning profiles | https://developer.apple.com/help/account/provisioning-profiles/edit-download-or-delete-profiles | Apple | 2026-12-09 |
| <a id="s55"></a>S55 | Communicate with APNs using authentication tokens | https://developer.apple.com/help/account/capabilities/communicate-with-apns-using-authentication-tokens | Apple | 2026-12-09 |
| <a id="s56"></a>S56 | Revoke, edit, and download keys | https://developer.apple.com/help/account/keys/revoke-edit-and-download-keys | Apple | 2026-12-09 |
| <a id="s57"></a>S57 | Membership renewal (Account Help) | https://developer.apple.com/help/account/membership/renewal | Apple | 2026-12-09 |
| <a id="s58"></a>S58 | Renewing your membership | https://developer.apple.com/support/renewal/ | Apple | 2026-12-09 |
| <a id="s59"></a>S59 | Complying with encryption export regulations | https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations | Apple | 2026-12-09 |
| <a id="s60"></a>S60 | Overview of export compliance | https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance | Apple | 2026-12-09 |
| <a id="s61"></a>S61 | Add a new app (App Store Connect) | https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app | Apple | 2026-12-09 |
| <a id="s62"></a>S62 | App information (reference) | https://developer.apple.com/help/app-store-connect/reference/app-information/app-information | Apple | 2026-12-09 |
| <a id="s63"></a>S63 | Platform version information (reference) | https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information | Apple | 2026-12-09 |
| <a id="s64"></a>S64 | Select an App Store version release option | https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/select-an-app-store-version-release-option/ | Apple | 2026-12-09 |
| <a id="s65"></a>S65 | Respond to reviews | https://developer.apple.com/help/app-store-connect/monitor-ratings-and-reviews/respond-to-reviews/ | Apple | 2026-12-09 |
| <a id="s66"></a>S66 | RequestReviewAction (StoreKit) | https://developer.apple.com/documentation/storekit/requestreviewaction | Apple | 2026-12-09 |
| <a id="s67"></a>S67 | News: WWDC26, June 8-12 (23 Mar 2026) | https://developer.apple.com/news/?id=yi8qj25k | Apple | 2026-12-09 |

## 99.5 Expo and EAS

| ID | Title | URL | Publisher | Checked |
|---|---|---|---|---|
| <a id="s68"></a>S68 | Expo SDK 58 changelog | https://expo.dev/changelog/sdk-58 | Expo | 2026-12-09 |
| <a id="s69"></a>S69 | Expo SDK reference: versions table | https://docs.expo.dev/versions/latest/ | Expo | 2026-12-09 |
| <a id="s70"></a>S70 | Expo Router: Native tabs | https://docs.expo.dev/router/advanced/native-tabs/ | Expo | 2026-12-09 |
| <a id="s71"></a>S71 | Expo Router: Protected routes | https://docs.expo.dev/router/advanced/protected/ | Expo | 2026-12-09 |
| <a id="s72"></a>S72 | EAS Update: Introduction | https://docs.expo.dev/eas-update/introduction/ | Expo | 2026-12-09 |
| <a id="s73"></a>S73 | EAS Update: Runtime versions | https://docs.expo.dev/eas-update/runtime-versions/ | Expo | 2026-12-09 |
| <a id="s74"></a>S74 | expo-updates reference | https://docs.expo.dev/versions/latest/sdk/updates/ | Expo | 2026-12-09 |
| <a id="s75"></a>S75 | EAS Update: Rollouts | https://docs.expo.dev/eas-update/rollouts/ | Expo | 2026-12-09 |
| <a id="s76"></a>S76 | EAS Update: Rollbacks | https://docs.expo.dev/eas-update/rollbacks/ | Expo | 2026-12-09 |
| <a id="s77"></a>S77 | EAS Build: Infrastructure (build images) | https://docs.expo.dev/build-reference/infrastructure/ | Expo | 2026-12-09 |
| <a id="s78"></a>S78 | EAS Build: App version management | https://docs.expo.dev/build-reference/app-versions/ | Expo | 2026-12-09 |
| <a id="s79"></a>S79 | App signing: Managed credentials | https://docs.expo.dev/app-signing/managed-credentials/ | Expo | 2026-12-09 |
| <a id="s80"></a>S80 | App signing: App credentials | https://docs.expo.dev/app-signing/app-credentials/ | Expo | 2026-12-09 |
| <a id="s81"></a>S81 | EAS Submit: Submit to the Apple App Store | https://docs.expo.dev/submit/ios/ | Expo | 2026-12-09 |
| <a id="s82"></a>S82 | EAS Build: Simulator builds | https://docs.expo.dev/build-reference/simulators/ | Expo | 2026-12-09 |
| <a id="s83"></a>S83 | Upgrading Expo SDK walkthrough (release cadence) | https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/ | Expo | 2026-12-09 |
| <a id="s84"></a>S84 | EAS Workflows: E2E tests with Maestro | https://docs.expo.dev/eas/workflows/examples/e2e-tests/ | Expo | 2026-12-09 |
| <a id="s85"></a>S85 | EAS Workflows: Pre-packaged jobs | https://docs.expo.dev/eas/workflows/pre-packaged-jobs/ | Expo | 2026-12-09 |
| <a id="s86"></a>S86 | Privacy manifests (Expo guide) | https://docs.expo.dev/guides/apple-privacy/ | Expo | 2026-12-09 |
| <a id="s87"></a>S87 | expo-apple-authentication | https://docs.expo.dev/versions/latest/sdk/apple-authentication/ | Expo | 2026-12-09 |
| <a id="s88"></a>S88 | System bars (edge-to-edge on Android) | https://docs.expo.dev/develop/user-interface/system-bars/ | Expo | 2026-12-09 |
| <a id="s89"></a>S89 | Expo SDK 54 changelog | https://expo.dev/changelog/sdk-54 | Expo | 2026-12-09 |
| <a id="s90"></a>S90 | Expo SDK 55 changelog | https://expo.dev/changelog/sdk-55 | Expo | 2026-12-09 |
| <a id="s91"></a>S91 | App config reference (app.json / app.config.ts) | https://docs.expo.dev/versions/latest/config/app/ | Expo | 2026-12-09 |
| <a id="s92"></a>S92 | Push notifications setup | https://docs.expo.dev/push-notifications/push-notifications-setup/ | Expo | 2026-12-09 |
| <a id="s93"></a>S93 | FCM credentials for push | https://docs.expo.dev/push-notifications/fcm-credentials/ | Expo | 2026-12-09 |
| <a id="s94"></a>S94 | Expo pricing | https://expo.dev/pricing | Expo | 2026-12-09 |
| <a id="s95"></a>S95 | Expo billing: Plans | https://docs.expo.dev/billing/plans/ | Expo | 2026-12-09 |
| <a id="s96"></a>S96 | Unit testing with Jest (jest-expo) | https://docs.expo.dev/develop/unit-testing/ | Expo | 2026-12-09 |
| <a id="s97"></a>S97 | New Architecture guide | https://docs.expo.dev/guides/new-architecture/ | Expo | 2026-12-09 |
| <a id="s98"></a>S98 | expo-secure-store | https://docs.expo.dev/versions/latest/sdk/securestore/ | Expo | 2026-12-09 |
| <a id="s99"></a>S99 | Using Sentry with Expo | https://docs.expo.dev/guides/using-sentry/ | Expo | 2026-12-09 |
| <a id="s100"></a>S100 | React Compiler guide | https://docs.expo.dev/guides/react-compiler/ | Expo | 2026-12-09 |

## 99.6 Google Play and Android

| ID | Title | URL | Publisher | Checked |
|---|---|---|---|---|
| <a id="s101"></a>S101 | Play Console Help: Register for a developer account (fee) | https://support.google.com/googleplay/android-developer/answer/6112435 | Google | 2026-12-09 |
| <a id="s102"></a>S102 | Play Console Help: App testing requirements for new personal accounts | https://support.google.com/googleplay/android-developer/answer/14151465 | Google | 2026-12-09 |
| <a id="s103"></a>S103 | Play Console Help: Developer account types (D-U-N-S for organizations) | https://support.google.com/googleplay/android-developer/answer/13634885 | Google | 2026-12-09 |
| <a id="s104"></a>S104 | Android developer verification | https://developer.android.com/developer-verification | Google | 2026-12-09 |
| <a id="s105"></a>S105 | Developer verification: Google Play Console guide | https://developer.android.com/developer-verification/guides/google-play-console | Google | 2026-12-09 |
| <a id="s106"></a>S106 | Play Console Help: Target API level requirements | https://support.google.com/googleplay/android-developer/answer/11926878 | Google | 2026-12-09 |
| <a id="s107"></a>S107 | Meet Google Play's target API level requirement | https://developer.android.com/google/play/requirements/target-sdk | Google | 2026-12-09 |
| <a id="s108"></a>S108 | Android 17: Set up the SDK | https://developer.android.com/about/versions/17/setup-sdk | Google | 2026-12-09 |
| <a id="s109"></a>S109 | Android 18 Beta | https://developer.android.com/about/versions/18 | Google | 2026-12-09 |
| <a id="s110"></a>S110 | Behavior changes: apps targeting Android 15 | https://developer.android.com/about/versions/15/behavior-changes-15 | Google | 2026-12-09 |
| <a id="s111"></a>S111 | Behavior changes: apps targeting Android 16 | https://developer.android.com/about/versions/16/behavior-changes-16 | Google | 2026-12-09 |
| <a id="s112"></a>S112 | Display content edge-to-edge (Views) | https://developer.android.com/develop/ui/views/layout/edge-to-edge | Google | 2026-12-09 |
| <a id="s113"></a>S113 | Add support for the predictive back gesture | https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture | Google | 2026-12-09 |
| <a id="s114"></a>S114 | Material Design 3 in Compose | https://developer.android.com/develop/ui/compose/designsystems/material3 | Google | 2026-12-09 |
| <a id="s115"></a>S115 | Compose Material 3 release notes | https://developer.android.com/jetpack/androidx/releases/compose-material3 | Google | 2026-12-09 |
| <a id="s116"></a>S116 | Photo picker | https://developer.android.com/training/data-storage/shared/photopicker | Google | 2026-12-09 |
| <a id="s117"></a>S117 | Grant partial access to photos and videos (Android 14) | https://developer.android.com/about/versions/14/changes/partial-photo-video-access | Google | 2026-12-09 |
| <a id="s118"></a>S118 | Play policy: Photo and video permissions | https://support.google.com/googleplay/android-developer/answer/14115180 | Google | 2026-12-09 |
| <a id="s119"></a>S119 | Notification runtime permission | https://developer.android.com/develop/ui/views/notifications/notification-permission | Google | 2026-12-09 |
| <a id="s120"></a>S120 | Configure website associations (assetlinks.json) | https://developer.android.com/training/app-links/configure-assetlinks | Google | 2026-12-09 |
| <a id="s121"></a>S121 | Verify Android App Links | https://developer.android.com/training/app-links/verify-android-applinks | Google | 2026-12-09 |
| <a id="s122"></a>S122 | Play Console Help: review times | https://support.google.com/googleplay/android-developer/answer/9859751 | Google | 2026-12-09 |
| <a id="s123"></a>S123 | Play Console Help: publishing timing and managed publishing | https://support.google.com/googleplay/android-developer/answer/9859654 | Google | 2026-12-09 |
| <a id="s124"></a>S124 | About Android App Bundles | https://developer.android.com/guide/app-bundle | Google | 2026-12-09 |
| <a id="s125"></a>S125 | Play Console Help: Play App Signing | https://support.google.com/googleplay/android-developer/answer/9842756 | Google | 2026-12-09 |
| <a id="s126"></a>S126 | Play Console Help: Data safety section | https://support.google.com/googleplay/android-developer/answer/10787469 | Google | 2026-12-09 |
| <a id="s127"></a>S127 | Play Console Help: Account deletion requirements | https://support.google.com/googleplay/android-developer/answer/13327111 | Google | 2026-12-09 |
| <a id="s128"></a>S128 | Play policy: User Generated Content | https://support.google.com/googleplay/android-developer/answer/9876937 | Google | 2026-12-09 |
| <a id="s129"></a>S129 | Play policy: Payments | https://support.google.com/googleplay/android-developer/answer/9858738 | Google | 2026-12-09 |
| <a id="s130"></a>S130 | Play Console Help: Staged rollouts | https://support.google.com/googleplay/android-developer/answer/6346149 | Google | 2026-12-09 |

## 99.7 Hosting, services and pricing

| ID | Title | URL | Publisher | Checked |
|---|---|---|---|---|
| <a id="s131"></a>S131 | Vercel pricing | https://vercel.com/pricing | Vercel | 2026-12-09 |
| <a id="s132"></a>S132 | Vercel Hobby plan | https://vercel.com/docs/plans/hobby | Vercel | 2026-12-09 |
| <a id="s133"></a>S133 | Vercel Terms of Service (§4, Hobby is non-commercial) | https://vercel.com/legal/terms | Vercel | 2026-12-09 |
| <a id="s134"></a>S134 | Vercel Functions: WebSockets | https://vercel.com/docs/functions/websockets | Vercel | 2026-12-09 |
| <a id="s135"></a>S135 | Render pricing | https://render.com/pricing | Render | 2026-12-09 |
| <a id="s136"></a>S136 | Render: Deploy for free (free instance limits) | https://render.com/docs/free | Render | 2026-12-09 |
| <a id="s137"></a>S137 | Render changelog: Updated plans for Render workspaces | https://render.com/changelog/updated-plans-for-render-workspaces | Render | 2026-12-09 |
| <a id="s138"></a>S138 | Neon pricing | https://neon.com/pricing | Neon | 2026-12-09 |
| <a id="s139"></a>S139 | Cloudflare R2 pricing | https://developers.cloudflare.com/r2/pricing/ | Cloudflare | 2026-12-09 |
| <a id="s140"></a>S140 | Cloudflare Turnstile plans | https://developers.cloudflare.com/turnstile/plans/ | Cloudflare | 2026-12-09 |
| <a id="s141"></a>S141 | Turnstile: Mobile implementation | https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/ | Cloudflare | 2026-12-09 |
| <a id="s142"></a>S142 | Turnstile: Hostname management | https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/ | Cloudflare | 2026-12-09 |
| <a id="s143"></a>S143 | Turnstile: Testing (always-pass test keys) | https://developers.cloudflare.com/turnstile/troubleshooting/testing/ | Cloudflare | 2026-12-09 |
| <a id="s144"></a>S144 | Sentry pricing | https://sentry.io/pricing/ | Sentry | 2026-12-09 |
| <a id="s145"></a>S145 | Sentry for React Native: Expo setup | https://docs.sentry.io/platforms/react-native/manual-setup/expo/ | Sentry | 2026-12-09 |
| <a id="s146"></a>S146 | Gmail API: Usage limits | https://developers.google.com/workspace/gmail/api/reference/quota | Google | 2026-12-09 |
| <a id="s147"></a>S147 | Google Workspace APIs: Quota pricing (Scaled Tier) | https://developers.google.com/workspace/guides/quota-pricing | Google | 2026-12-09 |
| <a id="s148"></a>S148 | Gmail API: Choose scopes | https://developers.google.com/workspace/gmail/api/auth/scopes | Google | 2026-12-09 |
| <a id="s149"></a>S149 | Using OAuth 2.0 to access Google APIs (Testing status, 7-day refresh tokens) | https://developers.google.com/identity/protocols/oauth2 | Google | 2026-12-09 |
| <a id="s150"></a>S150 | Google Cloud Help: When is OAuth app verification needed | https://support.google.com/cloud/answer/9110914 | Google | 2026-12-09 |
| <a id="s151"></a>S151 | Google Cloud Help: Security assessment | https://support.google.com/cloud/answer/13463817 | Google | 2026-12-09 |
| <a id="s152"></a>S152 | Gmail Help: Sending limits | https://support.google.com/mail/answer/22839 | Google | 2026-12-09 |
| <a id="s153"></a>S153 | Gmail sending limits in Google Workspace (redirect target of support.google.com/a/answer/166852) | https://knowledge.workspace.google.com/admin/gmail/gmail-sending-limits-in-google-workspace | Google | 2026-12-09 |
| <a id="s154"></a>S154 | Google Sign-In for iOS: Authenticate with a backend server | https://developers.google.com/identity/sign-in/ios/backend-auth | Google | 2026-12-09 |

## 99.8 Standards and tools

| ID | Title | URL | Publisher | Checked |
|---|---|---|---|---|
| <a id="s155"></a>S155 | OWASP MASVS (Mobile Application Security Verification Standard) | https://mas.owasp.org/MASVS/ | OWASP | 2026-12-09 |
| <a id="s156"></a>S156 | OWASP HTML5 Security Cheat Sheet (web storage) | https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html | OWASP | 2026-12-09 |
| <a id="s157"></a>S157 | Announcing TypeScript 7.0 | https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ | Microsoft | 2026-12-09 |
| <a id="s158"></a>S158 | React Compiler v1.0 | https://react.dev/blog/2025/10/07/react-compiler-1 | React team (Meta) | 2026-12-09 |
| <a id="s159"></a>S159 | Biome v2 | https://biomejs.dev/blog/biome-v2/ | Biome | 2026-12-09 |
| <a id="s160"></a>S160 | What's different in pnpm 12 | https://pnpm.io/blog/whats-different-in-pnpm-12 | pnpm | 2026-12-09 |
| <a id="s161"></a>S161 | Turborepo: Framework guides | https://turborepo.dev/docs/guides/frameworks | Vercel (Turborepo) | 2026-12-09 |
| <a id="s162"></a>S162 | Uniwind documentation | https://docs.uniwind.dev/ | Uniwind | 2026-12-09 |
| <a id="s163"></a>S163 | NativeWind installation (v4) | https://www.nativewind.dev/docs/getting-started/installation | NativeWind | 2026-12-09 |
| <a id="s164"></a>S164 | React Native Testing Library: Quick start | https://oss.callstack.com/react-native-testing-library/docs/start/quick-start | Callstack | 2026-12-09 |
| <a id="s165"></a>S165 | Maestro: Installing Maestro | https://docs.maestro.dev/getting-started/installing-maestro | Maestro (mobile.dev) | 2026-12-09 |

## 99.9 Notes on individual sources

- **S7 vs S6.** The iOS 27 SDK requirement "Starting April 2027" appears on S7 and S8 but not yet on S6, so the exact day is **unconfirmed**.
- **S51 vs S80.** Apple says only one distribution certificate of each type is allowed per team; Expo says an account can hold up to three. The two pages disagree, and we follow Apple's page for planning.
- **S52 and S53** are technotes. Apple's help pages give no exact validity period for certificates or App Store provisioning profiles; the technotes say "typically" one year. Expo (S80) says profiles expire after 12 months.
- **S122 and S123.** The titles are our short descriptions of the two Play Console Help pages that state review and publishing times.
- **S153** is a Google-owned page that `support.google.com/a/answer/166852` now redirects to.
- **S139.** R2 Standard storage costs $0.0185 per GB-month for subscriptions started on or after 1 Jan 2027. Subscriptions started earlier keep $0.015 until 15 Mar 2027.
