# Screen inventory

> Every screen and sheet in the iOS app. Routes are Expo Router file paths (SDK 58). URLs mirror the web routes (decision 2). Endpoints use backend.md §1 names. Layouts are in [wireframes.md](wireframes.md). Navigation is in [navigation-map.md](navigation-map.md).
>
> **Count:** **42** screens and sheets, plus 1 redirect route.
> - **36** are v1 core (including SYS-05 Update required, added by the lead on 2026-12-09).
> - **4** are **Proposed — needs approval**: PRO-04, INF-04, ADM-04, RPT-03.
> - **2** are **Roadmap**: PRO-05, PRM-02.
>
> System surfaces (share sheet, menus, alerts, toasts, pickers) are listed separately in §3.

## 1. State conventions (apply to every screen)

| State | Pattern | Notes |
|---|---|---|
| **Loading** | `Skeleton` shaped like the final layout. Spinners appear only inside buttons. | No full-screen spinners (the web uses them, frontend §2). After 4 s, add caption `copy:coldStart` (E9). |
| **Empty** | `EmptyState`: SF Symbol, title, one line of body text, one CTA | Never a blank list. Filtered-empty and true-empty use different copy. |
| **Error** | Full screen: `ErrorState` (message + **Try again**). Partial: inline row "Couldn't load more · Retry". **Never replace already-loaded content** with an error (fixes §2.1's `loadMore`). | The server `error` text is shown when it's human-readable, otherwise `copy:error.generic`. |
| **Offline** | `OfflineBanner` pinned under the nav bar. The last loaded data stays visible and read-only. Writes are disabled with `copy:offline.action`. | With no cached data: `ErrorState` variant `copy:offline.full`. Auto-refetch on reconnect. |
| **Success** | Async results: toast (4 s, web parity) + haptic. Destructive results: toast. Inline success where it reads better (report sheets). | Toasts are announced to VoiceOver. |
| **Refreshing** | Native pull-to-refresh on every list. Content stays visible. | Plus refetch on tab focus and app foreground for Inbox, Favorites and Selling. |

**Auth requirement legend:**
- **Public:** anyone.
- **Guest-only:** a logged-in user is redirected to `/profile`.
- **Soft auth:** guests see an in-screen `EmptyState` with **Log in**.
- **Auth:** a guest is sent to the auth sheet, and the screen opens on success.
- **Admin:** `role === "admin"`; others are redirected to `/listings` with a toast.

---

## 2. Inventory table

States column: **L** loading · **E** empty · **X** error · **O** offline · **S** success.

| ID | Name | Route (file) | Purpose | Data needed (endpoints) | Actions | States | Auth | Deep link |
|---|---|---|---|---|---|---|---|---|
| **SYS-01** | Splash / session restore | `app/_layout.tsx` (holds `expo-splash-screen`) | Never show a blank screen while auth restores (decision 4) | Keychain tokens and the session snapshot `{id, role, name, avatarUrl}` (SecureStore). `POST /auth/refresh` → `GET /auth/me`. `GET /health` warm-up. `GET /config` (update gate, feature flags). | — | **L** native splash (max 3 s, then continue)<br>**E** n/a<br>**X** refresh 401 → continue as guest<br>**O** continue with the cached user, read-only<br>**S** hide splash → tabs, SYS-02 or SYS-05 | — | — |
| **SYS-02** | Account suspended | `app/_layout.tsx` renders `SuspendedScreen` instead of the navigator | Banned state (decision 4) | `user.role` | Contact support (mailto, lead decision 15), Log out | **L** —<br>**E** —<br>**X** logout always succeeds locally<br>**O** same<br>**S** → Browse as guest | banned | — |
| **SYS-03** | Not found | `app/+not-found.tsx` | Unknown paths (web 404) | — | Browse listings | static | Public | any unmatched |
| **SYS-04** | Root redirect | `app/index.tsx` | `/` → `/listings` (web parity) | — | — | — | Public | `/` |
| **SYS-05** | Update required | `app/_layout.tsx` renders `UpdateRequiredScreen` instead of the navigator (session feature, "update gate") | Block an app version the API no longer supports (ADR 0018, MASVS CODE-2) | `GET /config` → `minSupportedAppVersion` (BC-11 = plan B8), compared with the native app version | **Update** (opens the App Store listing; web preview: **Reload**) | **L** — (decided from the cached or fresh `['config']`)<br>**E** n/a<br>**X** `/config` fails or 404s → no gate (fail open)<br>**O** shown from the cached config; Update still opens the App Store<br>**S** — (stays until a newer build is installed) | — (any state, guest included) | — |
| **BRW-01** | Browse | `app/(tabs)/(browse)/listings/index.tsx` | Browse, search and filter all active listings | `GET /listings?q&category&city&min&max&sort&limit=20&offset=N`, `GET /categories`, `GET /listings/cities`, `GET /favorites` (hearts, when logged in). WS `listing:new` (signed-in users only; guests don't connect the WS, realtime.md §3). | Search, Filters, remove chip, open card, heart, long-press (Favorite / Share / Report), "New listings" pill, pull to refresh | **L** skeleton grid (6 cards)<br>**E** `copy:browse.empty` / `copy:browse.noResults` + Clear filters<br>**X** `ErrorState`; load-more failure inline<br>**O** banner + cached pages<br>**S** results + count "N listings" | Public | `/listings?q=&category=&city=&min=&max=&sort=` |
| **BRW-02** | Filters | `app/(tabs)/(browse)/listings/filters.tsx` (formSheet, detents medium/large) | Edit a draft of category, city, price range and sort | `GET /categories`, `GET /listings/cities` (cached) | Select chips, enter min/max, choose sort, **Apply**, **Reset**, Cancel | **L** chip skeletons<br>**E** no cities → hide the City section<br>**X** inline "Couldn't load filters · Retry" (fixes §2.1's unhandled rejection)<br>**O** cached facets<br>**S** Apply → dismiss + refetch | Public | — (internal) |
| **BRW-03** | Listing detail | `app/(tabs)/(browse,favorites,sell,inbox,profile)/listings/[id].tsx` (shared route) | View one listing and act on it | `GET /listings/:id`. Favorite state. `GET /users/:id` is not needed (`seller` is embedded). | Swipe photos → BRW-04, heart, Share, **Message seller**, seller → BRW-05. ⋯ menu: Report, Block seller (**Proposed**); owner: Edit, Delete; admin: Delete. | **L** skeleton (photo, title, price)<br>**E** n/a<br>**X** 404 / non-UUID → `copy:gone.listing`; other errors → `ErrorState` (the web shows "not found" for every error)<br>**O** cached copy if opened before, else `copy:offline.full`<br>**S** content | Public (actions gated) | `/listings/[id]` |
| **BRW-04** | Photo viewer | `app/(modals)/listings/[id]/photos.tsx` (fullScreenModal) | Full-screen, swipeable, zoomable photos (the web has neither, §2.3) | Images passed from BRW-03 (no fetch) | Swipe, pinch / double-tap zoom, swipe down or Close to dismiss, Share | **L** image placeholder<br>**E** n/a (hidden when there are no photos)<br>**X** broken image → placeholder<br>**O** cached images<br>**S** — | Public | `/listings/[id]/photos?index=` (internal) |
| **BRW-05** | Public profile | `.../(browse,favorites,sell,inbox,profile)/profile/[id]/index.tsx` | Seller's public card. Admin ban controls. | `GET /users/:id` → `{id, name, city, avatarUrl, role}` | Share, **See all listings** → BRW-06. ⋯: Report user, Block (**Proposed**). Admin: Ban / Unban. `id === me` → `replace('/profile')`. | **L** skeleton header<br>**E** missing name/city → `copy:profile.unnamed` / `copy:profile.noCity`<br>**X** 404 → `copy:gone.profile`<br>**O** cached or offline state<br>**S** — | Public (actions gated) | `/profile/[id]` |
| **BRW-06** | User listings | `.../(browse,favorites,sell,inbox,profile)/profile/[id]/listings.tsx` | A user's listings ("{name}'s listings") | `GET /users/:id`, `GET /listings?userId=:id&sort=newest&limit=20&offset=N` | Open card, heart, pull to refresh. Owner: same as SEL-01. | **L** skeleton grid<br>**E** `copy:userListings.empty`<br>**X** `ErrorState`<br>**O** cached<br>**S** grid | Public | `/profile/[id]/listings` |
| **FAV-01** | Favorites | `app/(tabs)/(favorites)/favorites.tsx` | Saved listings | `GET /favorites` → `GET /listings?ids=<20 ids>&limit=20` per page | Open, un-heart (+ Undo), long-press menu, pull to refresh | **L** skeleton grid<br>**E** `copy:fav.empty` + Browse; guest `copy:fav.guest` + Log in<br>**X** `ErrorState` (fixes the infinite spinner, §2.8)<br>**O** cached<br>**S** grid in favourites order | Soft auth | `/favorites` |
| **SEL-01** | Selling (Sell tab) | `app/(tabs)/(sell)/sell.tsx` | The seller's home: start a listing and manage their own listings | `GET /listings?userId={me.id}&sort=newest&limit=20&offset=N` (the session user's UUID; the API has no `me` alias, and a non-UUID `userId` returns 500) | **List an item** (→ SEL-02), open, ⋯ / long-press (Edit / Share / Delete), pull to refresh | **L** skeleton list<br>**E** `copy:sell.empty` + List an item; guest `copy:sell.guest` + Log in<br>**X** `ErrorState`<br>**O** cached; List an item disabled<br>**S** list | Soft auth | `/sell` |
| **SEL-02** | New listing | `app/(modals)/sell/new.tsx` (modal page sheet, full height, swipe-dismiss guarded when dirty) | Create a listing atomically (decision 7) | `GET /categories`, `GET /listings/cities`, `POST /uploads` × n, `POST /listings {…, images}`. Cleanup: `DELETE /uploads`. | Add photos (Camera / Library), set Main, remove, fields, **Publish** (toolbar, prominent), Cancel (discard confirm), "What you can't sell" link (**Proposed**) | **L** categories skeleton; publish progress "Uploading photo 2 of 4…"<br>**E** n/a<br>**X** per-photo retry; publish failure banner; field errors<br>**O** Publish disabled, form kept<br>**S** dismiss → BRW-03 + toast + success haptic | Auth | `/sell/new` |
| **SEL-03** | Edit listing | `app/(modals)/listings/[id]/edit.tsx` (modal) | Edit fields and photos | `GET /listings/:id`, `GET /categories`, `POST /uploads` (new only), `PUT /listings/:id` (full), `DELETE /uploads` (removed, best-effort) | Same as SEL-02 plus **Save**. Delete is on BRW-03, not here. | **L** form skeleton; Save disabled until loaded<br>**E** n/a<br>**X** 404 → close + toast; 403; save failure banner<br>**O** Save disabled<br>**S** dismiss + toast; BRW-03 refreshes | Auth, owner | `/listings/[id]/edit` |
| **SEL-04** | Category picker | component `CategoryPickerSheet` (formSheet, medium) | Pick one category | `GET /categories` (cached) | Select (checkmark) → dismiss | **L** rows skeleton<br>**E** `copy:categories.empty` (no categories seeded; data doc §4)<br>**X** Retry<br>**O** cached<br>**S** — | Auth | — |
| **INB-01** | Inbox | `app/(tabs)/(inbox)/messages/index.tsx` | All conversations | `GET /messages/conversations`, `GET /messages/unread`. WS `message:new`. | Open row, swipe → Delete. Long-press: Report user, Block (**Proposed**), Delete. Pull to refresh. | **L** skeleton rows<br>**E** `copy:inbox.empty` + Browse; guest `copy:inbox.guest` + Log in<br>**X** `ErrorState` (fixes the infinite spinner, §2.9)<br>**O** cached rows<br>**S** list, unread rows bold | Soft auth | `/messages` |
| **INB-02** | Chat thread | `.../(browse,favorites,sell,inbox,profile)/messages/[listingId]/[otherId].tsx` (shared route) | One conversation per (listing, counterpart) | `GET /messages/:l/:o`, `GET /users/:o`, `GET /listings/:l`, `PATCH /messages/:l/:o/read`, `POST /messages/:l/:o`, `DELETE /messages/:l/:o`. WS `message:new`, `message:read`. | Send, retry a failed bubble, tap the listing card → BRW-03, avatar → BRW-05. ⋯: View listing, View profile, Report user, Block (**Proposed**), Delete chat. Long-press a bubble: Copy, Report (**Proposed**, received only). | **L** skeleton bubbles + header<br>**E** `copy:chat.empty`<br>**X** load `ErrorState`; per-bubble `copy:chat.notSent`<br>**O** history cached; Send → failed bubble<br>**S** "Sent" → "Seen" | Auth | `/messages/[listingId]/[otherId]` |
| **PRO-01** | Profile (account hub) | `app/(tabs)/(profile)/profile/index.tsx` | Own profile and entry to everything else | `GET /auth/me`. Admin: `GET /admin/reports`, `GET /admin/user-reports` (badge counts). | Edit profile (PRO-02), View public profile (BRW-05), My listings (→ Sell tab), Settings, Moderation (admin), Help rows, Log out | **L** header skeleton<br>**E** guest → sign-in card + Help & legal + Appearance<br>**X** `/auth/me` fails → cached user + retry banner<br>**O** cached user<br>**S** — | Public (guest variant) | `/profile` |
| **PRO-02** | Edit profile | `app/(modals)/profile/edit.tsx` (modal) | Name, city, avatar | `PATCH /users/me`, `POST /uploads`, `DELETE /uploads`, `GET /listings/cities` (suggestions) | Change photo (action sheet), edit fields, **Save**, Cancel (discard confirm) | **L** avatar upload ring<br>**E** n/a<br>**X** inline / banner<br>**O** Save disabled<br>**S** dismiss + toast; auth user merged | Auth | `/profile/edit` |
| **PRO-03** | Settings | `app/(tabs)/(profile)/settings/index.tsx` | Preferences, account, help and about | `GET /auth/me` (email for Change password) | Appearance (System / Light / Dark), Blocked users (**Proposed**), Notifications (**Roadmap**: hidden until it ships), Change password, Delete account, Contact support (mailto), FAQ, What you can't sell, Terms, Privacy, version | **L** —<br>**E** guest: account rows hidden<br>**X** change-password errors as toast<br>**O** network rows disabled<br>**S** toast `copy:toast.resetSent` | Public (account rows Auth) | `/settings` |
| **PRO-04** | Blocked users (**Proposed**) | `app/(tabs)/(profile)/settings/blocked.tsx` | List and unblock | Proposed `GET /users/me/blocks`, `DELETE /users/:id/block` | Unblock (swipe or button) | **L** skeleton rows<br>**E** `copy:block.empty`<br>**X** `ErrorState`<br>**O** cached, Unblock disabled<br>**S** row removed + toast | Auth | `/settings/blocked` |
| **PRO-05** | Notifications (**Roadmap**) | `app/(tabs)/(profile)/settings/notifications.tsx` | New-message alerts on/off | Proposed `POST /devices`, `DELETE /devices/:token` (backend gap #6) | Toggle; if the OS denied it → Open Settings | **L** —<br>**E** —<br>**X** registration error toast<br>**O** toggle disabled<br>**S** — | Auth | `/settings/notifications` |
| **PRO-06** | Delete account | `app/(tabs)/(profile)/settings/delete-account.tsx` | In-app deletion with a clear confirm step (5.1.1(v)) | `DELETE /users/me` | Type `DELETE` in the confirm field (type-to-confirm, lead decision; re-auth is roadmap) → **Delete account** (destructive) enables → delete | **L** button spinner<br>**E** n/a<br>**X** `copy:account.deleteFailed`<br>**O** button disabled<br>**S** → Browse as guest + toast | Auth | `/settings/delete-account` |
| **INF-01** | Help & FAQ | `app/(info)/faq.tsx` (modal page sheet) | 5 Q&As (web) with Q3 fixed, plus Contact support | static | Expand/collapse, Contact support, links | static (bundled) | Public | `/faq` |
| **INF-02** | Terms | `app/(info)/terms.tsx` (modal page sheet) | Terms & Conditions (13 sections) | static | Scroll, Contact | static | Public | `/terms` |
| **INF-03** | Privacy | `app/(info)/privacy.tsx` (modal page sheet) | Privacy Policy (10 sections) | static | Scroll, Contact | static | Public | `/privacy` |
| **INF-04** | What you can't sell (**Proposed**) | `app/(info)/prohibited-items.tsx` (modal page sheet) | Prohibited items (1.4.3, 1.1.3, Terms "Listings and content") | static | Scroll, Report a listing tip | static | Public | `/prohibited-items` |
| **ADM-01** | Moderation | `app/(tabs)/(profile)/admin/index.tsx` | Segments: **Listings · Users · Messages** (Messages is **Proposed**) | `GET /admin/reports`, `GET /admin/user-reports`, `GET /admin/users?filter&limit=20&offset`, `GET /admin/users/search?q&filter`, `DELETE /admin/reports/:id`, `DELETE /admin/user-reports/:id`. Proposed `GET /admin/message-reports`. WS `report:new`. | Switch segment; search (≥ 2 chars) with scope All / Reported / Banned; open rows; swipe → Dismiss; pull to refresh | **L** skeleton rows<br>**E** `copy:admin.*` empties<br>**X** `ErrorState`; dismiss failure toast<br>**O** cached; actions disabled<br>**S** toast `copy:toast.reportsDismissed` | Admin | `/admin?tab=reports\|users\|messages&filter=all\|reported\|banned` |
| **ADM-02** | Listing report details | `app/(tabs)/(profile)/admin/reports/[listingId].tsx` | All reports for one listing | `GET /admin/reports/:listingId`, `PATCH /admin/reports/:listingId/seen`, `DELETE /admin/reports/:listingId` | Open listing (BRW-03), reporter → BRW-05, **Dismiss reports** | **L** skeleton<br>**E** `copy:admin.noReportsListing`<br>**X** `ErrorState` (the web shows empty on error)<br>**O** cached<br>**S** dismiss → pop + toast | Admin | `/admin/reports/[listingId]` |
| **ADM-03** | User report details | `app/(tabs)/(profile)/admin/user-reports/[userId].tsx` | All reports against one user | `GET /admin/user-reports/:userId`, `PATCH …/seen`, `DELETE …` | Open profile (Ban there), reporter → BRW-05, **Dismiss reports** | as ADM-02 | Admin | `/admin/user-reports/[userId]` |
| **ADM-04** | Message report details (**Proposed**) | `app/(tabs)/(profile)/admin/message-reports/[reportId].tsx` | A reported message with its context | Proposed `GET /admin/message-reports/:id`, `PATCH …/seen`, `DELETE …` | Open sender's profile (Ban), open listing, **Dismiss** | as ADM-02 | Admin | `/admin/message-reports/[reportId]` |
| **AUT-01** | Log in | `app/(auth)/login.tsx` (inside the auth modal stack) | Email/password + Turnstile; Apple (**Proposed**); Google | `POST /auth/login`, `POST /auth/google`, proposed `POST /auth/apple`, `POST /auth/verify-email/resend` | Log in, Continue with Apple / Google, Forgot password?, Create account, Terms / Privacy / Help links, Close | **L** button spinner; Turnstile loading<br>**E** n/a<br>**X** inline banner (401 / 403 / 429 / 502)<br>**O** Log in disabled<br>**S** dismiss + replay intent | Guest-only | `/login` |
| **AUT-02** | Create account | `app/(auth)/register.tsx` | Sign up | `POST /auth/register`, `POST /auth/google`, proposed `POST /auth/apple` | Create account, Apple / Google, Log in link, Terms / Privacy links (agreement line) | as AUT-01 | Guest-only | `/register` |
| **AUT-03** | Check your email | `app/(auth)/check-email.tsx` | Post-register next step (replaces the web's banner on `/login`) | `POST /auth/verify-email/resend` | Open Mail, Resend (with countdown), Back to log in | **L** resend spinner<br>**E** —<br>**X** toast / 429 countdown<br>**O** Resend disabled<br>**S** `copy:auth.resent` | Guest-only | `/check-email?email=` (internal) |
| **AUT-04** | Forgot password | `app/(auth)/forgot-password.tsx` | Request a reset link | `POST /auth/password-reset/request` | Send link, Back to log in | **L** spinner<br>**E** —<br>**X** inline / 429<br>**O** disabled<br>**S** `copy:forgot.sent` | Public | `/forgot-password` |
| **AUT-05** | Reset password | `app/(auth)/reset-password.tsx` | Set a new password from the email link | `POST /auth/password-reset/confirm` | Save password → Log in | **L** spinner<br>**E** no token → `copy:reset.invalid`<br>**X** 400 → `copy:reset.invalid`<br>**O** disabled<br>**S** `copy:reset.done` → AUT-01 | Public | `/reset-password?token=` |
| **AUT-06** | Verify email | `app/(auth)/verify-email.tsx` | Confirm the email, then **sign in** | `POST /auth/verify-email/confirm` | (auto on open); on error: Send a new link, Back to log in | **L** `copy:verify.checking`<br>**E** no token → `copy:verify.invalid`<br>**X** `copy:verify.invalid`<br>**O** `copy:offline.full` + Retry<br>**S** `copy:verify.done` → dismiss after 1.5 s | Public | `/verify-email?token=` |
| **RPT-01** | Report listing | `app/(modals)/report/listing/[id].tsx` (formSheet, medium) | Pick a reason and submit | `POST /listings/:id/reports {reason}` | Select a reason, Submit, Cancel. After success: Block seller (**Proposed**), Done. | **L** Submit spinner<br>**E** —<br>**X** toast; 409 → info `copy:report.already`<br>**O** Submit disabled<br>**S** in-sheet `copy:report.thanksListing` + haptic | Auth | — |
| **RPT-02** | Report user | `app/(modals)/report/user/[id].tsx` | Same, for a person | `POST /users/:id/reports {reason}` | as RPT-01 | as RPT-01 | Auth | — |
| **RPT-03** | Report message (**Proposed**) | `app/(modals)/report/message/[id].tsx?listingId&otherId` | Report one chat message (1.2) | Proposed `POST /messages/:id/reports {reason}` | as RPT-01; shows a quote of the message | as RPT-01 | Auth | — |
| **PRM-01** | Camera explainer | component `CameraPrimer` (formSheet, medium) | Explain the camera before the OS prompt | `expo-image-picker` permission status | Continue (→ OS prompt), Not now; if denied: Open Settings, Choose from library | static | Auth | — |
| **PRM-02** | Notifications explainer (**Roadmap**) | component `PushPrimer` (formSheet) | Soft-ask before the OS prompt | `expo-notifications` status, proposed `POST /devices` | Turn on, Not now | static | Auth | — |

---

## 3. System surfaces (not routes)

| Surface | Used for | Implementation |
|---|---|---|
| Share sheet | Listing, profile, a just-published listing | `Share.share({ url })` with the web URL. On web: Web Share API, else copy the link. |
| Context menus (long-press) | Listing card: **Favorite / Unfavorite, Share, Report** (own card: Share, Edit, Delete). Inbox row: Report user, Block (**Proposed**), Delete chat. Received bubble: Copy, Report (**Proposed**). Own bubble: Copy; failed bubble: Retry, Delete. | Native context menu with a preview. Every item also exists in the main UI (HIG). Unavailable items are **hidden**. Destructive items go last, in red. |
| Pull-down menus (toolbar ⋯) | BRW-03, BRW-05, INB-02 overflow actions | Native menu |
| Action sheets | Photo source (Take photo / Choose from library), Discard changes, Log out confirm | Native action sheet |
| Alerts | Confirms: delete listing, delete chat, delete account, ban/unban, dismiss reports, block (**Proposed**), change password. Camera denied. | Native `Alert`. The destructive button is styled destructive; Cancel is the default. |
| Toast | Async results (see copy doc) | Custom "native-feel" toast at the bottom above the tab bar. 4 s. Swipe to dismiss. VoiceOver announcement. Paired with haptics. |
| PHPicker / camera | Photos | `expo-image-picker` |
| Google / Apple auth sheets | Sign-in | Native SDK / `expo-apple-authentication` |
| Mail composer | Contact support, Open Mail | `mailto:` / `message://` via `Linking` |
| Turnstile widget | Login / register | WebView on native, normal widget on web (decision 5) |

---

## 4. Screen details

### SYS-01 Splash / session restore
- Hold the native splash while reading the Keychain (tokens) and the session snapshot `{id, role, name, avatarUrl}` (SecureStore, no email; auth.md §1). This is fast and local.
- With a cached user, hide the splash right away and render as that user. Revalidate in the background: `POST /auth/refresh` → `GET /auth/me`.
  - 401 → sign out and show toast `copy:toast.loggedOut`.
  - `role` banned → SYS-02.
  - Network error → stay signed in, read-only (E1).
- With tokens but no cached user (first launch after an update): hold the splash for **at most 3 s** waiting for the restore, then continue. Gated UI shows a spinner on its button until the restore settles.
- `GET /health` fires at launch to wake the Render instance (E9).
- This refines decision 4 for cold starts, which can take tens of seconds (**agreed**, lead decision 4).

### SYS-02 Account suspended
- Full screen. It replaces the tab navigator, so it can't be dismissed. Web copy. **Contact support** (mailto, lead decision 15) and **Log out** buttons.
- Detected from `/auth/me` (launch and foreground), the role claim in each refreshed access token, and login responses. On detection: close sheets, disconnect WS, clear pending intents.
- Never blank. Respects the theme. VoiceOver reads the title first.

### SYS-05 Update required
- Full screen, like SYS-02: the root layout renders `UpdateRequiredScreen` instead of the navigator, so it can't be dismissed. The architecture docs call this the **update gate** / "update-required screen" ([ADR 0018](../adr/0018-api-evolution-and-versioning.md), `error-handling.md` kind `update_required`).
- **Trigger:** the app version (read through `src/platform`; native version on iOS, the bundle's app version on the web preview) is below `GET /config` → `minSupportedAppVersion` (BC-11, plan B8). Checked at launch and on foreground from the `['config']` query (5 min `staleTime`). A failed or 404 `/config` never blocks (fail open).
- **Precedence:** SYS-05 wins over SYS-02 and the tabs, because an unsupported build may not understand the server.
- **Copy:** `copy:update.title` / `copy:update.body`, SF Symbol `arrow.down.app`. **Update** opens the App Store listing (the App Store id exists only once the App Store Connect app does); preview builds say to install the latest preview build. Web preview: **Reload** (the hosted bundle is already the latest).
- **Soft variant (not a screen):** below `latestAppVersion` only → a dismissible banner `copy:update.available` on PRO-01, once per version (**assumption**: placement).
- `minSupportedAppVersion` rises only with a store release, never with an OTA update (ADR 0016). Analytics event `force_update_shown` (observability.md).

### SYS-03 Not found
- Web copy ("Page not found…") with an SF Symbol instead of 🧭. **Browse listings** does `replace('/listings')`.
- Malformed IDs on known routes (e.g. `/listings/abc`) show the **in-place** gone state of that screen, not SYS-03.

### BRW-01 Browse
- **Header:** large title "Browse", collapses on scroll. Native header search bar (placeholder `copy:browse.searchPlaceholder`). Toolbar button **Filters** (SF `line.3.horizontal.decrease.circle`, badge dot when filters are active).
- **Below the header:** horizontal `Chip` row of active filters (each removable), then "N listings" (`total` from offset 0).
- **Grid:** `ListingGrid` with 2 columns. `ListingCard` has a 4:3 photo, 2-line title, `PriceTag`, city, and a heart.
- **Data:** page size **20** (**assumption**; the web uses 10). Query state lives in the URL params (web parity), so a deep link reproduces the search. Facets are cached for the session and invalidated after a create or edit (fixes §4.2's stale cities).
- **Realtime:** WS `listing:new` → a floating "New listings" pill (glass, a floating control) under the search bar. Tap → refetch from offset 0 and scroll to the top.
- **Tab re-tap:** scrolls to the top, and a second re-tap focuses search (iOS convention).
- **Haptics:** selection on heart.
- **Filters "Reset"** clears the filters but **not** the search text, and doesn't close the sheet. "Clear all" in the chip row clears both (fixes the confusing web behaviour, §2.1).

### BRW-02 Filters
- Native form sheet, medium/large detents, grabber. Cancel is leading, **Apply** trailing (HIG, Mar 2026).
- **Sections:**
  - Category: chips "All" + categories.
  - City: chips, or a searchable list when there are more than 12.
  - Price: Min and Max with the € suffix, decimal pad, comma accepted. Inline `copy:filters.minMax` when min > max.
  - Sort: Newest / Oldest / Price: low to high / Price: high to low.
- **Reset** link. The draft is discarded on Cancel or swipe-down.

### BRW-03 Listing detail
- **Order:** photo carousel (swipe, page dots, heart overlay), category pill, title, `PriceTag` (large), "city · date" (device locale), primary **Message seller** button, Description, Seller row (`Avatar`, name → BRW-05), "See all listings by {name}".
- **Toolbar:** Share, ⋯ menu (Report listing, Block seller (**Proposed**) | owner: Edit, Delete | admin on others: Delete). When the **Message seller** button scrolls out of view, a compact **Message** toolbar button appears (**assumption**). It replaces a sticky bottom bar so it doesn't stack on top of the floating tab bar.
- **Owner view:** instead of **Message seller**, shows **Edit listing** and the share prompt.
- **Back:** native. Deep-link entry has a Browse back stack (`initialRouteName`).
- **Gone state** keeps the nav bar so Back works.

### BRW-04 Photo viewer
- Black background, page indicator "2 / 5", pinch and double-tap zoom, swipe down to close.
- Close and Share are glass buttons (floating controls). Reduce Motion: fade instead of zoom transition.

### BRW-05 Public profile
- `Avatar` (96 pt), name, city, Admin / Banned `Badge`. "See all listings". ⋯ menu: Report user, Block / Unblock (**Proposed**).
- **Admin section** (visible when the viewer is admin, the target isn't the viewer and the target isn't admin; web rule §2.11): **Ban user** / **Unban user** with a confirm alert.
- When `id === me`: `replace('/profile')`.

### BRW-06 User listings
- Title: "{name}'s listings", or "My listings" for the owner (who gets SEL-01's row actions).
- Public access for non-owners is **new UI** on an existing public route (the web only links it for the owner; **agreed**, lead decision 10). Paginated.

### FAV-01 Favorites
- Large title "Favorites". `ListingGrid`.
- Pages the id list client-side, 20 ids per `GET /listings?ids=` call, to avoid the unbounded call (§2.8).
- Un-heart → the item animates out, with an Undo toast. Refetch on tab focus (picks up favourites added on other devices).
- **No tab badge.** HIG: badges are for critical info, so the web's count badge is dropped.

### SEL-01 Selling (Sell tab)
- Large title "Sell". Prominent toolbar **+** (`plus`) and a full-width **List an item** `PrimaryButton` card at the top.
- "Your listings" list: thumbnail, title, price, created date. ⋯ per row (Edit, Share, Delete).
- **Guest:** an explainer card (`copy:sell.guest`) + **Log in**, then resume `sell()`.
- **No status filter:** the API can't return status (gap #19).

### SEL-02 New listing
- **Header:** title "New listing". Cancel (leading). **Publish** (trailing, prominent; disabled while invalid or offline).
- **Body order:**
  1. `PhotoPicker`: up to 5, "n/5", tap for Main, × to remove.
  2. Title.
  3. Category row → SEL-04.
  4. Price (€).
  5. City (prefilled, suggestions).
  6. Description (counter).
  7. Notice `copy:sell.prohibitedNotice` → INF-04 (**Proposed**).
- **Publish pipeline:** see flows §9. Progress replaces the toolbar button with a status row: "Preparing photos…" → "Uploading photo k of n…" → "Publishing…". Not cancellable during the final POST.
- Swipe-to-dismiss is disabled when dirty; Cancel opens the discard action sheet.
- **Keyboard:** Next/Done chain; decimal pad for price.

### SEL-03 Edit listing
- Same form, title "Edit listing", **Save**. Loads its own `GET /listings/:id`.
- Existing photos are marked as uploaded. Removing one marks it for `DELETE /uploads` **after** a successful `PUT`.
- Doesn't send `status`. Sends the full body (PUT replaces).

### SEL-04 Category picker
- List with a checkmark on the selected row. Tap to select and dismiss. Shows `copy:categories.empty` if the DB has none (no seed script exists).

### INB-01 Inbox
- **Row:** listing thumbnail (or SF `shippingbox`), the other person's name (or "Unknown user"), relative date, listing title (or "Listing unavailable"), preview with "You: " prefix, unread count `Badge`. Unread rows are **bold** with a dot (not colour alone).
- Swipe left → **Delete** (destructive, with confirm). Long-press → menu.
- Refetch on: focus, foreground, WS `message:new` (debounced 1 s), and pull to refresh.
- The tab badge shows the number of conversations with unread messages.

### INB-02 Chat thread
- **Header:** `Avatar` + name (tap → BRW-05). Under it, a compact listing card: thumbnail, title, `PriceTag` (tap → BRW-03). ⋯ menu.
- **Messages:** inverted list. `ChatBubble` mine is trailing and tinted; theirs is leading and neutral (**no glass**: bubbles are content). Day separators. Time under groups. "Sent" / "Seen" under the **last own** message (web parity). Failed bubbles show a red ⚠︎ + `copy:chat.notSent`.
- **Composer:** grows to 5 lines. Return inserts a newline. The Send button is enabled when the trimmed text isn't empty. Docked above the keyboard, or above the tab bar when the keyboard is hidden (**verify on device**: if the floating tab bar plus composer feels cramped, hide the tab bar on this screen, but only after a HIG review).
- Marks the thread read on open and on each incoming message, **only while focused and in the foreground**.
- `otherId === me` → `replace('/messages')`.

### PRO-01 Profile
- **Logged in:**
  - Header card: `Avatar`, name, city, email (own only). Buttons **Edit profile** and **View public profile**.
  - Rows: My listings (→ Sell tab), Moderation (admin only, `Badge` with unseen count), Settings, Help & FAQ, Terms, Privacy, Contact support.
  - **Log out** at the bottom.
- **Guest:** sign-in card ("Log in or create an account to sell, message and save favorites") with **Log in** and **Create account**. Rows: Appearance, Help & FAQ, What you can't sell, Terms, Privacy, Contact support.
- The Profile tab shows a dot badge for admins when unseen reports > 0.

### PRO-02 Edit profile
- `Avatar` with a "Change photo" button (Take photo / Choose photo; **no Remove**, the API can't null it). Name (required, ≥ 2). City (optional, suggestions).
- **Save** in the toolbar. Merge the response into the auth user. Prefill city for future listings from the fresh value.

### PRO-03 Settings
- **Appearance:** System (default) / Light / Dark. Stored locally. Replaces the web toggle; follows the system by default.
- **Account** (authed): Email (read-only), Change password (Alert → email), Blocked users (**Proposed**), Notifications (**Roadmap**, row **not shown** until push ships; 2.5.19 forbids dormant features), Delete account (red, last).
- **Help & About** (required, 1.2 / 5.1.1(i)): Contact support (`support@marketplace.bg`), Help & FAQ, What you can't sell (**Proposed**), Terms, Privacy, Version + build.
- Haptics are system-controlled; there's no separate in-app toggle in v1 (**assumption**; HIG "let people turn haptics off" is satisfied by the iOS setting).

### PRO-04 Blocked users (Proposed)
- Rows: `Avatar`, name, **Unblock** button. Empty: `copy:block.empty`. Unblock has no confirm and shows toast `copy:toast.unblocked`.

### PRO-05 Notifications (Roadmap)
- Toggle "New messages". If the OS permission is denied: explanation + **Open Settings**. Ships together with backend gap #6 and APNs. Not visible before then.

### PRO-06 Delete account
- Explainer (web copy): profile, listings, photos and messages are permanently removed and can't be undone. It's immediate, so the copy says "right away" (Apple asks apps to state the timing).
- Apple-linked accounts: a note that Apple sign-in access is also revoked (**Proposed**).
- Confirm field: the user types `DELETE` (`copy:account.deleteConfirm`); until it matches, the destructive **Delete account** button stays disabled. Then spinner → done. No extra Alert. This is the v1 confirm step (lead decision); asking for the password or provider again before deletion is **Roadmap** (auth.md §11).

### INF-01..04 Help & legal
- Page sheets with a **Done** button and native text styles (Dynamic Type). "Last updated" line.
- **Content source:** the web's hard-coded JSX (frontend §10). **The owner must fill in the placeholders** `[Company Name]`, `[UIC / EIK]` and `[Company address, Bulgaria]` before submission. Privacy must add Turnstile, Google Sign-In, Apple (if shipped) and content filtering as processors or uses.
- FAQ Q3 is **corrected**: contact a seller with **Message seller** on the listing (the web copy is outdated). The Q5 punctuation is fixed.
- INF-04 (**Proposed**):
  - Prohibited categories from the Terms: illegal, stolen or counterfeit; weapons; drugs; tobacco; alcohol; misleading or spam; IP or privacy infringement; offensive.
  - Called out explicitly, per Apple: firearms and ammunition, controlled substances, tobacco and vapes.
  - Ends with "Report a listing that breaks these rules".

### ADM-01 Moderation
- Large title "Moderation". Segmented control: **Listings** | **Users** | **Messages** (**Proposed**). Mirrors `?tab=`.
- **Listings:** rows with an unseen dot, title, "n reports", reasons summary, last reported date. Swipe → **Dismiss** (confirm).
- **Users:** native search bar "Search users by email" with a scope bar **All / Reported / Banned** (HIG: scope bar for defined categories; mirrors `?filter=`).
  - Rows: email, `Badge`s admin / banned / reported. Tap → BRW-05 (Ban there). Infinite scroll for All / Banned.
  - Search: ≥ 2 chars, 300 ms, fixed 20 results, no paging (API).
- **Messages:** reported message rows (Proposed).

### ADM-02 / ADM-03 / ADM-04 Report details
- Header card: target (listing title / user name / message quote), or `copy:admin.targetGone`.
- "Reports (n)". Each row: reason label, date, reporter name · email (tap → profile).
- Toolbar: **Dismiss reports** (destructive, with confirm). **Open listing** / **Open profile**. Marks seen on open.

### AUT-01..06 Auth sheet
- **Container:** modal page sheet with its own stack. Close (✕) is leading. Content scrolls; the primary buttons are visible without scrolling on a 6.1" iPhone at the default text size.
- **Login order:**
  1. Title "Log in", subtitle.
  2. **Continue with Apple** (**Proposed**, flag).
  3. **Continue with Google**.
  4. "or" divider.
  5. Email, Password (show/hide).
  6. Turnstile (when enabled).
  7. **Log in**.
  8. Forgot password?
  9. "New here? Create account".
  10. Footer links: Terms · Privacy · Help.
- **Sizing:** the Apple button is **the same size or larger than** the Google button and sits **above** it (HIG).
- **Turnstile:** shown only when enabled (decision 5; detection is in flows §4). Resets after each failure.
- **Register** adds Name and Confirm password, plus the agreement line `copy:auth.agree` (links to INF-02 and INF-03).
- **Check email** has **Open Mail**, **Resend** (countdown after use) and **Back to log in** (email prefilled).
- **Reset / Verify** come from email links. On success they go to Log in (reset) or dismiss (verify, which signs in).

### RPT-01..03 Report sheets
- Form sheet, medium detent. Title "Report listing" / "Report user" / "Report message". The message sheet quotes the message (2 lines).
- Single-choice list with checkmarks (web reasons and labels). **Submit** (trailing) is disabled until a reason is chosen.
- **Success replaces the content** with a ✓ symbol, the thanks copy, an optional **Block {name}** (**Proposed**) and **Done**. Success haptic.

### PRM-01 Camera explainer
- Shown only before the **first** camera request (status `undetermined`). Copy `copy:perm.cameraPrimer`. **Continue** → OS prompt. **Not now** → back to the photo source sheet. Never shown at launch. See [permissions.md](permissions.md).

### PRM-02 Notifications explainer (Roadmap)
- Shown after the user **sends their first message** (value moment), never at launch. **Turn on** → OS prompt. **Not now** → ask again after 7 days, at most twice (**assumption**).
