# User journeys

> Each journey covers: **entry points → steps → success**, plus edge and failure paths. Screen IDs (`BRW-03`, …) come from [screen-inventory.md](screen-inventory.md). Endpoints come from `docs/discovery/backend.md` §1. Diagrams are in [flows.md](flows.md). Copy keys (`copy:…`) are in [copy-and-tone.md](copy-and-tone.md).
>
> **Status markers:** **Proposed** = Proposed — needs approval (decision 6 and the lead's scope update). **Roadmap** = post-v1. **Assumption** = my call; check it.

## 0. Edge-case catalogue (applies to every journey)

Each journey below lists the codes that apply, plus anything specific to it.

| Code | Case | How the app detects it | What the user gets | Recovery |
|---|---|---|---|---|
| **E1** | No network / offline | NetInfo reports offline, or `fetch` throws a network error | `OfflineBanner` under the nav bar: `copy:offline.banner`. Cached data stays visible and read-only. Write buttons are disabled with a hint. Nothing is silently queued. | Auto-refetch on reconnect. Pull to refresh. |
| **E2** | Session expired: refresh fails | `POST /auth/refresh` → 401 `"Invalid or expired refresh token"` | Tokens and the `user` are cleared (unlike the web, frontend §4.2). **User-initiated action:** the re-auth sheet opens with `copy:auth.sessionExpired`, then the action resumes. **Background:** the app drops to guest mode with toast `copy:toast.loggedOut`. | Log in again, then the pending action replays once. A refresh failure caused by the **network** is treated as E1, not as a logout. |
| **E3** | Validation error | Client rules (web parity, frontend §3) or a server 400 `{error}` | Inline `FormField` error. The first invalid field gets focus and VoiceOver announces it. Error haptic. Server messages are mapped to a field where possible. | Fix the field and resubmit. |
| **E4** | Empty data | 200 with `[]` | `EmptyState` with a next step (never a blank list). | CTA (Browse, List an item, Clear filters…). |
| **E5** | Camera permission denied | `getCameraPermissionsAsync().status === "denied"` | Alert `copy:perm.cameraDenied` with **Open Settings** and **Choose from library**. | Settings deep link (`Linking.openSettings()`), or the library (PHPicker needs no permission). |
| **E6** | Banned mid-session | `role === "banned"` in `GET /auth/me` (launch, foreground), in the role claim of a refreshed access token, or in a login response | All sheets close, WS disconnects, and the root shows **SYS-02 Account suspended**. | **Contact support** (mailto, lead decision 15) or **Log out**. |
| **E7** | Deep link to a deleted or missing item | `GET /listings/:id` or `/users/:id` → 404. A non-UUID id is caught **locally, before any call** (the API would return 500, backend §0). FK 500 on favourite or message. | In-place `EmptyState` `copy:gone.listing` / `copy:gone.profile` with **Browse listings**. The item is removed from local caches. | Back or Browse. |
| **E8** | Rate limited | 429 + `Retry-After` header (backend §8) | Server message plus a live countdown. The action button stays disabled until it ends. | Wait. The countdown re-enables the button. |
| **E9** | API cold start (Render free tier) | Request pending > 4 s, or first request after launch/foreground | `Skeleton` plus caption `copy:coldStart`. `GET /health` warm-up fires at launch. Timeout is **60 s** while the server is waking and **15 s** otherwise (data-flow-and-caching.md). Reads retry up to 3 times with full-jitter backoff. | Timeout → `ErrorState` + **Try again**. |
| **E10** | Server error / timeout | 5xx, timeout, HTML 404 from unknown routes | Screen: `ErrorState` `copy:error.generic` + **Try again**. Action: error toast with the server `error` text when it's human-readable. **Never silent** (fixes frontend §5.1's unchecked calls). | Retry. |
| **E11** | Realtime unavailable | WS closed or rejected. The Origin check may reject native sockets (backend gap #2). | No error UI. Fallback polling after 3 failed connects in a row: thread every 10 s while open, unread every 30 s while in the foreground (lead decision 20). | WS reconnect backs off with full jitter, 1 s doubling, capped at 30 s (realtime.md §4), and refetches on reconnect. |

**Auth-gated action pattern (decision 1).** When a guest taps a gated action, the app (1) stores a **pending intent** (`favorite(listingId)`, `openChat(listingId, sellerId)`, `report(...)`, `block(userId)`, `sell()`), (2) presents the `(auth)` sheet, (3) on success dismisses it and replays the intent once, and (4) on cancel drops the intent. If the intent no longer applies (the listing is gone, or the seller is now me), it's cancelled with a toast.

---

## J1. Find and contact a seller (P1 Guest → P2 Buyer)

**Entry points:** app launch → Browse · Universal Link `/listings/[id]` (shared from web or iMessage) · `marketplace://listings/[id]` (dev) · Favorites tab · seller profile.

| # | User | Screen | System / API |
|---|---|---|---|
| 1 | Opens the app | SYS-01 → BRW-01 | No login wall. `GET /health` (warm-up), `GET /listings?sort=newest&limit=20&offset=0`. Facets `GET /categories` and `GET /listings/cities` load lazily. |
| 2 | Types "bike" | BRW-01 search bar | 300 ms debounce → `GET /listings?q=bike…`. Result count "N listings". |
| 3 | Taps **Filters** | BRW-02 sheet (medium detent) | Draft filters: category, city, min/max price, sort. **Apply** → refetch. Active filters show as removable `Chip`s under the search bar. |
| 4 | Scrolls | BRW-01 | `onEndReached` → `offset += 20`. Results are de-duplicated by `id` (unstable sort, backend §2). |
| 5 | Taps a card | BRW-03 | `GET /listings/:id`. Swipes photos; tapping one opens BRW-04 (pinch to zoom). |
| 6 | Taps the seller | BRW-05 → BRW-06 | `GET /users/:id`; "See all listings" → `GET /listings?userId=…`. |
| 7 | Taps **Message seller** | AUT-01 sheet (guest) | Intent `openChat(listingId, sellerId)`. Logs in (see J6). |
| 8 | (resumed) | INB-02 pushed in the **Browse** stack | `GET /messages/:l/:o` (empty), `GET /users/:o`, `GET /listings/:l`. Empty state `copy:chat.empty`. |
| 9 | Sends "Is it still available?" | INB-02 | Optimistic bubble → `POST /messages/:l/:o` → "Sent". |

**Success:** the message is delivered, the conversation shows in Inbox, and the buyer can go Back to the listing.

| Edge | What happens |
|---|---|
| E1 at launch | Cached results (if any) + `OfflineBanner`. Otherwise `ErrorState` `copy:offline.full`, with auto-retry on reconnect. |
| E9 | Skeleton grid, then `copy:coldStart` after 4 s. |
| E4 no results | `copy:browse.noResults` + **Clear filters** (if any are active) or "Try a different search". |
| E7 deep link to a deleted listing | BRW-03 shows `copy:gone.listing` + **Browse listings**. A non-UUID id never hits the API. |
| Seller profile 404 | `copy:gone.profile`. |
| Min > max in filters | Inline `copy:filters.minMax`. **Apply** is disabled (fixes web gap §3). |
| "12,50" typed as price | Accepted. Locale-aware parsing (fixes web `NaN`, §12). |
| After login the seller is **me** | The intent is cancelled with toast `copy:toast.ownListing`. The detail re-renders with owner actions. |
| E6 banned at login | SYS-02 instead of resuming. |
| E2 at send | Re-auth sheet. The text stays in the `Composer`, and the send replays. |
| Send fails | Bubble shows `copy:chat.notSent` ("Not sent · Tap to retry"). |
| Listing deleted while chatting | Send → FK 500 / listing 404 → banner `copy:chat.listingGone`. The composer is disabled. |
| Seller is blocked (**Proposed**) | Their listings are hidden from Browse. A deep link shows `copy:block.youBlocked` + **Unblock**. |
| E11 | Replies arrive by polling or pull to refresh. |

---

## J2. Sell an item (P3 Seller)

**Entry points:** Sell tab → **List an item** · Sell tab empty state CTA · Profile → My listings (switches to the Sell tab) · guest → auth sheet → resume `sell()`.

| # | User | Screen | System / API |
|---|---|---|---|
| 1 | Taps **List an item** | SEL-02 (modal page sheet, full height) | `GET /categories`. City is prefilled from the **fresh** `user.city` (fixes the stale prefill, §4.2). |
| 2 | Taps **Add photos** | Action sheet: Take photo / Choose from library | Library: PHPicker, **no permission prompt**, `selectionLimit = 5 − n`. Camera: PRM-01 explainer the first time, then the OS prompt. |
| 3 | Arranges photos | `PhotoPicker` | Tap to set **Main** (web parity). × removes. HEIC is accepted. |
| 4 | Fills in the fields | `FormField`s | Title ≥ 3, Category (SEL-04 picker), Price > 0 (decimal pad, "€"), City (suggestions from `GET /listings/cities`), Description ≥ 20 with a counter. Notice line `copy:sell.prohibitedNotice` + link to INF-04 (**Proposed**). |
| 5 | Taps **Publish** | SEL-02 progress state | Validate → **compress** each photo (longest edge 1280 px, JPEG 0.72; mirrors web §7) → `POST /uploads` × n in order (field `file`) → **one** `POST /listings {title, description, price, city, categoryId, images:[{url, position}]}` → 201 `{id}`. |
| 6 | — | BRW-03 for the new listing (pushed in the Sell stack) | Success haptic. Toast `copy:toast.listingCreated` with **Share**. Feed and Selling caches are invalidated. |

**Success:** the listing is live, photos are in the chosen order, and there are **no duplicates and no photo-less orphan listings** (fixes §2.4 / §13.3).

| Edge | What happens |
|---|---|
| Guest | Auth sheet → resume to SEL-02. |
| E3 | Inline errors with web copy. "Please choose a category" scrolls to the picker. |
| A photo can't be decoded | Thumbnail flagged `copy:photo.unreadable`. It's excluded until removed. |
| E5 camera denied | Alert with **Open Settings** / **Choose from library**. If camera access is restricted (MDM / Screen Time), there's no Settings button. |
| Upload of photo *k* fails (network/5xx) | Stops. Photo *k* shows "Upload failed · Retry". Photos already uploaded are **kept**. The button becomes **Retry**. **No listing is created yet.** |
| 507 storage full | Banner `copy:upload.storageFull`. The user can remove photos and publish without them. |
| `POST /listings` fails | Photos stay uploaded. Banner `copy:sell.publishFailed`. **Retry** re-sends the same body. |
| Timeout after the request was sent (ambiguous) | Before retrying, check `GET /listings?userId={me.id}&sort=newest&limit=5` (the session user's UUID; the API has no `me` alias and a non-UUID `userId` returns 500) for the same title + price created in the last 10 min. If found, treat it as success (lead decision 8). |
| Content filter rejects the title or description (**Proposed**) | 400 `code:"CONTENT_REJECTED"` + `field` → inline error on that field. Photos are kept. |
| Cancel with changes | Action sheet `copy:sell.discard` → on Discard, `DELETE /uploads {urls}` for anything uploaded (best-effort). Swipe-to-dismiss is blocked while the form is dirty. |
| App killed mid-upload | Uploaded URLs are persisted locally and cleaned up with `DELETE /uploads` on next launch. The form itself isn't persisted in v1 (**assumption**). |
| E2 during upload | The re-auth sheet stacks over the modal. The form is kept, and the flow resumes from the failed step. |
| E1 | **Publish** disabled with `copy:offline.action`. The form is kept. |
| E9 | The progress label adds `copy:coldStart`. |
| E6 | SYS-02 replaces everything. The draft is lost (acceptable). |

---

## J3. Manage my listings (P3 Seller)

**Entry points:** Sell tab list · long-press own card (Share / Edit / Delete) · BRW-03 as owner (toolbar ⋯) · Profile → My listings.

| # | Task | Screen | API |
|---|---|---|---|
| 1 | See my listings | SEL-01 | `GET /listings?userId={me.id}&sort=newest&limit=20&offset=N` (the session user's UUID; paginated, unlike the web, §2.7) |
| 2 | Edit | BRW-03 ⋯ → SEL-03 (modal) | `GET /listings/:id`, `GET /categories` → upload **new** photos only (`POST /uploads`) → `PUT /listings/:id` with **all** fields plus the full `images` array (full replacement, backend §1.2) → `DELETE /uploads {removed urls}` (best-effort) → toast `copy:toast.listingUpdated` |
| 3 | Delete | ⋯ → Alert `copy:listing.deleteConfirm` | `DELETE /listings/:id` → `DELETE /uploads {urls}` (best-effort) → toast `copy:toast.listingDeleted` → pop. The item is removed from every cache. |
| 4 | Share | ⋯ / long-press → share sheet | Web URL `https://<web-host>/listings/:id` (also the Universal Link) |
| 5 | Mark as sold | — | **Deferred.** `PUT` accepts `status`, but no endpoint **returns** it (backend §1.2, gap #19). On the roadmap (lead decision 6). |

**Success:** the change is visible on the detail page and in lists straight away. No false error toasts.

| Edge | What happens |
|---|---|
| E4 | `copy:sell.empty` + **List an item**. |
| Edit 404 | The sheet closes with toast `copy:gone.listingAlready`. |
| Edit 403 | `copy:listing.noPermission`. |
| `PUT` fails | New uploads are kept for the retry. Cancel → `DELETE` the new uploads. |
| Cleanup `DELETE /uploads` fails | **Not shown to the user** (the listing *was* saved; fixes §2.5); logged. |
| Delete 404 | Treated as success: "already removed". |
| E1 / E2 / E9 / E10 | Per the catalogue. Save and Delete are disabled offline. |
| Dirty edit cancelled | Discard confirm (same as J2). |
| Admin deleting someone else's listing | Allowed. The R2 files stay orphaned because `DELETE /uploads` only removes the caller's own files (backend §1.2). Backend issue, no UI. |

---

## J4. Manage favorites (P2 Buyer)

**Entry points:** heart on `ListingCard` or BRW-03 · long-press card → **Favorite** · Favorites tab · Universal Link `/favorites`.

| # | User | Screen | API |
|---|---|---|---|
| 1 | Taps the heart | any card / detail | Selection haptic. Fills **optimistically** → `POST /favorites/:id` (idempotent). Un-heart → `DELETE /favorites/:id`. |
| 2 | Opens Favorites | FAV-01 | `GET /favorites` → ids (newest first) → `GET /listings?ids=<next 20 ids>&limit=20` per page. Rendered in favourites order. Refreshes on tab focus. |
| 3 | Un-hearts in the list | FAV-01 | The row animates out. Toast `copy:toast.favRemoved` with **Undo** (**assumption**). |

**Success:** the heart state is consistent across Browse, detail and Favorites, and matches the server after refresh.

| Edge | What happens |
|---|---|
| Guest taps the heart | Auth sheet → resume → the favourite is applied, toast `copy:toast.favAdded`. |
| Guest opens the tab | `copy:fav.guest` + **Log in** (web "soft auth", §2.8). |
| E4 | `copy:fav.empty` + **Browse listings**. |
| Toggle fails | Rollback, error haptic, toast `copy:toast.favFailed`. |
| Listing gone (FK 500 on `POST`) | Rollback + `copy:gone.listing`. |
| E1 | The heart doesn't toggle. Toast `copy:offline.action`. |
| Rapid toggles | Serialized per listing; the last tap wins. |
| Favourited listing deleted later | Disappears (DB cascade). |
| Listing marked sold or removed in the DB | Still shown: the API has no `status` (gap #19). |
| E2 | Re-auth sheet → replay the toggle. |
| Seller blocked (**Proposed**) | Their listings are hidden from Favorites. |

---

## J5. Chat (P2 / P3)

**Entry points:** **Message seller** (BRW-03) · Inbox row · Universal Link `/messages/[listingId]/[otherId]` · push notification (**Roadmap**).

| # | User | Screen | API / realtime |
|---|---|---|---|
| 1 | Opens Inbox | INB-01 | `GET /messages/conversations`. Tab badge = number of conversations with unread messages (web parity), from `GET /messages/unread` aggregated by `listing_id::sender_id`. |
| 2 | Opens a row | INB-02 (pushed in the Inbox stack, tab bar stays visible) | In parallel: `GET /messages/:l/:o`, `GET /users/:o`, `GET /listings/:l`. If anything to me is unread → `PATCH /messages/:l/:o/read` → badge −1. |
| 3 | Sends | `Composer` | Optimistic `ChatBubble` "Sending…" → `POST /messages/:l/:o` → 201 → "Sent". Light impact haptic. |
| 4 | Other person reads it | — | WS `message:read {listingId, readerId}` → the last own bubble shows "Seen". |
| 5 | Receives a reply | INB-02 open | WS `message:new` (receiver = me, sender = other, same listing) → append → `PATCH …/read` (only while the screen is focused and the app is in the foreground). |
| 6 | Receives a reply elsewhere | any | Inbox row turns bold, badge +1. In-app toast `copy:toast.newMessage` (tap to open) when not in that thread (**assumption**). |
| 7 | Deletes the chat | INB-01 swipe or INB-02 ⋯ | Alert `copy:chat.deleteConfirm` (web copy) → `DELETE /messages/:l/:o` → row removed, toast `copy:toast.chatDeleted`. |
| 8 | Reports a message (**Proposed**) | long-press a received bubble → **Report** | RPT-03 → proposed `POST /messages/:messageId/reports {reason}`. |

**Success:** replies show within about 1 s (WS) or 10 s (polling fallback), read state is accurate, and the badge matches the inbox.

| Edge | What happens |
|---|---|
| Guest opens Inbox | `copy:inbox.guest` + **Log in**. |
| E4 | Inbox `copy:inbox.empty` + **Browse listings**. Thread `copy:chat.empty`. |
| Send fails / E1 | Bubble `copy:chat.notSent`. Tap → Retry or Delete. No silent queue. |
| Listing deleted | The conversation disappears (cascade). An open thread shows `copy:chat.listingGone` and the composer is disabled. |
| Other user deleted | Header shows "Unknown user". Sending → FK 500 → `copy:chat.userGone`. |
| Deep link with `otherId === me` | Replaced with `/messages` (web parity). |
| E11 | Polling. WS reconnect → refetch the thread and unread (catch-up). |
| Sender's other devices | They don't get `message:new` (backend gap #5). Refetch on focus fixes it. |
| Delete fails | The row is restored, with an error toast (fixes the silent failure, §2.9). |
| Badge stays after deleting an unread chat | `GET /messages/unread` ignores soft-deletes (backend §1.2). Fixed server-side by BC-27 (plan B18). No implicit read receipt (lead decision 9): after the delete the app invalidates `unread`. Until BC-27 ships the badge can over-count, as on the web. |
| Content filter rejects the message (**Proposed**) | The text stays in the `Composer`. Inline error under it with the server message. |
| Very long message | Counter appears near the cap (2,000 chars, **assumption**; the backend has no max). |
| Counterpart blocked (**Proposed**) | The thread is hidden from Inbox. A deep link shows `copy:block.youBlocked` + **Unblock**. |
| E2 / E6 / E9 | Per the catalogue. |

---

## J6. Account lifecycle: sign up → verify → log in → reset password → profile → log out → delete

### J6a. Sign up and verify

| # | User | Screen | API |
|---|---|---|---|
| 1 | **Create account** (from a gated action, Profile or AUT-01) | AUT-02 in the auth sheet | — |
| 2 | Fills in Name, Email, Password, Confirm. The Turnstile widget passes (if enabled). Sees `copy:auth.agree` linking Terms and Privacy (**required**, 5.1.1(i)). | AUT-02 | — |
| 3 | Taps **Create account** | → AUT-03 | `POST /auth/register {email, password, name, turnstileToken?}` → 201 `{user}`, **no tokens** |
| 4 | Sees "Check your email" | AUT-03 | **Open Mail** (`message://`), **Resend** (`POST /auth/verify-email/resend`), **Back to log in** |
| 5 | Opens the email link on the iPhone | Universal Link `/verify-email?token=` → AUT-06 | `POST /auth/verify-email/confirm {token}` → `{user, accessToken, refreshToken}` → **signed in** |
| 6 | — | The sheet dismisses after 1.5 s | Replays the pending intent if it's the same app session. Otherwise shows Browse. |

**Alternatives:** **Continue with Google** → `POST /auth/google {credential}` (already verified, no email step). **Continue with Apple** (**Proposed**, feature flag) → proposed `POST /auth/apple`.

| Edge | What happens |
|---|---|
| E3 | Web rules: name ≥ 2, email (stricter TLD regex), password ≥ 8, confirm matches. |
| 409 | `copy:auth.emailTaken` + **Log in** link (prefills the email). |
| Turnstile not finished / failed / 502 | `copy:auth.turnstileWait` / `copy:auth.turnstileFailed` / `copy:auth.turnstileUnreachable`. The widget resets after every failed submit (tokens are single-use). |
| 429 (5 per hour per IP) | Countdown (E8). |
| 500 after the user row was created (email send failed) | Go to AUT-03 with `copy:auth.emailNotSent` and **Resend**. |
| Link opened on a desktop or in Safari | The web verifies and signs in **there** (backend gap #11). The app user taps **Log in** in AUT-03 (email prefilled). |
| Link expired or used | AUT-06 `copy:verify.invalid` + **Send a new link** (asks for the email). |
| No Universal Links yet (no Apple account) | Links open the website. Same as the desktop case. |

### J6b. Log in

| # | User | Screen | API |
|---|---|---|---|
| 1 | Enters email + password, Turnstile passes | AUT-01 | — |
| 2 | **Log in** | AUT-01 | `POST /auth/login {email, password, turnstileToken?}` → tokens to Keychain → `GET /favorites`, `GET /messages/unread`, WS reconnect with the token |
| 3 | — | The sheet dismisses | Replays the intent, or stays where the user was |

| Edge | What happens |
|---|---|
| 401 | `copy:auth.badCredentials`, plus the hint `copy:auth.googleHint` (Google-only accounts have no password, backend §3.8). |
| 403 `EMAIL_NOT_VERIFIED` | `copy:auth.notVerified` + **Resend verification email** → `copy:auth.resent`. Resend errors are **shown**, not swallowed (fixes §2.14). |
| 429 (10 per 15 min, **shared with Google**) | Countdown. |
| Google cancelled | No change and no error. |
| Google 401 / 403 | `copy:auth.googleFailed` / `copy:auth.googleUnverified`. |
| Logged-in user opens `/login` or `/register` (deep link) | Redirected to `/profile`. Guest-only screens (fixes §1.1). |
| E6 | SYS-02. |
| E9 | The button spinner plus `copy:coldStart`. |

### J6c. Forgot / reset password

| # | User | Screen | API |
|---|---|---|---|
| 1 | **Forgot password?** | AUT-04 | `POST /auth/password-reset/request {email}` → 204 → `copy:forgot.sent` (generic, no enumeration) |
| 2 | Opens the link | Universal Link `/reset-password?token=` → AUT-05 | — |
| 3 | New password + confirm | AUT-05 | `POST /auth/password-reset/confirm {token, password}` → 204 |
| 4 | — | AUT-05 success → AUT-01 | `copy:reset.done`. **Not** signed in (API). All refresh tokens are revoked, so if this device had a session, it's cleared locally now. |

**Logged-in variant:** Settings → **Change password** → Alert `copy:settings.changePasswordConfirm` → `POST /auth/password-reset/request {email: user.email}` → toast `copy:toast.resetSent`.

| Edge | What happens |
|---|---|
| Missing or invalid token / 400 | `copy:reset.invalid` + **Request a new link**. |
| Password < 8 / mismatch | Inline (web copy). |
| 429 (shared with resend, 5 per hour) | Countdown. |
| 500 (email failed) | `copy:forgot.sendFailed`. |

### J6d. Profile upkeep

| Task | Screen | API | Edge |
|---|---|---|---|
| Edit name / city | PRO-02 | `PATCH /users/me {name, city \| null}` → **merge into the auth user** (fixes §4.2) → toast `copy:toast.profileUpdated` | Name < 2 → inline. A blank city clears it. |
| Change avatar | PRO-02 → action sheet: Take photo / Choose photo | Compress (1024 px, JPEG 0.8, **assumption**; the web uploads raw, §7) → `POST /uploads` → `PATCH /users/me {avatarUrl}` → `DELETE /uploads {urls:[old]}` (best-effort, R2 only) | There's **no "Remove photo"**: the API can't clear `avatarUrl` (backend §1.2). E5 applies. |

### J6e. Log out

Profile → **Log out** → action sheet confirm → clear Keychain, caches and the pending intent → WS disconnects (guests don't connect) → `POST /auth/logout {refreshToken}` (best-effort) → Browse as guest → toast `copy:toast.loggedOut`. Works offline (local logout always succeeds).

### J6f. Delete account (5.1.1(v): fully in-app, clear confirm step)

| # | User | Screen | API |
|---|---|---|---|
| 1 | Settings → **Delete account** | PRO-06 | — |
| 2 | Reads what gets deleted (web copy, "can't be undone") | PRO-06 | — |
| 3 | Types `DELETE` in the confirm field (`copy:account.deleteConfirm`, type-to-confirm, lead decision; re-auth is roadmap), then taps **Delete account** | PRO-06 | `DELETE /users/me` → 204 |
| 4 | — | Browse (guest) | Local sign-out, caches cleared, toast `copy:toast.accountDeleted`. If the account is Apple-linked, the backend revokes the Apple token (**Proposed**, backend work). |

| Edge | What happens |
|---|---|
| E1 | Button disabled. |
| E2 | Re-auth sheet → retry. |
| 500 (incl. > 1000 files, backend gap #24) | `copy:account.deleteFailed` with the support email. Nothing is cleared locally. |

---

## J7. Moderation (P4 Admin)

**Entry points:** Profile → **Moderation** row (badge = unseen listing reports + unseen user reports) · dot on the Profile tab · `/admin` deep link (in-app or custom scheme; excluded from Universal Links, see navigation-map) · WS `report:new` refreshes the counts.

| # | Task | Screen | API |
|---|---|---|---|
| 1 | Open | ADM-01 segment **Listings** | `GET /admin/reports` |
| 2 | Review a listing's reports | ADM-02 | `GET /admin/reports/:listingId` → `PATCH /admin/reports/:listingId/seen` (optimistic) |
| 3a | Remove the listing | **Open listing** → BRW-03 → Delete (admin) | `DELETE /listings/:id` |
| 3b | Dismiss reports | Alert `copy:admin.dismissListingConfirm` (web copy) | `DELETE /admin/reports/:listingId` → toast `copy:toast.reportsDismissed` |
| 4 | Find a user | ADM-01 segment **Users**, scope All / Reported / Banned | `GET /admin/users?filter=all\|banned&limit=20&offset=N`. Search ≥ 2 chars, 300 ms → `GET /admin/users/search?q&filter`. Reported scope → `GET /admin/user-reports` |
| 5 | Review a user's reports | ADM-03 | `GET /admin/user-reports/:id` → `PATCH …/seen`. Dismiss → `DELETE /admin/user-reports/:id` |
| 6 | Ban / Unban | BRW-05 (admin section) | Alert `copy:admin.banConfirm` (**new**: the web has no confirm) → `PATCH /users/:id/role {role:"banned"\|"user"}` → toast `copy:toast.banned` / `copy:toast.unbanned` |
| 7 | Review reported messages (**Proposed**) | ADM-01 segment **Messages** → ADM-04 | Proposed `GET /admin/message-reports`, `GET /admin/message-reports/:id`, `PATCH …/seen`, `DELETE …` |

**Success:** unseen count reaches 0, every action is confirmed, and nothing fails silently.

| Edge | What happens |
|---|---|
| Non-admin deep link to `/admin*` | Toast `copy:admin.noAccess` → `/listings` (web parity, using `replace`). |
| Guest deep link | Auth sheet → re-check the role. |
| 403 `Admin access required` (role changed) | Leave Moderation and refresh the user. |
| Dismiss fails | The row stays, with an error toast (fixes §2.12's silent failure). |
| Mark-seen fails | The badge count is restored and the failure logged. It retries on next open. |
| Ban takes effect late | The confirm copy says so: the user is suspended at their app's next check (up to about 15 min; backend §3.1 / gap #13). |
| Report target gone | `copy:admin.targetGone` (web: "This listing/user is no longer available."). |
| E4 | `copy:admin.noReportedListings`, `copy:admin.noUsers`, `copy:admin.noBanned`, `copy:admin.noReportedUsers`, `copy:admin.noReportedMessages`. |
| Search < 2 chars | Hint `copy:admin.searchMin`. |

---

## J8. Report and block (P2 / P3)

**Entry points:** listing ⋯ / long-press card → **Report** · profile ⋯ · chat ⋯ · inbox row long-press · received bubble long-press (**Proposed**) · **Block** from profile, chat header and listing ⋯ (**Proposed**).

| # | Task | Screen | API |
|---|---|---|---|
| 1 | Report a listing | RPT-01 (form sheet) | `POST /listings/:id/reports {reason}`. Reason must be exactly `illegal` \| `scam` \| `inappropriate` \| `other` (backend gap #25). |
| 2 | Report a user | RPT-02 | `POST /users/:id/reports {reason}`. Reasons `harassment` \| `scam` \| `fake_profile` \| `other` (web parity). |
| 3 | Report a message (**Proposed**) | RPT-03 | Proposed `POST /messages/:messageId/reports {reason}` |
| 4 | After reporting a user, listing seller or message sender | The success state in the sheet | `copy:report.thanksListing` / `thanksUser` / `thanksMessage` + **Block {name}** (**Proposed**) + **Done** |
| 5 | Block (**Proposed**) | Alert `copy:block.confirm` | Proposed `POST /users/:id/block` → that user's listings, conversations and messages are hidden → toast `copy:toast.blocked` |
| 6 | Unblock (**Proposed**) | PRO-04 or their profile ⋯ | Proposed `DELETE /users/:id/block` |

**Success:** the report is acknowledged in the sheet with a success haptic, and blocked content disappears straight away.

| Edge | What happens |
|---|---|
| Guest | Auth sheet → resume into the sheet. |
| 409 already reported | **Info** (not error) toast `copy:report.already` (web parity). |
| Own listing or profile | Report and Block are **hidden**, not dimmed (HIG context menus). |
| E1 / E10 | Submit disabled, or an error toast. The reason selection is kept. |
| Opening a blocked user's content via deep link | `copy:block.youBlocked` + **Unblock** / **Back**. |
| A blocked user messages me | The server should reject it (proposed contract). The client hides it anyway. |
| Block without backend support | Not shippable: blocking must work across devices. Decided: `GET /users/me/blocks` and server-side filtering (lead decision 12, plan B14). |
