# Apple policy, App Store requirements and HIG: research for the iOS (React Native/Expo) marketplace app

- **Date checked:** 2026-12-09, for every claim unless a section says otherwise.
- **Scope:** These are official sources only: developer.apple.com (App Review Guidelines, Apple Developer News, Upcoming Requirements, App Store Connect Help, HIG, documentation), support.google.com/play.google.com, developer.android.com, and docs.expo.dev.
- **Conventions:**
  - Quotes are verbatim from the official page as fetched on 2026-12-09.
  - **as of 2026-12-09** marks facts that change often.
  - **unconfirmed** means no official source confirmed the point.
  - **(inference)** marks our own reading, not Apple's or Google's wording.

---

## Implications for this app (summary)

| # | Area | What the sources say | Status for us | Action |
|---|---|---|---|---|
| 1 | **Sign in with Apple** (Guideline 4.8) | If Google Sign-In sets up or authenticates the primary account, the app must also offer an equivalent login service. That service must limit data to name and email, let the user keep their email private, and not collect interactions for advertising without consent. None of the exceptions fit us. | **MUST-DO.** Not in the web app today. | Add Sign in with Apple to the iOS app, and ideally to the web app too, since accounts are shared. Its button must be no smaller than the Google button (HIG). Verify identity tokens on the server. Revoke tokens on account deletion. |
| 2 | **User blocking** (Guideline 1.2) | UGC apps must have: (a) a filter for objectionable material, (b) reporting with timely responses, (c) "the ability to block abusive users from the service", and (d) published contact info. Apple's 16 Oct 2026 news post says apps must "let users block abusive accounts". | **MUST-DO.** The web app has reporting and admin bans but no user-to-user block. | Add a user-facing Block user action on profiles, chats and listings. Add a pre-post content filter. Add an in-app contact/support link. Set up a moderation SLA. |
| 3 | **In-app account deletion** (5.1.1(v)) | "If your app supports account creation, you must also offer account deletion within the app." | **MUST-DO** in the iOS UI (the web app already has it). | Put Delete account in Settings. It can deep-link to the web deletion page. If Sign in with Apple is added, call `/auth/revoke`. |
| 4 | **Privacy policy** (5.1.1(i)) | Required in App Store Connect metadata **and** inside the app. | MUST-DO | Add a Settings, then Privacy Policy link, and set the URL in App Store Connect. |
| 5 | **Photo access** (5.1.1(iii)) | "Where possible, use the out-of-process picker... rather than requesting full access to... Photos". | Design rule | Use the system photo picker (expo-image-picker) without full library permission. Write clear camera purpose strings. |
| 6 | **Prohibited listings** (1.4.3, 1.1.3) | Facilitating the sale of controlled substances or tobacco is not allowed. Content that "facilitate[s] the purchase of firearms or ammunition" is objectionable. | **Marketplace-specific risk** | Ban these categories in the ToS, block them with category and keyword filters, and moderate them. |
| 7 | **Payments** (3.1.3(e), 3.1.1) | Physical goods or services consumed outside the app must **not** use IAP. Digital unlocks **must** use IAP. | No IAP needed (no in-app payments). | If we later add paid "boost/featured listing" features, those are digital and need IAP (3.1.1). |
| 8 | **OTA updates** (2.5.2, 2.5.19, DPLA 3.3.1(B)) | Interpreted code is allowed only if it doesn't change the app's primary purpose. Hidden or dormant features are prohibited. | Allowed for JS/asset fixes. | Use EAS Update for fixes and small changes only. Ship new features through review. Never feature-flag unreviewed functionality. |
| 9 | **Minimum functionality / completeness** (4.2, 2.1) | The app must be "beyond a repackaged website". Login apps must give review a demo account and a live backend. | Risk if the app looks like a wrapper. | Build native UI (tabs, camera, push, share sheet, haptics). Provide a demo account with seeded listings and chats, plus review notes. |
| 10 | **Build toolchain** | Now: Xcode 26+ and the iOS 26 SDK (since 28 Apr 2026). **From April 2027: iOS 27 SDK (Xcode 27).** Current versions: Xcode 27.2, iOS 27.2.1 (as of 2026-12-09). | Plan | Build with Xcode 27.x on EAS. Expo SDK 58 needs Xcode 26.4+ and iOS 16.4+. |
| 11 | **iPhone Duo screenshots** | "Starting in April 2027, screenshots will be required for any app using the iOS 27.1 SDK or later." | New for 2027 | Design adaptive layouts (folding device, poses) and produce Duo screenshots. |
| 12 | **Age rating** | The new 4+/9+/13+/16+/18+ system is in place. The social-media question has been mandatory since Sep 2026. New Shared Location and Dating descriptors must be answered **by 12 Jan 2027**. | Must answer at submission. | Answer UGC = Yes and Messaging and Chat = Yes. Social Media is a judgement call; see §3.6. Consider setting a higher rating to match the ToS minimum age. |
| 13 | **Privacy manifest / SDKs** | Required-reason APIs and listed SDKs (GoogleSignIn, AppAuth, GTMAppAuth, GTMSessionFetcher, hermes, etc.) need manifests, and signatures where they are binary dependencies. | Build hygiene | Keep Expo packages current. Declare reasons in `ios.privacyManifests`. Watch for Apple's post-upload email. |
| 14 | **App Privacy label** | Declare all collected data, including data collected by third-party SDKs. In-app messages count as "Emails or Text Messages". Uploaded photos must be declared. | Must fill in App Store Connect | Declare: Name, Email, User ID, Photos, Emails or Text Messages, Other User Content, plus crash/analytics if used. Tracking = No. |
| 15 | **ATT** | ATT is needed only to track or to access the IDFA. | Not needed (no ads, no tracking). | Set `NSPrivacyTracking=false`, add no ad/attribution SDKs, and show no ATT prompt. |
| 16 | **EU DSA trader status** | Must be declared. Traders' address, phone and email are published on the EU product page. Apps without a status were removed in the EU from 17 Feb 2025. | Must declare | Decide trader or non-trader (a legal call). If trader, use business contact details, not personal ones. |
| 17 | **Accounts** | Apple: 99 USD/yr. Organizations need a D-U-N-S Number (up to 5 business days from D&B, then up to 2 business days to reach Apple). Google: US$25 one-time. New **personal** Play accounts need a closed test with **12 testers for 14 days**. | Lead time | Enroll early. If we enroll as an organization, start D-U-N-S now. |
| 18 | **Universal Links** | Need the Associated Domains capability, which is **ADP/ADEP only (not free accounts)**, and an AASA file served over HTTPS with no redirects at `/.well-known/apple-app-site-association`. | Needs a paid account | Host the AASA file on the web domain and add `applinks:` to `ios.associatedDomains`. |
| 19 | **HIG / Liquid Glass** | Liquid Glass belongs only to the navigation/controls layer, never the content layer. Tab bars float, can minimize on scroll, and can have a search tab. Default hit target 44×44 pt (minimum 28×28). Dynamic Type, Dark Mode and Increase Contrast should be supported. | Design input | Use the system tab bar (expo-router NativeTabs, SDK 58), native headers and native sheets. Use semantic colors and SF Symbols. Provide a layered icon (Icon Composer). |

---

## 1. App Store Review Guidelines

**Current version:** the page header shows **"Last Updated: October 16, 2026"**. The matching news post is "Updated App Review Guidelines are now available" (16 Oct 2026). **as of 2026-12-09**
- https://developer.apple.com/app-store/review/guidelines/ (checked 2026-12-09)
- https://developer.apple.com/news/?id=92th7e5i (checked 2026-12-09)

### 1a. 4.8 Login Services: Sign in with Apple, or an equivalent

**What the guideline says:**

> "Apps that use a third-party or social login service (such as Facebook Login, Google Sign-In, Log in with X, Sign In with LinkedIn, Login with Amazon, or WeChat Login) to set up or authenticate the user's primary account with the app must also offer as an equivalent option another login service with the following features:
> - the login service limits data collection to the user's name and email address;
> - the login service allows users to keep their email address private as part of setting up their account; and
> - the login service does not collect interactions with your app for advertising purposes without consent."

**Exceptions.** Another login service is not required if any of these apply:
- (1) The app "exclusively uses your company's own account setup and sign-in systems".
- (2) It is an alternative app marketplace, or an app distributed from one, that uses a marketplace-specific login.
- (3) It is an education, enterprise or business app that requires an existing education or enterprise account.
- (4) It uses a government or industry-backed citizen ID or electronic ID.
- (5) It is "a client for a specific third-party service" where users sign in to that service directly to access their content.

**What it means for this app:**
- **Requirement.** Google Sign-In sets up and authenticates the primary account, and none of the exceptions apply. Exception (1) fails because we also offer Google.
- **Action.**
  - Add **Sign in with Apple**. Apple's guideline doesn't name it, but it is the practical service that meets all three criteria (inference). Google Sign-In fails criterion 2 because it can't hide the email.
  - Alternatively, drop Google sign-in on iOS. That is not recommended, because web and iOS share accounts.
  - The backend must accept Apple identities, link them to existing email accounts, and handle private-relay emails. See §8.

### 1b. 1.2 User-Generated Content: required safety features

**What the guideline says:**

> "Apps that enable users to create, generate, upload, share, or otherwise contribute content present particular challenges, including intellectual property infringement, nonconsensual intimate imagery, and anonymous bullying. This includes social media, user-generated content platforms, and AI content creation apps. To prevent abuse, such apps must include:
> - A method for filtering objectionable material from being posted to the app
> - A mechanism to report offensive content and timely responses to concerns
> - The ability to block abusive users from the service
> - Published contact information so users can easily reach you"

Further text in 1.2:
- "It is your responsibility to remove content that violates this guideline, your terms of service, or your community standards. Developers who fail to implement appropriate safeguards or fail to remediate identified violations after notice may be considered in violation of the Developer Code of Conduct."
- Apps used primarily for "random or anonymous chat... do not belong on the App Store".

Related news:
- Apple's 16 Oct 2026 news post restates the rule: "Apps that host user-generated content are required to filter objectionable material, give users a way to report offensive content, and **let users block abusive accounts**."
- Guideline 4.7.1 uses the same wording ("the ability to block abusive users").
- On 6 Feb 2026, Apple clarified that random or anonymous chat apps fall under 1.2.

**What it means for this app** (listings with photos plus 1:1 chat are UGC):

| 1.2 requirement | Web app today | iOS action |
|---|---|---|
| Filter objectionable material **before it is posted** | Admin moderation after the fact (assumed) | **Add** automated pre-publish checks: a text profanity/keyword filter on titles, descriptions and chat messages; image moderation on listing photos; a prohibited-category blocklist. (The method is our choice.) |
| Report content, with timely responses | Report listing and report user exist | Keep both. Add **report message/chat**. Define an internal SLA and admin queue. Apple doesn't define "timely" (**unconfirmed** numeric target). |
| **Block abusive users** | **Missing** (admin ban only) | **MUST add a user-to-user Block.** A blocked user can't message you, and their listings and chats are hidden from you. Manage blocks in Settings > Blocked users. An admin ban alone probably does not satisfy "let users block abusive accounts" (inference from Apple's wording). |
| Published contact information | ? | Add in-app Contact/Support (email or form). Include a support URL in App Store metadata. |

**Risk:** if violations are not remediated after notice, Apple may treat it as a Developer Code of Conduct violation and remove the app.

Sources:
- https://developer.apple.com/app-store/review/guidelines/#user-generated-content (checked 2026-12-09)
- https://developer.apple.com/news/?id=vvzx6cul (checked 2026-12-09)
- https://developer.apple.com/news/?id=d75yllv4 (checked 2026-12-09)

### 1c. 5.1.1(v) account deletion, 5.1.1 data collection and consent, 5.1.2 data use

**5.1.1(v), what it says:**
> "If your app doesn't include significant account-based features, let people use it without a login. If your app supports account creation, you must also offer account deletion within the app. Apps may not require users to enter personal information to function, except when directly relevant to the core functionality of the app or required by law."

The same paragraph also covers social-network credentials (revocation, no off-device storage of tokens).

**Apple's support page, "Offering account deletion in your app":**
- "Make the account deletion option easy to find in your app. Typically, it's included in the app's account settings."
- "Offer to delete the entire account record, along with associated personal data... only offering to temporarily deactivate or disable an account is insufficient."
- "If people need to visit a website to finish deleting their account, include a link directly to the page on your website where they can complete the process."
- Apps not in highly regulated industries "should not require people to make a phone call, send an email, use a chat support flow".
- Manual deletion that takes time is acceptable: "Inform the person how long it will take to delete the account and provide a confirmation when the deletion is complete."
- "Apps that support Sign in with Apple should use the Sign in with Apple REST API to revoke user tokens."

**5.1.1, other items:**
- **(i) Privacy policy.** A link is required "in the App Store Connect metadata field and within the app in an easily accessible manner". The policy must cover what data is collected and how, all uses, third-party sharing, and retention/deletion and how to revoke consent.
- **(ii) Permission.** Get consent for data collection. Provide an easy way to withdraw consent. Write clear purpose strings.
- **(iii) Data minimization.** "Where possible, use the out-of-process picker or a share sheet rather than requesting full access to protected resources like Photos or Contacts."
- **(iv) Access.** "Where possible, provide alternative solutions for users who don't grant consent", for example letting users enter an address manually if they decline location access.
- **(x)** Basic contact info may be requested if optional and features are not conditional on it.

**5.1.2, what it says:**
- **(i)**
  - You may not use, transmit or share personal data without permission.
  - You must "clearly disclose where personal data will be shared with third parties, including with third-party AI, and obtain explicit permission before doing so".
  - Tracking requires ATT.
  - "Your app may not require users to enable system functionalities (such as push notifications, location services, tracking) in order to access functionality".
- **(ii)** No repurposing data without consent.
- **(iii)** No covert profiling.

**What it means for this app:**
- In-app **Delete account** goes in Settings > Account. It may open the existing web deletion page **directly**, deep-linked rather than the homepage.
  - Show a confirmation and the expected completion time.
  - Delete listings, chats, favorites and the profile, subject to legal retention. Document retention in the privacy policy.
  - If Sign in with Apple is added, revoke the Apple tokens server-side during deletion.
- Add a privacy policy link in the app (Settings and the sign-up screen) and in App Store Connect.
- Photos: use the system picker for the library. Request camera permission only when the user taps "Take photo". Offer the library as an alternative if the camera is declined.
- Location (if listings have a location): allow manual city entry instead of requiring location permission.
- Push notifications for chat must be optional. The app must work without them.
- If chat or listing text is sent to a third-party AI (e.g. for moderation), disclose it and get explicit permission (5.1.2(i), added 13 Nov 2025).

Sources:
- https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage (checked 2026-12-09)
- https://developer.apple.com/support/offering-account-deletion-in-your-app/ (checked 2026-12-09)
- https://developer.apple.com/news/?id=ey6d8onl (checked 2026-12-09)

### 1d. 3.1.x: physical goods sold between users, and IAP

**What the guidelines say:**
- **3.1.3(e) Goods and Services Outside of the App:** "If your app enables people to purchase physical goods or services that will be consumed outside of the app, you must use purchase methods other than in-app purchase to collect those payments, such as Apple Pay or traditional credit card entry."
- **3.1.3(d) Person-to-Person Services** covers real-time services between two individuals. Payment methods other than IAP are allowed.
- **3.1.3(f)** is about free companion apps for paid web tools (VoIP, cloud storage, email, web hosting). **Not applicable.**
- **3.1.5** is about **cryptocurrencies**. **Not applicable.**
- **3.1.1:** "If you want to unlock features or functionality within your app... you must use in-app purchase."

**What it means for this app:**
- **No IAP is needed.** Buyers and sellers pay each other offline for physical goods, so 3.1.3(e) points away from IAP. The app itself charges nothing.
- No 3.1 rule specific to marketplaces or classifieds was found (searched 3.1, 3.2.1, 3.2.2).
- **Marketplace-specific rules come from Safety (section 1)**, not Business:
  - **1.4.3:** "Facilitating the sale of controlled substances (except for licensed pharmacies and licensed or otherwise legal cannabis dispensaries), or tobacco is not allowed." Tobacco and vape products are also covered by the encouragement clause.
  - **1.1.3:** content that "facilitate[s] the purchase of firearms or ammunition" is objectionable.
  - **5.2.1:** counterfeit or infringing listings are an IP risk.
  - **Action:** add a prohibited-items policy and enforce it with filters and reports.
- **Future risk:** paid digital features such as "bump/feature my listing" or premium seller accounts would be digital functionality. Under 3.1.1 they would need IAP.

Sources:
- https://developer.apple.com/app-store/review/guidelines/#goods-and-services-outside-of-the-app (checked 2026-12-09)
- https://developer.apple.com/app-store/review/guidelines/#physical-harm (checked 2026-12-09)

### 1e. Downloading and executing code: 2.5.2, DPLA 3.3.1(B), and OTA JS updates (EAS Update)

**What the sources say:**
- **2.5.2:** apps may not "download, install, or execute code which introduces or changes features or functionality of the app, including other apps."
- **2.5.19** (new, 16 Oct 2026): "Don't include any hidden, dormant, or undocumented features in your app; your app's functionality should be clear to end users and App Review." Apple's news post calls this a clarification of its prohibition on "bait-and-switch" apps that change after approval.
- **2.3.1(a):** "All new features, functionality, and product changes must be described with specificity in the Notes for Review".
- **Apple Developer Program License Agreement §3.3.1(B) Executable Code** (current text): "an Application may not download or install executable code. Interpreted code may be downloaded to an Application but only so long as such code: (a) does not change the primary purpose of the Application by providing features or functionality that are inconsistent with the intended and advertised purpose of the Application (b) does not bypass signing, sandbox, or other security features of the OS; and (c) for Applications distributed on the App Store, does not create a store or storefront for other Applications."
  - The current text does not mention WebKit or JavaScriptCore.
  - The DPLA was last revised 13 Oct 2026. The listed changes don't touch 3.3.1(B).
- **Expo docs (EAS Update intro):**
  - Updates cover "non-native pieces (such as JS, styling, and images)".
  - Not suitable for OTA: "Change to native code or native dependencies", "Change to app permissions", "Update the Expo SDK version".
  - Runtime versions ensure updates only reach builds with compatible native code.
  - "you need to follow the rules of the platforms and app stores you are building for."

**What it means for this app:**
- OTA JS updates are allowed for bug fixes, copy and UI tweaks, and small improvements within the reviewed purpose.
- **Don't** ship new features via OTA that App Review never saw, and **don't** hide features behind remote flags at review time. Since 2.5.19, this risks removal of the app and termination of the developer account.
- Policy for the team:
  - Material features go through a store build with Review Notes.
  - OTA is for fixes only.
  - Pin `runtimeVersion` to the native fingerprint.

Sources:
- https://developer.apple.com/app-store/review/guidelines/#software-requirements (checked 2026-12-09)
- https://developer.apple.com/support/terms/apple-developer-program-license-agreement/ (§3.3.1(B), checked 2026-12-09)
- https://developer.apple.com/news/?id=17mwd36z (checked 2026-12-09)
- https://developer.apple.com/news/?id=vvzx6cul (checked 2026-12-09)
- https://docs.expo.dev/eas-update/introduction/ (checked 2026-12-09)

### 1f. 4.2 Minimum Functionality and 2.1 App Completeness (demo account)

**4.2, what it says:**
- "Your app should include features, content, and UI that elevate it beyond a repackaged website. If your app is not particularly useful, unique, or 'app-like,' it doesn't belong on the App Store."
- 4.2.2: apps "shouldn't primarily be marketing materials, advertisements, web clippings, content aggregators, or a collection of links."

**2.1(a), what it says:**
- "...include demo account info (and turn on your back-end service!) if your app includes a login. If you are unable to provide a demo account due to legal or security obligations, you may include a built-in demo mode in lieu of a demo account with prior approval by Apple."
- Apple "will reject incomplete app bundles and binaries that crash or exhibit obvious technical problems."
- "Before You Submit" adds: "provide either an active demo account or fully-featured demo mode"; "Enable backend services so that they're live and accessible during review"; "Include detailed explanations of non-obvious features".

**What it means for this app:**
- **Risk** of a "repackaged website" rejection if the app is a WebView or looks like the website.
- **Mitigation:** fully native React Native UI, plus device capabilities:
  - camera capture for listings
  - push notifications for chat
  - share sheet and Universal Links
  - haptics
  - offline/optimistic chat states
  - native tabs, sheets and context menus
- **Review prep:**
  - A demo account (email and password, not Google) with seeded listings, favorites and an active chat thread.
  - A second account the reviewer can chat with.
  - Admin moderation explained in the notes, including how to report and block.
  - Backend live.
  - App Review notes describing all features.

Sources:
- https://developer.apple.com/app-store/review/guidelines/#minimum-functionality (checked 2026-12-09)
- https://developer.apple.com/app-store/review/guidelines/#app-completeness (checked 2026-12-09)

### 1g. Changes in the 2025–2026 revisions relevant to this app

| Date | Change (Apple's wording, summarised) | Relevance |
|---|---|---|
| 1 May 2025 | 3.1.1/3.1.3 updated for a US court decision (US storefront links and buttons) | Low (no payments) |
| 9 Jun 2025 | 3.1.2(a) shared-subscription text removed; new 3.2.2(x) on incentivizing user actions | Low |
| 13 Nov 2025 | New 1.2.1(a) (creator apps: age restriction). New 4.1(c) (no other developer's icon, brand or name). 4.7 covers HTML5/JS mini apps. **5.1.2(i): disclose and get explicit permission before sharing personal data with third parties "including with third-party AI"**. 5.1.1(ix) adds crypto exchanges. | 5.1.2(i) matters if we use AI moderation or translation |
| 6 Feb 2026 | "apps with random or anonymous chat are subject to the 1.2 User-Generated Content guideline" | Confirms chat is in 1.2 scope |
| 8 Jun 2026 | Introduction revises kid and teen safety guidance ("Make sure kids are getting age-appropriate experiences inside your app"). **1.2 new paragraph on developer responsibility for violating content.** 4.3(a)/(b) clarified. 4.5.3: Live Activities may not be used to spam. | 1.2 enforcement |
| 16 Oct 2026 (current) | **1.2 clarified** (scope, nonconsensual intimate imagery including AI-generated, possible Developer Code of Conduct violation). **New 2.3.14** (creative assets). **New 2.5.19** (no hidden, dormant or undocumented features). 3.1.1(a) external-link entitlements consolidated. Section 5: trafficking and child exploitation. | 1.2 and 2.5.19 (OTA discipline) |

Sources (all checked 2026-12-09):
- https://developer.apple.com/news/?id=ey6d8onl (13 Nov 2025)
- https://developer.apple.com/news/?id=d75yllv4 (6 Feb 2026)
- https://developer.apple.com/news/?id=a233fmpw (8 Jun 2026)
- https://developer.apple.com/news/?id=92th7e5i (16 Oct 2026)
- https://developer.apple.com/news/?id=vvzx6cul (16 Oct 2026)
- The May 2025 and June 2025 entries come from Apple Developer News search results. Their individual posts were not opened; treat their details as **unconfirmed**.

---

## 2. Build requirements (Xcode / SDK): as of 2026-12-09

| Item | Finding | Source |
|---|---|---|
| **Current minimum for App Store Connect uploads** | "Since April 28, 2026": "Apps uploaded to App Store Connect must be built with Xcode 26 or later using an SDK for iOS 26, iPadOS 26, tvOS 26, visionOS 26, or watchOS 26." | https://developer.apple.com/news/upcoming-requirements/ |
| **Minimum deployment target** | "Since September 9, 2026": "iOS and iPadOS apps uploaded to App Store Connect must target iOS 13 or later." | same |
| **Announced next deadline** | "**Starting April 2027**, apps and games uploaded to App Store Connect need to meet the following minimum requirements: iOS and iPadOS apps must be built with the iOS 27 & iPadOS 27 SDK or later". The exact day is **unconfirmed**. | https://developer.apple.com/news/?id=k1mtkt1k (9 Sep 2026) |
| Deployment-target discrepancy | The "Submit your iOS apps" page says from April 2027 apps must be "built with the iOS & iPadOS 27 SDK or later, and **target iOS 15 or later**". The Upcoming Requirements page says iOS 13+. Treat iOS 15+ as the April 2027 floor (**unconfirmed** reconciliation). This is irrelevant for us: Expo SDK 58 targets iOS 16.4+. | https://developer.apple.com/ios/submit/ |
| **iPhone Duo screenshots** | "Starting in April 2027, screenshots will be required for any app using the iOS 27.1 SDK or later." The news post says: "Starting April 2027, any apps or games submitted will need to include screenshots for iPhone Duo." iPhone Duo has been available since 23 Oct 2026. Apple's tech talk describes it as "the first folding iPhone". | https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/, https://developer.apple.com/news/?id=kkphp5qo, https://developer.apple.com/design/whats-new/ |
| **Current iOS** | iOS **27.2.1** (9 Nov 2026). iOS 27.3 RC released 7 Dec 2026. | https://developer.apple.com/news/releases/ |
| **Current Xcode** | Xcode **27.2** (27B52, 29 Oct 2026). Xcode 27.3 RC released 7 Dec 2026. Xcode 27.x requires macOS Tahoe 26.6+, includes the iOS 27.x SDK, and deploys to iOS 15–27. | https://developer.apple.com/news/releases/, https://developer.apple.com/support/xcode/ |
| Expo | Expo SDK **58** (React Native 0.88): minimum iOS 16.4+, minimum Xcode 26.4+. | https://docs.expo.dev/versions/latest/ |

**Action:**
- Build on EAS with an Xcode 27.x image now (this satisfies both today's rule and April 2027).
- Recompile with Xcode 27.1+ for iPhone Duo support.
- Budget design and QA time for iPhone Duo poses and orientations, and for Duo screenshots before April 2027.

All rows checked 2026-12-09.

---

## 3. Privacy

### 3.1 Privacy manifest (`PrivacyInfo.xcprivacy`) and required-reason APIs

**What Apple says:**
- A privacy manifest records "The types of data collected by your app or third-party SDK" and "The required reasons APIs your app or third-party SDK uses".
- Top-level keys:
  - `NSPrivacyTracking`
  - `NSPrivacyTrackingDomains`: "If the user has not granted tracking permission... network requests to these domains fail"
  - `NSPrivacyCollectedDataTypes`
  - `NSPrivacyAccessedAPITypes`
- Upcoming Requirements, "Approved reasons for APIs" (since 1 May 2024): "You'll need to include approved reasons for the listed APIs used by your app's code (including from third-party SDKs) to upload a new or updated app to App Store Connect."

**What Expo says:**
- Configure via `expo.ios.privacyManifests` in app config.
- "All Expo SDK packages that use 'required reason' APIs file have a PrivacyInfo file included."
- However, Apple does not reliably read manifests from static CocoaPods dependencies, so you "may need to include the required reasons for the APIs used by those dependencies" in the app config.
- Apple emails missing reasons after upload.

**Action:**
- Add `ios.privacyManifests` with the needed `NSPrivacyAccessedAPITypes` (e.g. UserDefaults `CA92.1`, file timestamp, system boot time, disk space as Apple's email reports).
- Set `NSPrivacyTracking: false`.
- Do a TestFlight upload early to surface missing reasons.

### 3.2 Third-party SDK manifests and signatures

**What Apple says:**
- "You must include the privacy manifest for any SDK listed below when you submit new apps... that include those SDKs... Signatures are also required in these cases where the listed SDKs are used as binary dependencies."
- "When you adopt a new version of a third-party SDK in your app, Xcode will validate that it was signed by the same developer".
- Listed SDKs relevant to us:
  - **GoogleSignIn, AppAuth, GTMAppAuth, GTMSessionFetcher, GoogleUtilities** (Google Sign-In)
  - **hermes** (React Native)
  - **SDWebImage** (used by expo-image)
  - **Firebase\*** (if used)
  - **OneSignal** (if used)

**Action:** use current versions of these SDKs, which ship manifests. Avoid stale forks.

### 3.3 App Privacy details ("nutrition label")

**What Apple says:**
- "You need to identify all of the data you or your third-party partners collect, unless the data meets all of the criteria for optional disclosure".
- Data from third-party SDKs must be included.
- For each data type, declare whether it is linked to the user and whether it is used for tracking.
- "in-app private messaging between users that are not SMS text messages" are declared as "emails or text messages".
- Declare uploads "if you have a feature that enables users to upload a particular media type, such as photos".
- "Mark 'Other User Content'" for free-form text fields.
- Privacy Policy URL: **Required**.
- "You may update your answers at any time, and you do not need to submit an app update".

**Likely declarations for us** (all linked to the user, none used for tracking):

| Data type | Notes |
|---|---|
| Contact Info: Name, Email Address | |
| Identifiers: User ID | |
| User Content: Photos or Videos | listing photos |
| User Content: Emails or Text Messages | chat |
| User Content: Other User Content | listing text, reports |
| Location: Coarse Location | only if listings store a location |
| Diagnostics: Crash Data / Performance Data | only if Sentry, Crashlytics or similar is used |
| Usage Data | only if analytics is used |

Purposes: App Functionality, plus Analytics if applicable.

### 3.4 App Tracking Transparency

**What Apple says:**
- Tracking is "linking user or device data collected from your app with user or device data collected from other companies' apps, websites, or offline properties for targeted advertising or advertising measurement purposes... [or] sharing user or device data with data brokers."
- ATT permission is needed "in order to track them or access their device's advertising identifier."
- Fingerprinting is prohibited.

**What it means for this app:** no ads and no tracking, so **no ATT prompt is needed**. Don't include ad or attribution SDKs. If a future analytics SDK repurposes data for advertising, "Placing a third-party SDK in your app that combines user data... even if you don't use the SDK for these purposes" counts as tracking.

### 3.5 EU Digital Services Act trader status

**What Apple says:**
- "Even if you don't distribute apps in the EU, you'll still need to declare a trader status."
- Apple can't decide trader status for you. The factors are revenue (IAP, paid, ads), commercial practices, VAT registration, and whether the app relates to your trade or business.
- If you are a trader, once verified "Apple will publish this information on your App Store product page" in the EU:
  - individuals: address or P.O. Box, phone and email
  - organizations: the D-U-N-S address, phone and email
  - Verification uses 2FA on email and phone plus a document upload.
- Non-traders: "consumers in the EU will be informed that consumer rights... won't apply".
- Upcoming Requirements, since 17 Feb 2025: "Apps without trader status will be removed from the App Store in the European Union (EU) until trader status is provided and verified".

**Action:** decide trader status with the product owner or legal before the first submission. If we enroll as an individual and declare trader, **personal contact details become public in the EU**. Consider an organization account or a business address and phone.

### 3.6 Age rating questionnaire changes (2025–2026)

**What Apple has announced:**
- **24 Jul 2025:**
  - "The updated age rating system adds 13+, 16+, and 18+ to the existing 4+ and 9+ ratings."
  - New required questions: in-app controls, capabilities, medical or wellness topics, violent themes.
  - Deadline: answers due 31 Jan 2026 (passed).
  - "you can set a higher age rating after you respond".
- **Capabilities definitions** (App Store Connect Help):
  - **User-Generated Content**: "broad distribution of content created by users"
  - **Messaging and Chat**: "Users can directly communicate with one another"
  - **Social Media**: "Redistribution, amplification, or interaction with user-generated content through a social feed or similar discovery method that visibly spreads content to many users... features such as views, likes, comments, and shares"
- **Effect on rating** (per the global tables):
  - UGC and Messaging and Chat sit in the 4+ table and don't raise the rating by themselves.
  - Social Media gives 13+.
  - Unrestricted Web Access gives 16+.
  - Dating and Relationships gives 18+.
- **Social media question:**
  - Available from 9 Jul 2026, **mandatory for submissions since September 2026**.
  - If Yes, the app is placed in the Social Media Time Allowance category with a minimum rating of 13+ (WWDC26 guide).
  - Exception: if social features are disabled for under-13s, the app is excluded for those users. That requires at least the Declared Age Range API.
- **2 Nov 2026 post:**
  - New descriptors **Shared Location** and **Dating and Relationships** appear from 16 Nov 2026.
  - "All apps must have these declarations completed by **January 12, 2027**."

**What it means for this app:**
- Answer **UGC = Yes** and **Messaging and Chat = Yes**.
- **Shared Location = No**, unless chat lets users share live or current location.
- **Dating = No.**
- **Social Media:** our browse/search/favorites has no public likes, comments or shares, so it is arguably **not** a "social feed". This is a judgement call (inference), so record the reasoning. Answering Yes means 13+ minimum and the Social Media Time Allowance category.
- Because the app connects strangers who meet to trade, consider deliberately setting a higher age rating that matches the ToS minimum age (e.g. 16+ or 18+). Apple allows a higher rating.

Sources (all checked 2026-12-09):
- https://developer.apple.com/tutorials/data/documentation/bundleresources/privacy-manifest-files.json (JSON of the Privacy manifest files doc)
- https://developer.apple.com/support/third-party-SDK-requirements/
- https://docs.expo.dev/guides/apple-privacy/
- https://developer.apple.com/app-store/app-privacy-details/
- https://developer.apple.com/app-store/user-privacy-and-data-use/
- https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/
- https://developer.apple.com/news/upcoming-requirements/
- https://developer.apple.com/news/?id=ks775ehf
- https://developer.apple.com/news/?id=tlur8uvi
- https://developer.apple.com/wwdc26/guides/app-store/
- https://developer.apple.com/news/?id=yxkh08us
- https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/

**Also noted:**
- **Accessibility Nutrition Labels** in App Store Connect: "providing these labels will be voluntary to start... over time, you'll be required to share accessibility support details to submit new apps and app updates". No mandatory date was found (**unconfirmed**). https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels/ (checked 2026-12-09)

---

## 4. Developer accounts

### 4.1 Apple Developer Program: as of 2026-12-09

- **Fee:** "The Apple Developer Program is 99 USD per membership year. Prices may vary by region".
- **Individual enrollment:**
  - Requires an Apple Account with 2FA, legal age, and legal name.
  - "Your name will be displayed as the seller name of your apps on the App Store."
  - P.O. boxes are not accepted.
- **Organization enrollment:**
  - Legal binding authority required.
  - The organization must be a legal entity ("We do not accept DBAs, fictitious business names, trade names, or branches").
  - A **D-U-N-S Number** is required ("excluding government entities").
  - A work email on the organization's domain.
  - A public, functional website.
- **D-U-N-S:**
  - Free from D&B.
  - "allow up to 5 business days to receive your number from D&B. Expediting... will not shorten this waiting period." Then "allow up to 2 business days for Apple to receive your information from D&B."
  - Individuals don't need one.
  - Apple's own enrollment review time is not stated (**unconfirmed**).
- **Fee waivers:**
  - Only for nonprofits, accredited educational institutions and government entities.
  - Applicants must "Not be an individual, sole proprietor, or single-person business" and must not sell paid apps, IAP or digital goods.
  - **Probably not applicable** (inference), unless the project is published by an accredited school.

Sources (all checked 2026-12-09):
- https://developer.apple.com/programs/enroll/
- https://developer.apple.com/help/account/membership/D-U-N-S/
- https://developer.apple.com/help/account/membership/fee-waivers/

### 4.2 Google Play Console: as of 2026-12-09

- **Fee:** "There is a US$25 one-time registration fee."
- **Account types:** personal or organization. Personal accounts must also complete app testing and verify access to an Android device via the Play Console mobile app.
- **Identity:**
  - "Google may require a valid government ID and a credit card, both issued under your legal name."
  - Organization accounts "must provide a D-U-N-S number."
- **Testing requirement for new personal accounts:**
  - Applies to "personal developer accounts created after November 13, 2023".
  - A closed test with "a minimum of 12 testers who have been opted in continuously for at least 14 days".
  - Then use **Apply for production** in the Dashboard.
- **Android developer verification (sideloading):**
  - "Effective September 30, 2026", protections apply to users installing from participating stores in **Brazil, Indonesia, Singapore and Thailand** on certified devices running Android 8+.
  - "Verification capability will be expanded globally for all apps on certified Android devices in 2027."
  - "Google Play automatically registers 99% of apps."
  - Limited-distribution accounts allow sharing with up to 50 devices without a government ID.
- **What it means for this app:**
  - If the Android version ships via Play, registration is mostly automatic.
  - Plan around **14+ days** for the closed test if the Play account is a new personal account.

Sources (all checked 2026-12-09):
- https://support.google.com/googleplay/android-developer/answer/6112435
- https://support.google.com/googleplay/android-developer/answer/14151465
- https://support.google.com/googleplay/android-developer/answer/13634885
- https://developer.android.com/developer-verification

---

## 5. App Review process: as of 2026-12-09

- **Review times:** "App Review works around the clock, typically reviewing at least 50% of submissions in less than 24 hours and 90% in less than 48 hours."
- **Expedited review:** allowed for "extenuating circumstances, such as fixing a critical bug... or releasing your app to coincide with an event". For bug fixes, "include the steps to reproduce the bug".
- **Appeals (App Review Board):**
  - Use this if "we misunderstood your app's concept and functionality, or that you were treated unfairly".
  - Give specific reasons.
  - "Submit only one appeal per submission".
  - Answer any information requests first.
  - You can also correspond in App Store Connect's App Review section, or book a 30-minute "Meet with App Review" Webex appointment.
- **Phased release:**
  - Days 1–7: **1%, 2%, 5%, 10%, 20%, 50%, 100%** of users with automatic updates.
  - Pausing is possible for up to 30 days in total.
  - "apps and app updates in phased release can be manually downloaded from the App Store by anyone at any time".
- **TestFlight:**
  - Internal testers: "up to 100 App Store Connect users". The role must be Account Holder, Admin, App Manager, Developer or Marketing.
  - External testers: "up to 10,000", including through public links.
  - The first build added to an external group goes to Beta App Review. "A review is required only for the first build. Subsequent builds may not require a full review."
  - External testing requires a beta app description and beta review info.
  - Testers can use up to 30 devices.
  - "Your build becomes unavailable for testers after 90 days."

**Action:**
- Use internal TestFlight for the team.
- Run an external public-link beta as soon as Beta App Review passes. It is an early signal for 1.2 and 4.8 issues.
- Release v1.0 with phased release on.

Sources (all checked 2026-12-09):
- https://developer.apple.com/distribute/app-review/
- https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/
- https://developer.apple.com/testflight/
- https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/

---

## 6. Human Interface Guidelines: current design language (Liquid Glass): as of 2026-12-09

**Status:**
- **Liquid Glass** is still the current system design language:
  - guidance added 9 Jun 2025 with iOS 26
  - updated 9 Sep 2025 and 16 Dec 2025
  - refined for app icons and scroll edge effects at WWDC26 (8 Jun 2026)
- No new design language was announced for **iOS 27**. The iOS page says: "New platform design refinements improve consistency, readability, and accessibility, and introduce ways for apps to adapt across devices and screen sizes."
- Notable 2026 HIG updates:
  - Sheets button placement (24 Mar 2026)
  - Tab bars and Search fields terminology and "search as a tab" (8 Jun 2026)
  - new **Designing for iPhone Duo** page (9 Sep 2026: "device poses, dynamic layouts across dual displays, and toolbars and tab bars on the vertical axis")
  - Layout "updated to reflect current best practices" (9 Sep 2026)
  - App icon format options (28 Oct 2026)
- Tooling: Icon Composer 2 and SF Symbols 8 betas were announced 8 Jun 2026. The SF Symbols HIG page still documents **SF Symbols 7**. Whether SF Symbols 8 is final is **unconfirmed**.

Sources (checked 2026-12-09): https://developer.apple.com/design/whats-new/, https://developer.apple.com/ios/

### Guidance most relevant to us

**Materials / Liquid Glass**
- "Liquid Glass forms a distinct functional layer for controls and navigation elements — like tab bars and sidebars — that floats above the content layer".
- "**Don't use Liquid Glass in the content layer.**... Instead, use standard materials for elements in the content layer". Sliders and toggles are an exception while active.
- "Use Liquid Glass effects sparingly." Standard components adopt it automatically.
- Regular vs clear variants:
  - Clear is "Only... for components that appear over visually rich backgrounds".
  - Consider "a dark dimming layer of 35% opacity" over bright content.
- Appearance adapts to Reduce Transparency and Increase Contrast settings.
- **For us:** listing cards, photo grids and chat bubbles are content. **Don't glass them.** Only bars, floating buttons and controls get glass.

**Tab bars**
- "Use a tab bar to support navigation, not to provide actions."
- Avoid overflow (More) tabs.
- The tab bar "floats above content at the bottom of the screen" on Liquid Glass.
- It can **minimize on scroll** (`TabBarMinimizeBehavior`), and an accessory can move inline.
- "A tab bar can include a dedicated search tab at the trailing end."
- Badges are only for critical info.
- Keep the tab bar visible except under modals. Don't hide or disable tabs.
- Use labels plus SF Symbols, preferring filled symbols.
- **For us:**
  - Tabs: Home/Browse, Favorites, Sell (or put "Sell" as a toolbar action, since tabs are not actions), Messages (badge = unread), Profile, plus a Search tab with `role="search"`.
  - Expo Router **NativeTabs** (`expo-router/native-tabs`, SDK 58+) uses the system tab bar: "On iOS 26 and later, the system draws the tab bar with Liquid Glass". It supports `minimizeBehavior="onScrollDown"`, a search role, badges and `sf` icons.

**Search**
- Choose between a standard search tab (suggestions and discovery) and a button-appearance search tab (quick find).
- Place search at the bottom if there's room.
- Use placeholder text.
- Use a scope bar for clearly defined categories.

**Toolbars / navigation bars** (navigation bars are now folded into "Toolbars")
- Large titles: "Use a large title to help people stay oriented as they navigate and scroll". They collapse on scroll.
- Titles under 15 characters.
- At most about 3 groups of items.
- Prefer symbols over text.
- One `.prominent` primary action on the trailing side.
- Standard Back and Close buttons without text.
- "Reduce the use of toolbar backgrounds and tinted controls."

**Sheets**
- Detents: large, medium (about half), or custom. "Include a grabber in a resizable sheet".
- Keep sheet interactions brief.
- Cancel on the leading edge, Done on the trailing edge (updated Mar 2026).
- Support swipe-to-dismiss, and confirm via an action sheet if there are unsaved changes.
- **For us:** filters and sort as a medium-detent sheet, and the Report flow as a sheet. Create/edit listing should probably be a full-screen flow or multi-step sheet, since it is a complex flow.

**Context menus**
- Include relevant, frequent actions.
- "Always make context menu items available in the main interface, too."
- Destructive items go at the end, in red.
- About 3 groups maximum. Use system icons.
- "Hide unavailable menu items, don't dim them."
- **For us:** long-press on a listing card offers Favorite, Share, Report. Long-press on a chat offers Mute, Block, Report, Delete.

**SF Symbols**
- Nine weights matching SF text, in three scales.
- Rendering modes: monochrome, hierarchical, palette, multicolor.
- Animations should be used judiciously.
- Custom symbols need accessibility labels.
- Don't use symbols in app icons or logos.

**Typography**
- SF Pro is the iOS system font.
- Body is 17 pt by default; the minimum is 11 pt.
- Avoid Ultralight, Thin and Light weights.
- Use built-in text styles, and support Dynamic Type at all sizes, including accessibility sizes. Custom fonts must implement the same behaviors.

**Color**
- Use system and semantic colors (`systemBackground`, `label`, etc.). Don't hard-code system values.
- "Make sure all your app's colors work well in light, dark, and increased contrast contexts". Even single-appearance apps should "provide both light and dark colors to support Liquid Glass adaptivity".
- Apply color to glass sparingly.
- Don't rely on color alone.

**Layout**
- Respect safe areas, including the Dynamic Island.
- Extend full-screen backgrounds under bars, and use the scroll edge effect instead of solid bar backgrounds.
- Base layout on size classes, not device type. This matters for **iPhone Duo** poses.

**Motion**
- "Add motion purposefully". "Make motion optional".
- Reduce Motion (Accessibility page): reduce automatic and repetitive animations, and replace x/y/z transitions with fades.

**Haptics**
- Use system patterns (Notification, Impact, Selection) by their documented meaning.
- Use them consistently, not excessively, and complement other feedback.
- Let people turn haptics off.
- **For us:** a Selection haptic on favorite toggle, and a Notification haptic on publish success or failure.

**Hit targets and accessibility**
- iOS **default** control size is **44×44 pt**; the **minimum** is **28×28 pt**.
- Contrast should be 4.5:1 for text up to 17 pt, and 3:1 for 18 pt and above or bold.
- Text should be enlargeable to 200%.
- VoiceOver labels on all controls and listing images.

**Sign in with Apple button (HIG)**
- "Make a Sign in with Apple button no smaller than other sign-in buttons, and avoid making people scroll to see the button."
- Use system-provided buttons.
- "Delay sign-in as long as possible". Inference: allow browsing listings without an account, and require login for sell, chat and favorites.

**App icon**
- iOS icons are layered: a 1024×1024 px square that the system masks.
- Appearances: "Default, dark, clear light, clear dark, tinted light, tinted dark". "the system automatically generates variants you don't provide."
- Since Oct 2026, icons can be "nonlayered bitmap images (such as PNG) or layered Icon Composer files". With a bitmap, "the system attempts to segment your icon". "To control precisely which elements receive Liquid Glass properties, supply your icon as a layered Icon Composer file."
- **Expo:** "Providing an Icon Composer .icon directory via `ios.icon` is supported in SDK 54 and later". "Adding support for dark mode is handled in Icon Composer".
- **Action:** design the icon in Icon Composer (needs a Mac) and set `ios.icon: "./assets/app.icon"`.

Sources (HIG JSON endpoints of the pages at developer.apple.com/design/human-interface-guidelines/…, all checked 2026-12-09):
- materials
- tab-bars
- search-fields
- toolbars
- sheets
- context-menus
- sf-symbols
- typography
- color
- layout
- motion
- playing-haptics
- accessibility
- sign-in-with-apple
- app-icons

Expo sources:
- https://docs.expo.dev/router/advanced/native-tabs/ (checked 2026-12-09)
- https://docs.expo.dev/develop/user-interface/splash-screen-and-app-icon/ (checked 2026-12-09)

---

## 7. Universal Links

**What Apple says:**
- Add the **Associated Domains** capability. This adds `com.apple.developer.associated-domains`. Each domain uses the format `<service>:<fully qualified domain>`, e.g. `applinks:example.com`, and `*.` wildcards are allowed.
- The AASA file:
  - "create a file named `apple-app-site-association` (without an extension)"
  - serve it at `https://<fully qualified domain>/.well-known/apple-app-site-association`
  - "You must host the file using `https://` with a valid certificate and with no redirects."
  - `appIDs` use the format `<TeamID>.<BundleID>`
  - the `components` array does path, query and fragment matching, with `exclude` supported
- Since iOS 14, devices fetch the file via an **Apple-managed CDN**. "Apple's content delivery network requests the... file for your domain within 24 hours. Devices check for updates approximately once per week after app installation."
- For private development servers, use alternate mode (`?mode=<alternate mode>`).
- Content-Type and size limits are not stated on this page (**unconfirmed**).
- **Paid account:** Apple's "Supported capabilities (iOS)" table shows **Associated domains** for ADP and ADEP but **not** for free "Apple Developer" accounts. (Read from the page's HTML table on 2026-12-09.)

**Action:**
- Serve the AASA file from the web app's domain with JSON content and no redirects.
- Map `/listings/*` and `/users/*` to the app, and exclude `/admin/*` and auth callbacks.
- Set `ios.associatedDomains` in app config.
- A paid team is required.

Sources (checked 2026-12-09):
- https://developer.apple.com/documentation/xcode/supporting-associated-domains
- https://developer.apple.com/help/account/reference/supported-capabilities-ios/

---

## 8. Sign in with Apple: what adding it requires

**Paid account**
- The Supported capabilities table shows **Sign in with Apple only for ADP**: not ADEP, not free accounts. (Checked 2026-12-09.)

**Web support**
- Create a **Services ID** associated with the primary App ID, and configure website domains and return URLs.
- Individuals can register up to 10 website URLs; organizations up to 100.
- "You don't need to upload a file on your server" for domain registration.
- This is needed if the web app also adds Sign in with Apple, which we recommend so iOS-created Apple accounts can log in on web.

**Server-side token verification ("Verifying a user")**
- Verify the JWS ES256 signature with Apple's public key.
- Verify the `nonce`.
- Check that `iss` = `https://appleid.apple.com`.
- Check that `aud` = your `client_id`.
- Check that the current time is before `exp`.
- Use the authorization code to get refresh tokens; keep them for later revocation.

**User data**
- Name is provided **only on first authorization**: "If the user then uses Sign in with Apple on another device, the API doesn't ask for the user's name or email again". Store it immediately.
- Email is included in the identity token on subsequent responses.
- The `real_user_status` value is returned only on first sign-in.
- Expo (`expo-apple-authentication`): enable with `ios.usesAppleSignIn: true`. It is iOS-only. Credentials only arrive the first time, so persist them server-side. Verify the token server-side.

**Private email relay**
- Users can hide their email, so the backend must accept `@privaterelay.appleid.com` addresses.
- To email those users, register outbound domains and sources: individuals up to 32, organizations up to 100.
- Mail must pass **SPF and/or DKIM**: "If you don't register all the source domains or emails that you use, email sent to the private relay service will result in a bounce message."
- **Action:** register the transactional email domain (e.g. the SendGrid or SES sender) in Certificates, Identifiers & Profiles.

**Server-to-server notifications**
- Register an endpoint (TLS 1.2+) to receive `email-disabled`, `email-enabled`, `consent-revoked` and `account-deleted`.
- "When a user permanently deletes their Apple Account, Sign in with Apple invalidates all user tokens and disables email forwarding".

**Account deletion and token revocation**
- Apple: "Apps that support Sign in with Apple should use the Sign in with Apple REST API to revoke user tokens."
- Endpoint: `POST https://appleid.apple.com/auth/revoke` (form-encoded), with:
  - `client_id`
  - `client_secret` (a JWT signed with the Sign in with Apple private key)
  - `token`
  - optional `token_type_hint` = `refresh_token` or `access_token`
- Returns 200 on success or if the token was already invalid.

**Backend work**
- Implement `client_secret` JWT generation (key ID, team ID, `.p8` key stored as a secret).
- Store the refresh token per Apple-linked user.
- Call revoke in the account-deletion pipeline.
- Implement account linking for an existing email/password or Google user with the same verified email. This is a product decision; for relay emails the address won't match.

**UI**
- The button must be no smaller than the Google button and visible without scrolling (HIG).
- Use the system button (`AppleAuthenticationButton`). Render it only after `isAvailableAsync()` is true.

Sources (all checked 2026-12-09):
- https://developer.apple.com/help/account/reference/supported-capabilities-ios/
- https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web
- https://developer.apple.com/documentation/signinwithapple/verifying-a-user
- https://developer.apple.com/documentation/signinwithapple/authenticating-users-with-sign-in-with-apple
- https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service
- https://developer.apple.com/documentation/signinwithapple/processing-changes-for-sign-in-with-apple-accounts
- https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens
- https://developer.apple.com/support/offering-account-deletion-in-your-app/
- https://docs.expo.dev/versions/latest/sdk/apple-authentication/

---

## Open points / unconfirmed

1. **Exact April 2027 date** for the iOS 27 SDK upload requirement. Apple says only "Starting April 2027".
2. **April 2027 deployment-target floor.** The submit page says iOS 15+; Upcoming Requirements says iOS 13+ (since 9 Sep 2026). This doesn't affect us (Expo SDK 58 is 16.4+).
3. **"Timely" response to reports** under 1.2 has no numeric SLA in the guidelines.
4. **Whether our browse/favorites experience counts as "Social Media"** in the age-rating questionnaire. This is our judgement; Apple's definition hinges on a "social feed... that visibly spreads content to many users".
5. **Whether SF Symbols 8 and Icon Composer 2 have left beta** as of 2026-12-09. Only the June 2026 beta announcements were seen.
6. **How long Apple Developer Program enrollment verification takes.** Apple gives no official timeline; only the D-U-N-S timing is official.
7. The **May 2025 and June 2025** guideline-revision details come from Apple Developer News search results. Those posts were not opened individually.
8. **AASA Content-Type and size limits** are not stated on the current Apple page.

---

## Sources (all checked 2026-12-09)

### Apple: App Review, agreements and news
- App Review Guidelines (Last Updated October 16, 2026): https://developer.apple.com/app-store/review/guidelines/
- News, Updated App Review Guidelines (16 Oct 2026): https://developer.apple.com/news/?id=92th7e5i
- News, Strengthening App Review Guidelines… (16 Oct 2026): https://developer.apple.com/news/?id=vvzx6cul
- News, Updated DPLA and App Review Guidelines (8 Jun 2026): https://developer.apple.com/news/?id=a233fmpw
- News, Updated App Review Guidelines (6 Feb 2026): https://developer.apple.com/news/?id=d75yllv4
- News, Updated App Review Guidelines (13 Nov 2025): https://developer.apple.com/news/?id=ey6d8onl
- News, Updated Apple Developer Program License Agreement (13 Oct 2026): https://developer.apple.com/news/?id=17mwd36z
- Apple Developer Program License Agreement (§3.3.1(B)): https://developer.apple.com/support/terms/apple-developer-program-license-agreement/
- Latest News index: https://developer.apple.com/news/

### Apple: build requirements and submission
- Upcoming Requirements: https://developer.apple.com/news/upcoming-requirements/
- News, App Store submissions now open for the latest OS releases (9 Sep 2026): https://developer.apple.com/news/?id=k1mtkt1k
- Submit your iOS apps: https://developer.apple.com/ios/submit/
- Releases: https://developer.apple.com/news/releases/
- Xcode support / SDK table: https://developer.apple.com/support/xcode/
- Xcode: https://developer.apple.com/xcode/
- News, Prepare and submit your apps for iPhone Duo (5 Oct 2026): https://developer.apple.com/news/?id=kkphp5qo
- Screenshot specifications: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/
- iOS overview: https://developer.apple.com/ios/

### Apple: privacy
- Privacy manifest files (doc JSON): https://developer.apple.com/tutorials/data/documentation/bundleresources/privacy-manifest-files.json
- Third-party SDK requirements: https://developer.apple.com/support/third-party-SDK-requirements/
- App privacy details: https://developer.apple.com/app-store/app-privacy-details/
- User privacy and data use (ATT): https://developer.apple.com/app-store/user-privacy-and-data-use/
- DSA trader requirements: https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/
- Accessibility Nutrition Labels overview: https://developer.apple.com/help/app-store-connect/manage-app-accessibility/overview-of-accessibility-nutrition-labels/

### Apple: age ratings
- Age ratings values and definitions: https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/
- News, Updated age ratings in App Store Connect (24 Jul 2025): https://developer.apple.com/news/?id=ks775ehf
- News, Age rating questionnaire now includes social media questions (9 Jul 2026): https://developer.apple.com/news/?id=tlur8uvi
- News, Upcoming: New age rating content descriptors (2 Nov 2026): https://developer.apple.com/news/?id=yxkh08us
- WWDC26 App Store guide: https://developer.apple.com/wwdc26/guides/app-store/

### Apple: Developer Program and review process
- Enroll: https://developer.apple.com/programs/enroll/
- D-U-N-S: https://developer.apple.com/help/account/membership/D-U-N-S/
- Fee waivers: https://developer.apple.com/help/account/membership/fee-waivers/
- Compare memberships: https://developer.apple.com/support/compare-memberships/
- Supported capabilities (iOS): https://developer.apple.com/help/account/reference/supported-capabilities-ios/
- App Review: https://developer.apple.com/distribute/app-review/
- Phased release: https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/
- TestFlight: https://developer.apple.com/testflight/
- TestFlight overview: https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/

### Apple: HIG and design
- Design: What's new: https://developer.apple.com/design/whats-new/
- HIG pages (read via `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<page>.json`, same content as `https://developer.apple.com/design/human-interface-guidelines/<page>`):
  - materials
  - tab-bars
  - search-fields
  - toolbars
  - sheets
  - context-menus
  - sf-symbols
  - typography
  - color
  - layout
  - motion
  - playing-haptics
  - accessibility
  - sign-in-with-apple
  - app-icons

### Apple: Universal Links and Sign in with Apple
- Supporting associated domains: https://developer.apple.com/documentation/xcode/supporting-associated-domains
- Sign in with Apple (doc JSON): https://developer.apple.com/tutorials/data/documentation/signinwithapple.json
- Authenticating users with Sign in with Apple: https://developer.apple.com/documentation/signinwithapple/authenticating-users-with-sign-in-with-apple
- Verifying a user: https://developer.apple.com/documentation/signinwithapple/verifying-a-user
- Processing changes for Sign in with Apple accounts: https://developer.apple.com/documentation/signinwithapple/processing-changes-for-sign-in-with-apple-accounts
- Revoke tokens: https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens
- Configure Sign in with Apple for the web: https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web
- Configure private email relay service: https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service
- Offering account deletion in your app: https://developer.apple.com/support/offering-account-deletion-in-your-app/

### Google
- Play Console registration: https://support.google.com/googleplay/android-developer/answer/6112435
- App testing requirements for new personal accounts: https://support.google.com/googleplay/android-developer/answer/14151465
- Developer account types (D-U-N-S for organizations): https://support.google.com/googleplay/android-developer/answer/13634885
- Android developer verification: https://developer.android.com/developer-verification

### Expo
- EAS Update introduction: https://docs.expo.dev/eas-update/introduction/
- Privacy manifests: https://docs.expo.dev/guides/apple-privacy/
- SDK versions: https://docs.expo.dev/versions/latest/
- Apple Authentication: https://docs.expo.dev/versions/latest/sdk/apple-authentication/
- Native tabs: https://docs.expo.dev/router/advanced/native-tabs/
- Splash screen and app icon: https://docs.expo.dev/develop/user-interface/splash-screen-and-app-icon/

---

## Lead verification note (2026-12-09)

An independent re-fetch on 2026-12-09 checked these claims:

| Claim | Result |
|---|---|
| Xcode 26 / iOS 26 SDK required since 28 Apr 2026 | **Confirmed verbatim** at https://developer.apple.com/news/upcoming-requirements/ |
| Apps must target iOS 13+ since 9 Sep 2026 | **Confirmed verbatim**, same page |
| April 2027 iOS 27 SDK requirement | **Not on the Upcoming Requirements page.** It is stated only on https://developer.apple.com/ios/submit/. Treat it as announced, with no exact date, until it appears on the Upcoming Requirements page. |
| Guideline 2.5.19 (hidden, dormant or undocumented features) | **Confirmed verbatim** |
| Guideline 1.2: filter, report with timely responses, block, published contact info | **Confirmed verbatim** (all four bullets) |
| Guideline 4.8: third-party login requires an equivalent privacy-focused option | **Confirmed.** The first sentence was checked verbatim; the conditions and exceptions come from a summary of the page. |
| "Prepare and submit your apps for iPhone Duo" (5 Oct 2026): Duo screenshots required from April 2027 | **Confirmed verbatim** at https://developer.apple.com/news/?id=kkphp5qo |
