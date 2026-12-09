# Flows

> Mermaid flowcharts, sequence diagrams and state diagrams for every core flow, including the error paths. Screen IDs are from [screen-inventory.md](screen-inventory.md). Edge codes **E1–E11** are from [journeys.md](journeys.md) §0. Endpoints are from backend.md §1. Proposed endpoints are marked **(proposed)** and collected in §25.

## Contents
1. First launch · 2. App start and foreground (session restore) · 3. Auth-gated action → auth sheet → resume · 4. Turnstile on login/register · 5. Sign up → verify email → signed in · 6. Log in (email, Google, Apple) · 7. Log out · 8. Token refresh (single-flight) and session states · 9. Forgot / reset password · 10. Create listing · 11. Edit listing · 12. Delete listing · 13. Mark as sold · 14. Favorite / unfavorite · 15. Chat · 16. Report listing / user / message · 17. Block user · 18. Profile edit and avatar · 19. Delete account · 20. Moderation · 21. Ban detection · 22. Deep-link handling · 23. Request pipeline and error mapping · 24. Content filter · 25. Proposed API additions

---

## 1. First launch (browse-first; no onboarding)

There's no onboarding carousel, no account wall, and no permission prompts at launch. The app opens straight into Browse.

```mermaid
flowchart TD
    A["Install and open"] --> B["Native splash"]
    B --> C{"First launch after install?<br>(flag in app storage)"}
    C -->|"yes"| D["Clear any Keychain tokens left from a previous install<br>(Keychain items can outlive an uninstall; verify on device)"]
    C -->|"no"| R["Session restore, see flow 2"]
    D --> E["Hide splash, show Browse as guest"]
    E --> F["GET /health (warm-up) and GET /listings?sort=newest&limit=20"]
    F --> G{"Answer within 4 s?"}
    G -->|"yes"| H["Listing grid"]
    G -->|"no"| I["Skeleton grid + caption: Waking up the server"]
    I --> J{"Answer within 60 s?"}
    J -->|"yes"| H
    J -->|"no"| K["ErrorState + Try again (E9)"]
    K --> F
    H --> L["Explores freely. The first gated action opens the auth sheet (flow 3)"]
```

---

## 2. App start and foreground (session restore; decision 4)

```mermaid
flowchart TD
    S["App start or return to foreground"] --> CFG{"GET /config (cached 5 min): app version below minSupportedAppVersion?"}
    CFG -->|"yes"| UPD["SYS-05 Update required (replaces the navigator, guests too)"]
    CFG -->|"no, or /config failed / 404 (fail open)"| K["Read tokens (Keychain) and cached user (storage)"]
    K --> T{"Refresh token present?"}
    T -->|"no"| G["Guest: hide splash, show tabs"]
    T -->|"yes"| CU{"Cached user present?"}
    CU -->|"yes, role banned"| SUS["SYS-02 Account suspended"]
    CU -->|"yes, user or admin"| SHOW["Hide splash, render as cached user"]
    CU -->|"no"| HOLD["Hold splash, max 3 s"]
    SHOW --> R["Background: POST /auth/refresh, then GET /auth/me"]
    HOLD --> R
    R --> RES{"Result"}
    RES -->|"200 and role user/admin"| OK["Save user + new tokens. Connect WS with the fresh token (signed-in only).<br>GET /favorites, GET /messages/unread. Admin: GET /admin/reports, /admin/user-reports"]
    RES -->|"200 and role banned"| SUS
    RES -->|"401 on refresh, or 404 on /auth/me"| OUT["Clear tokens, user and cache. Guest mode.<br>Toast: logged out (only if a user had been shown)"]
    RES -->|"network error or timeout"| OFF["Keep the cached session, read-only (E1). Retry on reconnect"]
    HOLD -.->|"3 s pass first"| G2["Hide splash. Gated buttons show a spinner until the restore settles"]
```

**Update gate:** SYS-05 wins over SYS-02 and the tabs. The check never blocks the splash: it uses the cached `['config']` value and re-checks when the fetch lands (screen-inventory SYS-05).

**Foreground rule:** `GET /auth/me` runs on foreground if the last check was more than 60 s ago (**assumption**). It catches bans (E6) and role changes. WS reconnects (flow 15e).

---

## 3. Auth-gated action → auth sheet → resume (decision 1)

```mermaid
sequenceDiagram
    actor U as Guest
    participant S as Screen (e.g. BRW-03)
    participant I as Intent store
    participant A as Auth sheet (AUT-*)
    participant API
    U->>S: Tap Message seller / heart / Report / Block / List an item
    S->>I: save intent (openChat, favorite, report, block or sell, with ids)
    S->>A: present (auth) as a modal page sheet
    alt User logs in or signs up successfully
        A->>API: POST /auth/login, /auth/google, /auth/apple (proposed) or verify-email confirm
        API-->>A: user + tokens
        A->>A: dismiss sheet
        A->>I: take the intent (once)
        alt role is banned
            I-->>S: drop intent, show SYS-02
        else intent target is gone or is my own listing
            I-->>S: drop intent, toast (gone or own listing)
        else
            I-->>S: replay the intent (navigate, toggle or open sheet)
        end
    else User closes the sheet
        A->>I: clear the intent
        A-->>S: back to the same place, nothing changed
    end
```

**Email sign-up:** the intent survives the check-email step only while the app stays alive. If the user verifies via a link later, the app opens Browse (**assumption**: intents aren't persisted to disk).

---

## 4. Turnstile on login and register (decision 5)

```mermaid
flowchart TD
    A["Auth sheet opens AUT-01 / AUT-02"] --> B{"GET /config turnstile.required?<br>(if /config fails: is the build-time site key set?)"}
    B -->|"no"| NOW["No widget. The submit body has no turnstileToken"]
    B -->|"yes"| W["Render widget inline with turnstile.siteKey (fallback: build-time key).<br>Native: WebView loading the hosted turnstile.html (ADR 0015).<br>Web: normal widget"]
    W --> WS{"Widget state"}
    WS -->|"solved"| TOK["Keep the token (single use)"]
    WS -->|"error or expired"| WE["Inline: Verification failed. Please try again. Widget resets"]
    WE --> W
    TOK --> SUB["Submit: POST /auth/login or /auth/register with turnstileToken"]
    NOW --> SUB2["Submit without token"]
    SUB --> R{"Response"}
    SUB2 --> R
    R -->|"2xx"| OK["Continue (flow 5 / 6)"]
    R -->|"400 Please complete the human verification"| MIS["Server has Turnstile on but the app has no key:<br>show copy auth.turnstileWait and log a config error"]
    R -->|"400 Human verification failed"| RESET["Inline error, widget resets"]
    R -->|"502 verification service unreachable"| RETRY["Inline: Couldn't reach the verification service. Retry"]
    R -->|"other 4xx/5xx"| RESET2["Show the error and reset the widget (tokens are single-use)"]
```

**How the app knows the backend has Turnstile off** (decision 5: "automatically skipped"; **decided**, lead decision 7):
- **v1:** `GET /config` → `turnstile.required` and `turnstile.siteKey` (BC-11 = plan B8).
- **Fallback** when `/config` fails or the server is older: the build-time site key `EXPO_PUBLIC_TURNSTILE_SITE_KEY`, the same rule as the web's `VITE_TURNSTILE_SITE_KEY`. Unset means skipped.
- **Native page:** production loads `turnstile.html` from the production web domain; the demo loads it from the Vercel preview (lead decision, ADR 0015).
- The `POST /turnstile/verify {}` probe is not used.

---

## 5. Sign up → verify email → signed in

```mermaid
sequenceDiagram
    actor U as User
    participant App
    participant API
    participant Mail as Mail app
    participant Web as Website (Safari)
    U->>App: AUT-02, fills in the form and passes Turnstile
    App->>API: POST /auth/register with email, password, name, turnstileToken
    alt 201 user (no tokens)
        API-->>App: user, emailVerified false
        App->>App: push AUT-03 Check your email (email prefilled)
    else 409 Email is already registered
        API-->>App: error
        App->>U: inline + Log in link (prefilled)
    else 429 / 400 / 502
        API-->>App: error
        App->>U: countdown, field error or Turnstile retry
    else 500 after the user was created (email failed)
        API-->>App: error
        App->>App: push AUT-03 with an email-not-sent note and Resend
    end
    U->>Mail: opens the verification email
    alt Universal Link works (app installed, paid account, AASA live)
        Mail->>App: /verify-email?token=...
        App->>App: open AUT-06 in the auth sheet
        App->>API: POST /auth/verify-email/confirm with token
        alt 200 user + tokens
            API-->>App: signed in
            App->>U: Your email is verified, dismiss after 1.5 s, replay the intent if one is live
        else 400 invalid or expired
            API-->>App: error
            App->>U: invalid link + Send a new link (asks for the email, then POST /auth/verify-email/resend)
        end
    else Link opens the website
        Mail->>Web: /verify-email?token=...
        Web->>API: confirm, signs in on the web (backend gap 11)
        U->>App: returns to the app, taps Log in on AUT-03
        App->>API: POST /auth/login
    end
```

---

## 6. Log in: email + password (Turnstile), Google, Apple (Proposed)

```mermaid
flowchart TD
    A["AUT-01 Log in"] --> M{"Method"}
    M -->|"Email + password"| V{"Client validation passes?"}
    V -->|"no"| VE["Inline errors (E3)"] --> A
    V -->|"yes"| TS["Turnstile token (flow 4)"] --> L["POST /auth/login"]
    L --> LR{"Response"}
    LR -->|"200"| OK
    LR -->|"401"| E401["Incorrect email or password + hint: signed up with Google? Use Continue with Google or reset"]
    LR -->|"403 EMAIL_NOT_VERIFIED"| ENV["Please verify your email + Resend button"]
    ENV --> RS["POST /auth/verify-email/resend"] --> RSR{"Result"}
    RSR -->|"204"| RSOK["Verification email sent"]
    RSR -->|"429"| RS429["Countdown (shared with password reset)"]
    RSR -->|"error"| RSE["Error shown, not swallowed"]
    LR -->|"429"| C429["Countdown from Retry-After. Shared with Google"]
    LR -->|"network / 5xx"| NE["Banner + Retry. Widget resets"]
    M -->|"Continue with Google"| GG["Native Google sheet"] --> GR{"Result"}
    GR -->|"cancelled"| A
    GR -->|"ID token (aud = web client ID via webClientId, verify)"| GP["POST /auth/google with credential"]
    GP --> GPR{"Response"}
    GPR -->|"200"| OK
    GPR -->|"401 Invalid Google credential"| GE["Google sign-in failed. Try again"]
    GPR -->|"403 Google email not verified"| GU["Verify your Google email first"]
    GPR -->|"429"| C429
    M -->|"Continue with Apple (Proposed, feature flag)"| AP["Apple sheet (expo-apple-authentication)"] --> APR{"Result"}
    APR -->|"cancelled"| A
    APR -->|"identityToken + authorizationCode + name (first time only)"| APP["POST /auth/apple (proposed)"]
    APP --> APPR{"Response"}
    APPR -->|"200"| OK
    APPR -->|"error"| AE["Apple sign-in failed. Try again"]
    OK["Save tokens (Keychain) and the user. Reconnect WS with the token.<br>Load favorites and unread"] --> BAN{"role is banned?"}
    BAN -->|"yes"| SUS["SYS-02"]
    BAN -->|"no"| DONE["Dismiss sheet, replay intent (flow 3)"]
```

**Button order and size (HIG, 4.8):**
- The Apple button sits **above** Google and is **at least the same size**.
- Both are visible without scrolling.
- The Apple button renders only when `isAvailableAsync()` is true **and** the build-time flag is on.

**2.5.19 caveat:** the flag must be **on** in every build sent to App Review, and the backend endpoint must be live. A dormant, hidden login path in a reviewed build risks rejection. This is a build-time flag, not a remote one.

---

## 7. Log out

```mermaid
flowchart TD
    A["PRO-01 Log out (or SYS-02 Log out)"] --> B["Action sheet: Log out? (not shown on SYS-02)"]
    B -->|"cancel"| X["Nothing changes"]
    B -->|"confirm"| C["Read the refresh token, then clear the Keychain, cached user, query cache, pending intents and orphan list"]
    C --> D["Disconnect WS. No reconnect: guests don't connect (realtime.md §3)"]
    D --> E["POST /auth/logout with refreshToken (best-effort, errors ignored, logged)"]
    E --> F["Reset navigation to Browse (replace). Toast: You're logged out"]
```

Local logout always succeeds, offline too. The access token stays valid server-side for up to 15 min (backend §3.3). That's accepted.

---

## 8. Token refresh: single-flight, retry once, then re-auth

```mermaid
sequenceDiagram
    participant R1 as Request A
    participant R2 as Request B
    participant C as API client
    participant API
    participant UI as Re-auth sheet
    Note over C: Before sending, if the access token expires within 60 s, refresh proactively (assumption)
    R1->>C: GET /messages/conversations
    C->>API: with Bearer access token
    API-->>C: 401 Invalid or expired token
    R2->>C: POST /favorites/:id
    C->>API: with Bearer access token
    API-->>C: 401
    C->>C: start refresh once (shared promise). B waits on the same promise
    C->>API: POST /auth/refresh with refreshToken
    alt 200 new pair (rotation)
        API-->>C: accessToken + refreshToken
        C->>C: store both. Decode the role claim (banned leads to flow 21)
        C->>API: retry A once, retry B once
        API-->>R1: 200
        API-->>R2: 204
    else 401 refresh invalid (expired, revoked, user deleted, password reset elsewhere)
        API-->>C: 401
        C->>C: clear tokens + user (unlike web), keep failed requests pending
        alt any pending request is user-initiated
            C->>UI: present re-auth sheet: Your session expired
            UI-->>C: login OK
            C->>API: replay the pending user-initiated requests once
        else background requests only
            C-->>R1: fail. App drops to guest mode + toast
        end
    else network error or timeout on refresh
        C-->>R1: offline error (E1). Tokens kept. Not a logout
    end
```

**Rules:**
- One refresh at a time per device. This avoids forking sessions, because the backend's refresh isn't atomic (backend §3.2).
- Retry **once**. A second 401 after a fresh token means logout.
- `POST /auth/refresh` and `/auth/logout` never trigger a refresh.
- The WS always refreshes before (re)connecting (flow 15e).

```mermaid
stateDiagram-v2
    [*] --> Restoring: app start with tokens
    [*] --> Guest: no tokens
    Restoring --> Authenticated: refresh + me OK
    Restoring --> Guest: refresh 401
    Restoring --> AuthenticatedOffline: network error (cached user)
    AuthenticatedOffline --> Authenticated: reconnect + refresh OK
    Authenticated --> Refreshing: 401 or token near expiry
    Refreshing --> Authenticated: new pair
    Refreshing --> Expired: refresh 401
    Expired --> Authenticated: re-auth sheet success (replay)
    Expired --> Guest: sheet dismissed / background only
    Authenticated --> Banned: role banned seen
    Guest --> Authenticated: log in / verify / Google / Apple
    Authenticated --> Guest: log out / account deleted
    Banned --> Guest: log out
```

---

## 9. Forgot / reset password

```mermaid
flowchart TD
    A["AUT-01 Forgot password?"] --> B["AUT-04: email (prefilled if typed)"]
    B --> V{"Valid email?"}
    V -->|"no"| VE["Enter a valid email"] --> B
    V -->|"yes"| R["POST /auth/password-reset/request"]
    R --> RR{"Response"}
    RR -->|"204"| S["If an account exists for email, a reset link is on its way (generic)"]
    RR -->|"429"| C["Countdown (shared with verification resend)"]
    RR -->|"500"| F["We couldn't send the email. Try again later"]
    S --> L["User opens the link"]
    L --> UL{"Universal Link?"}
    UL -->|"yes"| P["AUT-05 in the auth sheet"]
    UL -->|"no"| WEB["Web reset page (works the same)"]
    P --> T{"Token in URL?"}
    T -->|"no"| INV["This reset link is invalid or has expired + Request a new link"]
    T -->|"yes"| NP["New password + confirm (min 8, must match)"]
    NP --> C2["POST /auth/password-reset/confirm"]
    C2 --> CR{"Response"}
    CR -->|"204"| OK["Password updated. Clear the local session if one exists<br>(server revoked every refresh token). Push AUT-01"]
    CR -->|"400 invalid or expired"| INV
    CR -->|"400 too short"| NP
    CR -->|"network"| E1["Offline / Retry"]
```

**Logged-in variant:** Settings → **Change password** → Alert → `POST /auth/password-reset/request {email: user.email}` → toast. After the user resets via the link, this device's session ends at its next refresh, which leads to the E2 re-auth sheet.

---

## 10. Create listing (atomic from the user's view; decision 7)

```mermaid
flowchart TD
    A["SEL-02 Publish tapped"] --> V{"Client validation (web rules)<br>title 3+, category, price above 0 (comma OK), city, description 20+"}
    V -->|"fail"| VE["Inline errors, focus the first one, error haptic"]
    V -->|"pass"| NET{"Online?"}
    NET -->|"no"| OFF["Publish disabled: You're offline. Form kept"]
    NET -->|"yes"| P0{"Photos selected?"}
    P0 -->|"no"| POST
    P0 -->|"yes"| LOOP["For each photo in order (Main first), skipping ones already uploaded"]
    LOOP --> CMP["Compress: longest edge 1280 px, JPEG 0.72, HEIC converted"]
    CMP --> CMPR{"Decoded?"}
    CMPR -->|"no"| UNR["Mark the photo unreadable. Stop. Ask the user to remove or replace it"]
    CMPR -->|"yes"| UP["POST /uploads (multipart, field file, name.jpg, image/jpeg)"]
    UP --> UPR{"Response"}
    UPR -->|"201 url"| SAVE["Store url on the photo. Add it to the orphan list (persisted)"] --> MORE{"More photos?"}
    MORE -->|"yes"| LOOP
    MORE -->|"no"| POST["POST /listings with title, description, price, city, categoryId, images (url, position)"]
    UPR -->|"507 storage full"| FULL["Banner: storage full. Uploaded photos are kept.<br>User can remove photos and publish"]
    UPR -->|"401 then refresh fails"| REAUTH["Re-auth sheet over the modal, then resume here"]
    UPR -->|"network / 5xx / timeout"| PF["Photo k: Upload failed, Retry. Button becomes Retry.<br>NO listing exists yet"]
    PF --> LOOP
    POST --> PR{"Response"}
    PR -->|"201 id"| OK["Clear the orphan list. Invalidate feed, Selling and facets caches.<br>Success haptic. Dismiss, push BRW-03, toast with Share"]
    PR -->|"400 CONTENT_REJECTED (proposed)"| CF["Inline error on the reported field. Photos kept"]
    PR -->|"400 Invalid listing data"| IV["Banner: Something in the form isn't valid. Recheck the fields"]
    PR -->|"network error or timeout after sending (ambiguous)"| AMB["GET /listings?userId={me.id}&sort=newest&limit=5<br>(the session user's UUID; the API has no me alias, a non-UUID returns 500)"]
    AMB --> FOUND{"Same title and price in the last 10 min?"}
    FOUND -->|"yes"| OK
    FOUND -->|"no"| RETRY["Banner: Couldn't publish. Your photos are saved. Retry re-sends the same body"]
    PR -->|"5xx"| RETRY
    RETRY --> POST
```

**Cancel or discard (any time before the POST):** action sheet "Discard this listing?" → `DELETE /uploads {urls}` for uploaded photos (best-effort), then close. Anything left in the persisted orphan list is deleted on the next launch.

```mermaid
stateDiagram-v2
    [*] --> Picked: PHPicker / camera
    Picked --> Compressing: Publish
    Compressing --> Ready: JPEG ok
    Compressing --> Unreadable: decode fails
    Unreadable --> [*]: user removes
    Ready --> Uploading
    Uploading --> Uploaded: 201 url
    Uploading --> Failed: network / 5xx / 507
    Failed --> Uploading: Retry
    Uploaded --> Attached: POST /listings 201
    Uploaded --> Orphan: discard / app killed
    Orphan --> Deleted: DELETE /uploads (now or next launch)
    Attached --> [*]
    Deleted --> [*]
```

---

## 11. Edit listing (incl. photo replace/remove and cleanup)

```mermaid
flowchart TD
    A["BRW-03 owner taps Edit"] --> L["SEL-03: GET /listings/:id, GET /categories"]
    L --> LR{"Response"}
    LR -->|"404"| G["Close. Toast: This listing was already removed"]
    LR -->|"200"| F["Form prefilled. Existing photos marked uploaded"]
    F --> CH["User edits fields, adds photos, removes photos, changes Main"]
    CH --> SV["Save"] --> V{"Valid?"}
    V -->|"no"| VE["Inline errors"] --> CH
    V -->|"yes"| NEW["Compress and POST /uploads for NEW photos only (same rules as flow 10)"]
    NEW --> NR{"All new uploads OK?"}
    NR -->|"no"| NF["Per-photo Retry. Nothing saved yet"]
    NR -->|"yes"| PUT["PUT /listings/:id with ALL fields and the full images array (positions re-indexed, Main = 0). No status field"]
    PUT --> PR{"Response"}
    PR -->|"204"| CL["DELETE /uploads with removed original urls (best-effort)"]
    CL --> CLR{"Cleanup result"}
    CLR -->|"any"| OK["Toast: Listing updated. BRW-03 refetches. Caches invalidated.<br>Cleanup failure is logged only and never shown"]
    PR -->|"403"| NP["You can't edit this listing"]
    PR -->|"404"| G
    PR -->|"400 CONTENT_REJECTED (proposed)"| CF["Inline field error"]
    PR -->|"network / 5xx"| RE["Banner + Retry. New uploads kept"]
    CH --> CAN["Cancel"] --> DIRTY{"Dirty?"}
    DIRTY -->|"no"| X["Close"]
    DIRTY -->|"yes"| DS["Discard changes? Discard: DELETE /uploads for new uploads, then close"]
```

---

## 12. Delete listing (owner, or admin on any listing)

```mermaid
flowchart TD
    A["BRW-03 menu Delete, or long-press own card Delete"] --> B["Alert: Delete this listing? This can't be undone. Delete / Cancel"]
    B -->|"Cancel"| X["Nothing"]
    B -->|"Delete"| C["DELETE /listings/:id (button spinner)"]
    C --> R{"Response"}
    R -->|"204"| D{"Caller is the owner?"}
    D -->|"yes"| E["DELETE /uploads with the listing's image urls (best-effort)"]
    D -->|"no (admin)"| F["Skip cleanup: the API only deletes the caller's own files (backend 1.2)"]
    E --> OK["Remove from feed, Favorites, Selling and user-listings caches.<br>Toast: Listing deleted. Pop the screen (or stay in the list)"]
    F --> OK
    R -->|"404"| OK2["Treat as done: This listing was already removed"]
    R -->|"403"| NP["You can't delete this listing"]
    R -->|"network / 5xx"| ER["Error toast + listing stays"]
```

---

## 13. Mark as sold: **not supported by the API (Deferred)**

- `PUT /listings/:id` accepts an optional `status` (`active` | `sold` | `removed`), but **no endpoint returns `status`** (backend §1.2, §10, gap #19).
- Feeds hide non-active listings. `?userId=` and `?ids=` return every status, and they can't be told apart.
- Shipping "Mark as sold" now would make an item vanish from Browse but stay, with no label, in Favorites and in the seller's own list. **Deferred** until the backend adds `status` to `ListingSummary` and `ListingDetail` (additive).
- After that, the planned flow: owner ⋯ → **Mark as sold** → `PUT` with the full body + `status:"sold"` → "Sold" `Badge` on the card and detail, Message seller hidden. Listed in Questions.

---

## 14. Favorite / unfavorite (optimistic)

```mermaid
sequenceDiagram
    actor U as User
    participant C as ListingCard / BRW-03
    participant F as Favorites store
    participant API
    U->>C: tap heart
    alt guest
        C->>C: flow 3 with intent favorite(listingId)
    else offline
        C-->>U: no toggle. Toast: You're offline
    else logged in, online
        C->>F: toggle optimistically (serialized per listing id)
        F-->>C: heart filled + selection haptic
        F->>API: POST /favorites/:id (or DELETE)
        alt 204
            API-->>F: ok. Favorites tab list invalidated
        else 500 FK (listing gone)
            API-->>F: error
            F-->>C: rollback. Toast: This listing is no longer available. Remove from caches
        else other error
            API-->>F: error
            F-->>C: rollback + error haptic. Toast: Couldn't update favorites
        end
    end
```

---

## 15. Chat

### 15a. Open a chat from a listing

```mermaid
flowchart TD
    A["BRW-03 Message seller"] --> G{"Logged in?"}
    G -->|"no"| AU["Flow 3: intent openChat(listingId, sellerId)"]
    G -->|"yes"| ME{"seller.id is me?"}
    AU --> ME
    ME -->|"yes"| OWN["Toast: This is your listing. Stay on BRW-03"]
    ME -->|"no"| BL{"Seller blocked? (Proposed)"}
    BL -->|"yes"| UB["You blocked this person + Unblock"]
    BL -->|"no"| PUSH["Push INB-02 in the current tab's stack"]
    PUSH --> P["In parallel: GET /messages/:l/:o, GET /users/:o, GET /listings/:l"]
    P --> PR{"Results"}
    PR -->|"listing 404"| LG["Banner: This listing was removed. Composer disabled"]
    PR -->|"thread empty"| EM["No messages yet. Say hello"]
    PR -->|"thread has unread for me"| RD["PATCH /messages/:l/:o/read, then the unread badge decrements"]
    PR -->|"thread error"| ER["ErrorState + Try again (the web shows an empty list)"]
```

### 15b. Sending a message: state of one bubble

```mermaid
stateDiagram-v2
    [*] --> Draft: typing
    Draft --> Sending: Send (trimmed text not empty)
    Sending --> Sent: 201 message (server id replaces temp id)
    Sending --> Failed: offline / 5xx / timeout
    Sending --> Rejected: 400 CONTENT_REJECTED (proposed)
    Sending --> Closed: FK 500 or listing/user gone
    Rejected --> Draft: text returned to composer with inline error
    Failed --> Sending: tap Retry
    Failed --> [*]: Delete draft bubble
    Sent --> Seen: WS message:read from the other party
    Closed --> [*]: composer disabled + banner
```

### 15c. Realtime receive and read receipts

```mermaid
sequenceDiagram
    participant B as Buyer app
    participant API as API + WS
    participant S as Seller app (thread open)
    B->>API: POST /messages/:l/:seller (Hi)
    API-->>B: 201 message, bubble Sent
    API-)S: WS message:new with listingId and message (receiver only)
    S->>S: append if listingId and sender match the open thread (dedupe by id)
    alt seller app in foreground and thread focused
        S->>API: PATCH /messages/:l/:buyer/read
        API-)B: WS message:read with listingId and readerId
        B->>B: last own bubble shows Seen
    else thread not focused
        S->>S: Inbox row bold, tab badge +1, in-app toast (assumption)
    end
    Note over B,S: The sender's other devices get no event (backend gap 5). They refetch on focus
    Note over B,S: If WS is down (E11), poll the thread every 10 s while focused, and unread every 30 s
```

### 15d. Delete a chat

```mermaid
flowchart TD
    A["INB-01 swipe Delete, or INB-02 menu Delete chat"] --> B["Alert: Delete your chat with name? It will stay in their inbox unless they delete it too"]
    B -->|"Cancel"| X["Nothing"]
    B -->|"Delete"| D["DELETE /messages/:l/:o<br>(no implicit read receipt, lead decision 9)"]
    D --> DR{"Response"}
    DR -->|"204"| OK["Remove row. Invalidate unread and conversations. Toast: Chat deleted. From INB-02, pop to Inbox"]
    DR -->|"error"| ER["Restore the row + error toast (the web reports success anyway)"]
```

A deleted chat reappears when a new message arrives (backend soft delete). Until BC-27 (plan B18) ships, `/messages/unread` still counts a deleted chat's unread messages, so the badge can over-count, as on the web today.

### 15e. WebSocket lifecycle

```mermaid
stateDiagram-v2
    [*] --> Disconnected
    Disconnected --> Refreshing: app foreground / login (signed-in only)
    Refreshing --> Connecting: fresh access token
    Connecting --> Open: onopen
    Connecting --> Backoff: error / close (Origin rejected, network)
    Open --> CatchUp: on every (re)open
    CatchUp --> Open: refetch unread, open thread, inbox, admin counts
    Open --> Backoff: close / error
    Backoff --> Refreshing: full-jitter delay, 1 s doubling, cap 30 s
    Backoff --> Polling: 3 failed attempts (E11)
    Polling --> Refreshing: every backoff tick keeps trying
    Open --> Disconnected: app background (closes immediately) / logout / user change
    Polling --> Disconnected: app background
```

**Rules:**
- Parameters follow [realtime.md](../architecture/realtime.md) §1, §3 and §4: guests never connect; the socket closes as soon as the app goes to the background (no grace period); backoff is full jitter, 1 s doubling, capped at 30 s.
- Exactly **one** socket at a time.
- Before opening a new socket, remove the listeners of the old one and ignore late events from it. This fixes the duplicate-socket race (frontend §6).
- Events are de-duplicated by message id.

---

## 16. Report listing / user / message

```mermaid
flowchart TD
    A["Report from a menu or long-press:<br>listing (RPT-01), user (RPT-02), message (RPT-03, Proposed)"] --> G{"Logged in?"}
    G -->|"no"| AU["Flow 3 with intent report(kind, id)"]
    G -->|"yes"| OWN{"Own listing, own profile or own message?"}
    AU --> OWN
    OWN -->|"yes"| H["Item hidden, never shown"]
    OWN -->|"no"| S["Form sheet: reasons list, Submit disabled until one is chosen"]
    S --> SUB["POST /listings/:id/reports, POST /users/:id/reports or POST /messages/:id/reports (proposed), with reason"]
    SUB --> R{"Response"}
    R -->|"201"| OK["Sheet shows Thanks, we'll review this + success haptic.<br>Offer Block name (Proposed) + Done"]
    R -->|"409 already reported"| INFO["Info toast: You've already reported this. Dismiss"]
    R -->|"offline / 5xx"| ER["Error toast. The sheet stays with the reason selected"]
    R -->|"500 (bad reason, gone target)"| GN["Error toast. If the target is gone: This listing/user is no longer available"]
```

The listing reason codes must be exactly `illegal` | `scam` | `inappropriate` | `other` (any other value gives a 500, backend gap #25). The user reason codes are `harassment` | `scam` | `fake_profile` | `other`. Message reasons are proposed: `harassment` | `scam` | `inappropriate` | `other`.

---

## 17. Block user (**Proposed — needs approval**; App Store 1.2)

```mermaid
flowchart TD
    A["Block from profile menu, chat menu, listing menu (Block seller), inbox long-press, or after a report"] --> G{"Logged in?"}
    G -->|"no"| AU["Flow 3 with intent block(userId)"]
    G -->|"yes"| C["Alert: Block name? They won't be able to message you,<br>and you won't see their listings or messages. Block / Cancel"]
    AU --> C
    C -->|"Cancel"| X["Nothing"]
    C -->|"Block"| P["POST /users/:id/block (proposed)"]
    P --> R{"Response"}
    R -->|"204"| OK["Add to the local block set. Hide their listings (feed, Favorites, detail), conversations and messages.<br>If on their content, pop. Toast: name is blocked"]
    R -->|"409 already blocked"| OK
    R -->|"error / offline"| ER["Error toast. Nothing hidden"]
    OK --> U["Unblock later: PRO-04 or their profile, DELETE /users/:id/block (proposed). Toast: name is unblocked"]
```

**Server behaviour the client expects (proposed, see §25):**
- Blocked users' listings are filtered from `GET /listings` for the blocker.
- Conversations are hidden.
- `POST /messages` to or from a blocked pair → 403 `code:"USER_BLOCKED"`. The client shows `copy:block.cantMessage`.
- Until the server filters, the client hides content using `GET /users/me/blocks`.

---

## 18. Profile edit and avatar

```mermaid
flowchart TD
    A["PRO-01 Edit profile"] --> E["PRO-02: name, city, avatar"]
    E --> AV["Change photo"] --> SRC["Action sheet: Take photo / Choose photo (no Remove: API can't clear avatarUrl)"]
    SRC -->|"Take photo"| CAM["Camera permission flow (permissions.md)"]
    SRC -->|"Choose photo"| PICK["PHPicker, single, no permission prompt"]
    CAM --> CMP
    PICK --> CMP["Compress 1024 px JPEG 0.8 (assumption, web uploads raw)"]
    CMP --> UP["POST /uploads"] --> UR{"Result"}
    UR -->|"201 url"| PA["PATCH /users/me with avatarUrl"] --> PR{"Result"}
    PR -->|"200 user"| CL["DELETE /uploads with the previous url, if it's an R2 url (best-effort).<br>Merge into the auth user. Toast: Avatar updated"]
    PR -->|"error"| PE["Error toast. DELETE /uploads for the new url. Old avatar kept"]
    UR -->|"error"| UE["Error toast. Old avatar kept"]
    E --> SV["Save name/city"] --> V{"Name 2+ chars?"}
    V -->|"no"| VE["Name must be at least 2 characters"]
    V -->|"yes"| PM["PATCH /users/me with name and city (empty city becomes null)"]
    PM --> PMR{"Result"}
    PMR -->|"200 user (no email in response)"| OK["Merge into the auth user, keeping email. Dismiss. Toast: Profile updated"]
    PMR -->|"400 / 5xx / offline"| ERR["Inline or banner error. Sheet stays"]
```

---

## 19. Delete account (5.1.1(v): in-app, clear confirm step)

```mermaid
flowchart TD
    A["PRO-03 Settings, Delete account"] --> B["PRO-06 explainer: removes profile, listings, photos and messages right away. Can't be undone"]
    B --> D["Type DELETE in the confirm field (type-to-confirm, lead decision; re-auth is roadmap)"]
    D -->|"Back"| X["Nothing deleted"]
    D -->|"matches: Delete account enables, tap"| NET{"Online?"}
    NET -->|"no"| OFF["Button disabled: You're offline"]
    NET -->|"yes"| R["DELETE /users/me"]
    R --> RR{"Response"}
    RR -->|"204"| S["Server: R2 files deleted, rows cascade.<br>Apple-linked account: server revokes the Apple token (proposed)"]
    S --> L["Local: clear Keychain, cache and intents. Disconnect WS.<br>POST /auth/logout best-effort"]
    L --> T["Reset to Browse as guest. Toast: Your account has been deleted"]
    RR -->|"401, then refresh fails"| RA["Re-auth sheet, then retry DELETE"]
    RR -->|"500 (incl. more than 1000 files, gap 24)"| F["We couldn't delete your account. Try again or contact support at support@marketplace.bg.<br>Nothing cleared locally"]
```

---

## 20. Moderation (admin)

```mermaid
flowchart TD
    A["PRO-01 Moderation row (badge = unseen listing + user reports)"] --> M["ADM-01"]
    M --> SEG{"Segment"}
    SEG -->|"Listings"| L["GET /admin/reports"] --> LR["Row tap, ADM-02"]
    LR --> L2["GET /admin/reports/:listingId, then PATCH .../seen (optimistic badge -1)"]
    L2 --> LA{"Action"}
    LA -->|"Open listing"| BL["BRW-03 as admin, Delete (flow 12)"]
    LA -->|"Dismiss reports"| LD["Alert: Delete all reports for this listing? The users who reported it won't be able to report it again"]
    LD -->|"confirm"| LDD["DELETE /admin/reports/:listingId"] --> LDR{"Result"}
    LDR -->|"204"| LOK["Toast: Reports dismissed. Pop and refresh"]
    LDR -->|"error"| LER["Error toast. Row kept"]
    SEG -->|"Users"| U["Scope All / Banned: GET /admin/users?filter&limit=20&offset<br>Scope Reported: GET /admin/user-reports<br>Search 2+ chars: GET /admin/users/search?q&filter"]
    U --> UR["Row tap: user report row goes to ADM-03, user row goes to BRW-05"]
    UR --> BAN["BRW-05 admin section: Ban user / Unban user"]
    BAN --> BC["Alert: Ban name? They'll see a suspended screen at their app's next check (up to about 15 min)"]
    BC -->|"confirm"| BP["PATCH /users/:id/role with role banned or user"] --> BR{"Result"}
    BR -->|"200"| BOK["Toast: name has been banned / unbanned. Badge updated"]
    BR -->|"400 own role / 403 admin target"| BE["Error toast (the buttons are hidden for these cases anyway)"]
    SEG -->|"Messages (Proposed)"| MR["GET /admin/message-reports (proposed), ADM-04, Dismiss / open sender profile"]
    M -.->|"WS report:new"| RF["Refetch the matching list and the badges"]
```

**Mark-seen failure:** the badge count is restored and the failure logged, then retried on the next open. **Dismiss failure:** visible error (fixes the web's silent failures).

---

## 21. Ban detection (decision 4; server enforcement is BC-19, Proposed)

```mermaid
flowchart TD
    A1["App launch / foreground: GET /auth/me"] --> CHK{"role is banned?"}
    A2["Every token refresh: decode the role claim of the new access token (no extra request)"] --> CHK
    A3["Login / Google / Apple / verify response: user.role"] --> CHK
    A4["Any write returns 403 ACCOUNT_BANNED (BC-19, Proposed)"] --> CHK
    CHK -->|"no"| OK["Continue"]
    CHK -->|"yes"| B["Dismiss all modals and sheets, clear intents, disconnect WS, stop polling"]
    B --> C["Root renders SYS-02 Account suspended (no tabs, no back)"]
    C --> D["Log out (flow 7)"] --> E["Browse as guest"]
    C --> CS["Contact support (mailto, lead decision 15)"]
    C -.->|"Unbanned later: next launch or login sees role user"| OK
```

**Latency:** a ban is seen within about 15 min (the access-token lifetime) or at the next foreground. Today the server still accepts a banned user's writes (backend gap #13), so the client gate is UX, not security. With BC-19 on, writes return 403 `ACCOUNT_BANNED` and the tokens are revoked once; login, refresh, `/auth/me` and account deletion stay open so the app can show SYS-02.

---

## 22. Deep-link handling

```mermaid
flowchart TD
    A["Incoming URL: Universal Link https://web-host/..., marketplace://..., or a web URL in the preview"] --> N["+native-intent: normalise to a path. Strip host. Map / to /listings"]
    N --> K{"Known route?"}
    K -->|"no"| NF["SYS-03 Not found"]
    K -->|"yes"| ID{"Path has an id?"}
    ID -->|"yes"| U{"UUID format?"}
    U -->|"no"| GONE["Screen opens in its gone state (no API call: the API returns 500 for non-UUIDs)"]
    U -->|"yes"| AUTH
    ID -->|"no"| AUTH{"Route auth level"}
    AUTH -->|"Public / soft auth"| OPEN["Open in its tab with the tab root underneath (Back works)"]
    AUTH -->|"Auth, logged out"| SHEET["Open the tab root, present the auth sheet with intent navigate(path)"]
    AUTH -->|"Admin, not admin"| NA["Toast: You don't have access to that page. replace /listings"]
    AUTH -->|"Guest-only, logged in"| PR["replace /profile"]
    SHEET -->|"success"| OPEN
    SHEET -->|"cancelled"| ROOT["Stay on the tab root"]
    OPEN --> SP{"Special cases"}
    SP -->|"/profile/me-id"| RP["replace /profile"]
    SP -->|"/messages/l/my-id"| RM["replace /messages"]
    SP -->|"/verify-email or /reset-password"| AS["Auth sheet at AUT-06 / AUT-05"]
```

---

## 23. Request pipeline and error mapping (every call)

```mermaid
flowchart TD
    A["Request"] --> O{"Online?"}
    O -->|"no"| E1["E1: reads use the cache + OfflineBanner. Writes are blocked with a message"]
    O -->|"yes"| T["Send. Timeout 15 s, or 60 s while the server is waking (E9).<br>After 4 s pending: show the cold-start caption"]
    T --> R{"Outcome"}
    R -->|"2xx"| OK["Success state"]
    R -->|"401 with token sent"| RF["Flow 8"]
    R -->|"403 Admin access required"| AD["Leave admin area, refresh the user"]
    R -->|"403 other"| F3["Show server error text"]
    R -->|"404"| NF["Gone state for detail screens, toast for actions"]
    R -->|"409"| CF["Conflict message (already reported, email taken): info, not error"]
    R -->|"400"| V["Map to a field if possible (E3), else a banner with the server error text"]
    R -->|"429"| RL["E8: Retry-After countdown + server message"]
    R -->|"507"| ST["Storage full message"]
    R -->|"5xx / HTML body / bad JSON"| SE["E10: ErrorState or toast with Try again. Logged with route and status"]
    R -->|"timeout / network"| TO["E9/E10: Try again. Reads auto-retry up to 3 times with full-jitter backoff; writes never auto-retry"]
```

Timeouts and retries follow [data-flow-and-caching.md](../architecture/data-flow-and-caching.md) and [error-handling.md](../architecture/error-handling.md).

**No silent failures:**
- Every mutation checks `response.ok`. This includes the calls the web leaves unchecked (frontend §5.1): mark read, delete chat, dismiss reports, mark seen, logout.
- Best-effort calls (upload cleanup, logout) are **logged**, never shown as errors.

---

## 24. Content filter before posting (**Proposed — needs approval**; App Store 1.2)

```mermaid
sequenceDiagram
    actor U as User
    participant App
    participant API
    U->>App: Publish a listing / Save an edit / Send a message
    App->>API: POST /listings, PUT /listings/:id or POST /messages/:l/:o
    API->>API: prohibited-terms check on title, description and message body (wordlist incl. firearms, ammunition, drugs, tobacco, vapes)
    alt clean
        API-->>App: 201 / 204 as today
    else matched
        API-->>App: 400 with error (friendly), code CONTENT_REJECTED, field (title, description or body)
        App->>U: inline error on that field, or under the Composer. Input kept, photos kept
    end
```

- The client may also run the same wordlist locally for instant feedback, but the **server is the authority**.
- Image moderation (research §1b) and AI-based filtering are **not** planned. If added, 5.1.2(i) requires disclosure and consent for third-party AI.

---

## 25. Proposed API additions referenced by these flows (for the backend agent; needs approval)

| # | Purpose | Endpoint / change | Notes |
|---|---|---|---|
| 1 | Block user | `POST /users/:id/block` → 204, `DELETE /users/:id/block` → 204, `GET /users/me/blocks` → `{users:[{id,name,avatarUrl,blockedAt}]}` | Server-side filtering of listings, conversations and threads. `POST /messages` between a blocked pair → 403 `code:"USER_BLOCKED"`. Backend gap #14. `GET /users/me/blocks` must be registered **before** `/users/:id` (gap #21). |
| 2 | Report a message | `POST /messages/:messageId/reports {reason}` → 201, 409 duplicate. Admin: `GET /admin/message-reports`, `GET /admin/message-reports/:id`, `PATCH …/seen`, `DELETE …`. WS `report:new {kind:"message"}` | Reasons: `harassment` \| `scam` \| `inappropriate` \| `other`. The admin detail returns the message body, sender, listing and reporters. |
| 3 | Content filter | `400 {error, code:"CONTENT_REJECTED", field}` on `POST/PUT /listings`, `POST /messages` | A friendly, specific `error` string. |
| 4 | Sign in with Apple | `POST /auth/apple {identityToken, authorizationCode, nonce, fullName?}` → `{user, accessToken, refreshToken}`. Revoke on `DELETE /users/me`. Server-to-server notifications. | Backend gap #8; research §8. |
| 5 | Push (Roadmap) | `POST /devices {token, platform}`, `DELETE /devices/:token`; send on `message:new` | Backend gap #6. Needs APNs (paid account). |
| 6 | Listing status (for "mark as sold", Deferred) | Add `status` to `ListingSummary` / `ListingDetail` | Backend gap #19. Additive. |
| 7 | Ban enforcement | Writes behind `requireAuth` reject banned users with 403 `code:"ACCOUNT_BANNED"`; tokens revoked once when the ban is applied; login, refresh, `/auth/me` and account deletion stay open | Backend gap #13; BC-19 (lead decision). The client treats `ACCOUNT_BANNED` like flow 21. |
| 8 | Runtime config | `GET /config` → `{minSupportedAppVersion, latestAppVersion, turnstile:{required, siteKey}, features:{…}, limits}` (exact shape: api-contract.md, BC-11) | Backend gap #20; plan B8. Drives Turnstile (flow 4) and SYS-05 Update required. |
| 9 | Create idempotency (**Roadmap**, lead decision 8) | Accept an `Idempotency-Key` header on `POST /listings` | Would replace the client's duplicate check in flow 10. |
| 10 | Mobile prerequisites (not new features) | CORS allowlist (gap #1), WS Origin allowlist (gap #2), multiple Google audiences (gap #7), UUID validation → 404 (gap #15), WS heartbeat (gap #4) | Without #2, realtime is likely broken on device (flow 15e falls back to polling). |
