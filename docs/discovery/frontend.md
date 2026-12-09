# Frontend discovery: MarketPlace C2C web app (input for the Expo iOS rebuild)

**Scope:** `frontend/` only. Read-only review of every file under `frontend/src/` (App, main, global.css, all `components/`, `features/`, `lib/`, every CSS module and test), plus `index.html`, `package.json`, the Vite and Vitest configs, `public/` and `README.md`. I didn't open `.env*` files; env var names below come from the code.

**Stack:** React 19.2, Vite 8, react-router-dom 7 (`BrowserRouter`, declarative `<Routes>`), react-hook-form 7, CSS Modules plus one global stylesheet, TypeScript ~6.0, Vitest 4. There's no data-fetching library, no zod, no i18n library and no UI kit. Deploys to Netlify: `public/_redirects` contains `/* /index.html 200`.

**Env vars read by code:**

| Var | Used at | Effect |
|---|---|---|
| `VITE_API_URL` | `frontend/src/lib/api/client.ts:9`, `frontend/src/lib/auth/authApi.ts:1`, `frontend/src/lib/ws/wsClient.ts:4` | REST base URL. The WebSocket URL is this value with `http` replaced by `ws`. |
| `VITE_GOOGLE_CLIENT_ID` | `frontend/src/components/GoogleSignInButton/GoogleSignInButton.tsx:4` | If unset, the Google button doesn't render. |
| `VITE_TURNSTILE_SITE_KEY` | `frontend/src/components/RobotCheckGate/turnstileScript.ts:1` | If unset, the on-load robot gate and the login/register Turnstile widgets are skipped. |

---

## 1. Route table, gates and provider nesting

### 1.1 Routes (`frontend/src/App.tsx:40-71`)

The app has **no route-guard components**. Every "guard" is a `useEffect` inside the page that calls `navigate()` once `auth.ready` is true. Two consequences:
- The page renders briefly before the redirect.
- `navigate()` pushes instead of replacing, so pressing Back after a redirect lands on the guarded page again and redirects again.

There is also **no guest-only redirect**: a logged-in user can still open `/login` and `/register`.

| Path | Component | Guard (as implemented) | Params | Query / router state | What it shows |
|---|---|---|---|---|---|
| `/` | `<Navigate to="/listings" replace>` (`App.tsx:69`) | public | – | – | Redirect. |
| `/listings` | `features/listings/ListingsPage.tsx` | public | – | `q`, `category` (category **id**), `city`, `min`, `max`, `sort` = `oldest` \| `price_asc` \| `price_desc` (`newest` is the default and is omitted). Kept in sync with `replace` on every change (`useListings.ts:157-159`). | Search box, Filters button and drawer, result count, infinite-scroll card grid, "new listings" banner. |
| `/listings/:id` | `features/listings/ListingDetailPage.tsx` | public. Actions are gated: Edit is owner-only; Delete is owner **or admin**; Message and Report need login, otherwise `navigate("/login")`. | `id` | – | Gallery, category badge, title, price, city·date, description, seller card, Message seller, Report listing, plus Edit and Delete modals. |
| `/register` | `features/auth/Register.tsx` | public | – | – | Registration form, Turnstile widget, Google button. |
| `/login` | `features/auth/Login.tsx` | public | – | Router state `{ justRegistered?: boolean; registeredEmail?: string }` (`Login.tsx:18-21`) | Login form, "verify your email" banner and resend, Turnstile, Google button. |
| `/forgot-password` | `features/auth/ForgotPassword.tsx` | public | – | – | Email form, then a "sent" confirmation. |
| `/reset-password` | `features/auth/ResetPassword.tsx` | public | – | `token` (`ResetPassword.tsx:17`) | New-password form. Shows an invalid-link state if `token` is missing. |
| `/verify-email` | `features/auth/VerifyEmail.tsx` | public | – | `token` (`VerifyEmail.tsx:12`) | Auto-confirms on mount, **signs the user in**, then redirects. |
| `/profile/:id` | `features/profile/ProfilePage.tsx` | public. Owner mode when `id === currentUserId`. Admin ban controls appear when the viewer is admin, the target isn't the viewer, and the target isn't an admin (`ProfilePage.tsx:220-221`). | `id` | – | Avatar, name, city, role badge. Owner sees the edit form, Security section and Danger zone. Others see read-only fields, Report user, and Ban/Unban for admins. |
| `/profile/:id/listings` | `features/listings/UserListingsPage.tsx` | public | `id` | – | That user's listings in a grid ("My listings" for the owner). **The UI only links here for the owner.** |
| `/faq` | `features/info/FaqPage.tsx` | public | – | – | Accordion with 5 Q&As. |
| `/terms` | `features/info/TermsPage.tsx` | public | – | – | Static legal text, 13 sections. |
| `/privacy` | `features/info/PrivacyPage.tsx` | public | – | – | Static legal text, 10 sections. |
| `/favorites` | `features/favorites/FavoritesPage.tsx` | "soft auth": logged-out users see a sign-in prompt. No redirect. | – | – | Grid of favourited listings. |
| `/admin` | `features/admin/AdminPanel.tsx` | admin-only. Not logged in → `/login`. Not admin → `/listings` (`AdminPanel.tsx:123-132`). | – | `tab` (`users`; anything else means `reports`), `filter` (`reported` \| `banned`; default `all`) (`AdminPanel.tsx:34-52`) | Tabs for "Reported listings" and "Users". |
| `/admin/reports/:listingId` | `features/admin/ReportDetailsPage.tsx` | admin-only (same pattern, `ReportDetailsPage.tsx:59-68`) | `listingId` | – | Reports for one listing. Marks them seen. |
| `/admin/user-reports/:userId` | `features/admin/UserReportDetailsPage.tsx` | admin-only (`UserReportDetailsPage.tsx:61-70`) | `userId` | – | Reports against one user. Marks them seen. |
| `/messages` | `features/messages/MessagesPage.tsx` | auth-only: `navigate("/login")` when there's no user (`MessagesPage.tsx:74-79`) | – | – | Conversation inbox. |
| `/messages/:listingId/:otherId` | `features/messages/ChatThreadPage.tsx` | auth-only. If `otherId === me`, redirects to `/messages` (`ChatThreadPage.tsx:71-81`). | `listingId`, `otherId` | – | One chat thread (per listing and counterpart). |
| `*` | `features/notFound/NotFoundPage.tsx` | public | – | – | "404 · 🧭 Page not found", Browse listings CTA. |

**Global chrome rendered outside `<Routes>`** (on every page, auth pages included):
- `Navbar` (`App.tsx:38`). It also hosts the **Create listing modal**: "Sell" opens a modal, not a route (`Navbar.tsx:213-216`).
- `Footer` (`App.tsx:73`).
- `ScrollToTop` (`App.tsx:37`).

### 1.2 Gates and error boundaries

| Gate | Where | Behaviour |
|---|---|---|
| Root `ErrorBoundary` | `main.tsx:16-18`, `components/ErrorBoundary/ErrorBoundary.tsx` | Class boundary. Renders full-screen `ErrorFallback`. Logs to `console.error` only (no reporting service). |
| `RouteErrorBoundary` | `App.tsx:39`, `components/ErrorBoundary/RouteErrorBoundary.tsx:15` | Keyed on `pathname + search`, so it resets on navigation. Inline fallback keeps the Navbar and Footer. |
| `ErrorFallback` | `components/ErrorBoundary/ErrorFallback.tsx` | ⚠️ "Something went wrong", "This part of MarketPlace hit an unexpected error…", a **Try again** button (resets the boundary), and a plain `<a href="/listings">` that does a full page reload. |
| `RobotCheckGate` | `main.tsx:20`, `components/RobotCheckGate/RobotCheckGate.tsx` | Blocks the **whole app** (above Auth) until a Cloudflare Turnstile challenge passes and `POST /turnstile/verify` returns `{success:true}`. Stores `sessionStorage["robot-check-passed"]="true"`, so it runs once per browser session. Skipped when there's no site key. Copy: "Just checking you're human" / "This quick check keeps MarketPlace safe from bots. It usually finishes on its own." / "Verifying…" / "Verification failed. Please refresh the page and try again." It is enforced client-side only; nothing else on the server checks it. |
| `BanGate` | `App.tsx:36`, `components/BanGate/BanGate.tsx:8-9` | Returns **`null` (blank page, no navbar) until `auth.ready`**. If `user.role === "banned"`, replaces the entire app (navbar, routes, footer) with `BannedPage`. |
| `BannedPage` | `components/BanGate/BannedPage.tsx` | 🚫 "Your account is suspended" / "A moderator has banned this account, so you can't access MarketPlace right now." / **Log out** calls `logout()` then `window.location.href = "/login"` (line 9). |
| 404 | `App.tsx:70` | `NotFoundPage`. |

### 1.3 Provider nesting (outermost first)

```
main.tsx
StrictMode
└─ ErrorBoundary (full-screen fallback)
   └─ ThemeProvider                    (theme; localStorage "theme")
      └─ RobotCheckGate                (Turnstile gate; sessionStorage)
         └─ ToastProvider              (renders toast stack)
            └─ AuthProvider            (user, ready, login/logout/…)
               ├─ WebSocketConnector   (connects WS when auth ready / user changes)
               └─ FavoritesProvider    (favorite ids)
                  └─ App
                     └─ BrowserRouter
                        └─ UnreadProvider        (needs useLocation)
                           └─ ReportsProvider    (admin: listing reports)
                              └─ UserReportsProvider (admin: user reports)
                                 └─ BanGate
                                    ├─ ScrollToTop
                                    ├─ Navbar (+ CreateListingModal)
                                    ├─ RouteErrorBoundary → Routes
                                    └─ Footer
```

`FavoritesProvider` sits **outside** the router. `UnreadProvider` must sit inside the router because it refetches on every `location.pathname` change.

---

## 2. Screen-by-screen detail

Most data calls go through `apiJson` or `apiFetch` (section 5); `authApi` uses raw `fetch`. Endpoint shorthand below is METHOD path.

### 2.0 Navbar (global) — `components/Navbar/Navbar.tsx`

- **Shows:** BrandMark and "MarketPlace" (links to `/`), a **"+ Sell"** button (always visible), an "Admin Panel" link (admins only, amber colour, badge = unseen listing reports + unseen user reports), a theme toggle, and either Favorites (badge = number of favourite ids), Messages (badge = number of conversations with unread messages) and Profile (to `/profile/:me`), or "Log in" and "Register" when logged out.
- **Sell:** logged in → opens `CreateListingModal`; logged out → `navigate("/login")` (`Navbar.tsx:50-53`).
- **Mobile (≤768px):** links and actions are hidden; a ☰/✕ hamburger opens a fixed dropdown under the navbar with the same links plus a full-width theme toggle. The menu closes on route change (`:29-32`), on outside `pointerdown` (`:34-48`), and on any link or button click inside it (`:149-152`).
- **Data:** no direct fetches. Reads `useFavorites`, `useUnread`, `useReports`, `useUserReports` and `useCurrentUser`.

### 2.1 ListingsPage — `features/listings/ListingsPage.tsx` + `useListings.ts` + `ListingsToolbar.tsx` + `FiltersDrawer.tsx` + `ListingsGrid.tsx`

- **Purpose:** browse and search all listings.
- **Data:**
  - `fetchCategories` → `GET /categories`, then `fetchListingCities` → `GET /listings/cities`. These run sequentially, once per page session, cached in module-level `facetsCache` (`useListings.ts:161-172`). There's no error handling, so a failure is an unhandled rejection.
  - `fetchListings` → `GET /listings?q&category&city&min&max&sort&limit=10&offset=N` (`useListings.ts:88-106`).
- **Search:**
  - The input updates state and the URL on every keystroke.
  - Fetches are debounced **300ms** (0ms on a cache hit) (`useListings.ts:178`).
  - The keyword is sanitised: `[%,()]` becomes a space (`:89-92`), a leftover from an earlier PostgREST/Supabase backend.
- **Filters drawer:**
  - Edits a **draft** copy: category chips ("All" + categories), city chips ("All" + cities from `/listings/cities`), Min/Max price number inputs, and sort chips. The four sort options are "Newest", "Oldest", "Price: low to high" and "Price: high to low" (`FiltersDrawer.tsx:14-19`).
  - **Apply** copies the draft to the applied filters and closes the drawer.
  - **Clear** resets both draft and applied filters but **doesn't close the drawer or clear the search text** (`useListings.ts:306-309`).
  - Escape, the overlay, or × closes it. Body scroll is locked while open.
  - The button label shows the active count, e.g. "Filters (2)". Count = category + city + min + max + non-default sort.
- **Pagination:** infinite scroll, `PAGE_SIZE = 10` (`useListings.ts:32`).
  - An `IntersectionObserver` on a 1px sentinel with `rootMargin: "300px"` calls `loadMore` (`:254-265`). `offset` = number of rows already loaded.
  - `hasMore = rows.length === 10`.
  - `total` comes only from the first page and is shown as "N listing(s)" (`ListingsPage.tsx:69-71`).
- **Caching and scroll restoration:**
  - A module-level `listCache: Map<queryString, {listings,total,hasMore,scrollY}>` (`:42`).
  - Sets `window.history.scrollRestoration = "manual"` at module load (`:53-55`).
  - Clicking a card saves `window.scrollY` (`saveScroll`, `:283-287`).
  - On a **POP** navigation (Back), the cached list renders immediately and the page scrolls to the saved Y (`:267-281`).
  - `ScrollToTop` skips `/listings` and `/profile/:id/listings` (`ScrollToTop.tsx:4-8`).
  - `clearListingsCache()` runs after create, edit, delete and account deletion.
- **Realtime:** a WS `listing:new` event shows the banner "New listings just came in — tap to refresh". Tapping it drops the cache entry for the current query and refetches (`useListings.ts:311-321`).
- **States:**
  - Loading: large spinner + "Loading listings…".
  - Error: red error box with the server message, or "Failed to load listings".
  - Empty: "No listings found."
  - Loading more: small spinner + "Loading more…".
  - A `loadMore` failure sets `error`, which **replaces the whole grid** with the error box.

### 2.2 ListingCard — `components/ListingCard/ListingCard.tsx`

- Links to `/listings/:id`.
- 4:3 image (`loading="lazy"`), or a "No image" gradient placeholder.
- Title clamped to 2 lines, price via `formatPrice`, and "📍 {city}" or "Location not specified".
- `FavoriteButton` overlays the top-right corner (38px circle).
- The heart calls `preventDefault`/`stopPropagation` so it doesn't follow the link. Logged out → info toast "Sign in to save favorites."; failure → "Could not update favorites."

### 2.3 ListingDetailPage — `features/listings/ListingDetailPage.tsx`

- **Data:** `fetchListing` → `GET /listings/:id`. A `reqIdRef` guards against races (`:46-64`). **Any error, including network errors, shows "Listing not found" / "This listing doesn't exist or has been removed."** with a ← Back button.
- **Back:** goes `navigate(-1)` if there's in-app history (`location.key !== "default"`), otherwise `/listings` (`:28-31`).
- **Gallery:**
  - Main 4:3 image with the large (46px) FavoriteButton.
  - ‹ › arrows wrap around when there are 2+ images.
  - 72px thumbnails, active one highlighted.
  - No swipe and no zoom.
- **Info:** uppercase category pill, title, price (30px, primary colour), "📍 city · 16 July 2026", Description section, Seller section (avatar or initial, name or "Unnamed user", links to profile; "Unknown seller" if missing).
- **Owner/admin actions** (`:223-243`):
  - **Edit** (owner only) opens `EditListingModal`.
  - **Delete** (owner or admin) opens `ConfirmModal`: "Delete listing" / "Delete this listing? This cannot be undone." / "Delete" / "Deleting…".
  - Confirm runs `DELETE /listings/:id`, then `DELETE /uploads {urls}` (errors ignored), clears the cache, shows toast "Listing deleted." and navigates to `/listings` (`:70-94`).
- **Non-owner actions:**
  - "💬 Message seller" → `/messages/:listingId/:sellerId`, or `/login`.
  - "🚩 Report listing" → `ReportListingModal`, or `/login`. Runs `POST /listings/:id/reports {reason}`. Success toast: "Thanks - we'll review this listing." If the error message contains "already reported", it's shown as an **info** toast; otherwise as an error toast (`:127-146`).
  - Admins viewing someone else's listing see Message, Report **and** Delete.

### 2.4 CreateListingModal — `features/listings/CreateListingModal.tsx` (opened from the Navbar)

- **Data:**
  - `GET /categories` on first open (`:72-75`, no error handling).
  - City is prefilled from `auth.user.city` (`:77-80`). That value goes stale if the profile city changed during the session; see 4.2.
- **Fields:** see section 3. Photos via a dropzone (click or drag & drop) and a hidden `<input type=file accept="image/* multiple">`. Thumbnails are clickable to set the **Main** photo and have a × remove button. Hints: "Up to 5 photos · n/5 added", "Tap a photo to set it as the main one."
- **Submit flow** (`:162-220`), all sequential:
  1. `POST /listings {title,description,price,city,categoryId}` → `{id}`. Created **without images**.
  2. For each image (main first): compress, then `POST /uploads` (multipart) → `{url}`.
  3. `PUT /listings/:id {…same fields…, images:[{url,position}]}`.
  4. Clear cache, toast "Listing created.", close, navigate to `/listings/:id`.
  - If step 2 or 3 fails, the listing already exists without photos, an error toast shows, and the modal stays open. **Resubmitting creates a duplicate listing.**
- **States:** submit button reads "Publishing…" while working. Client-side file errors appear in a red banner. Server errors appear as a toast.
- **Close:** overlay, ×, or Cancel calls `close()`, which revokes object URLs and resets the form. **Escape calls `onClose` directly** (`:84-86`), so form and images persist and object URLs leak.

### 2.5 EditListingModal — `features/listings/EditListingModal.tsx`

- **Data:** on open, `GET /listings/:id` again (separate from the page's fetch) to `reset()` the form and load existing images that have an `id` (`:91-132`). Also `GET /categories`. Save stays disabled until loaded.
- **Submit** (`:216-282`):
  1. Order images with main first.
  2. Keep existing URLs; compress and upload new files (`POST /uploads`).
  3. `PUT /listings/:id {fields, images}`.
  4. `DELETE /uploads {urls}` for removed originals. **An error here throws**, so the user sees an error toast even though the listing was saved.
  5. Toast "Listing updated.", then `onSaved()` reloads the detail page.
- **Copy:** "Edit listing", "Save changes" / "Saving…".

### 2.6 ConfirmModal / ReportListingModal / ReportUserModal

- **ConfirmModal** (`features/listings/ConfirmModal.tsx`): generic. Props: title, message, confirmLabel (default "Delete"), loadingLabel ("Deleting…"), cancelLabel ("Cancel"). While loading, Escape, overlay and × are disabled. Used by listing delete, chat delete, account delete and admin report dismiss.
- **ReportListingModal** (`features/listings/ReportListingModal.tsx:4-9`):
  - "Why are you reporting this listing?" with a radio-style list.
  - Reason codes: `illegal` "Prohibited or illegal item", `scam` "Scam or fraud", `inappropriate` "Inappropriate or offensive", `other` "Other".
  - "Submit report" is disabled until a reason is chosen; label "Submitting…" while working.
  - There's no free-text field.
- **ReportUserModal** (`features/profile/ReportUserModal.tsx:4-9`): same UI, reusing the listing modal's CSS. Reasons: `harassment` "Harassment or abusive behavior", `scam` "Scam or fraud", `fake_profile` "Fake profile or impersonation", `other` "Other".

### 2.7 UserListingsPage — `features/listings/UserListingsPage.tsx`

- **Data:**
  - `fetchPublicUser` (`listingsApi.ts:133`) → `GET /users/:id`, for the heading.
  - `fetchListings({userId, sort:"newest"})` → `GET /listings?userId=…&sort=newest` with **no limit or offset**. There's no pagination; the server default limit applies (unknown from the frontend).
- **Heading:** "My listings", "{name}'s listings", or "Listings". Plus "← Back to profile".
- **States:** "Loading…" spinner; error box; empty state "No listings yet."
- **Scroll restoration:** module-level `scrollPositions` Map keyed by user id, restored on POP (`:17`, `:66-80`).

### 2.8 FavoritesPage — `features/favorites/FavoritesPage.tsx`

- **Data:** waits for `FavoritesProvider.ready`, then `GET /listings?ids=a,b,c` **once** (`:17-47`). No limit is passed, so the server default applies. There's no error handling: a failure leaves the spinner up forever and causes an unhandled rejection.
- Display order follows the favourites order (newest first, because new favourites are prepended). Un-hearted items disappear immediately through client-side filtering (`:77-80`). Items favourited elsewhere don't appear until remount.
- **States:**
  - Loading: spinner + "Loading…".
  - Logged out: "Sign in to save and view your favorite listings." + **Log in**.
  - Empty: "No favorites yet. Tap the heart on any listing to save it here." + **Browse listings**.
- No pagination.

### 2.9 MessagesPage (inbox) — `features/messages/MessagesPage.tsx`

- **Data:** `GET /messages/conversations` (`:47-51`). There's **no try/catch**: an error leaves the spinner forever. It reloads on **every** WS `message:new` (`:89-94`).
- **Row content:** listing thumbnail (or 📦), other user's name (or "Unknown user"), date (`formatDate`, en-GB long), listing title (or "Listing unavailable"), last message preview prefixed "You: " when it's yours, unread count pill, and a trash icon button.
  - Unread rows get a highlighted border and background plus bold text.
- **Delete chat:**
  - Confirm text: "Delete your chat with {name}? It will stay in their inbox unless they delete it too."
  - Runs `DELETE /messages/:listingId/:otherId`, removes the row locally, clears the unread entry, toast "Chat deleted."
  - `deleteChatRequest` doesn't check `response.ok`, so server errors still report success.
- **States:** loading spinner; empty: "You don't have any conversations yet." + **Browse listings**.
- No pagination.

### 2.10 ChatThreadPage — `features/messages/ChatThreadPage.tsx`

- **Data:** in parallel (`:88-92`):
  - `GET /messages/:listingId/:otherId` (errors become `[]`)
  - `GET /users/:otherId` (`usersApi.fetchPublicUser`, errors become `null`)
  - `GET /listings/:listingId` (errors become `null`)
  - If any loaded message is addressed to me and unread: `PATCH /messages/:listingId/:otherId/read`, then the unread entry is cleared locally (`:113-115`).
- **Header:** avatar (image or initial) and name linking to the profile; listing thumbnail and title linking to the listing (title hidden at ≤560px); trash button that deletes the chat (same flow as the inbox, then navigates to `/messages`).
- **Messages:**
  - The whole thread loads at once (no pagination).
  - Bubbles: mine on the right in a tinted primary colour; theirs on the left in solid surface. Each shows a timestamp via a local `formatTime` (en-GB, "16 Jul, 14:05", `:32-42`).
  - Under the **last own message**: "Sent", or "Seen" once `read_at` is set (`:217-220`, `:304-308`).
  - The container auto-scrolls to the bottom when messages or loading state change (`:124-127`).
- **Composer:**
  - Textarea `rows=1`, placeholder "Message…". It doesn't auto-grow (CSS max-height 120px).
  - **Enter sends; Shift+Enter inserts a newline** (`:186-191`).
  - Send uses `POST /messages/:listingId/:otherId {body}` with **no optimistic UI**: the message appears after the server responds and is de-duplicated by id. Failures show the server message or "Could not send message."
- **Realtime:**
  - `message:new` for this listing from `otherId` is appended, then marked read.
  - `message:read` for this listing with `readerId === otherId` sets `read_at` on my unread messages, which flips them to "Seen" (`:129-163`).
- **States:**
  - Loading: medium spinner + "Loading…".
  - Empty: "No messages yet. Say hello 👋".
  - Back button: `navigate(-1)` unconditionally.

### 2.11 ProfilePage — `features/profile/ProfilePage.tsx`

- **Data:** `GET /users/:id` via `usersApi.fetchPublicUser`, which returns `null` on any error. Null → "Profile not found" / "This user doesn't exist or has been removed." Loading: "Loading profile…".
- **Header:** 96px circular avatar (image, or up to 2 initials), "✎" edit badge for the owner, name (or "Unnamed user"), "📍 city" (or "No location set"), and an **Admin** (amber) or **Banned** (red) pill.
- **Owner view:**
  - "My listings" button → `/profile/:id/listings`.
  - **Edit profile** form (Name, City): `PATCH /users/me {name, city|null}`. Shows "Profile updated." in green. Errors appear in a red banner.
  - **Avatar:** hidden file input. Validates type and size, then `POST /uploads` (raw file, **no compression**), `PATCH /users/me {avatarUrl}`, then `DELETE /uploads {urls:[previousUrl]}` (errors ignored). Shows "Avatar updated." (`:133-172`).
  - **Security:** "We'll email you a secure link to set a new password." + **Change password via email**. Runs `POST /auth/password-reset/request {email: currentUserEmail}` and shows "We've sent a password reset link to {email}." Also a **Log out** button that logs out and navigates to `/`.
  - **Danger zone:** "Deleting your account permanently removes your profile, listings, photos and messages. This can't be undone." + **Delete account**. Confirm runs `DELETE /users/me`, clears the cache, logs out, toast "Your account has been deleted.", navigates to `/` (`:199-218`).
- **Other user's view:**
  - Read-only Name and City rows ("—" if empty).
  - "🚩 Report user" → modal (or `/login`). Runs `POST /users/:id/reports {reason}` with toasts like the listing report ("Thanks - we'll review this profile.").
  - **Admin section:** Ban user / Unban user runs `PATCH /users/:id/role {role:"banned"|"user"}` **with no confirmation**. Toast "{name} has been banned." / "…unbanned."
- Profile edits update local state only. **`AuthContext.user` isn't refreshed** (see 4.2).

### 2.12 AdminPanel — `features/admin/AdminPanel.tsx`

- **Tabs:** "Reported listings" (default) and "Users". Tab badges show unseen counts from the providers.
- **Reported listings tab:** data from `ReportsProvider` (`GET /admin/reports`).
  - Row: unseen dot, title button (→ `/admin/reports/:listingId`), "n report(s)", and **Delete report**.
  - Delete confirm: "Delete all reports for this listing? The users who reported it won't be able to report it again." Runs `DELETE /admin/reports/:listingId`, refreshes, toast "Reports deleted."
  - States: "Loading…" text; empty: "No reported listings."
- **Users tab:** filter pills All, Reported (badge), Banned. These sync `?tab=users&filter=…`.
  - **All / Banned:**
    - Infinite scroll with `GET /admin/users?filter=all|banned&limit=10&offset=N`. `IntersectionObserver` with `rootMargin "120px"`, `PAGE_SIZE 10` (`:134-203`).
    - Search box "Search users by email…": 2+ characters, **300ms debounce**, `GET /admin/users/search?q&filter` (`:205-229`). No pagination on search results.
    - Row: email (links to profile), `admin` / `banned` tags, a `reported` tag button (→ `/admin/user-reports/:id`), and **Ban / Unban** (hidden for admins and self, no confirmation).
    - States: "Loading…", "Searching…", "No users found.", "No banned users." / "No users.", "No more users."
  - **Reported:** a client-side list from `UserReportsProvider` (`GET /admin/user-reports`). Row: unseen dot, email link, count, Delete report. Confirm text: "Delete all reports for this user? The users who reported them won't be able to report them again." Runs `DELETE /admin/user-reports/:id`. Empty: "No reported users."
  - `dismissListingReports` and `dismissUserReports` don't check `response.ok`, so a failed delete still shows "Reports deleted."

### 2.13 ReportDetailsPage / UserReportDetailsPage — `features/admin/*.tsx`

- **Data:** `GET /admin/reports/:listingId` or `GET /admin/user-reports/:userId` (errors become `null`, which shows empty). Then `PATCH …/seen` through the provider's `markListingSeen` / `markUserSeen`, which sets the unseen count to 0 optimistically.
- **Shows:**
  - "← Back to admin" (history back, or `/admin?tab=reports|users`).
  - Heading "Reported listing" / "Reported user".
  - Link to the listing or profile with ↗, or "This listing/user is no longer available."
  - "Reports" with a count tag.
  - Each report: reason label (via a local `REASON_LABELS` map), date (local `formatDate`, en-GB "16 Jul 2026, 14:05"), and reporter "{name} · {email}" linking to their profile.
- **Empty:** "No reports for this listing." / "No reports for this user."

### 2.14 Auth screens

All auth screens share the same centred gradient-bordered card, `AuthHeader` (logo + gradient title + subtitle), and the global Navbar and Footer around them.

- **Register:** title "Create an account", subtitle "Buy and sell anything, locally." Server errors pass through `friendlyAuthError` (`lib/authErrors.ts`). On success it navigates to `/login` with state `{justRegistered:true, registeredEmail: email.trim().toLowerCase()}`. "Already have an account? Sign in". Google button `text="signup_with"`.
- **Login:** title "Welcome back", subtitle "Sign in to your account."
  - Banner when `justRegistered`: "Account created! Check your email to verify your address before signing in."
  - Error code `EMAIL_NOT_VERIFIED` → "Please verify your email before logging in." + **Resend verification email** (`POST /auth/verify-email/resend {email}`) → "Verification email sent — check your inbox." Resend errors are swallowed silently.
  - Other errors show the raw server message (**`friendlyAuthError` isn't applied here**).
  - Success navigates to `/listings`. The Turnstile widget resets after every failure.
  - "Forgot password?" link. "Don't have an account? Create one".
- **ForgotPassword:** title "Forgot password", subtitle "We'll email you a reset link." On success: ✉️ "If an account exists for **{email}**, a password reset link is on its way. Check your inbox and spam folder." "Remembered it? Sign in".
- **ResetPassword:** title "Set a new password", subtitle "Choose a strong password for your account."
  - No token: "This reset link is invalid or has expired. Request a new one to continue." + **Request a new link**.
  - Success: ✅ "Your password has been updated. Redirecting you to sign in…", then `/login` after **2500ms**. It doesn't sign the user in.
- **VerifyEmail:** runs once per mount (ref guard).
  - States: ⏳ "Verifying your email..."; ✅ "Your email is verified. Taking you in..." (then `/listings` after **1800ms**); ⚠️ the server message or "This verification link is invalid." + **Back to sign in**.

### 2.15 Info pages and 404

See section 10. The 404 page: mono "404", 🧭, "Page not found", "There's nothing at this address. It might have been moved, deleted, or never existed.", **Browse listings**.

---

## 3. Forms and validation (exact rules)

All validation is **inline react-hook-form `register()` options inside each component**. There's no shared schema, no zod, and no max lengths anywhere. Forms use `noValidate`, so browser validation is off. Messages render below the field in `.errorMsg` (12px, error colour), and the field gets `aria-invalid`.

| Form (file) | Field | Rules → message |
|---|---|---|
| **Login** (`features/auth/Login.tsx:159-199`) | email (`type=email`) | required → "Email is required"; pattern `/^\S+@\S+\.\S+$/` → "Enter a valid email" |
| | password (`PasswordInput`) | required → "Password is required" (no length rule) |
| | (pre-submit) | If a Turnstile site key exists and there's no token yet → "Please wait for the human verification to finish." Widget error → "Verification failed. Please try again." (`:47-50`, `:153-155`) |
| **Register** (`features/auth/Register.tsx:109-188`) | name "Full name" | required → "Name is required"; minLength 2 → "Name must be at least 2 characters" (on the untrimmed value; whitespace counts) |
| | email | required → "Email is required"; pattern `/^\S+@\S+\.\S{2,}$/` → "Enter a valid email, like you@example.com (check the domain after the @ symbol)" (**stricter TLD rule than Login/Forgot**). Sent untrimmed. |
| | password | required → "Password is required"; minLength 8 → "Password must be at least 8 characters" (no complexity rule) |
| | confirmPassword | required → "Please confirm your password"; `validate: val === watch("password")` → "Passwords do not match" |
| | (pre-submit) | Same Turnstile check as Login |
| **Forgot password** (`features/auth/ForgotPassword.tsx:75-81`) | email | required → "Email is required"; pattern `/^\S+@\S+\.\S+$/` → "Enter a valid email" |
| **Reset password** (`features/auth/ResetPassword.tsx:91-116`) | password "New password" | required → "Password is required"; minLength 8 → "Password must be at least 8 characters" |
| | confirmPassword | required → "Please confirm your password"; must equal password → "Passwords do not match" |
| **Create listing** (`features/listings/CreateListingModal.tsx:257-433`) and **Edit listing** (`EditListingModal.tsx:319-496`, identical rules) | title | required → "Title is required"; minLength 3 → "Title must be at least 3 characters" (trimmed only on submit) |
| | categoryId (hidden input + chips) | required → "Please choose a category" |
| | price (`type=number min=0 step=0.01 inputMode=decimal`; mouse wheel blurs) | required → "Price is required"; `Number(v) > 0` → "Price must be greater than 0". **No maximum and no decimal-place check** (the `step` attribute isn't enforced because of `noValidate`). Sent as `Number(price)`. |
| | city | required → "City is required" (no min length; trimmed on submit) |
| | description (textarea, rows 5) | required → "Description is required"; minLength 20 → "Description must be at least 20 characters" |
| | photos | Optional. **Max 5** (`MAX_IMAGES`; extras are silently dropped by `.slice(0,5)`). Each must have a MIME type starting `image/` → "Only image files are allowed."; each ≤ **15 MB** (`15*1024*1024`) → "Each image must be smaller than 15 MB." (`:17-18`, `:95-119`). Shown in the server-error banner. |
| **Edit profile** (`features/profile/ProfilePage.tsx:374-404`) | name | required → "Name is required"; minLength 2 → "Name must be at least 2 characters" |
| | city | no rules (empty string becomes `null`) |
| **Avatar** (`ProfilePage.tsx:137-144`) | file | type `image/*` → "Please choose an image file."; ≤ **5 MB** → "Image must be smaller than 5 MB." |
| **Chat composer** (`ChatThreadPage.tsx:165-167`) | body | Trimmed and non-empty, otherwise Send is disabled. No max length. |
| **Report listing / user modals** | reason | Must pick one (Submit disabled). Fixed codes listed in 2.6. |
| **Filters drawer** (`FiltersDrawer.tsx:128-148`) | min / max price | `type=number min=0` only. **No min ≤ max check.** Values are passed through as strings. |
| **Listings search** | q | Characters `%,()` replaced (`useListings.ts:89-92`); 300ms debounce. |
| **Admin user search** | q | Searches only when the trimmed value is 2+ characters; 300ms debounce. |

**Notes:**
- `friendlyAuthError` (`lib/authErrors.ts`) maps server messages by substring:
  - contains "email" + "invalid" → domain explanation
  - "already registered" / "already been registered" / "user already exists" → "An account with this email already exists. Try signing in instead."
  - "invalid login credentials" → "Incorrect email or password. Please try again."
  - any message containing "password" → "Your password doesn't meet the requirements. Use at least 8 characters."
  - "rate limit" / "too many" → "Too many attempts…"
  - "confirm" + "email" → "Please confirm your email first…"
  - Several of these match Supabase error strings, which suggests a legacy backend. It's used **only on Register**.
- **Sharing with the backend:** these rules (email, name ≥2, password ≥8, title ≥3, description ≥20, price > 0, ≤5 images, report reason enums) would fit a single shared zod schema package used by the backend and both clients. I didn't check the backend's own rules (out of scope); the native app should mirror whatever the backend enforces.

---

## 4. State management

All state uses Context + Provider + hook, with no external store. There are also three **module-level caches**:
- `listCache` and `facetsCache` in `features/listings/useListings.ts:42-46`
- `scrollPositions` in `features/listings/UserListingsPage.tsx:17`

### 4.1 Providers

| Provider (file) | Holds | Loads / refreshes | Depends on |
|---|---|---|---|
| **ThemeProvider** (`components/Theme/ThemeProvider.tsx`, `theme-context.ts`) | `theme: "dark"\|"light"`, `toggleTheme`, `setTheme` | Initial value from the `<html data-theme>` attribute (set by the inline boot script in `index.html:8-20`), then `localStorage["theme"]`, default `"dark"`. Writes the attribute and localStorage on change. **No `prefers-color-scheme` support.** | – |
| **ToastProvider** (`components/Toast/ToastProvider.tsx`) | Toast queue; API `success/error/info(message)` | Auto-dismiss after **4000ms**, 200ms exit animation, × to dismiss. Ids from `crypto.randomUUID()`. | – |
| **AuthProvider** (`lib/auth/AuthContext.tsx`) | `user: PublicUser\|null`, `ready`, `login`, `loginWithGoogle`, `register`, `logout`, `completeEmailVerification` | On mount: if a refresh token exists, `refreshAccessToken()` then `GET /auth/me`, then `ready=true` (`:19-49`). After that it updates only on login/logout/verify. **It is never re-fetched and is never cleared when a later refresh fails.** | tokenStorage, api/client |
| `useCurrentUser` (`lib/useCurrentUser.ts`) | Derived: `userId`, `email`, `role`, `isAdmin` (role `"admin"`), `isBanned` (role `"banned"`), `ready` | – | Auth |
| **WebSocketConnector** (`lib/ws/WebSocketConnector.tsx`) | No state. Calls `connectWebSocket()` when `ready` / `user?.id` changes and disconnects on cleanup. | – | Auth |
| **FavoritesProvider** (`components/Favorites/FavoritesProvider.tsx`) | `favoriteIds: string[]`, `isFavorite`, `toggleFavorite`, `isLoggedIn`, `ready` | `GET /favorites` when auth is ready and the user changes. Cleared on logout. `toggleFavorite` is **optimistic** (new ids prepended) and rolls back and rethrows on error (`:61-82`). | Auth |
| **UnreadProvider** (`components/Messages/UnreadProvider.tsx`) | `unreadByConversation: Record<"listingId::senderId", count>`, `unreadCount` (= **number of conversations** with unread), `refresh`, `markConversationRead` | `GET /messages/unread` **on every route change** (`location.pathname` dependency, `:36-45`). WS `message:new` addressed to me increments the count (`:60-73`). `markConversationRead` removes the key locally. | Router, Auth, WS |
| **ReportsProvider** (`components/Reports/ReportsProvider.tsx`) | Admin listing-report groups, `unseenCount` (groups with unseen > 0), `refresh`, `markListingSeen` | Admins only: `GET /admin/reports` on auth ready, and a full refetch on WS `report:new` with `kind==="listing"`. `markListingSeen` zeroes the count optimistically, then `PATCH /admin/reports/:id/seen`. | Auth, WS |
| **UserReportsProvider** (`components/UserReports/UserReportsProvider.tsx`) | Admin user-report groups, `unseenCount`, `refresh`, `markUserSeen` | Same pattern with `GET /admin/user-reports` and `kind==="user"`. | Auth, WS |

### 4.2 Cross-dependencies and gaps

- **Navbar badges:** `favoriteIds.length`, `unreadCount`, and the sum of the two admin unseen counts.
- `clearListingsCache()` is called from create, edit, delete and account deletion. Nothing invalidates `facetsCache`, so a new city doesn't appear in the filter until a cache clear or full reload.
- **The profile name/city/avatar update doesn't update `AuthContext.user`.** `CreateListingModal` prefills city from the stale `user.city`.
- If a token refresh fails mid-session, tokens are cleared but `user` stays set, so the UI looks logged in until reload.
- Ban status is only learned at startup or login; there's no WS event for it.

---

## 5. API client and auth

### 5.1 `lib/api/client.ts`

- **Base URL:** `import.meta.env.VITE_API_URL`, concatenated as `${API_URL}${path}` with paths starting `/`.
- **`apiFetch(path, init)`** (`:35-61`):
  - Sets `Content-Type: application/json` if there's a body that isn't `FormData`.
  - Adds `Authorization: Bearer <access>` if an access token is stored.
  - **If the response is 401 and a token was sent:** calls `refreshAccessToken()` and **retries once** with the new token. If the refresh fails, the original 401 is returned.
  - No retries for network errors or 5xx, no timeouts, no `AbortController` anywhere. Races are handled with `active` flags and request-id refs.
- **`refreshAccessToken()`** (`:13-33`):
  - **Single-flight** through a module-level `refreshPromise`.
  - Calls `POST /auth/refresh {refreshToken}` and stores **both** returned tokens (rotation).
  - On failure it runs `clearTokens()` and returns `null`.
- **`apiJson<T>`** (`:63-73`): parses JSON (falls back to `null`). On non-OK it throws `new Error(body?.error ?? "Something went wrong")`. The error contract is `{ error: string, code?: string }`.
- **`authApi.ts`** uses raw `fetch`, not `apiFetch`. Its `parseJsonOrThrow` also copies `body.code` onto the Error (used for `EMAIL_NOT_VERIFIED`).
- **Silent failures:** these call `apiFetch` without checking `response.ok`, so 4xx/5xx look like success:
  - `markThreadReadRequest` (`messagesApi.ts:89`)
  - `deleteChatRequest` (`:98`)
  - `markListingReportsSeen` (`adminApi.ts:86`)
  - `dismissListingReports` (`:92`)
  - `markUserReportsSeen` (`:133`)
  - `dismissUserReports` (`:139`)
  - `logoutRequest` (`authApi.ts:79`)

### 5.2 Token storage (`lib/auth/tokenStorage.ts`)

- `localStorage["mp_access_token"]` and `localStorage["mp_refresh_token"]`.
- `getAccessToken`, `getRefreshToken`, `setTokens(access, refresh)`, `clearTokens()`.
- No expiry metadata is stored. Refresh happens reactively on 401, plus once at every app start.

### 5.3 Current-user shape (`lib/auth/authApi.ts:3-11`)

```ts
type PublicUser = {
  id: string; email: string; name: string | null; city: string | null;
  avatarUrl: string | null; role: string /* "user" | "admin" | "banned" */;
  emailVerified: boolean;
};
```

The public profile shape from `GET /users/:id` is `{id, name, city, avatarUrl, role}`. `usersApi.ts:19-27` maps it to `avatar_url`.

### 5.4 Auth flows end to end

| Flow | Steps |
|---|---|
| **App start** | If a refresh token is stored: `POST /auth/refresh`, store the new pair, `GET /auth/me` (Bearer new access), then set the user. Any failure → `clearTokens()`. `ready=true` always. Until then, `BanGate` renders nothing. |
| **Register** | (Turnstile token) → `POST /auth/register {email,password,name,turnstileToken?}` → `{user}`. **No tokens come back**; the user must verify by email. Then navigate to `/login` with `{justRegistered, registeredEmail}` and prefill the email. |
| **Verify email** | The email link opens `/verify-email?token=…` → `POST /auth/verify-email/confirm {token}` → `{user, accessToken, refreshToken}` → stored, so the user is **signed in**. Redirect to `/listings` after 1.8s. Resend: `POST /auth/verify-email/resend {email}`. |
| **Login** | `POST /auth/login {email,password,turnstileToken?}` → `{user, accessToken, refreshToken}` → stored → `/listings`. Error `code:"EMAIL_NOT_VERIFIED"` shows the resend UI. |
| **Google** | Google Identity Services `renderButton` with `id.initialize({client_id, callback})` (`GoogleSignInButton.tsx:84-96`). The callback receives `credential`, a Google **ID token JWT for the web client ID**. Then `POST /auth/google {credential}` → `{user, accessToken, refreshToken}` → `/listings`. The same button appears on Register. The button is forced to English (`hl=en`, `locale:"en"`), theme "outline", large, rectangular, width = min(container, 400), re-rendered on resize. |
| **Forgot password** | `POST /auth/password-reset/request {email}` → generic confirmation. Profile → Security triggers the same request with the user's own email. |
| **Reset password** | The email link opens `/reset-password?token=…` → `POST /auth/password-reset/confirm {token,password}` → success → `/login` after 2.5s. No auto sign-in. |
| **Logout** | Read the refresh token, `clearTokens()`, `setUser(null)` **immediately**, then `POST /auth/logout {refreshToken}` with errors ignored. Profile → navigate `/`. Banned page → `window.location.href="/login"`. The WS reconnects as anonymous because `user?.id` changed. |
| **Delete account** | `DELETE /users/me` → clear listings cache → logout → toast → `/`. |

### 5.5 Full endpoint catalogue (as used by the frontend)

| Function (file:line) | Method + path | Auth | Request | Response consumed | Used by |
|---|---|---|---|---|---|
| `registerRequest` (`lib/auth/authApi.ts:30`) | POST `/auth/register` | – | `{email,password,name?,turnstileToken?}` | `{user}` | Register |
| `loginRequest` (`:44`) | POST `/auth/login` | – | `{email,password,turnstileToken?}` | `{user,accessToken,refreshToken}`; error `{error, code:"EMAIL_NOT_VERIFIED"}` | Login |
| `googleLoginRequest` (`:57`) | POST `/auth/google` | – | `{credential}` | `{user,accessToken,refreshToken}` | Login, Register |
| `refreshRequest` (`:68`) | POST `/auth/refresh` | – | `{refreshToken}` | `{accessToken,refreshToken}` | client.ts, WS reconnect |
| `logoutRequest` (`:79`) | POST `/auth/logout` | – | `{refreshToken}` | ignored | AuthProvider |
| `meRequest` (`:87`) | GET `/auth/me` | Bearer | – | `{user}` | AuthProvider startup |
| `requestPasswordResetRequest` (`:96`) | POST `/auth/password-reset/request` | – | `{email}` | ok | ForgotPassword, Profile |
| `confirmPasswordResetRequest` (`:110`) | POST `/auth/password-reset/confirm` | – | `{token,password}` | ok | ResetPassword |
| `confirmEmailVerificationRequest` (`:125`) | POST `/auth/verify-email/confirm` | – | `{token}` | `{user,accessToken,refreshToken}` | VerifyEmail |
| `resendVerificationRequest` (`:136`) | POST `/auth/verify-email/resend` | – | `{email}` | ok | Login |
| `fetchListings` (`lib/listings/listingsApi.ts:68`) | GET `/listings` | optional | query `q, category, city, min, max, sort, userId, ids (comma-joined), limit, offset` | `{listings:[{id,title,price,city,images:[{url,position}]}], total}` | Listings, UserListings, Favorites |
| `fetchListingCities` (`:88`) | GET `/listings/cities` | – | – | `{cities:string[]}` | Listings |
| `fetchListing` (`:108`) | GET `/listings/:id` | – | – | `{listing:{id,title,description,price,city,created_at,categoryId,category:{name},seller:{id,name,avatarUrl},images:[{id,url,position}]}}` | Detail, Edit modal, Chat |
| `fetchCategories` (`:128`) | GET `/categories` | – | – | `{categories:[{id,name,slug}]}` | Listings, Create, Edit |
| `fetchPublicUser` (`:133`) | GET `/users/:id` | – | – | `{user:{id,name,avatarUrl}}`; null on error | UserListings |
| `createListingRequest` (`:155`) | POST `/listings` | Bearer | `{title,description,price,city,categoryId,images?}` | `{id}` | Create |
| `updateListingRequest` (`:171`) | PUT `/listings/:id` | Bearer | `{title,description,price,city,categoryId,images:[{url,position}]}` | ok | Create (images step), Edit |
| `deleteListingRequest` (`:182`) | DELETE `/listings/:id` | Bearer | – | ok | Detail |
| `reportListingRequest` (`:187`) | POST `/listings/:id/reports` | Bearer | `{reason}` | ok; error text containing "already reported" | Detail |
| `fetchPublicUser` (`lib/users/usersApi.ts:29`) | GET `/users/:id` | – | – | `{user:{id,name,city,avatarUrl,role}}`; null on error | Profile, Chat |
| `updateOwnProfile` (`:44`) | PATCH `/users/me` | Bearer | `{name?, city?\|null, avatarUrl?}` | `{user}` | Profile |
| `deleteOwnAccount` (`:58`) | DELETE `/users/me` | Bearer | – | ok | Profile |
| `updateUserRole` (`:66`) | PATCH `/users/:id/role` | Bearer (admin) | `{role:"user"\|"banned"}` | `{user}` | Profile, AdminPanel |
| `reportUserRequest` (`:81`) | POST `/users/:id/reports` | Bearer | `{reason}` | ok | Profile |
| `fetchFavoriteIds` (`lib/favorites/favoritesApi.ts:3`) | GET `/favorites` | Bearer | – | `{listingIds:string[]}` | FavoritesProvider |
| `addFavoriteRequest` (`:15`) | POST `/favorites/:listingId` | Bearer | – | ok | FavoritesProvider |
| `removeFavoriteRequest` (`:22`) | DELETE `/favorites/:listingId` | Bearer | – | ok | FavoritesProvider |
| `fetchConversations` (`lib/messages/messagesApi.ts:30`) | GET `/messages/conversations` | Bearer | – | `{conversations:[{listingId,otherId,lastBody,lastAt,lastFromMe,unread,listing:{id,title,imageUrl},other:{id,name,avatarUrl}}]}` | Messages |
| `fetchThread` (`:67`) | GET `/messages/:listingId/:otherId` | Bearer | – | `{messages:[{id,sender_id,receiver_id,body,created_at,read_at}]}` | Chat |
| `sendMessageRequest` (`:77`) | POST `/messages/:listingId/:otherId` | Bearer | `{body}` | `{message}` | Chat |
| `markThreadReadRequest` (`:89`) | PATCH `/messages/:listingId/:otherId/read` | Bearer | – | unchecked | Chat |
| `deleteChatRequest` (`:98`) | DELETE `/messages/:listingId/:otherId` | Bearer | – | unchecked | Messages, Chat |
| `fetchUnread` (`:107`) | GET `/messages/unread` | Bearer | – | `{unread:[{listing_id,sender_id}]}` (one row per unread message) | UnreadProvider |
| `uploadImage` (`lib/uploads/uploadsApi.ts:3`) | POST `/uploads` | Bearer | multipart, field **`file`** (blob + filename) | `{url}` | Create, Edit, Profile avatar |
| `deleteImages` (`:23`) | DELETE `/uploads` | Bearer | `{urls:string[]}` (JSON body on DELETE) | ok | Detail delete, Edit, Avatar |
| `verifyTurnstileToken` (`lib/turnstile/turnstileApi.ts:3`) | POST `/turnstile/verify` | – | `{token}` | `{success:boolean}` | RobotCheckGate |
| `fetchAdminUsers` (`lib/admin/adminApi.ts:12`) | GET `/admin/users?filter=all\|banned&limit&offset` | admin | – | `{users:[{id,email,role,reported}]}` | AdminPanel |
| `searchAdminUsers` (`:28`) | GET `/admin/users/search?q&filter` | admin | – | `{users}` | AdminPanel |
| `fetchGroupedListingReports` (`:48`) | GET `/admin/reports` | admin | – | `{reports:[{listingId,listingTitle,count,unseenCount,reasons,lastReportedAt}]}` | ReportsProvider |
| `fetchListingReportDetail` (`:80`) | GET `/admin/reports/:listingId` | admin | – | `{listing:{id,title},reports:[{id,reason,created_at,reporter_id,reporter_email,reporter_name}]}` | ReportDetails |
| `markListingReportsSeen` (`:86`) | PATCH `/admin/reports/:listingId/seen` | admin | – | unchecked | ReportsProvider |
| `dismissListingReports` (`:92`) | DELETE `/admin/reports/:listingId` | admin | – | unchecked | AdminPanel |
| `fetchGroupedUserReports` (`:106`) | GET `/admin/user-reports` | admin | – | `{reports:[{reportedId,reportedEmail,reportedName,count,unseenCount,reasons,lastReportedAt}]}` | UserReportsProvider |
| `fetchUserReportDetail` (`:127`) | GET `/admin/user-reports/:reportedId` | admin | – | `{user:{id,name},reports:[…]}` | UserReportDetails |
| `markUserReportsSeen` (`:133`) | PATCH `/admin/user-reports/:reportedId/seen` | admin | – | unchecked | UserReportsProvider |
| `dismissUserReports` (`:139`) | DELETE `/admin/user-reports/:reportedId` | admin | – | unchecked | AdminPanel |
| WS (`lib/ws/wsClient.ts:25`) | GET `ws(s)://<API>/ws?token=<access>` | query token | – | event frames | see section 6 |

**Naming:** the API mixes camelCase (`avatarUrl`, `categoryId`, `listingId`) with snake_case (`created_at`, `sender_id`, `reporter_email`, `listing_id`). The client then **re-maps camelCase back into a legacy snake/Supabase-style shape** (`listing_images`, `profiles`, `categories`, `avatar_url`) in `listingsApi.ts` and `messagesApi.ts`. The iOS client can consume the API shapes directly. Note also that `fetchPublicUser` is implemented twice with different shapes (`listingsApi.ts:133` and `usersApi.ts:29`).

---

## 6. Realtime (`lib/ws/wsClient.ts`, `lib/ws/WebSocketConnector.tsx`)

- **URL:** `VITE_API_URL` with `^http` replaced by `ws`, plus `/ws`. When an access token exists it's appended as **`?token=<accessToken>`** (`wsClient.ts:24-25`). Anonymous users connect without a token. There's no other handshake message.
- **Frame format (server → client):** JSON `{ "event": string, "payload": unknown }`. Parse errors are ignored. Listeners live in a module-level `Map<event, Set<fn>>`, subscribed via `onWsEvent(event, fn)`, which returns an unsubscribe function.
- **Client → server messages: none.** The socket is receive-only. Sends, reads and deletes go through REST.
- **Events received:**

| Event | Payload (as consumed) | UI reaction |
|---|---|---|
| `listing:new` | (ignored) | ListingsPage shows the "New listings just came in — tap to refresh" banner (`useListings.ts:317-321`). |
| `message:new` | `{ listingId, message: {id, sender_id, receiver_id, body, created_at, read_at} }` | UnreadProvider increments `listingId::sender_id` if `receiver_id === me`. MessagesPage refetches the whole inbox. ChatThreadPage appends the message if it's for this listing and from `otherId`, then marks the thread read. |
| `message:read` | `{ listingId, readerId }` | ChatThreadPage sets `read_at` on my messages when `readerId === otherId`, so "Sent" becomes "Seen". |
| `report:new` | `{ kind: "listing" \| "user" }` | Admins only: ReportsProvider or UserReportsProvider refetches its full list, which updates the badges. |

- **Lifecycle:** `WebSocketConnector` calls `connectWebSocket()` once auth is ready and again whenever `user?.id` changes. Cleanup calls `disconnectWebSocket()`.
- **Reconnect:** on close while `active`:
  - Exponential backoff starting at **1s, doubling, capped at 15s** (`MAX_RECONNECT_DELAY`, `:13-14`). The delay resets on `onopen`.
  - Before each reconnect, if an access token exists, it calls `refreshAccessToken()` so the URL gets a fresh token.
  - `onerror` closes the socket, which triggers the reconnect.
- **Likely bug (don't port as-is):** `onclose` unconditionally sets the module-level `socket = null` and schedules a reconnect if `active` (`:41-44`). On disconnect-then-connect (login, logout, StrictMode double effects), the **old** socket's close event arrives after the new socket opens. It nulls the new reference and schedules another `openSocket()`, so two live sockets can deliver duplicate events (for example, the unread badge counting a message twice).
- **No heartbeat**, no app-visibility handling, no push notifications.

---

## 7. Uploads

- **Picking:**
  - Listing photos: a hidden `<input type="file" accept="image/*" multiple>` triggered by a dropzone click, or HTML5 drag & drop (`CreateListingModal.tsx:371-395`, `EditListingModal.tsx:429-453`).
  - Avatar: a hidden single `<input type=file accept="image/*">` (`ProfilePage.tsx:327-333`).
  - Previews use `URL.createObjectURL`, revoked on remove or close.
- **Validation (client):**
  - Listing photos: MIME type starts with `image/`, ≤15 MB each, max 5 total (silent truncation). Main photo selectable; it goes first (position 0), others keep their order.
  - Avatar: `image/*`, ≤5 MB.
- **Compression** (`features/listings/listingImages.ts`):
  - `createImageBitmap(file)`, scaled so the **longest edge is ≤ 1280px** (`MAX_DIM`; never upscales), drawn to a `<canvas>`, then `canvas.toBlob(…, "image/jpeg", 0.72)` (`QUALITY`). Output is always `.jpg` / `image/jpeg`.
  - If decoding fails (for example HEIC outside Safari), the canvas context is missing, or `toBlob` returns null, it **falls back to the original file** with its own extension.
  - **Avatars are not compressed.** The raw file is uploaded with its original filename.
- **Upload:**
  - `POST /uploads` as multipart `FormData` with field `file`. Filename is `${index}-${Date.now()}.${ext}` for listing photos.
  - Uploads run **sequentially** with no progress UI and no retry. The response `{url}` is a public R2 URL according to the README and Privacy page.
  - Removal uses `DELETE /uploads {urls}` after a listing update, avatar replacement or listing deletion.

---

## 8. Browser-only APIs (must be replaced on native)

| API / pattern | Location(s) | Native replacement idea |
|---|---|---|
| `localStorage` (tokens) | `lib/auth/tokenStorage.ts:5,9,13,14,18,19` | `expo-secure-store` (Keychain) |
| `localStorage` (theme) + inline boot script | `components/Theme/ThemeProvider.tsx:15-16,28`; `index.html:8-20` | AsyncStorage + `useColorScheme()` |
| `sessionStorage` (robot check) | `components/RobotCheckGate/RobotCheckGate.tsx:16,40` | Drop or redesign (see 13) |
| `document.documentElement` `data-theme` attribute | `ThemeProvider.tsx:12,26` | Theme context / StyleSheet |
| `document.createElement("script")` for GIS and Turnstile | `GoogleSignInButton.tsx:12-37`; `RobotCheckGate/turnstileScript.ts:10-38` | Native SDKs or WebView |
| `window.google.accounts.id.*` | `GoogleSignInButton.tsx:72,88` | `@react-native-google-signin/google-signin` or `expo-auth-session` |
| `window.turnstile.*` | `RobotCheckGate.tsx:29-66`; `TurnstileWidget.tsx:38-56` | WebView-hosted widget, or a backend alternative |
| `ResizeObserver`, `getComputedStyle` | `GoogleSignInButton.tsx:62,94`; `TurnstileWidget.tsx:67,87` | n/a |
| `IntersectionObserver` (infinite scroll) | `features/listings/useListings.ts:257`; `features/admin/AdminPanel.tsx:192` | `FlatList` `onEndReached` |
| `window.scrollTo` / `window.scrollY` / `history.scrollRestoration` | `components/ScrollToTop/ScrollToTop.tsx:15`; `useListings.ts:53-54,244,275-279,286`; `UserListingsPage.tsx:74,79` | Native stack keeps scroll; FlatList refs |
| `element.scrollTop = scrollHeight` (chat) | `features/messages/ChatThreadPage.tsx:126` | Inverted FlatList |
| `document.body.style.overflow = "hidden"` + `keydown` Escape listeners | `ConfirmModal.tsx:30-36`; `CreateListingModal.tsx:84-91`; `EditListingModal.tsx:136-143`; `FiltersDrawer.tsx:44-51`; `ReportListingModal.tsx:33-40`; `ReportUserModal.tsx:33-40` | RN `Modal` / bottom sheet; swipe-to-dismiss |
| `document.addEventListener("pointerdown")` outside-click | `components/Navbar/Navbar.tsx:46-47` | Tab bar / native menu |
| `window.location.href = "/login"` (full reload) | `components/BanGate/BannedPage.tsx:9` | Navigation reset |
| `<a href="/listings">` full reload | `components/ErrorBoundary/ErrorFallback.tsx:25` | Navigation reset |
| `<input type="file">` | `CreateListingModal.tsx:390`; `EditListingModal.tsx:448`; `ProfilePage.tsx:329` | `expo-image-picker` (`selectionLimit: 5`), camera |
| Drag & drop (`onDrop`, `onDragOver`, `dataTransfer`) | `CreateListingModal.tsx:126-135,375-377`; `EditListingModal.tsx:185-194,433-435` | Remove |
| `URL.createObjectURL` / `revokeObjectURL` | `CreateListingModal.tsx:110,140,150`; `EditListingModal.tsx:149,169,199` | Use asset `uri` |
| `createImageBitmap` + `<canvas>` + `toBlob` | `features/listings/listingImages.ts:20,29-41` | `expo-image-manipulator` (resize 1280, compress 0.72, JPEG; also converts HEIC) |
| `FormData` with Blob | `lib/uploads/uploadsApi.ts:7-8`; `lib/api/client.ts:44` | RN FormData `{uri, name, type}` |
| `crypto.randomUUID()` | `ToastProvider.tsx:62`; `CreateListingModal.tsx:108`; `EditListingModal.tsx:166` | `expo-crypto` or a counter |
| `new WebSocket` | `lib/ws/wsClient.ts:27` | RN has `WebSocket`; add `AppState` handling |
| `onWheel` blur on number inputs | `CreateListingModal.tsx:318`; `EditListingModal.tsx:378` | `keyboardType="decimal-pad"` |
| `<input type="search">`, `type="number"`, `type="email"` | Toolbar, Filters, forms | `TextInput` keyboard types |
| `title=` tooltips (hover-only hints) | `FavoriteButton.tsx:40`; `ThemeToggle.tsx:74`; `MessagesPage.tsx:165`; `ChatThreadPage.tsx:267`; create/edit thumbnails "Set as main photo" (`CreateListingModal.tsx:405-407`); `ListingCard.tsx:35` | Long-press or visible labels |
| `:hover` effects (card lift, button glow, chip hover) | throughout CSS modules | Pressed states / haptics. No content is hover-only: delete-chat and favourite buttons are always visible. |
| Enter-to-send textarea | `ChatThreadPage.tsx:186-191` | Send button / `returnKeyType` |
| `backdrop-filter: blur()` glass | `global.css:366-367`; `Navbar.module.css:10,211`; `FavoriteButton.module.css:14`; `Login.module.css:34`; `ListingDetailPage.module.css` arrows | `expo-blur` `BlurView` |
| Google Fonts `@import` | `global.css:6` | `expo-font` bundled Inter + DM Mono |
| `confirm()` / `alert()` / `prompt()` / clipboard / `matchMedia` / `navigator.*` / `FileReader` | **Not used** | – |

---

## 9. Styling and brand

### 9.1 Theme-independent tokens (`frontend/src/styles/global.css:15-57`)

| Token | Value |
|---|---|
| `--font-sans` | `"Inter", sans-serif` (Google Fonts weights 300/400/500/600/700) |
| `--font-mono` | `"DM Mono", monospace` (weights 400/500). Used only for the info pages' "Last updated" and the 404 code. |
| `--text-xs / sm / base / lg / xl / 2xl / 3xl` | 0.75rem (12px) / 0.875rem (14px) / 1rem (16px) / 1.125rem (18px) / 1.25rem (20px) / 1.5rem (24px) / 1.875rem (30px) |
| `--space-1 / 2 / 3 / 4 / 5 / 6 / 8 / 10 / 12 / 16` | 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64 px |
| `--radius-sm / md / lg / xl / 2xl / full` | 4px / 10px / 16px / 20px / 28px / 9999px |
| `--transition-fast / base / slow` | 150ms ease / 220ms ease / 400ms ease (slow is unused) |
| `--container-max` | 1200px |
| `--container-pad` | `var(--space-6)` = 24px |
| `--navbar-height` | 64px |

### 9.2 Colour tokens, dark (default) vs light (`global.css:63-188`)

| Token | Dark (`:root`, `[data-theme="dark"]`) | Light (`[data-theme="light"]`) |
|---|---|---|
| `color-scheme` | dark | light |
| `--color-bg` | `#080c12` | `#f4f8fb` |
| `--color-bg-2` (unused) | `#0d1520` | `#e9f1f7` |
| `--color-surface` | `rgba(255,255,255,0.04)` | `rgba(15,25,35,0.03)` |
| `--color-surface-2` | `rgba(255,255,255,0.07)` | `rgba(15,25,35,0.05)` |
| `--color-surface-solid` | `#0f1923` | `#ffffff` |
| `--color-border` | `rgba(56,189,248,0.12)` | `rgba(2,132,199,0.18)` |
| `--color-border-hover` | `rgba(56,189,248,0.3)` | `rgba(2,132,199,0.4)` |
| `--color-border-subtle` | `rgba(255,255,255,0.06)` | `rgba(15,25,35,0.08)` |
| `--color-primary` | `#38bdf8` | `#0284c7` |
| `--color-primary-hover` | `#7dd3fc` | `#0369a1` |
| `--color-primary-dim` | `rgba(56,189,248,0.15)` | `rgba(2,132,199,0.12)` |
| `--color-primary-glow` | `rgba(56,189,248,0.25)` | `rgba(2,132,199,0.2)` |
| `--color-on-primary` | `#040d18` | `#ffffff` |
| `--color-primary-2` (gradient stop) | `#0ea5e9` | `#0ea5e9` |
| `--color-text` | `#f0f6fc` | `#0f1923` |
| `--color-text-muted` | `#7a92a8` | `#4a5b6b` |
| `--color-text-faint` | `#374a5a` | `#93a3b1` |
| `--color-success` | `#34d399` | `#059669` |
| `--color-error` | `#f87171` | `#dc2626` |
| `--color-warning` | `#fbbf24` | `#d97706` |
| `--color-danger` | `#f87171` | `#dc2626` |
| `--card-grad-1` | `rgba(15,25,40,0.95)` | `rgba(255,255,255,0.98)` |
| `--card-grad-2` | `rgba(8,14,24,0.98)` | `rgba(244,248,251,0.98)` |
| `--color-on-error` | `#ffffff` | `#ffffff` |
| `--color-nav-bg` | `rgba(8,12,18,0.75)` | `rgba(244,248,251,0.8)` |
| `--color-nav-bg-solid` | `rgba(8,12,18,0.95)` | `rgba(244,248,251,0.95)` |
| `--color-hover` | `rgba(255,255,255,0.05)` | `rgba(15,25,35,0.05)` |
| `--color-chip-bg` | `rgba(8,12,18,0.55)` | `rgba(255,255,255,0.7)` |
| `--color-chip-bg-hover` | `rgba(8,12,18,0.7)` | `rgba(255,255,255,0.9)` |
| `--bg-glow-1` | `rgba(56,189,248,0.07)` | `rgba(56,189,248,0.1)` |
| `--bg-glow-2` | `rgba(56,189,248,0.04)` | `rgba(56,189,248,0.06)` |
| `--shadow-sm` (unused) | `0 1px 3px rgba(0,0,0,0.5)` | `0 1px 3px rgba(15,25,35,0.08)` |
| `--shadow-md` | `0 4px 24px rgba(0,0,0,0.5)` | `0 4px 24px rgba(15,25,35,0.1)` |
| `--shadow-lg` | `0 8px 48px rgba(0,0,0,0.6)` | `0 8px 48px rgba(15,25,35,0.12)` |
| `--glow-sm` | `0 0 12px rgba(56,189,248,0.2)` | `0 0 12px rgba(2,132,199,0.15)` |
| `--glow-md` | `0 0 24px rgba(56,189,248,0.25)` | `0 0 24px rgba(2,132,199,0.18)` |
| `--glow-lg` | `0 0 48px rgba(56,189,248,0.2)` | `0 0 48px rgba(2,132,199,0.15)` |

**Page background** (`global.css:211-222`): `--color-bg` plus two fixed radial gradients: `ellipse 80% 50% at 10% -10%` with `--bg-glow-1`, and `ellipse 60% 40% at 90% 100%` with `--bg-glow-2`.

### 9.3 Hard-coded colours outside tokens (inconsistencies)

These don't adapt to the light theme:
- **`#040d18`** dark ink on primary gradients, used for active chips, Apply, Create/Edit submit, chat send, unread dot, admin buttons and the "Main" badge (`FiltersDrawer.module.css:122,129,198`, `CreateListingModal.module.css:159,214,221,312`, `ChatThreadPage.module.css:270`, `MessagesPage.module.css:~169`, `AdminPanel.module.css:121,132,198,347`). In light mode the Navbar primary button uses white (`--color-on-primary`) while these use dark ink.
- **`#0ea5e9`** gradient stop hard-coded where `--color-primary-2` exists.
- **`#f87171`** (as a `var(--color-danger, …)` fallback), **`#fbbf24`** (admin "reported" tag, fixed amber), **`#ef4444`** (destructive hover in `ConfirmModal.module.css:132`, `ProfilePage.module.css:478`), **`#08111a`** (fallback in `ErrorFallback.module.css:58`).
- Dark-sky `rgba(56,189,248,α)`: input focus ring (`global.css:307-311`), scrollbar, `::selection`, placeholder gradients, avatar gradients, the "mine" chat bubble background (`rgba(56,189,248,0.2)`, `ChatThreadPage.module.css:226`), and the auth card gradient border.
- Error tints `rgba(248,113,113, .06–.6)` for error banners, `aria-invalid` borders and danger buttons. Warning tints `rgba(251,191,36, .08–.6)`. Success tints `rgba(52,211,153,.07/.25/.35)`.
- Overlay `rgba(0,0,0,0.55)`. Thumbnail remove button `rgba(0,0,0,0.6)` / `0.82`. Slate fallback `rgba(148,163,184,0.2)` in the Login/Register dividers.

### 9.4 Typography, spacing, radii, shadows, breakpoints and component patterns

- **Type:** headings weight 600, line-height 1.25, letter-spacing −0.02em. Body 16px, line-height 1.6; `<p>` uses muted colour at line-height 1.7. Page titles are typically 24px / 700 / −0.03em. Auth titles are **gradient text** (135°, text colour at 30% → primary). Labels 14px / 500 / muted. Ad-hoc sizes: 0.65rem (chat time and status), 10px ("Main" badge), 0.8rem (toast icon), 28px (gallery arrows), 3rem (emoji icons on gate, 404 and error cards). Prices: card 18px/700 primary; detail 30px/700 primary.
- **Layout widths:**
  - Listings, Footer and Navbar containers: 1200px.
  - Listing detail: 1000px (two columns 1.1fr / 1fr, gap; one column at ≤720px).
  - Chat, inbox and info pages: 760px.
  - Report details: 640px.
  - Admin and profile: 560px.
  - Auth cards: 460px.
  - Gate, 404, error and banned cards: 440px.
  - Modals: `min(560px, 100vw−32px)` for create/edit and `min(440px, …)` for confirm/report.
  - Filters drawer: `min(380px, 90vw)`, sliding in from the right.
  - Toasts: max 380px at bottom-right; full width at ≤640px.
- **Grid:** `repeat(auto-fill, minmax(240px, 1fr))` with 20px gap; at ≤520px it's `minmax(150px, 1fr)` with 12px gap. Listing cards are 4:3 images, radius 20px, body padding 16px.
- **Radii in use:** inputs and buttons 10px (md); cards, toasts and chat bubbles 16px (lg); listing cards and the main image 20px (xl); modals and auth cards 28px (2xl); chips, badges, avatars and favourite buttons are pills or circles.
- **Breakpoints:** 768px (navbar becomes hamburger), 720px (detail single column), 640px (toast full width, footer stacks, info title 24px), 560px (create-modal row stacks; chat header hides listing title), 520px (grid 150px min, profile header stacks), 480px (admin report row stacks). Plus `prefers-reduced-motion` (spinner slows to 2.4s).
- **Z-index:** favourite button 2; mobile menu 99; navbar 100 (sticky, blurred); overlays 1000; modals and drawer 1001; toasts 2000.
- **Motion:** button hover lifts −1px; card hover lifts −3px with `glow-sm + shadow-lg`; favourite button scales 1.08 on hover and 0.92 on press; modals fade and move from −46% to −50%, drawer slides, both 250–280ms; toasts enter translateY(8px) scale .98 and exit translateX(12px); FAQ "+" rotates 45°.
- **Component recipes:**
  - **Primary button:** `linear-gradient(135deg, --color-primary, --color-primary-2)`, ink `--color-on-primary` (or the hard-coded `#040d18`), radius 10, `glow-sm`. Hover: gradient `primary-hover → primary`, `glow-md`, −1px.
  - **Secondary:** transparent background, 1px `--color-border`, muted text. Hover: text colour and border-hover.
  - **Destructive:** solid `--color-error` with `--color-on-error` ink. Hover `#ef4444` with a red glow.
  - **Sell button:** `primary-dim` background, `border-hover` border, primary text. Hover: full gradient.
  - **Chips:** pills, surface background, border. Active state is the gradient with dark ink and weight 600.
  - **Badges:** navbar count pill 18px (`primary-dim` / primary). Inbox unread pill 22px solid primary. Category pill uppercase, 12px, letter-spacing .03em. Admin pill amber; Banned pill red.
  - **Banners:** error `rgba(248,113,113,.07)` background / `.25` border; info `primary-dim` / `primary-glow`; success `rgba(52,211,153,.07/.25)`.
  - **Inputs:** `surface-2` background, 1px border, radius 10, padding 12/16. Focus: sky border, 3px ring and `glow-sm`. Invalid: red border and ring.
  - **Toast:** solid surface, 3px left accent (success, error or primary), 22px round icon "✓" / "!" / "i", × close.
  - **Auth card:** 1px gradient border wrapper (radius 28, `glow-lg + shadow-lg`), inner card `linear-gradient(160deg, card-grad-1, card-grad-2)`, padding 40/32, blur 20.

### 9.5 Logo, favicon and tone

- **BrandMark** (`components/BrandMark/BrandMark.tsx`): 64×64 SVG, rounded square (`rx=14`, about 22% corner) filled **`#38bdf8`** (fixed, not theme-aware), with a **white Material-style shopping-cart glyph** (24-unit path, `translate(12 12) scale(1.7)`). `aria-hidden`.
  - Rendered at 30px (Navbar, Footer) and 34px (auth header). The wrapper class `.logoIcon` also applies a gradient background, 10px radius and `glow-sm` to the SVG element; the gradient is mostly hidden behind the SVG's own fill.
- **Wordmark:** "MarketPlace" (capital M and P), Inter 700, 18px, −0.02em, `--color-text`, 8px gap after the mark.
- **Favicon:** `public/favicon.svg`, the same artwork. **`<title>` is `marketplace-c2c`** (`index.html:7`), a leftover package name.
- **Visual tone:** "Glassy & Gradient (Dark + Sky Blue)", per the CSS header comment. Near-black navy background with faint sky-blue radial glows, translucent blurred surfaces, thin sky-tinted borders, sky gradient CTAs with glows, pill chips and large rounded cards. The light theme is "Airy & Gradient". Emoji are used as icons: 📍 💬 🚩 🖼️ 📦 ✉️ ✅ ⏳ ⚠️ 🚫 🧭 👋.
- **Copy tone:** friendly, short, second person, mostly British/EU English ("licence", "organisational", "enquiries") but "favorites" and "behavior" are US spellings. Samples:
  - "Buy and sell anything, locally."
  - "New listings just came in — tap to refresh"
  - "No messages yet. Say hello 👋"
  - "Just checking you're human"
  - "Thanks - we'll review this listing."
  - "Sign in to save favorites."
  - "Tap a photo to set it as the main one."
  - Footer: "A free C2C marketplace to buy and sell secondhand items locally - electronics, furniture, clothing and more. Browse by category, city and price, then deal directly with sellers."
- **Dated or inconsistent items:**
  - The `<title>` above.
  - Hyphen vs em-dash used inconsistently.
  - "Click to upload or drag & drop" next to "Tap a photo…".
  - The five auth CSS modules duplicate the same card styles, and `AuthHeader.module.css` duplicates the header styles inside `Login.module.css`.
  - Unused `.btnLogout` and `.mobileBtnLogout` in `Navbar.module.css:157-295`.
  - Unused tokens `--color-bg-2`, `--shadow-sm`, `--transition-slow`.
  - The Google button is forced to a light colour scheme.
  - The admin badge reuses the warning colour.
  - The README still says Node 18 and Netlify.

---

## 10. Info pages and static content

All three pages are hard-coded JSX with no CMS. They share `features/info/InfoPage.module.css`: 760px column, "← Back to MarketPlace" link to `/`, 30px title, 18px muted lead, and a mono "Last updated" line.

- **FAQ** (`features/info/FaqPage.tsx`, about 250 words): 5 accordion items, one open at a time, `aria-expanded`, "+" rotates to ×.
  1. How do I post a listing? (Sell → login → title, category, price, description, up to five photos → "Publish listing".)
  2. How do I edit or remove a listing I posted?
  3. How do I contact a seller? **Outdated**: it says to reach out from the seller's profile and see their other items there, but the real flow is the "Message seller" button on the listing, and profiles don't link to a non-owner's listings.
  4. I forgot my password. What do I do? (Also mentions the Security section of the profile.)
  5. How do I report a suspicious listing or user? (One sentence with no final full stop.)
- **Terms & Conditions** (`features/info/TermsPage.tsx`, about 700 words, "Last updated: 9 June 2026"): 13 sections.
  - Sections: Introduction; Eligibility (18+); Your account; Listings and content (prohibited: illegal/stolen/counterfeit, weapons/drugs/tobacco/alcohol, misleading/spam, IP/privacy infringement, offensive); Role of MarketPlace (venue only, no payments or delivery); Fees (free); Licence to your content; Acceptable use; Disclaimers; Limitation of liability; Suspension and termination; Changes; Governing law (Republic of Bulgaria, EU ODR).
  - **Contains placeholders `[Company Name]` and `[UIC / EIK]`.**
- **Privacy Policy** (`features/info/PrivacyPage.tsx`, about 550 words, "Last updated: 9 June 2026"): 10 sections.
  - Sections: Who we are; Information we collect (account, profile, listing, technical); How we use it; Legal bases; Sharing (processors named: **Neon** database, **Render** backend hosting, **Cloudflare R2** files, **Google** email); Storage and retention; Your GDPR rights (Bulgarian CPDP, with the Cyrillic name); Cookies and local storage; Children (under 18); Changes.
  - Contact `support@marketplace.bg`. **Placeholders `[Company Name]`, `[UIC / EIK]`, `[Company address, Bulgaria]`.**
  - It doesn't mention Cloudflare Turnstile or Google Sign-In as processors.
- **Footer links** (`components/Footer/Footer.tsx:23-34`): heading "Help & Legal" with FAQ, Terms & Conditions and Privacy Policy. Plus a brand blurb and "© {year} MarketPlace. All rights reserved."

---

## 11. Tests

- **Config:** Vitest, `environment: "node"`, `include: ["src/**/*.test.ts"]` (`vitest.config.ts`). `vitest` is listed under **dependencies**, not devDependencies (`package.json:19`).
- **4 files, 29 tests, pure logic only.** There are no component, hook, WebSocket, routing, accessibility or e2e tests. The README mentions "URL parsing" tests; none exist.
  - `src/lib/api/client.test.ts` (13 tests):
    - `refreshAccessToken`: no token → null; stores the rotated pair; clears tokens on failure; single-flight across concurrent callers; a fresh refresh is allowed after the previous one settles.
    - `apiFetch`: Bearer header present or absent; retries once with the new token after a 401; no retry when there was no token; returns the original 401 if the refresh fails.
    - `apiJson`: returns the parsed body; throws the server `error`; falls back to "Something went wrong".
  - `src/lib/auth/tokenStorage.test.ts` (5 tests): round-trip, overwrite, clear, and clear when empty, against an in-memory `localStorage` stub.
  - `src/lib/authErrors.test.ts` (4 tests): already-registered, weak password, case-insensitivity, fallback.
  - `src/lib/format.test.ts` (7 tests): `formatPrice` gives "1.200,00 €", "0,00 €", "19,90 €" and "Price on request"; `formatDate` gives "16 July 2026", and "" for null or invalid input.
- **Portable to the native app as-is:** client refresh logic, `format`, `authErrors`.

---

## 12. Accessibility and i18n

**Accessibility:**
- **ARIA present:**
  - `aria-label` on icon buttons: modal and drawer ×, favourite ("Add to favorites" / "Remove from favorites", plus `aria-pressed`), theme toggle ("Switch to light/dark theme"), password eye ("Show/Hide password"), hamburger ("Toggle menu" with `aria-expanded`), gallery arrows ("Previous/Next image"), thumbnails ("Image n"), delete chat, send, filter price inputs.
  - `role="dialog"` and `aria-modal` on modals, `aria-hidden` when closed.
  - Spinner `role="status" aria-label="Loading"`; toasts `role="status"` inside `aria-live="polite"`.
  - `aria-invalid` on invalid fields; `aria-expanded` on FAQ items; Footer `nav aria-label="Footer"`.
  - Labels use `htmlFor` for text inputs; the Category and Photos labels aren't associated with a control.
- **Gaps:**
  - Global `button { outline: none }` (`global.css:334`) with no `:focus-visible` replacement (only the password toggle has one), so **keyboard focus is invisible**.
  - Modals have no focus trap, no initial focus and no focus return.
  - Error messages aren't linked via `aria-describedby`.
  - The dropzone and photo thumbnails are clickable `<div>`s, not keyboard-operable.
  - Emoji icons have no labels.
  - Listing images use the title as alt; preview thumbnails use `alt=""`.
  - `<html lang="en">`.
- **Escape** closes all modals and the drawer.

**i18n and formatting:**
- **No i18n framework.** Every string is hard-coded English inline in components. Plurals are ternaries ("listing/listings", "report/reports").
- `lib/format.ts`:
  - `formatPrice(n)`: `Intl.NumberFormat("de-DE", {style:"currency", currency:"EUR", maximumFractionDigits:2})` gives "1.200,00 €". `null` gives "Price on request" (though listings always require a price).
  - `formatDate(iso)`: `Intl.DateTimeFormat("en-GB", {day:"numeric", month:"long", year:"numeric"})` gives "16 July 2026"; invalid or null input gives "".
- Duplicated local formatters:
  - `ChatThreadPage.tsx:32-42` (en-GB "16 Jul, 14:05")
  - `ReportDetailsPage.tsx:30-41` and `UserReportDetailsPage.tsx:30-41` (en-GB "16 Jul 2026, 14:05")
- **Mixed locales:** German number format, British dates, English UI, Bulgarian legal context, EUR only. "€" is hard-coded in the labels "Price (€)" and "Price range (€)". Times use the device's local timezone.
- **Number input pitfall:** prices are parsed with `Number(value)`, so a "," decimal separator (common on BG/DE iOS keyboards) gives `NaN` and fails with "Price must be greater than 0".

---

## 13. Observations for the iOS port

### 13.1 Need a backend or product decision

1. **Cloudflare Turnstile.**
   - The on-load gate is purely client-side (sessionStorage) and protects nothing server-side, so it can likely be dropped on iOS.
   - Login and register send `turnstileToken`; the frontend behaviour implies the backend requires it when its secret is set (confirm in backend discovery).
   - Options: host the widget in a WebView; have the backend skip Turnstile for attested mobile clients (App Attest / DeviceCheck); or add a mobile-specific auth path.
2. **Google Sign-In.**
   - The web sends a GIS ID token for the **web** client ID to `POST /auth/google`. A native Google SDK issues ID tokens with the **iOS client ID** as audience, so the backend must accept multiple audiences.
   - App Store Guideline 4.8 will likely require **Sign in with Apple** once Google login is offered, which needs a new backend endpoint (e.g. `/auth/apple`).
3. **Email links point at web routes:** `/verify-email?token=` and `/reset-password?token=`. For the app to handle them, you need Universal Links (an `apple-app-site-association` file on the web domain) plus native screens for both routes, or to keep these flows web-only.
   - Verify-email currently **signs the user in on the web**; the app wouldn't receive those tokens.
   - Check which base URL the backend uses when building these emails.
4. **Push notifications don't exist.** Message and report alerts are WS-only. iOS needs APNs/Expo push plus a backend device-token registration endpoint, with sends triggered on `message:new` (and maybe `report:new`).
5. **UGC compliance (Guideline 1.2).** Report listing and report user exist, and account deletion exists (`DELETE /users/me`). **There's no block-user feature**, which App Review expects for chat and UGC apps. This needs a backend change.
6. **Legal pages contain placeholders** (`[Company Name]`, `[UIC / EIK]`, address). App Store Connect requires a real privacy policy URL. The Privacy page also doesn't mention Turnstile or Google Sign-In.
7. **Server limits** for upload size, page size and max text lengths aren't visible from the frontend. The web has no max length on title, description or message. Confirm the backend limits and mirror them; a shared zod schema package (section 3) would keep them in sync.
8. **WS auth sends the access token in the query string.** This works on native but tokens can end up in proxy logs. Consider a first-message auth handshake.

### 13.2 Web mechanics to replace (see section 8)

- Use `expo-secure-store` for tokens and keep single-flight refresh with rotation.
- Replace the IntersectionObserver infinite scroll with `FlatList` `onEndReached` (page size 10 for listings and admin users).
- Native stack navigation makes the custom scroll-restoration and list caches mostly unnecessary. A query cache keyed like `listCache` (by filter query) would replace both `listCache` and `facetsCache`.
- Use `expo-image-picker` (max 5, camera plus library) and `expo-image-manipulator` (1280px longest edge, JPEG 0.72; also handles **HEIC**). Compress avatars too: the web uploads them raw with a 5 MB cap, which iPhone photos often exceed. Use RN `FormData` with `{uri, name, type}` under field `file`.
- Turn the modals (create, edit, confirm, report) into native modals or sheets; the filters drawer becomes a bottom sheet; the navbar and hamburger become a tab bar (Listings, Sell, Messages with badge, Favorites, Profile; Admin conditional).
- Make the chat an inverted FlatList with a send button. Refetch unread counts on screen focus and on `AppState` foreground rather than on every route change. Reconnect the WS on foreground and disconnect in the background.
- Swap the blur effects for `expo-blur`, bundle Inter and DM Mono with `expo-font`, and use `useColorScheme()` as the default theme (the web ignores the system theme).
- Use a decimal-pad keyboard with locale-aware price parsing (accept ","), and add a min ≤ max check in filters.

### 13.3 Bugs and gaps to avoid copying

- **WS duplicate-socket race** on reconnect or user change (section 6).
- **Silent failures:** chat delete, report dismiss, mark-seen and mark-read ignore non-2xx responses (5.1), so the UI reports success.
- **Infinite spinners:** MessagesPage, FavoritesPage and the facets load have no error handling.
- **Listing create isn't atomic:** the listing is created, then photos uploaded, then the listing updated. A photo failure leaves an orphan listing without images, and a retry creates a duplicate. Prefer uploading first and then a single create call, or a server-side transaction.
- The edit flow can report an error even though the save succeeded (failure in `DELETE /uploads`).
- A failed token refresh doesn't clear `user`. Profile updates don't refresh `AuthContext.user` (stale city prefill).
- Guards use push-navigation redirects (back-button trap). There's no guest-only redirect on Login/Register. `BanGate` shows a blank screen during startup auth; use a splash screen on native.
- Escape on the Create modal skips the reset. Filters "Clear" doesn't clear the search or close the drawer. Favorites and UserListings have no pagination and rely on the server default limit.
- Data-shape legacy: the snake_case remapping layer and two `fetchPublicUser` implementations. The iOS client should use the API shapes directly.
- Inconsistent error copy: `friendlyAuthError` is only used on Register. Theme tokens are bypassed by hard-coded colours (9.3); generate a single native token map from table 9.2 instead.

### 13.4 Scope suggestions

- The admin features (panel, report details, ban/unban) are web-friendly and admin-only. Consider leaving them out of iOS v1, but keep the `role === "banned"` handling and the banned screen.
- Shared listing URLs (`/listings/:id`, `/profile/:id`) are good Universal Link candidates.
