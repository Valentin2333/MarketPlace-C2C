---
title: "Glossary"
chapter: 90
summary: "Plain-language explanations of every technical term, product name and abbreviation used in this document, in alphabetical order. The diagram shows how the most important release terms fit together."
---

# 90 Glossary

## 90.1 How the release terms fit together

```mermaid
flowchart TB
    CODE["TypeScript code<br>React Native and Expo"]
    CI["CI checks<br>quality gates"]
    BLD["EAS Build<br>signed with certificate and profile"]
    SUB["EAS Submit"]
    ASC["App Store Connect"]
    TF["TestFlight beta"]
    REV["App Review"]
    STO["App Store<br>phased release"]
    UPD["EAS Update<br>OTA fix on a channel"]
    RTV["Runtime version<br>fingerprint must match"]
    CODE --> CI
    CI --> BLD
    BLD --> SUB
    SUB --> ASC
    ASC --> TF
    TF --> REV
    REV --> STO
    CI --> UPD
    UPD --> RTV
    RTV --> STO
```

*Figure 90.1: A code change reaches users either as a new store build (left path) or as an over-the-air update to builds already installed (right path).*

## 90.2 Terms

| Term | Meaning |
|---|---|
| **2FA** | Two-factor authentication: signing in needs a second proof, such as a code on your phone. |
| **AAB (Android App Bundle)** | The file format Google Play requires for new Android apps. |
| **AASA (apple-app-site-association)** | A small file on the website that tells iOS which links should open the app (Universal Links). |
| **Access token** | A short-lived pass (15 minutes here) that the app sends with each request to prove who the user is. Kept in memory only. |
| **ADR (Architecture Decision Record)** | A short document recording one technical decision, the options and the reason. This project has 18. |
| **Age rating** | Apple's 4+, 9+, 13+, 16+ or 18+ label, based on a questionnaire about the app's content and features. |
| **API** | Application Programming Interface: here, the server that the apps call to read and write data. |
| **API client** | The shared code package the app uses to call the API, handle tokens and parse responses. |
| **APNs** | Apple Push Notification service: Apple's system for delivering push notifications to iPhones. |
| **App ID / bundle ID** | The app's unique name in Apple's systems, written like a reversed web address: `com.marketplacec2c.app`. |
| **App Links** | Android's version of Universal Links: web links that open the app directly. |
| **App Privacy label** | The "nutrition label" on the App Store that lists what data an app collects and why. |
| **App Review** | Apple's check of every app and update before it appears on the App Store. |
| **App Review Board** | The Apple team that handles appeals against App Review decisions. |
| **App Store Connect** | Apple's website for managing apps: builds, metadata, testers, reviews and sales. |
| **App Store Connect API key** | A key that lets tools such as EAS Submit upload builds without a password. |
| **App Transport Security (ATS)** | An iOS setting that forces secure (HTTPS) connections. |
| **`ascAppId`** | The numeric Apple ID of the app in App Store Connect, needed by EAS Submit. |
| **`assetlinks.json`** | The file on a website that proves to Android which app may open its links. |
| **ATT (App Tracking Transparency)** | Apple's permission prompt for tracking users across other companies' apps and sites. MarketPlace does not track, so it never shows it. |
| **Back-off (full jitter)** | Waiting longer after each failed attempt, with a random element so many phones do not retry at the same moment. |
| **Biome** | A fast tool that checks and formats code; replaces ESLint and Prettier here. |
| **Breadcrumb** | A small log entry Sentry keeps before an error, to show what led up to it. |
| **Build profile (EAS)** | A named set of build settings in `eas.json`, such as development, preview or production. |
| **Build number** | A counter that increases with every build of the same app version; managed automatically by EAS. |
| **C4 model** | A way to draw software architecture at four zoom levels: context, containers, components and code. |
| **C2C** | Consumer to consumer: people selling to other people. |
| **Cache (query cache)** | A temporary copy of server data on the phone, so screens show instantly and work offline. |
| **Certificate (distribution)** | A digital credential from Apple that proves a build came from our team. Typically valid about a year. |
| **Channel** | A named stream of over-the-air updates (development, preview, production); each build listens to one. |
| **Class A / Class B operations** | Cloudflare R2 billing units: Class A for writes and listings, Class B for reads. |
| **CI (Continuous Integration)** | Automatic checks that run on every code change before it can be merged. |
| **CNG (Continuous Native Generation)** | Expo's approach of generating the native iOS and Android project folders from configuration instead of editing them by hand. |
| **CODEOWNERS** | A file that names who must review changes to certain folders. |
| **Cold start** | Opening the app when it is not already in memory; also used for a sleeping server that has to wake up. |
| **Component test** | A test that renders one screen or component and checks what the user would see. |
| **Content filter** | An automatic check that rejects prohibited words in listings and messages before they are posted. |
| **Context menu** | The menu that appears when you press and hold an item. |
| **Contract test** | A test that checks real API responses match the agreed data shapes exactly. |
| **Conventional Commits** | A standard format for commit messages, such as `fix(api): …`, that makes history readable and changelogs automatic. |
| **Corepack** | A tool bundled with Node.js that installs the exact pnpm version the project specifies. |
| **CORS** | Cross-Origin Resource Sharing: browser rules about which websites may call an API. |
| **Crash-free sessions** | The share of app sessions that ended without a crash. Target: at least 99.5 %. |
| **CSP (Content Security Policy)** | Browser rules that limit what a web page may load, which reduces the damage of malicious scripts. |
| **CU-hour** | Compute-unit hour: Neon's billing unit for database processing time. |
| **D-U-N-S Number** | A free company identifier from Dun & Bradstreet that Apple and Google require for organization accounts. |
| **Data safety form** | Google Play's equivalent of Apple's App Privacy label. |
| **Deep link** | A link that opens a specific screen inside the app. |
| **Demo account** | A test login given to App Review so reviewers can use every feature. |
| **Design system** | The shared rules and building blocks (colours, type, components) that keep every screen consistent. |
| **Design token** | A named design value, such as `primary` or `spacing.4`, used instead of a raw colour or number. |
| **Detent** | A resting height of a sheet, such as medium (about half the screen) or large. |
| **Developer seat** | A paid user licence on a vendor plan, such as Vercel Pro. |
| **Developer verification (Android)** | Google's programme that links Android apps to verified developers, starting in four countries in 2026 and going global in 2027. |
| **DPLA** | Apple Developer Program License Agreement: the contract every Apple developer signs. |
| **DSA trader** | Under the EU Digital Services Act, a developer acting for business purposes; their contact details are shown to EU customers. |
| **DSN** | The address that tells the Sentry library where to send crash reports. |
| **Dynamic Island** | The pill-shaped area at the top of recent iPhones; also used by Apple to name screenshot size classes. |
| **Dynamic Type** | The iPhone setting that lets users choose their text size; apps should follow it. |
| **E2E (end-to-end) test** | An automated test that uses the app the way a person would, from start to finish. |
| **EAS (Expo Application Services)** | Expo's cloud services: **Build** (compile the app), **Submit** (upload to the stores) and **Update** (over-the-air updates). |
| **Edge-to-edge** | Drawing app content behind the system status and navigation bars; enforced on recent Android versions. |
| **Egress** | Data transferred out of a storage service to users; R2 charges nothing for it. |
| **EXIF** | Hidden data inside a photo, such as the camera model and sometimes the GPS location; removed when photos are re-encoded. |
| **Expedited review** | A request to Apple to review an update faster, for example to fix a critical bug. |
| **Expo / Expo SDK** | The framework and set of libraries used to build the React Native app; SDK 58 is the version used here. |
| **Expo Go** | Expo's sandbox app for trying projects without a custom build; it supports only the latest SDK. |
| **Expo Router** | Expo's navigation library, where each screen is a file and URLs work like a website's. |
| **Export compliance** | The declaration of whether an app uses encryption subject to export rules. Standard HTTPS is typically exempt. |
| **Express** | The Node.js web framework the API is built with. |
| **FCM (Firebase Cloud Messaging)** | Google's system for delivering push notifications to Android phones. |
| **Feature switch** | A setting that turns a feature on or off without changing the code. Never used to hide features from App Review. |
| **Fingerprint (runtime policy)** | A hash of everything native in the app; when it changes, older builds stop receiving incompatible OTA updates. |
| **Gmail API** | Google's interface for sending email from a Gmail account; used for verify and reset emails. |
| **Grabber** | The short bar at the top of a resizable sheet that shows it can be dragged. |
| **Haptics** | Small vibrations that confirm an action, such as tapping the favourite heart. |
| **Hermes** | The JavaScript engine React Native uses on the phone. |
| **HIG (Human Interface Guidelines)** | Apple's official design rules for its platforms. |
| **Hotfix** | An urgent fix released outside the normal schedule. |
| **HTTPS / WSS** | Encrypted web connections; WSS is the encrypted form of WebSocket. |
| **Icon Composer** | Apple's tool for making layered app icons that get Liquid Glass effects. |
| **Increase Contrast, Reduce Motion, Reduce Transparency** | iPhone accessibility settings that apps should respect: stronger colours, fewer animations, fewer see-through effects. |
| **Info.plist / purpose string** | The iOS app's settings file; a purpose string is the text shown in a permission prompt explaining why the app needs access. |
| **Instruments** | Apple's performance-profiling tool that comes with Xcode (needs a Mac). |
| **iPhone Duo** | Apple's folding iPhone, available since October 2026; its screenshots are required from April 2027 for apps built with the iOS 27.1 SDK. |
| **Jest / jest-expo** | A JavaScript test runner, and Expo's preset for testing React Native components with it. |
| **JWT (JSON Web Token)** | A signed token format; the access token is a JWT. |
| **Keychain** | The iPhone's encrypted storage for passwords and tokens. |
| **Keystore** | Android's equivalent of the Keychain. |
| **Large title** | The big screen title at the top of iPhone screens that shrinks as you scroll. |
| **Liquid Glass** | Apple's current visual design language (since iOS 26): translucent, glass-like controls that float above content. |
| **M3 Expressive / Material 3** | Google's current design system for Android. |
| **Maestro** | A tool for automated end-to-end tests on mobile apps; here run on Expo's cloud simulators later. |
| **MASVS** | OWASP Mobile Application Security Verification Standard: the industry checklist for mobile security. |
| **MAU** | Monthly active users. Expo bills OTA updates by the number of users who receive them each month. |
| **Metro** | The bundler that packages React Native code. |
| **Monorepo** | One repository holding several apps and shared packages. |
| **NativeTabs** | Expo Router's way of using Apple's own tab bar, so it gets Liquid Glass automatically. |
| **NativeWind** | A styling library that brings Tailwind classes to React Native; the fallback option here. |
| **Neon** | A hosted Postgres database service. |
| **Netlify** | The host of the existing production web app. |
| **OAuth** | The standard protocol behind "Sign in with Google" and access to Google APIs. |
| **Observability** | Being able to tell from the outside whether the system is healthy: crashes, errors, speed. |
| **Optimistic update** | Showing the result of an action immediately and undoing it only if the server says no. |
| **OTA (over-the-air) update** | Replacing the app's JavaScript and images without a new App Store release. Only for fixes here. |
| **p75 / p95** | Percentiles: 75 % / 95 % of measurements are at or below the value. |
| **Phased release** | Apple's option to roll an update out over 7 days to a growing share of users. |
| **PHPicker / photo picker** | The system photo chooser that gives the app only the photos the user selects, with no permission prompt. |
| **Play App Signing** | Google Play's service that holds the key used to sign Android apps. |
| **Playwright** | A tool for automated browser tests; used on the web preview. |
| **pnpm** | The package manager used to install and link the project's libraries. |
| **Post-incident review** | A blameless write-up after a serious incident: what happened, why, and what changes. |
| **Postgres** | The relational database that stores users, listings and messages. |
| **Predictive back** | Android's back gesture animation that previews where Back will go. |
| **Privacy manifest** | A file inside the iOS app that declares collected data and the reasons for using certain system features. |
| **ProMotion** | Apple's display technology that refreshes the screen up to 120 times a second. |
| **Provisioning profile** | An Apple file that ties the app ID, certificate and capabilities together so a build can run. |
| **Quality gate** | A check that must pass before work moves to the next stage. |
| **R2** | Cloudflare's file storage, used for listing photos. |
| **RACI** | A table that says who is Responsible, Accountable, Consulted and Informed for each activity. |
| **Rate limiting** | The server refusing too many requests in a short time (HTTP 429); the app shows a countdown. |
| **React Native** | A framework for building native mobile apps with JavaScript or TypeScript and React. |
| **Refresh token** | A long-lived pass (30 days here) used only to get new access tokens. Stored in the Keychain. |
| **Release candidate** | The build chosen to become the next release, if it passes testing. |
| **Release train** | Releasing on a fixed schedule (here every two weeks) with whatever is ready. |
| **Render** | The cloud host that runs the API. |
| **Renovate** | A bot that opens pull requests to keep dependencies up to date. |
| **RNTL** | React Native Testing Library: helpers for testing components the way a user interacts with them. |
| **Rollback** | Returning to a previous version. Possible for OTA updates; not for installed App Store binaries. |
| **Runtime version** | A label that says which native build an OTA update is compatible with. |
| **Safe area** | The part of the screen not covered by the notch, Dynamic Island or system bars. |
| **Scale to zero** | A database or server that stops when idle to save cost and starts again on the next request, after a short delay. |
| **Semver (semantic versioning)** | Version numbers in the form MAJOR.MINOR.PATCH that signal the size of a change. |
| **Sentry** | A service that collects crash reports and errors. |
| **Severity (SEV 1–3)** | How serious an incident is; SEV 1 is the most urgent. |
| **SF Pro / SF Symbols** | Apple's system font and its library of matching icons. |
| **Sheet** | A panel that slides up from the bottom of the screen for a short task. |
| **Simulator build** | A build that runs in the iOS Simulator on a Mac; needs no Apple Developer account. |
| **Size class** | Apple's way of describing available screen space (compact or regular), used instead of specific device models. |
| **Single-flight refresh** | Making sure only one token refresh runs at a time, even if many requests need it. |
| **Skeleton** | A grey placeholder shape shown while content loads. |
| **SKU** | An internal ID for the app in App Store Connect, never shown to users. |
| **Staged rollout** | Releasing to a percentage of users first (Google Play, and EAS Update). |
| **Supertest** | A library for testing HTTP APIs in code. |
| **Tailwind** | A styling approach that uses short class names such as `p-4` for spacing and colours. |
| **TanStack Query** | The library that fetches, caches and refreshes server data in the app. |
| **Target API level** | The Android version an app declares it is built for; Google Play sets a minimum. |
| **TestFlight** | Apple's beta-testing service for sharing builds before release. |
| **Toast** | A brief message that appears and disappears on its own. |
| **Trunk-based development** | Everyone merges small changes into one main branch frequently. |
| **Turborepo** | A tool that runs tasks across a monorepo and caches the results. |
| **Turnstile** | Cloudflare's bot check, used on login and sign-up. |
| **TypeScript** | JavaScript with types; the main language of this project. |
| **UGC (user-generated content)** | Content created by users, such as listings, photos and messages. |
| **Uniwind** | The chosen styling library that brings Tailwind 4 classes to React Native. |
| **Universal Links** | Web links that open the iPhone app directly if it is installed. |
| **Vercel** | The cloud host for the web preview. |
| **Vitest** | A fast JavaScript test runner; the organisation default. |
| **Vite** | The build tool used by the existing web app. |
| **VoiceOver** | The iPhone screen reader for blind and low-vision users. |
| **WCAG** | Web Content Accessibility Guidelines; the source of the contrast ratios used here. |
| **Web vitals (LCP, INP, CLS)** | Google's web performance measures: how fast the main content appears, how fast the page responds, and how much the layout jumps. |
| **WebSocket** | A connection that stays open so the server can push new messages instantly. |
| **WebView** | A browser view inside an app; used here only for the Turnstile bot check. |
| **WWDC** | Apple's yearly developer conference, usually in June. |
| **Xcode / SDK** | Apple's development tool and the software development kit it includes; App Store uploads must use a recent version. |
| **zod** | A library that describes data shapes and checks data against them. |
