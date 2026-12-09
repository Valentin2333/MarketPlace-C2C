# Permissions

> Every OS permission: when, why and how it's requested. Sources: `docs/research/apple-policy-and-hig.md` §1c (5.1.1 / 5.1.2), §3 (privacy) and §6 (HIG), plus Expo SDK 58 modules. **Principle:** ask for nothing at launch. Ask in context, right after the user taps the thing that needs it. Always offer an alternative (5.1.1(iv)), and never make a system feature a condition of using the app (5.1.2(i)).

## 1. Summary

| Capability | Requested? | When | Prompt | Info.plist key | Fallback if declined |
|---|---|---|---|---|---|
| **Photo library** (pick photos) | **No permission prompt** | User taps **Choose from library** (SEL-02, SEL-03, PRO-02) | None: PHPicker runs out of process | `NSPhotoLibraryUsageDescription` present but never triggered (see §2) | n/a |
| **Camera** | Yes, just in time | First tap on **Take photo** | PRM-01 explainer → OS prompt | `NSCameraUsageDescription` | Choose from library. If denied: Open Settings. |
| **Notifications** | **Roadmap** (post-v1) | After the user sends their first message | PRM-02 explainer → OS prompt | none needed (entitlement `aps-environment`) | Inbox badge + in-app toasts while the app is open. The app works fully without push. |
| Microphone | **Not requested** | — | — | **omit** (`microphonePermission: false` on the image-picker plugin; photos only) | — |
| Location | **Not requested** | — | — | **none**; no location module installed | City is a text field with suggestions (decision 9) |
| Contacts | **Not requested** | — | — | none | — |
| Tracking (ATT) | **Not requested** | — | — | **no** `NSUserTrackingUsageDescription`; `NSPrivacyTracking = false` | No ads, no IDFA, no attribution SDKs (research §3.4) |
| Face ID / Touch ID | **Not requested** | — | — | omit (Keychain without biometric gating; check the `expo-secure-store` plugin doesn't add `NSFaceIDUsageDescription`) | — |
| Photo library *add* (save to Photos) | **Not requested** | — | — | omit `NSPhotoLibraryAddUsageDescription` | The app never saves images |
| Local network | Dev builds only | Expo dev client finding Metro | OS prompt (dev only) | `NSLocalNetworkUsageDescription` in **development** builds only | — |
| Clipboard | No prompt | Copy link / Copy message (write only) | — | — | The app never reads the pasteboard programmatically, which avoids the paste prompt |

Capabilities that **aren't permissions** but need a paid Apple account (research §4.1, §7, §8):
- Associated Domains (Universal Links).
- Sign in with Apple (**Proposed**, flagged).
- Push Notifications / APNs (**Roadmap**).

---

## 2. Photo library: does PHPicker need a permission prompt?

**No.**
- `expo-image-picker`'s `launchImageLibraryAsync` uses the system **PHPickerViewController** on iOS 14+. It runs **out of process**, and the app only receives the photos the user picks. There's no authorization prompt and no "Limited Library" state to manage.
- This is exactly what 5.1.1(iii) asks for: "use the out-of-process picker… rather than requesting full access to… Photos" (research §1c).

| Rule | Detail |
|---|---|
| Never call `requestMediaLibraryPermissionsAsync` | Calling it would trigger a full-library prompt for no benefit. |
| Picker options | `mediaTypes: ["images"]`, `allowsMultipleSelection: true`, `selectionLimit: 5 − alreadySelected`, `orderedSelection: true`. Avatar: single selection. |
| Keep `NSPhotoLibraryUsageDescription` in Info.plist | `expo-image-picker`'s config plugin adds it by default. Keeping an accurate string guards against App Store Connect's missing-purpose-string check, in case a linked API references the photo library. *Verify against Expo SDK 58 docs* whether `photosPermission: false` is safe. If it is, remove the key. |
| HEIC | Accepted from the picker and converted to JPEG during compression (flows §10). |

---

## 3. Camera: just-in-time with an explainer

```mermaid
flowchart TD
    A["User taps Add photos (or Change photo)"] --> B["Action sheet: Take photo / Choose from library / Cancel"]
    B -->|"Choose from library"| PK["PHPicker (no prompt)"]
    B -->|"Take photo"| S{"getCameraPermissionsAsync status"}
    S -->|"granted"| CAM["launchCameraAsync (photos only)"]
    S -->|"undetermined"| PRI["PRM-01 explainer sheet: perm.cameraPrimer<br>Continue / Not now"]
    PRI -->|"Not now"| B
    PRI -->|"Continue"| REQ["requestCameraPermissionsAsync: iOS prompt with NSCameraUsageDescription"]
    REQ -->|"granted"| CAM
    REQ -->|"denied"| DEN
    S -->|"denied (canAskAgain false)"| DEN["Alert: perm.cameraDenied<br>Open Settings / Choose from library / Cancel"]
    DEN -->|"Open Settings"| SET["Linking.openSettings() opens MarketPlace in iOS Settings"]
    SET --> RET["On return to the foreground, re-check status. If granted, open the camera"]
    DEN -->|"Choose from library"| PK
    S -->|"restricted (Screen Time / MDM)"| RES["Alert: perm.cameraRestricted<br>Choose from library / OK (no Settings button)"]
    CAM --> OUT["Photo then compress, added to PhotoPicker"]
    CAM -->|"user cancels"| B
```

| Detail | Decision |
|---|---|
| Show the explainer | Only when the status is `undetermined`, and only once per install. It's not a dark pattern: **Not now** never re-prompts automatically. |
| Explainer content | SF `camera.fill`, title "Take photos of your item", body `copy:perm.cameraPrimer`, **Continue** (primary), **Not now**. |
| Video | Never. The camera opens in photo mode only, so the microphone isn't needed. |
| Where | SEL-02, SEL-03 (listing photos) and PRO-02 (avatar). |
| Simulator / no camera | Hide **Take photo** when no camera is available. |

---

## 4. Notifications: **Roadmap** (decision 6)

Push needs APNs (a paid Apple account) plus backend device registration and sending (backend gap #6, flows §25 #5). **Nothing below ships in v1.**

| Item | Plan |
|---|---|
| **Visibility in v1** | **Hidden.** No Settings row, no explainer, no `expo-notifications` prompt code path. 2.5.19 forbids "hidden, dormant, or undocumented features", so the toggle ships together with working push. |
| **When to ask** | After the user **sends their first message** (they now expect a reply). Also from Settings → Notifications. **Never at launch.** |
| **Explainer (PRM-02)** | SF `bell.badge.fill`, title "Know when they reply", body `copy:perm.pushPrimer`, **Turn on notifications** / **Not now**. |
| **After Not now** | Ask again after 7 days at most, max twice in total (**assumption**). Settings is always available. |
| **OS denied** | PRO-05 shows "Notifications are off for MarketPlace" + **Open Settings**. |
| **Registration** | Granted → `getExpoPushTokenAsync` / APNs token → `POST /devices` (proposed). Logout and account deletion → `DELETE /devices/:token`. |
| **Content** | New message: title = sender name, body = message preview (respects the iOS "Show Previews" setting). Tap → `/messages/[listingId]/[otherId]`. Admin `report:new` alerts: not planned. |
| **Provisional authorization** | Not used. Explicit opt-in matches the value moment above. |
| **Badge** | App-icon badge = number of conversations with unread messages, the same as the Inbox tab (**assumption**). |

---

## 5. Explicitly NOT requested

| Permission | Why not | Guard |
|---|---|---|
| **Location** (When In Use / Always) | City is typed or picked from `GET /listings/cities` suggestions (decision 9). 5.1.1(iv): manual entry is the alternative. | Don't install `expo-location`. CI check: Info.plist has no `NSLocation*` keys. |
| **Contacts** | No invite or contact features. | No `NSContactsUsageDescription`. |
| **App Tracking Transparency** | No ads, no tracking, no data brokers (research §3.4). | No `NSUserTrackingUsageDescription`. `NSPrivacyTracking = false` in `ios.privacyManifests`. No ad or attribution SDKs. Review any analytics SDK before adding it. |
| **Microphone** | Photos only. | `microphonePermission: false` on the `expo-image-picker` plugin. |
| **Photo library full access** | PHPicker is enough. | Never call `requestMediaLibraryPermissionsAsync`. |
| **Face ID** | Tokens are in the Keychain without biometric gating. A biometric app lock isn't in scope. | No `NSFaceIDUsageDescription`. |
| **Bluetooth, Motion, Health, Calendars, Speech, HomeKit, Media Library** | Not used. | No keys. |

---

## 6. Info.plist usage-description strings

These are shown in the iOS permission alert. They're specific and honest, and they say what happens if the user declines where that helps (5.1.1(ii)).

| Key | String | Status |
|---|---|---|
| `NSCameraUsageDescription` | "MarketPlace uses the camera so you can take photos of items you're selling and of yourself for your profile picture." | **Required** |
| `NSPhotoLibraryUsageDescription` | "Choose photos for your listings and your profile picture. MarketPlace only receives the photos you select." | Present by plugin default; never triggered (§2) |
| `NSLocalNetworkUsageDescription` | "Used during development to connect to the local development server." | **Development builds only** |
| `NSMicrophoneUsageDescription` | — | **Omit** |
| `NSPhotoLibraryAddUsageDescription` | — | **Omit** |
| `NSLocationWhenInUseUsageDescription` | — | **Omit** |
| `NSUserTrackingUsageDescription` | — | **Omit** |
| `NSFaceIDUsageDescription` | — | **Omit** |

Set them in app config (`ios.infoPlist`, or the plugin options `cameraPermission` / `photosPermission` / `microphonePermission: false`) so prebuild regenerates them consistently.

---

## 7. Related privacy declarations (for App Store Connect; from research §3)

| Item | Value for this app |
|---|---|
| Privacy manifest | `NSPrivacyTracking: false`. Required-reason APIs declared in `ios.privacyManifests` (e.g. UserDefaults `CA92.1`; add whatever Apple's post-upload email reports). Do an early TestFlight upload to surface gaps. |
| App Privacy label (linked to the user, not used for tracking) | Name, Email address, User ID, Photos (listing photos and avatar), Emails or Text Messages (chat), Other User Content (listing text, reports). Crash and performance data only if a crash SDK is added. **No location.** |
| Privacy policy | URL in App Store Connect **and** in-app: Settings → Privacy, Profile, and the sign-up screen (`copy:auth.agree`). **The owner must replace the web placeholders** and add Turnstile, Google Sign-In, Apple (if shipped) and content filtering as processors or uses. |
| Age rating | Questionnaire: UGC = Yes, Messaging and Chat = Yes, Shared Location = No, Dating = No. Social Media is a judgement call (research §3.6). **The Terms say 18+**, so the chosen App Store rating must match the Terms' minimum age. **Open question for the owner** (Apple allows choosing a higher rating). |
| Third-party AI | None planned. If moderation or translation ever sends user text to a third-party AI, it needs explicit in-app consent (5.1.2(i)). |
| Account deletion | In-app (PRO-06). Apple-linked accounts → server-side token revoke (**Proposed** with SIWA). |
