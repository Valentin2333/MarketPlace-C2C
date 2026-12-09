---
title: "User flows and screens"
chapter: 2
summary: "Four kinds of people use MarketPlace: guests, buyers, sellers and moderators. Guests can browse everything; any action that needs an account opens a sign-in sheet and then carries on where the user left off. The app has five tabs and 42 screens and sheets, each designed for loading, empty, error, offline and success states. It asks for no permission at launch, only for the camera when the user first taps Take photo."
---

# 2 User flows and screens

This chapter condenses the product documents in `docs/product/` (personas, journeys, flows, screen inventory, navigation map and permissions). All of it is **planned**: the screens are designed, not built yet.

## 2.1 Personas and roles

| Persona | Role in the system | Can do | Key needs |
|---|---|---|---|
| **P1 Lina, guest** | No account | Browse, search, filter, view listings and public profiles, read Help and legal pages | Fast browsing, no forced sign-up |
| **P2 Georgi, buyer** | User | Everything a guest can, plus favourites, chat, report and block | Find deals fast, reach sellers |
| **P3 Maria, seller** | User (same account as buyer) | Create, edit and delete listings; answer chats | List an item in about a minute |
| **P4 Niki, moderator** | Admin | Everything a user can, plus Moderation: review reports, ban and unban, delete any listing | See and act on reports quickly |
| **S1 Banned** | An account state, not a persona | Sees only "Account suspended", can contact support or log out | A clear explanation |

```mermaid
stateDiagram-v2
    [*] --> Guest
    Guest --> User: log in, sign up and verify, Google or Apple
    User --> Guest: log out, session expired, account deleted
    User --> Banned: admin bans the account
    Banned --> User: admin unbans
    Banned --> Guest: log out
    User --> Admin: database change only
```

*Figure 2.1: Account states. "Admin" is granted by hand in the database; there is no in-app way to become one.*

**Age.** The web Terms require users to be **18+**. The App Store age rating must match the minimum age the owner chooses (chapter 7 and chapter 11).

## 2.2 Journeys

A **journey** is one goal a person reaches across several screens. Each journey has a happy path and the error and edge paths that can interrupt it.

| ID | Journey | Persona | Happy path | Error and edge paths |
|---|---|---|---|---|
| **J1** | Find and contact a seller | Guest → Buyer | Browse → filter → listing → **Message seller** → sign in (sheet) → chat opens | Offline (E1), cold start (E9), listing gone (E7), own listing ("This is your listing"), seller blocked |
| **J2** | Sell an item | Seller | Sell tab → **List an item** → photos → details → Publish → listing shown with Share | Camera denied (E5), validation (E3), photo upload fails (retry per photo), storage full, content filter rejects text, ambiguous network error (duplicate check) |
| **J3** | Manage my listings | Seller | Sell tab → edit or delete a listing | Gone (E7), validation (E3), delete confirm |
| **J4** | Manage favourites | Buyer | Heart a listing → Favorites tab → open or remove (Undo) | Guest (sign-in sheet, then the heart is applied), offline (no toggle), listing gone |
| **J5** | Chat | Buyer, Seller | Inbox → thread → send → "Seen" | Realtime down (E11, polling), send failed (Retry), message rejected by the filter, listing removed (composer disabled) |
| **J6a–f** | Account lifecycle | Everyone | Sign up → verify email → log in → reset password → edit profile → log out → delete account | Email already registered, link expired, rate limit (E8), session expired (E2), banned (E6) |
| **J7** | Moderation | Moderator | Profile → Moderation → report → open item → dismiss, delete or ban | Action fails (visible error), admin target (ban hidden) |
| **J8** | Report and block | Buyer, Seller | ⋯ menu → Report (reason) → optional **Block** | Guest (sign-in sheet first), already reported, already blocked, offline |

### Edge-case catalogue

Every screen handles the same eleven cases the same way.

| Code | Case | What the user sees | Recovery |
|---|---|---|---|
| E1 | Offline | A banner under the title; cached data stays visible, write buttons are disabled. Nothing is queued silently. | Automatic refresh on reconnect, or pull to refresh |
| E2 | Session expired | During an action: a sign-in sheet, then the action continues. In the background: guest mode and a toast. | Log in again |
| E3 | Validation error | Inline message, focus moves to the first wrong field, VoiceOver announces it, error haptic | Fix and resubmit |
| E4 | Empty | A friendly empty state with a next step, never a blank list | The suggested action |
| E5 | Camera denied | An alert with **Open Settings** and **Choose from library** | Settings or the photo library |
| E6 | Banned | The whole app is replaced by "Account suspended" | Contact support or log out |
| E7 | Item deleted or missing | In-place "no longer available" with **Browse listings** | Back or Browse |
| E8 | Rate limited | The server message with a live countdown; the button stays disabled | Wait |
| E9 | Server waking up (demo) | Skeleton plus "Waking up the server…" after 4 s; timeout 60 s | Try again |
| E10 | Server error | Error state with **Try again**; never silent | Retry |
| E11 | Realtime down | Nothing visible; the app polls instead (thread every 10 s, unread count every 30 s) | Automatic reconnect with back-off |

**The sign-in gate.** When a guest taps something that needs an account (favourite, message, sell, report, block), the app remembers the intent, opens the sign-in sheet, and replays the intent once after success. If the user cancels, the intent is dropped.

## 2.3 Navigation map

The app uses Apple's own tab bar through Expo Router **NativeTabs**, so on iOS 26 and later it gets the floating Liquid Glass look and minimizes when the user scrolls [S70](99-sources.md#s70) [S38](99-sources.md#s38). Five tabs: **Browse · Favorites · Sell · Inbox · Profile**.

```mermaid
flowchart TB
    ROOT["Root layout<br>session and update gate"]
    UPD["SYS-05 Update required"]
    SUS["SYS-02 Account suspended"]
    TABS["Five native tabs"]
    T1["Browse<br>BRW-01"]
    T2["Favorites<br>FAV-01"]
    T3["Sell<br>SEL-01"]
    T4["Inbox<br>INB-01"]
    T5["Profile<br>PRO-01"]
    DET["Listing detail BRW-03<br>public profile BRW-05<br>chat thread INB-02"]
    SET["Settings PRO-03<br>Delete account PRO-06"]
    ADM["Moderation ADM-01..04<br>admins only"]
    AUTH["Sign-in sheet<br>AUT-01..06"]
    MOD["Sheets and modals<br>filters, new listing, report,<br>photo viewer, Help and legal"]
    ROOT --> UPD
    ROOT --> SUS
    ROOT --> TABS
    TABS --> T1
    TABS --> T2
    TABS --> T3
    TABS --> T4
    TABS --> T5
    T1 --> DET
    T2 --> DET
    T4 --> DET
    T5 --> SET
    T5 --> ADM
    DET -. "gated action" .-> AUTH
    T3 -. "List an item" .-> MOD
    DET -. "report, photos" .-> MOD
```

*Figure 2.2: Navigation map. Listing detail, public profile and chat are shared screens: they open inside whichever tab the user is in, so Back always returns to where they came from.*

| Rule | Detail |
|---|---|
| **URLs mirror the website** | `/listings/123` opens the same listing in the browser, in the web preview and (later) from a Universal Link |
| **Sheets, not pop-ups** | Filters, report and the camera explainer are sheets with a grabber and a medium height; New listing is a full-height sheet that asks before discarding changes |
| **No search tab in v1** | Search lives at the top of Browse |
| **Sell is a section, not an action tab** | Apple's guidance says tabs are for navigation, not actions [S38](99-sources.md#s38). The Sell tab shows "Your listings" and a **List an item** button. |
| **Badges** | Inbox shows the number of unread conversations; Profile shows a dot for admins with unseen reports |

## 2.4 Key flows

The product documents contain 29 detailed flow diagrams. This section shows the ten that matter most, simplified.

### 2.4.1 Sign up, sign in and sign out

```mermaid
flowchart TB
    G["Guest taps Log in<br>or a gated action"]
    SH["Sign-in sheet opens"]
    CH{"Which method?"}
    TS["Bot check (Turnstile)<br>in a small web view"]
    LG["Email and password<br>log in"]
    REG["Create account form"]
    CE["Check your email"]
    VE["Tap the link<br>email verified, signed in"]
    SO["Google or Apple<br>system sign-in sheet"]
    ERR["Inline error, countdown<br>or Resend link"]
    OK["Signed in<br>intent replayed"]
    OUT["Log out in Settings"]
    CLR["Session revoked on the server<br>Keychain and cache cleared"]
    G --> SH
    SH --> CH
    CH -- "log in" --> TS
    TS --> LG
    CH -- "sign up" --> REG
    REG --> CE
    CE --> VE
    CH -- "social" --> SO
    LG -- "wrong password, unverified, 429" --> ERR
    LG --> OK
    VE --> OK
    SO --> OK
    OK --> OUT
    OUT --> CLR
    CLR --> G
```

*Figure 2.3: Sign up, sign in and sign out. Sign in with Apple ships behind a switch (D3). Logging out always succeeds on the device, even if the server call fails.*

### 2.4.2 Staying signed in (session refresh)

The app holds a short-lived **access token** (15 minutes) in memory and a long-lived **refresh token** (30 days) in the iPhone Keychain. The user never sees a refresh unless it fails.

```mermaid
flowchart TB
    A["A request returns 401"]
    B{"Is a refresh<br>already running?"}
    W["Wait for it"]
    R["Send the refresh token"]
    RR{"Result"}
    S["Save the new tokens<br>retry the request once"]
    NET["Network problem<br>treat as offline, stay signed in"]
    E["Session expired"]
    UI{"Was the user<br>doing something?"}
    RA["Sign-in sheet<br>then continue"]
    GU["Guest mode<br>and a toast"]
    A --> B
    B -- "yes" --> W
    W --> S
    B -- "no" --> R
    R --> RR
    RR -- "new tokens" --> S
    RR -- "no answer" --> NET
    RR -- "rejected" --> E
    E --> UI
    UI -- "yes" --> RA
    UI -- "no" --> GU
```

*Figure 2.4: Only one refresh runs at a time ("single-flight"), so ten parallel requests cause one refresh, not ten.*

### 2.4.3 Forgot and reset password

```mermaid
flowchart TB
    F["Forgot password"]
    RQ["Request a reset link"]
    G1["Generic message: if an account<br>exists, a link is on its way"]
    L["User opens the link"]
    UL{"Opens in the app?"}
    AP["Reset password screen"]
    WB["Website reset page"]
    NP["New password twice<br>at least 8 characters"]
    RES{"Result"}
    DONE["Password updated<br>all sessions ended, log in"]
    INV["Link invalid or expired<br>request a new one"]
    F --> RQ
    RQ --> G1
    G1 --> L
    L --> UL
    UL -- "Universal Link" --> AP
    UL -- "no app or no link" --> WB
    AP --> NP
    NP --> RES
    RES -- "ok" --> DONE
    RES -- "bad token" --> INV
```

*Figure 2.5: Universal Links need a paid Apple account and a file on the website, so until launch the link opens the website, which works the same way.*

### 2.4.4 From browsing to contacting a seller (J1)

```mermaid
flowchart TB
    B["Browse<br>grid of listings"]
    FL["Filters sheet<br>category, city, price, sort"]
    D["Listing detail"]
    M["Message seller"]
    G{"Signed in?"}
    AU["Sign-in sheet"]
    OWN{"Is it my<br>own listing?"}
    T1["Toast: this is your listing"]
    BL{"Seller blocked?"}
    UB["Offer Unblock"]
    CH["Chat thread opens"]
    GONE["Listing removed<br>banner, composer off"]
    B --> FL
    FL --> B
    B --> D
    D --> M
    M --> G
    G -- "no" --> AU
    AU --> OWN
    G -- "yes" --> OWN
    OWN -- "yes" --> T1
    OWN -- "no" --> BL
    BL -- "yes" --> UB
    BL -- "no" --> CH
    CH -. "listing deleted meanwhile" .-> GONE
```

### 2.4.5 Selling an item (J2)

From the user's point of view, publishing is **all or nothing**: either the listing appears with all its photos, or nothing is published and the photos are kept for a retry.

```mermaid
flowchart TB
    P["Publish"]
    V{"Form valid?"}
    VE["Inline errors<br>error haptic"]
    ON{"Online?"}
    OFF["Publish disabled<br>form kept"]
    C["Compress each photo<br>1280 px, JPEG"]
    U["Upload photos one by one"]
    UF["Photo failed<br>Retry that photo"]
    CR["Create the listing<br>with all photo links"]
    RES{"Result"}
    OK["Listing shown<br>success haptic, Share"]
    REJ["Text rejected by the filter<br>photos kept"]
    AMB["Unclear network error<br>check for a duplicate first"]
    P --> V
    V -- "no" --> VE
    V -- "yes" --> ON
    ON -- "no" --> OFF
    ON -- "yes" --> C
    C --> U
    U -- "error" --> UF
    UF --> U
    U -- "all uploaded" --> CR
    CR --> RES
    RES -- "created" --> OK
    RES -- "filter" --> REJ
    RES -- "timeout" --> AMB
    AMB --> OK
```

*Figure 2.6: If the user cancels, uploaded photos are deleted; anything left over is cleaned up on the next launch.*

### 2.4.6 Chat: the life of one message (J5)

```mermaid
stateDiagram-v2
    [*] --> Draft: typing
    Draft --> Sending: Send
    Sending --> Sent: server accepted
    Sending --> Failed: offline or server error
    Sending --> Rejected: content filter
    Sending --> Closed: listing or user gone
    Failed --> Sending: Retry
    Rejected --> Draft: text back in the composer
    Sent --> Seen: other person read it
    Closed --> [*]
    Seen --> [*]
```

*Figure 2.7: Messages appear instantly (optimistic sending). New messages arrive over a live connection (WebSocket) while the app is open. If that connection fails three times, the app polls instead.*

### 2.4.7 Favourites (J4)

```mermaid
flowchart TB
    H["Tap the heart"]
    G{"Signed in?"}
    AU["Sign-in sheet<br>then the heart is applied"]
    ON{"Online?"}
    T["Toast: you're offline"]
    OPT["Heart fills at once<br>selection haptic"]
    API["Save on the server"]
    R{"Result"}
    OK["Favorites tab refreshed"]
    RB["Undo the heart<br>toast and error haptic"]
    H --> G
    G -- "no" --> AU
    G -- "yes" --> ON
    ON -- "no" --> T
    ON -- "yes" --> OPT
    OPT --> API
    API --> R
    R -- "ok" --> OK
    R -- "error or listing gone" --> RB
```

### 2.4.8 Report and block (J8)

Apple requires apps with user content to offer a filter, reporting, blocking and published contact details [S1](99-sources.md#s1) [S3](99-sources.md#s3). Reporting a message and blocking are new for the iPhone app (D3).

```mermaid
flowchart TB
    MENU["More menu on a listing,<br>profile or chat message"]
    G{"Signed in?"}
    AU["Sign-in sheet"]
    RP["Report sheet<br>pick a reason"]
    SUB["Send report"]
    THX["Thanks, we'll review it<br>success haptic"]
    OFB["Offer: Block this person"]
    BC["Confirm: they can't message you,<br>you won't see their listings"]
    BD["Blocked<br>their content disappears"]
    UNB["Unblock later in<br>Settings, Blocked users"]
    MENU --> G
    G -- "no" --> AU
    AU --> RP
    G -- "yes" --> RP
    RP --> SUB
    SUB --> THX
    THX --> OFB
    MENU -- "Block" --> BC
    OFB --> BC
    BC --> BD
    BD -.-> UNB
```

### 2.4.9 Delete account (J6f)

Apple requires apps that let people create an account to let them delete it inside the app [S1](99-sources.md#s1) [S31](99-sources.md#s31).

```mermaid
flowchart TB
    S["Settings, Delete account"]
    EX["What will be deleted<br>profile, listings, photos, messages"]
    TC["Type DELETE to confirm"]
    ON{"Online?"}
    OFF["Button disabled"]
    DEL["Delete on the server"]
    R{"Result"}
    LOC["Clear Keychain, cache<br>and live connection"]
    DONE["Back to Browse as guest<br>toast: account deleted"]
    ERR["Could not delete<br>try again or contact support"]
    S --> EX
    EX --> TC
    TC --> ON
    ON -- "no" --> OFF
    ON -- "yes" --> DEL
    DEL --> R
    R -- "deleted" --> LOC
    LOC --> DONE
    R -- "error" --> ERR
```

*Figure 2.8: If the account uses Sign in with Apple, the server also revokes the Apple token, as Apple asks [S31](99-sources.md#s31) [S34](99-sources.md#s34).*

### 2.4.10 Moderation (J7)

```mermaid
flowchart TB
    P["Profile, Moderation<br>badge shows unseen reports"]
    SEG{"Segment"}
    L["Reported listings"]
    U["Users: all, banned,<br>reported, search"]
    MS["Reported messages"]
    D1["Report details<br>marked as seen"]
    A1{"Action"}
    OPEN["Open the listing<br>delete if needed"]
    DIS["Dismiss the reports"]
    BAN["Ban or unban<br>on the profile"]
    EFF["Banned user sees<br>Account suspended"]
    P --> SEG
    SEG --> L
    SEG --> U
    SEG --> MS
    L --> D1
    MS --> D1
    U --> BAN
    D1 --> A1
    A1 --> OPEN
    A1 --> DIS
    A1 --> BAN
    BAN -.-> EFF
```

*Figure 2.9: A ban takes effect on the user's next check, within about 15 minutes. With the D4 fix, the server also refuses a banned user's writes immediately.*

## 2.5 Screen inventory (42 screens and sheets)

Status: **v1** = core scope (36). **v1, D3** = Apple-compliance screens approved in D3 and built in Phase 2 (4). **Roadmap** = after v1 (2). The ID `SYS-04` is a redirect from `/` to `/listings`, not a screen, so it is not counted.

| ID | Screen | Purpose | Access | Status |
|---|---|---|---|---|
| SYS-01 | Splash and session restore | Restore the session without a blank screen | All | v1 |
| SYS-02 | Account suspended | Full-screen banned state | Banned | v1 |
| SYS-03 | Not found | Unknown links | All | v1 |
| SYS-05 | Update required | Blocks app versions the API no longer supports | All | v1 |
| BRW-01 | Browse | Search, filter and scroll all listings | All | v1 |
| BRW-02 | Filters | Category, city, price range, sort | All | v1 |
| BRW-03 | Listing detail | Photos, price, description, seller, Message seller | All | v1 |
| BRW-04 | Photo viewer | Full-screen, swipe and zoom | All | v1 |
| BRW-05 | Public profile | Seller card; admin ban controls | All | v1 |
| BRW-06 | User listings | One seller's listings | All | v1 |
| FAV-01 | Favorites | Saved listings, Undo on remove | Signed in | v1 |
| SEL-01 | Selling | The seller's own listings and List an item | Signed in | v1 |
| SEL-02 | New listing | Photos, details, publish | Signed in | v1 |
| SEL-03 | Edit listing | Change fields and photos | Owner | v1 |
| SEL-04 | Category picker | Pick one category | Signed in | v1 |
| INB-01 | Inbox | All conversations, unread state | Signed in | v1 |
| INB-02 | Chat thread | One conversation about one listing | Signed in | v1 |
| PRO-01 | Profile | Account hub | All (sign-in card for guests) | v1 |
| PRO-02 | Edit profile | Name, city, avatar | Signed in | v1 |
| PRO-03 | Settings | Appearance, account, help, about | All | v1 |
| PRO-04 | Blocked users | List and unblock | Signed in | v1, D3 |
| PRO-05 | Notifications | Push on or off | Signed in | Roadmap |
| PRO-06 | Delete account | Type-to-confirm deletion | Signed in | v1 |
| INF-01 | Help and FAQ | Questions and Contact support | All | v1 |
| INF-02 | Terms | Terms and conditions | All | v1 |
| INF-03 | Privacy | Privacy policy | All | v1 |
| INF-04 | What you can't sell | Prohibited items | All | v1, D3 |
| ADM-01 | Moderation | Listings, Users and Messages segments | Admin | v1 |
| ADM-02 | Listing report details | All reports for one listing | Admin | v1 |
| ADM-03 | User report details | All reports against one user | Admin | v1 |
| ADM-04 | Message report details | A reported message with context | Admin | v1, D3 |
| AUT-01 | Log in | Email and password, Google, Apple | Guests | v1 |
| AUT-02 | Create account | Sign up | Guests | v1 |
| AUT-03 | Check your email | Next step after sign-up, Resend | Guests | v1 |
| AUT-04 | Forgot password | Request a reset link | All | v1 |
| AUT-05 | Reset password | Set a new password from the link | All | v1 |
| AUT-06 | Verify email | Confirm the email, then sign in | All | v1 |
| RPT-01 | Report listing | Pick a reason | Signed in | v1 |
| RPT-02 | Report user | Pick a reason | Signed in | v1 |
| RPT-03 | Report message | Report one chat message | Signed in | v1, D3 |
| PRM-01 | Camera explainer | Explain the camera before Apple's prompt | Signed in | v1 |
| PRM-02 | Notifications explainer | Soft ask before Apple's prompt | Signed in | Roadmap |

Every screen defines five states: **loading** (skeletons), **empty**, **error**, **offline** and **success**.

## 2.6 Screens

Visuals in this section are placeholders, to be updated with final screenshots after the design review (milestone M4). Light and dark pairs of the core screens are in chapter 4.

![Browse — light](../../assets/screens/browse-light.png)

*Figure 2.10: Browse (BRW-01). Two-column grid, search at the top, the floating tab bar at the bottom.*

![Filters — light](../../assets/screens/filters-light.png)

*Figure 2.11: Filters (BRW-02), a medium-height sheet.*

![Listing detail — light](../../assets/screens/listing-detail-light.png)

*Figure 2.12: Listing detail (BRW-03) with the Message seller button.*

![Favorites — light](../../assets/screens/favorites-light.png)

*Figure 2.13: Favorites (FAV-01).*

![Sell — light](../../assets/screens/sell-light.png)

*Figure 2.14: Selling (SEL-01).*

![New listing — light](../../assets/screens/new-listing-light.png)

*Figure 2.15: New listing (SEL-02).*

![Inbox — light](../../assets/screens/inbox-light.png)

*Figure 2.16: Inbox (INB-01).*

![Chat — light](../../assets/screens/chat-light.png)

*Figure 2.17: Chat thread (INB-02).*

![Profile — light](../../assets/screens/profile-light.png)

*Figure 2.18: Profile (PRO-01).*

![Settings — light](../../assets/screens/settings-light.png)

*Figure 2.19: Settings (PRO-03).*

![Delete account — light](../../assets/screens/delete-account-light.png)

*Figure 2.20: Delete account (PRO-06).*

![Log in — light](../../assets/screens/login-light.png)

*Figure 2.21: Log in (AUT-01).*

![Report — light](../../assets/screens/report-light.png)

*Figure 2.22: Report listing (RPT-01).*

![Camera explainer — light](../../assets/screens/camera-explainer-light.png)

*Figure 2.23: Camera explainer (PRM-01).*

![Moderation — light](../../assets/screens/moderation-light.png)

*Figure 2.24: Moderation (ADM-01).*

![Account suspended — light](../../assets/screens/suspended-light.png)

*Figure 2.25: Account suspended (SYS-02).*

![Update required — light](../../assets/screens/update-required-light.png)

*Figure 2.26: Update required (SYS-05).*

## 2.7 Permission strategy

**Principle: ask for nothing at launch, and only for what a feature needs at the moment the user needs it.** Apple asks apps to prefer the system photo picker over full library access [S1](99-sources.md#s1) (Guideline 5.1.1(iii)), and not to require system features such as notifications or tracking to use the app (5.1.2(i)).

| Capability | Asked? | When | Fallback if declined |
|---|---|---|---|
| Photo library | **No prompt** | The system photo picker (PHPicker) runs outside the app and returns only the photos the user picks | Not needed |
| Camera | Yes, just in time | First tap on **Take photo**, after the PRM-01 explainer | Choose from library; Open Settings |
| Notifications | Roadmap | After the user's first message, after PRM-02 | Unread badge and in-app updates while open |
| Location | **Never** | City is typed, with suggestions | — |
| Contacts, microphone, Face ID | **Never** | — | — |
| Tracking (ATT) | **Never** | No ads, no tracking, so no prompt [S16](99-sources.md#s16) | — |
| Local network | Development builds only | Finding the development server | — |

```mermaid
flowchart TB
    T["User taps Take photo"]
    S{"Camera permission?"}
    EXP["PRM-01 explainer<br>why we need the camera"]
    NOW["Not now"]
    OS["Apple's permission prompt"]
    R{"Answer"}
    CAM["Camera opens"]
    LIB["Choose from library<br>no permission needed"]
    DEN["Alert: Open Settings<br>or Choose from library"]
    T --> S
    S -- "not asked yet" --> EXP
    S -- "granted" --> CAM
    S -- "denied before" --> DEN
    EXP -- "Continue" --> OS
    EXP --> NOW
    NOW --> LIB
    OS --> R
    R -- "allow" --> CAM
    R -- "don't allow" --> LIB
    DEN --> LIB
```

*Figure 2.27: Camera permission, asked just in time.*

| Info.plist key | Text shown to the user | Status |
|---|---|---|
| `NSCameraUsageDescription` | "MarketPlace uses the camera so you can take photos of items you're selling and of yourself for your profile picture." | Required |
| `NSPhotoLibraryUsageDescription` | "Choose photos for your listings and your profile picture. MarketPlace only receives the photos you select." | Present by default, never triggered |
| `NSLocalNetworkUsageDescription` | "Used during development to connect to the local development server." | Development builds only |
| Location, tracking, microphone, Face ID keys | — | Omitted on purpose |
