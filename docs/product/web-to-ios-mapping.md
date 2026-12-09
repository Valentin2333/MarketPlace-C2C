# Web → iOS mapping

> Every web route and feature from `docs/discovery/frontend.md` mapped to its iOS screen(s).
>
> **Status values:**
> - **Kept:** same feature, native pattern.
> - **Merged:** folded into another screen.
> - **Split:** one web surface becomes several iOS ones.
> - **Added:** new on iOS.
> - **Dropped:** not carried over.
> - **Deferred:** later, blocked by the API or an account.
>
> "Fixed" in the Reason column means a web bug from frontend §13.3 isn't copied.

## Summary

| Status | Rows |
|---|---|
| Kept | 92 (many are marked "Fixed") |
| Merged | 5 |
| Split | 4 |
| Added | 24 (8 of them tied to **Proposed** items) |
| Dropped | 17 (3 are out of scope by decision 9) |
| Deferred | 2 (mark as sold, push) |

## 1. Routes

| Web route (frontend §1.1) | iOS | Status | Reason |
|---|---|---|---|
| `/` → `/listings` | SYS-04 redirect | Kept | Same URL behaviour (decision 2). |
| `/listings` (+ `q, category, city, min, max, sort`) | BRW-01 Browse tab + BRW-02 Filters sheet | Kept | Browse-first. Query params preserved in the URL. |
| `/listings/:id` | BRW-03 (shared route in every tab) | Kept | Universal Link target. Now has an in-place "gone" state, separate from network errors. Fixed: the web shows "not found" for every error. |
| `/register` | AUT-02 in the auth sheet | Kept | Sheet instead of a page (decision 1). Guest-only. |
| `/login` | AUT-01 in the auth sheet | Kept | Sheet + resume to the pending action. Guest-only redirect added. Fixed §1.1. |
| `/forgot-password` | AUT-04 | Kept | Same. |
| `/reset-password?token=` | AUT-05 (Universal Link) | Kept | Same route (decision 2). Signs out locally on success. |
| `/verify-email?token=` | AUT-06 (Universal Link) | Kept | Same route. Signs in, as on the web. |
| `/profile/:id`, owner mode | PRO-01 Profile tab + PRO-02 Edit profile + PRO-03 Settings + PRO-06 Delete account | Split | The web packs the edit form, Security and Danger zone into one page. iOS splits them into a hub, an edit sheet and Settings. `/profile/<me>` → `/profile`. |
| `/profile/:id`, visitor mode | BRW-05 | Kept | Same, plus a ⋯ menu (Report, Block **Proposed**). |
| `/profile/:id/listings` | BRW-06; owner → the same as SEL-01 | Kept | Paginated now. Fixed §13.3: no unbounded fetch. |
| `/faq` | INF-01 (page sheet) | Kept | Q3 corrected (the web's copy is outdated). |
| `/terms` | INF-02 | Kept | **The owner must fill in the placeholders** before submission. |
| `/privacy` | INF-03 | Kept | Placeholders + missing processors (Turnstile, Google, Apple) must be added. **Required** in-app (5.1.1(i)). |
| `/favorites` | FAV-01 Favorites tab | Kept | Soft auth as on the web. Paginated by id chunks. Fixed: infinite spinner. |
| `/admin` (`tab`, `filter`) | ADM-01 via Profile → Moderation | Kept | Not a tab (decision 3). Segments + scope bar mirror `tab` / `filter`. |
| `/admin/reports/:listingId` | ADM-02 | Kept | Shows `ErrorState` on errors (the web shows empty). |
| `/admin/user-reports/:userId` | ADM-03 | Kept | Same. |
| `/messages` | INB-01 Inbox tab | Kept | Soft auth instead of a redirect. Fixed: infinite spinner. |
| `/messages/:listingId/:otherId` | INB-02 (shared route) | Kept | Universal Link target. `otherId === me` → `/messages` (web parity). |
| `*` 404 | SYS-03 `+not-found` | Kept | SF Symbol instead of 🧭. |
| — | `/sell`, `/sell/new`, `/listings/:id/edit`, `/profile`, `/profile/edit`, `/settings/*`, `/check-email`, `/prohibited-items`, `/admin/message-reports/:id` | Added | New app routes. They don't clash with web routes. |

## 2. Global chrome and app shell

| Web feature | iOS | Status | Reason |
|---|---|---|---|
| Navbar (desktop links) | Native tab bar (NativeTabs, Liquid Glass, minimizes on scroll) | Merged | iOS primary navigation pattern (HIG tab bars). |
| Mobile hamburger menu (≤ 768 px) | — | Dropped | Replaced by the tab bar. |
| "+ Sell" button (always visible) | **Sell** tab (SEL-01) + **List an item** → SEL-02 | Split | The tab navigates to the seller's section; creating is a modal from there (HIG: tabs aren't actions). See navigation-map §1. |
| Favorites count badge | — | Dropped | HIG: badges are for critical info only. A total count isn't. |
| Messages unread badge | Inbox tab badge | Kept | Same semantics (number of conversations with unread messages). |
| "Admin Panel" link + amber badge | Profile → **Moderation** row with `Badge`, plus a dot on the Profile tab | Merged | Decision 3. |
| Theme toggle (default dark, `localStorage`) | Follows the **system** by default + Settings → Appearance (System / Light / Dark) | Kept | The web ignores `prefers-color-scheme`. iOS should follow the system (HIG colour), with a manual override as requested. |
| Footer (brand blurb, Help & Legal links, ©) | Settings → **Help & About**, Profile guest rows, auth sheet footer links | Merged | No footers in native apps. Links must stay reachable (1.2 contact info, 5.1.1(i) privacy). |
| "← Back to MarketPlace" on info pages | **Done** button on page sheets | Dropped | Native dismissal. |
| `ScrollToTop` on route change | — | Dropped | The native stack keeps per-screen scroll. A tab re-tap scrolls to the top. |
| Scroll restoration (`listCache`, `scrollPositions`, `history.scrollRestoration`) | Native stack state + query cache | Dropped | Native navigation keeps screens alive, so the web workaround isn't needed (frontend §13.2). |
| Module caches (`listCache`, `facetsCache`) | Query cache keyed by the filter query | Kept | Same idea. Facets are invalidated after a create or edit. Fixed §4.2. |
| `RobotCheckGate` (on-load Turnstile, sessionStorage) | — | Dropped | Decision 5: it protects nothing server-side (backend §1.2). |
| `BanGate` (blank until ready) + `BannedPage` | SYS-01 splash + SYS-02 Account suspended | Kept | Decision 4. The splash replaces the blank screen. Same copy and Log out, plus **Contact support** (mailto, lead decision 15). |
| `ErrorBoundary` / `RouteErrorBoundary` / `ErrorFallback` | Root and per-route error boundaries with `ErrorState` + **Try again** | Kept | "Go to Browse" uses a navigation reset, not a full reload. |
| `ToastProvider` (4 s, bottom-right) | Native-feel toast above the tab bar + haptics | Kept | Same 4 s. Announced to VoiceOver. |
| `ConfirmModal` | Native `Alert` (destructive style) | Kept | Platform pattern. Same copy. |
| Escape closes modals/drawer | Swipe-down / Cancel | Dropped | No keyboard Escape on iPhone. |
| Body scroll lock on modals | — | Dropped | Not needed natively. |
| `:hover` lifts, `title=` tooltips | Pressed states, visible labels, context menus | Dropped | No hover on touch. Nothing on the web was hover-only (frontend §8). |
| Emoji as icons (📍 💬 🚩 🖼️ 📦 ✉️ ✅ ⏳ ⚠️ 🚫 🧭) | SF Symbols (fallback icon set on web) | Dropped | HIG. Emoji have no accessible labels. One emoji is kept in copy ("Say hello 👋"). |
| Glassy blur (`backdrop-filter`) everywhere | Liquid Glass **only** on bars, sheets and floating controls. Content uses standard materials. | Kept | HIG materials: "Don't use Liquid Glass in the content layer." |
| BrandMark SVG + "MarketPlace" wordmark | App icon (layered, Icon Composer) + splash mark | Kept | research §6 (app icon). |
| `<title>marketplace-c2c` | App display name "MarketPlace" | Dropped | Leftover package name. |
| Inter + DM Mono via Google Fonts | Design-system decision. Recommend SF Pro for UI text (Dynamic Type) with Inter optional for display. | Merged | HIG typography: custom fonts must support Dynamic Type. |
| Hard-coded colours outside tokens (frontend §9.3) | One native token map from §9.2 | Dropped | Fixed: the hard-coded values aren't copied. |

## 3. Browse and listing detail

| Web feature | iOS | Status | Reason |
|---|---|---|---|
| Search box (300 ms debounce, `%,()` stripped) | Native header search bar, same debounce and sanitising | Kept | The backend doesn't escape `%`/`_` (backend §1.2). |
| Filters drawer (draft, Apply, Clear, count label) | BRW-02 form sheet (medium/large) + active-filter chips + dot badge on the Filters button | Kept | **Reset** clears the filters only. "Clear all" in the chip row also clears the search. Fixed: the web's Clear doesn't close the drawer and doesn't clear the search. |
| Min/max price (no min ≤ max check) | Same fields + inline min ≤ max validation | Kept | Fixed §3. |
| Sort chips (4 options) | Sort section in Filters | Kept | Same values. |
| "N listing(s)" count | Same, under the search bar | Kept | `total` at offset 0. |
| Infinite scroll (`IntersectionObserver`, 10) | List `onEndReached`, page size 20, dedupe by id | Kept | A load-more error no longer replaces the grid. Fixed §2.1. |
| "New listings just came in — tap to refresh" banner (WS `listing:new`) | Floating "New listings" pill (glass control) under the search bar | Kept | Same trigger and action. |
| Loading / error / empty states | `Skeleton` / `ErrorState` / `EmptyState` (+ offline, cold start) | Kept | Decision 7. |
| `ListingCard` (4:3, 2-line title, price, city, heart) | `ListingCard` in a 2-column `ListingGrid` | Kept | |
| — | Long-press card → **Favorite / Share / Report** (own: Share / Edit / Delete) | Added | Decision 8, context menus. |
| `FavoriteButton` (toast for guests) | Heart → auth sheet for guests → resume | Kept | Decision 1. |
| Detail gallery (arrows, thumbnails, no swipe or zoom) | Swipe carousel + BRW-04 full-screen viewer with pinch zoom | Split | Native photo expectations. |
| Category pill, title, price, city · date, description | Same | Kept | Dates use the device locale. |
| Seller card → profile ("Unknown seller", "Unnamed user") | Same | Kept | Same fallbacks. |
| "💬 Message seller" (guest → `/login`) | **Message seller** button + compact toolbar **Message** when scrolled | Kept | Auth sheet + resume. |
| "🚩 Report listing" → modal | ⋯ → Report → RPT-01 form sheet | Kept | Same reasons and codes. Success inside the sheet. |
| Owner Edit / owner-or-admin Delete | ⋯ menu: Edit (owner), Delete (owner/admin) | Kept | |
| Back = history or `/listings` | Native back. Deep links get a Browse back stack. | Kept | |
| — | Share listing (share sheet with the web URL) | Added | Decision 8. |
| — | "See all listings by {name}" on public profiles (`/profile/:id/listings`) | Added | The public route exists; the web only links it for the owner. Matches the FAQ promise. **Agreed** (lead decision 10). |

## 4. Selling

| Web feature | iOS | Status | Reason |
|---|---|---|---|
| CreateListingModal (from the Navbar) | SEL-02 page sheet from the Sell tab | Kept | |
| Create = `POST` without images → upload → `PUT` | **Upload photos first → one `POST /listings` with `images`** + per-photo retry + duplicate check | Kept | Fixed §2.4 (orphans, duplicates). Decision 7. |
| Dropzone + drag & drop + hidden file input | **Add photos** → Take photo / Choose from library (PHPicker) | Dropped | No drag & drop on iPhone. |
| — | Camera capture | Added | Native capability. Permission flow in permissions.md. |
| Max 5 photos (extras silently dropped) | Picker `selectionLimit = 5 − n`, "n/5" | Kept | Fixed: no silent truncation. |
| Tap a thumbnail to set Main; × to remove | Same | Kept | |
| Canvas compression (1280 px, JPEG 0.72; HEIC fallback to raw) | `expo-image-manipulator`, same settings; HEIC converted | Kept | Fixed: HEIC uploads (frontend §7). |
| Category chips | Category row → SEL-04 picker sheet | Kept | Scales to many categories. |
| Price `type=number` (comma → NaN) | Decimal pad, locale-aware parsing | Kept | Fixed §12. |
| City prefilled from stale `auth.user.city` | Prefilled from the fresh user | Kept | Fixed §4.2. |
| Escape skips the form reset (leaks object URLs) | Guarded dismiss + discard confirm + upload cleanup | Kept | Fixed §2.4. |
| EditListingModal (re-fetch, upload new, `PUT`, delete removed; cleanup error shown as failure) | SEL-03, the same sequence, cleanup failures logged only | Kept | Fixed §2.5. |
| Listing delete + best-effort `DELETE /uploads` | Same, via Alert | Kept | |
| — | Sell tab "Your listings" (SEL-01) | Added | Home for J3, so own listings aren't only on `/profile/:me/listings`. |
| — | "What you can't sell" notice in the form + INF-04 | Added | **Proposed** (1.4.3, 1.1.3). |
| — | Content filter on title/description (server, inline error) | Added | **Proposed** (1.2). |
| — | Mark as sold | Deferred | The API doesn't return `status` (backend gap #19). |

## 5. Favorites, messages and realtime

| Web feature | iOS | Status | Reason |
|---|---|---|---|
| FavoritesPage (single `ids=` call, no error state) | FAV-01, 20-id pages, error and offline states, Undo toast | Kept | Fixed §2.8. |
| Optimistic favourite toggle + rollback | Same + selection haptic + per-listing serialisation | Kept | |
| MessagesPage inbox rows (thumbnail, name, date, title, "You: ", unread pill, trash) | INB-01 rows, swipe to delete, long-press menu | Kept | |
| Inbox refetch on every WS `message:new` | Debounced refetch on WS, focus and foreground | Kept | |
| Delete chat (unchecked response) | Same copy, response checked, row restored on failure | Kept | Fixed §5.1. |
| ChatThreadPage header (avatar, name, listing thumbnail/title, trash) | INB-02 header + listing card + ⋯ menu | Kept | |
| Bubbles, timestamps, "Sent"/"Seen" under the last own message | Same | Kept | |
| Composer: Enter sends, Shift+Enter newline, no auto-grow | Return = newline, **Send** button, grows to 5 lines | Dropped | Enter-to-send isn't a mobile pattern. Auto-grow added. |
| Send without optimistic UI | Optimistic bubble with Sending / Failed · Retry | Added | Never a silent failure. Offline handling. |
| Auto-scroll to the bottom | Inverted list | Kept | |
| WS `message:new` / `message:read` | Same events. Mark read only when focused + foreground. | Kept | |
| WS duplicate-socket race | One socket, old listeners removed | Kept | Fixed §6. |
| `UnreadProvider` refetch on every route change | Refetch on focus, foreground, WS reconnect | Kept | Native lifecycle. |
| — | Report a message (long-press a received bubble) | Added | **Proposed** (1.2); new endpoint. |
| — | Block user (profile, chat, listing ⋯, inbox long-press) + Settings → Blocked users | Added | **Proposed** (1.2; research says MUST); new endpoints. |
| — | Polling fallback when WS is unavailable | Added | Backend gap #2 may block native WS. |
| — | Push notifications for new messages + pre-permission + Settings toggle | Deferred | **Roadmap** (decision 6). Needs APNs (paid account) and backend gap #6. Hidden until shipped (2.5.19). |

## 6. Auth and account

| Web feature | iOS | Status | Reason |
|---|---|---|---|
| Auth card + `AuthHeader` on full pages | Auth sheet with its own stack | Kept | Decision 1. |
| Login form + rules | AUT-01, same rules | Kept | |
| Register form + rules (stricter email regex) | AUT-02, same rules + Terms/Privacy agreement line | Kept | Privacy link on sign-up (5.1.1(i)). |
| `justRegistered` banner on `/login` | AUT-03 "Check your email" (Open Mail, Resend, Back to log in) | Split | A dedicated next step is clearer on mobile. |
| `EMAIL_NOT_VERIFIED` + resend (errors swallowed) | Same; resend errors shown | Kept | Fixed §2.14. |
| `friendlyAuthError` (Register only; Supabase-era strings) | One error map for every auth screen, keyed on the current backend messages | Merged | Fixed §13.3 inconsistency. |
| Turnstile widget on login/register | Inline WebView widget (native), normal widget (web). Skipped when off. | Kept | Decision 5. |
| Google button (GIS, forced English, light) | Native Google Sign-In ("Continue with Google") | Kept | Backend audience must match (gap #7). |
| — | Sign in with Apple, above Google, at least the same size | Added | **Proposed**, build-time flag until a paid account exists (decision 6, 4.8). The flag must be on for review builds (2.5.19). |
| Profile edit form (name, city) | PRO-02 sheet; auth user refreshed | Kept | Fixed §4.2. |
| Avatar upload (raw, ≤ 5 MB, no compression) | Camera or library → compressed upload. No "Remove" (API limit). | Kept | Fixed: large iPhone photos. |
| Security: "Change password via email" | Settings → Change password (Alert → email) | Kept | Moved. |
| Log out (Profile; Banned page full reload) | Profile → Log out (confirm); SYS-02 Log out; navigation reset | Kept | |
| Danger zone: Delete account | Settings → Delete account (PRO-06) + type-to-confirm (`DELETE`) | Kept | 5.1.1(v): in-app with a clear confirm step. Re-auth before deletion is roadmap (lead decision). |
| Token storage in `localStorage` | Keychain (`expo-secure-store`, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, lead decision) | Kept | Cleared on the first launch after reinstall. |
| Single-flight refresh, retry once on 401 | Same + proactive refresh + re-auth sheet + resume | Kept | Fixed: the web leaves `user` set after a failed refresh. |
| Logout clears local state first | Same | Kept | |
| No guest-only redirect on `/login` / `/register` | Guest-only routes | Added | Fixed §1.1. |
| — | Splash during restore; cached user for fast start | Added | Decision 4. |
| — | SYS-05 Update required (blocks an app version below `GET /config` `minSupportedAppVersion`) | Added | Lead decision (forced update), ADR 0018. The web has no equivalent: it always serves the latest bundle. |
| — | Universal Links for email and shared links | Added | Decision 2. Needs a paid account and the AASA file. |

## 7. Moderation

| Web feature | iOS | Status | Reason |
|---|---|---|---|
| AdminPanel tabs "Reported listings" / "Users" | ADM-01 segmented control Listings / Users (/ Messages **Proposed**) | Kept | Native segmented control. |
| Users filter pills All / Reported / Banned | Search bar scope bar | Kept | HIG: scope bar for defined categories. |
| Users infinite scroll (10) + email search (≥ 2 chars, 300 ms) | Same (page size 20); search fixed at 20 results | Kept | |
| Ban / Unban (no confirmation) | Confirm Alert with honest timing copy | Kept | Fixed §2.11. |
| Delete report (dismiss) with confirm (unchecked response) | Swipe or toolbar → confirm → checked response | Kept | Fixed §2.12. |
| Report details + mark seen (unchecked) | ADM-02 / ADM-03; mark-seen failures restore the badge | Kept | Fixed §5.1. |
| `ReportsProvider` / `UserReportsProvider` + WS `report:new` | Same realtime refresh + badge | Kept | |
| — | Reported messages queue (ADM-04) | Added | **Proposed** with report message. |

## 8. Formatting, i18n and accessibility

| Web feature | iOS | Status | Reason |
|---|---|---|---|
| `formatPrice` de-DE EUR ("1.200,00 €"); "Price on request" for null | EUR always; number format follows the device locale; "Price on request" kept | Kept | Device-locale format (lead decision 11); `apps/web` keeps de-DE. |
| `formatDate` en-GB; local chat and admin formatters | Device-locale dates; relative times in the inbox | Kept | |
| Mixed British/US spelling | **US English** throughout | Kept | copy-and-tone.md. |
| Hard-coded English, no i18n framework | English only in v1; strings centralised for later i18n | Kept | |
| a11y gaps (no focus ring, no focus trap, unlabeled emoji) | Native focus, VoiceOver labels, Dynamic Type, 44×44 pt targets, Increase Contrast, Reduce Motion / Transparency | Added | HIG accessibility (research §6). |

## 9. Compliance additions (from Apple research)

| Item | iOS | Status | Reason |
|---|---|---|---|
| Published contact info | Settings → Help & About → **Contact support** (`support@marketplace.bg`); FAQ; auth sheet footer | Added | **Required** (1.2). Not proposed. |
| Privacy policy in-app | INF-03 from Settings, Profile and the sign-up screen | Added | **Required** (5.1.1(i)). |
| Prohibited-items policy | INF-04 + notice in the Sell form | Added | **Proposed** (1.4.3, 1.1.3). |
| Objectionable-content filter | Server check → inline error (listings, messages) | Added | **Proposed** (1.2); backend change. |
| Age rating ↔ Terms minimum age (18+) | No UI; owner decision at submission | Added | Open question (research §3.6). |

## 10. Out of scope (decision 9)

| Feature | Status | Reason |
|---|---|---|
| Payments / checkout | Dropped | Offline payment, as on the web. No IAP needed (3.1.3(e)). |
| Ratings / reviews | Dropped | Not on web main. |
| Location permission / "near me" | Dropped | City stays a text field with suggestions (5.1.1(iv)). |
