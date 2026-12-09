# Navigation map

> Tabs → stacks → sheets and modals; the Expo Router file tree; deep links and Universal Links. Screen IDs are from [screen-inventory.md](screen-inventory.md). The HIG references are from `docs/research/apple-policy-and-hig.md` §6.

## 1. Tab bar decision

**Recommendation: 5 native tabs: Browse · Favorites · Sell · Inbox · Profile.**

**Tab bar settings:**
- Uses the system tab bar via Expo Router **NativeTabs** (`expo-router/native-tabs`, SDK 58). On iOS 26+ it gets Liquid Glass automatically.
- `minimizeBehavior="onScrollDown"`: the tab bar floats and minimizes on scroll.
- **No search tab** in v1.

| Tab | Label | SF Symbol (unselected / selected) | Root route | Badge | Guest sees |
|---|---|---|---|---|---|
| 1 | **Browse** | `square.grid.2x2` / `square.grid.2x2.fill` | `/listings` (BRW-01) | — | Full content |
| 2 | **Favorites** | `heart` / `heart.fill` | `/favorites` (FAV-01) | — (the web count badge is dropped: HIG says badges are for critical info) | "Log in to save favorites" |
| 3 | **Sell** | `tag` / `tag.fill` | `/sell` (SEL-01) | — | Seller explainer + Log in |
| 4 | **Inbox** | `bubble.left.and.bubble.right` / `.fill` | `/messages` (INB-01) | Number of conversations with unread messages (web parity) | "Log in to see your messages" |
| 5 | **Profile** | `person.crop.circle` / `.fill` | `/profile` (PRO-01) | Dot for admins with unseen reports | Sign-in card + Help & legal + Appearance |

### Options considered

| Option | Tabs | HIG fit | Verdict |
|---|---|---|---|
| **A. Sell as a section** (recommended) | Browse · Favorites · **Sell** · Inbox · Profile | ✓ The Sell tab **navigates** to the seller's area ("Your listings" + a prominent **List an item**). The create flow is a modal **from inside** that section. This matches "Use a tab bar to support navigation, not to provide actions." | **Chosen.** It's discoverable (like the web's always-visible "+ Sell"), gives J3 "Manage my listings" a home, and needs no tab-press interception. |
| B. Sell as an action tab | Same tabs, but tapping Sell presents the create modal | ✗ The tab is an action. NativeTabs maps to `UITabBarController`, and intercepting a tab press to show a modal instead of switching isn't a standard capability (verify). | Rejected. Common in marketplaces, but against HIG and fragile with native tabs. |
| C. Toolbar "+" | Browse · Favorites · Inbox · Profile, plus "+" on Browse | ✓ | Rejected. Selling is a core goal for half the personas. A "+" in one screen's toolbar is easy to miss, and "my listings" ends up buried in Profile. |
| D. A + Search tab (`role="search"`) | 5 tabs + search | ~ Supported by NativeTabs SDK 58, but it makes **6** items on iPhone. | Rejected for v1. Browse **is** search: the web `/listings` and `GET /listings` combine the feed, search and filters. A search tab would duplicate BRW-01. |
| E. Home + Search tab | Home · Favorites · Inbox · Profile + Search, Sell via "+" | ✓ | **Revisit post-v1**, if Browse gets curated content (categories, recent, nearby) that makes "Home" and "Search" truly different. |

**Search placement in v1:** a native header search bar in Browse (placeholder text). It collapses with the large title. Filters open as a sheet; sort lives inside Filters. **Re-tapping the Browse tab** scrolls to the top, then focuses search.

---

## 2. Navigator structure

```mermaid
flowchart TB
    subgraph ROOT["Root Stack · app/_layout.tsx (providers, splash gate, update gate, suspended gate)"]
        direction TB
        GATE{"session state"}
        GATE -->|"app version below minSupportedAppVersion"| UPD["SYS-05 Update required (replaces navigator)"]
        GATE -->|"banned"| SUSP["SYS-02 Account suspended (replaces navigator)"]
        GATE -->|"guest / user / admin"| TABS

        subgraph TABS["(tabs) · NativeTabs · floating, minimizes on scroll"]
            direction LR
            subgraph T1["(browse) Stack"]
                B1["BRW-01 Browse /listings"]
                B2["BRW-02 Filters (formSheet)"]
            end
            subgraph T2["(favorites) Stack"]
                F1["FAV-01 Favorites /favorites"]
            end
            subgraph T3["(sell) Stack"]
                S1["SEL-01 Sell /sell"]
            end
            subgraph T4["(inbox) Stack"]
                I1["INB-01 Inbox /messages"]
            end
            subgraph T5["(profile) Stack"]
                P1["PRO-01 Profile /profile"]
                P3["PRO-03 Settings"]
                P4["PRO-04 Blocked users (Proposed)"]
                P5["PRO-05 Notifications (Roadmap)"]
                P6["PRO-06 Delete account"]
                subgraph MOD["Moderation stack (Stack.Protected: isAdmin)"]
                    A1["ADM-01 Moderation /admin"]
                    A2["ADM-02 Listing reports"]
                    A3["ADM-03 User reports"]
                    A4["ADM-04 Message report (Proposed)"]
                end
            end
            subgraph SHARED["Shared routes, pushed in the current tab's stack"]
                D3["BRW-03 Listing detail /listings/[id]"]
                D5["BRW-05 Public profile /profile/[id]"]
                D6["BRW-06 User listings /profile/[id]/listings"]
                C2["INB-02 Chat /messages/[l]/[o]"]
            end
        end

        subgraph AUTH["(auth) · modal page sheet with its own Stack"]
            U1["AUT-01 Log in"] --> U2["AUT-02 Create account"] --> U3["AUT-03 Check email"]
            U1 --> U4["AUT-04 Forgot password"]
            U5["AUT-05 Reset password"] --> U1
            U6["AUT-06 Verify email"]
        end

        subgraph MODALS["(modals) · registered on the Root Stack"]
            M1["SEL-02 New listing (page sheet)"]
            M2["SEL-03 Edit listing (page sheet)"]
            M3["BRW-04 Photo viewer (fullScreenModal)"]
            M4["PRO-02 Edit profile (page sheet)"]
            R1["RPT-01/02/03 Report (formSheet, medium)"]
        end

        subgraph INFO["(info) · page sheets with Done"]
            N1["INF-01 FAQ"]
            N2["INF-02 Terms"]
            N3["INF-03 Privacy"]
            N4["INF-04 What you can't sell (Proposed)"]
        end

        NF["SYS-03 Not found"]
    end

    B1 --> D3
    F1 --> D3
    S1 --> D3
    S1 --> M1
    D3 --> M3
    D3 --> D5 --> D6
    D3 --> C2
    I1 --> C2
    D3 --> M2
    D3 --> R1
    D5 --> R1
    C2 --> R1
    P1 --> M4
    P1 --> P3 --> P4
    P3 --> P6
    P1 --> A1 --> A2
    A1 --> A3
    A1 --> A4
    A2 --> D3
    A3 --> D5
    P3 --> INFO
    AUTH -.->|"links"| INFO
    M1 -.->|"notice link"| N4
    D3 -.->|"gated action (guest)"| AUTH
    M1 -.->|"session expired: re-auth sheet stacks over the modal"| AUTH
```

### Presentation rules

| Kind | Used for | Dismiss | Notes |
|---|---|---|---|
| **Push** (native stack, swipe-back) | Detail screens, chat, settings sub-screens, moderation | Back / edge swipe | The tab bar stays visible (HIG: hide it only under modals). |
| **Page sheet** (`presentation: "modal"`) | Auth stack, New/Edit listing, Edit profile, Help & legal | Cancel/Close leading, Done/primary trailing. Swipe down, **blocked when dirty** → discard action sheet. | Sheets use Liquid Glass automatically. Content inside doesn't. |
| **Form sheet** (`presentation: "formSheet"`, `sheetAllowedDetents`) | Filters (medium/large), Report (medium), Category picker (medium), permission explainers | Grabber, swipe, Cancel | For brief tasks (HIG). |
| **Full-screen modal** | Photo viewer | Swipe down, Close | Immersive media. |
| **Replace root** | SYS-05 Update required, SYS-02 Suspended | — (SYS-05: Update only; SYS-02: Contact support or Log out) | Not a navigation; the root layout swaps its tree. SYS-05 wins over SYS-02 and works for guests. |
| **Stacked modal** | Re-auth sheet over SEL-02, SEL-03 or PRO-02; info sheet over the auth sheet; RPT sheet over INB-02 | Topmost first | Form state underneath is preserved. |

### Navigation behaviours

- **Back stacks for deep links.**
  - Root `unstable_settings.initialRouteName = "(tabs)"`.
  - Each tab stack sets its root as `initialRouteName`, so a cold-start deep link to `/listings/[id]` has **Browse** underneath and **Back** works (the web falls back to `/listings`, §2.3).
- **Shared routes and deep links.**
  - Listing, profile and chat are registered in every tab stack (array group `(browse,favorites,sell,inbox,profile)`), so pushing keeps the user in their current tab.
  - A **cold** deep link opens listings and profiles in **Browse** and chats in **Inbox**.
  - *Verify* how Expo Router resolves array-group duplicates. If needed, pin it in `app/+native-intent.tsx` (native) and with a redirect on web.
- **Tab re-tap:** pop to the root, then scroll to the top (native behaviour). Browse also focuses search on a second re-tap.
- **Guards:**
  - `Stack.Protected guard={isLoggedIn}` for auth-only routes. `Stack.Protected guard={isAdmin}` for `admin/*`.
  - A guest landing on a protected path via a link gets the auth sheet over the tab root, with a pending `navigate(href)` intent. On success the app navigates there.
  - Guards use **replace**, never push (fixes the web back-button trap, §1.1).
- **Guest-only routes:** `/login` and `/register` redirect a logged-in user to `/profile` (the web has no such guard).
- **State preserved across tab switches:** each stack keeps its scroll and screens. This replaces the web's `listCache`, scroll restoration and `ScrollToTop` (frontend §2.1).

---

## 3. Expo Router file tree

```text
app/
├── _layout.tsx                    # Root Stack. Providers (query client, auth, theme, ws, toasts).
│                                  # Holds the splash (SYS-01). Renders UpdateRequiredScreen (SYS-05) when the app version
│                                  # is below GET /config minSupportedAppVersion, else SuspendedScreen (SYS-02) when banned.
│                                  # unstable_settings.initialRouteName = "(tabs)".
│                                  # Registers (auth) as modal, (modals)/* and (info)/* with their presentations.
├── index.tsx                      # SYS-04  <Redirect href="/listings" />
├── +not-found.tsx                 # SYS-03
├── +native-intent.tsx             # Normalise incoming URLs (e.g. https host → path; marketplace:// → path).
│                                  # Choose the tab for shared routes.
│
├── (tabs)/
│   ├── _layout.tsx                # NativeTabs: (browse) (favorites) (sell) (inbox) (profile). Badges. minimizeBehavior.
│   │                              # Web: a platform-specific layout or JS tabs if NativeTabs has no web fallback (verify).
│   ├── (browse)/
│   │   ├── _layout.tsx            # Stack; initialRouteName "listings/index"
│   │   └── listings/
│   │       ├── index.tsx          # BRW-01  /listings
│   │       └── filters.tsx        # BRW-02  formSheet
│   ├── (favorites)/
│   │   ├── _layout.tsx
│   │   └── favorites.tsx          # FAV-01  /favorites
│   ├── (sell)/
│   │   ├── _layout.tsx
│   │   └── sell.tsx               # SEL-01  /sell
│   ├── (inbox)/
│   │   ├── _layout.tsx
│   │   └── messages/
│   │       └── index.tsx          # INB-01  /messages
│   ├── (profile)/
│   │   ├── _layout.tsx            # Stack with <Stack.Protected guard={isAdmin}> around admin/*
│   │   ├── profile/
│   │   │   └── index.tsx          # PRO-01  /profile
│   │   ├── settings/
│   │   │   ├── index.tsx          # PRO-03  /settings
│   │   │   ├── blocked.tsx        # PRO-04  /settings/blocked (Proposed)
│   │   │   ├── notifications.tsx  # PRO-05  /settings/notifications (Roadmap; not registered until it ships)
│   │   │   └── delete-account.tsx # PRO-06  /settings/delete-account
│   │   └── admin/
│   │       ├── index.tsx          # ADM-01  /admin?tab=&filter=
│   │       ├── reports/[listingId].tsx         # ADM-02
│   │       ├── user-reports/[userId].tsx       # ADM-03
│   │       └── message-reports/[reportId].tsx  # ADM-04 (Proposed)
│   └── (browse,favorites,sell,inbox,profile)/  # Shared routes (one implementation, every tab stack)
│       ├── listings/[id].tsx                   # BRW-03  /listings/[id]
│       ├── profile/[id]/index.tsx              # BRW-05  /profile/[id]
│       ├── profile/[id]/listings.tsx           # BRW-06  /profile/[id]/listings
│       └── messages/[listingId]/[otherId].tsx  # INB-02  /messages/[listingId]/[otherId]
│
├── (auth)/                        # Presented as a modal page sheet; has its own Stack
│   ├── _layout.tsx                # Stack; Close button; Stack.Protected guard={!isLoggedIn} for login/register/check-email
│   ├── login.tsx                  # AUT-01  /login
│   ├── register.tsx               # AUT-02  /register
│   ├── check-email.tsx            # AUT-03  /check-email?email=
│   ├── forgot-password.tsx        # AUT-04  /forgot-password
│   ├── reset-password.tsx         # AUT-05  /reset-password?token=
│   └── verify-email.tsx           # AUT-06  /verify-email?token=
│
├── (modals)/                      # No _layout: each route sits on the Root Stack with its own presentation
│   ├── sell/new.tsx               # SEL-02  /sell/new             (modal, guarded dismiss)
│   ├── listings/[id]/edit.tsx     # SEL-03  /listings/[id]/edit   (modal)
│   ├── listings/[id]/photos.tsx   # BRW-04  /listings/[id]/photos (fullScreenModal)
│   ├── profile/edit.tsx           # PRO-02  /profile/edit         (modal)
│   └── report/
│       ├── listing/[id].tsx       # RPT-01 (formSheet)
│       ├── user/[id].tsx          # RPT-02 (formSheet)
│       └── message/[id].tsx       # RPT-03 (formSheet, Proposed)
│
└── (info)/                        # No _layout; page sheets with Done; reachable from Settings, Profile, Auth, Sell
    ├── faq.tsx                    # INF-01  /faq
    ├── terms.tsx                  # INF-02  /terms
    ├── privacy.tsx                # INF-03  /privacy
    └── prohibited-items.tsx       # INF-04  /prohibited-items (Proposed)
```

**Route notes:**
- Static segments win over dynamic ones: `/listings/filters` and `/profile/edit` don't collide with `[id]`. *Verify* that nested static paths under `(modals)` (`/listings/[id]/edit`) and shared `listings/[id].tsx` resolve as intended. If they don't, rename the modal paths (e.g. `/edit-listing/[id]`); those URLs aren't web routes.
- Components that aren't routes: `CategoryPickerSheet` (SEL-04), `CameraPrimer` (PRM-01), `PushPrimer` (PRM-02, Roadmap), `SuspendedScreen` (SYS-02), `UpdateRequiredScreen` (SYS-05), `TurnstileWidget`, `Toast`.

---

## 4. Deep links and Universal Links

**Schemes:**
- **Universal Links:** `https://<web-host>/…`. These need a paid Apple Developer account, the Associated Domains entitlement, and an AASA file on the web host (research §7, backend gap #10).
- **Dev scheme:** `marketplace://…`, the same paths.
- **Web preview:** same URLs (decision 2).

| Path (web = app) | Screen | Logged out | Logged in | Notes |
|---|---|---|---|---|
| `/` | SYS-04 → BRW-01 | Browse | Browse | `replace` |
| `/listings?q&category&city&min&max&sort` | BRW-01 | Public | same | Params set the search and filters (web parity; `category` is an id) |
| `/listings/[id]` | BRW-03 | Public; actions open the auth sheet | same | Non-UUID or 404 → in-place gone state (E7) |
| `/listings/[id]/edit` | SEL-03 | Auth sheet → then owner check | Owner only. Others → BRW-03 + toast `copy:listing.noPermission` | Not on the web |
| `/profile` | PRO-01 | Guest variant | Account hub | New path (the web has none) |
| `/profile/[id]` | BRW-05 | Public | `id === me` → `replace('/profile')` | |
| `/profile/[id]/listings` | BRW-06 | Public | Owner variant when `id === me` | |
| `/profile/edit` | PRO-02 | Auth sheet → then open | Open | New |
| `/favorites` | FAV-01 | Soft auth (guest state in the tab) | Open | |
| `/messages` | INB-01 | Soft auth | Open | |
| `/messages/[listingId]/[otherId]` | INB-02 (in Inbox) | Auth sheet over Inbox → then open | Open. `otherId === me` → `replace('/messages')` | Non-UUID → gone state |
| `/sell` | SEL-01 | Soft auth | Open | New |
| `/sell/new` | SEL-02 | Auth sheet → then open | Open | New |
| `/settings` | PRO-03 | Guest variant (Appearance, Help) | Open | New |
| `/settings/blocked` | PRO-04 | Auth | Open | **Proposed** |
| `/settings/notifications` | PRO-05 | Auth | Open | **Roadmap**: not registered until shipped |
| `/settings/delete-account` | PRO-06 | Auth | Open | New |
| `/faq`, `/terms`, `/privacy` | INF-01..03 | Public | same | Page sheet over Browse |
| `/prohibited-items` | INF-04 | Public | same | **Proposed** |
| `/admin?tab=reports\|users\|messages&filter=…` | ADM-01 | Auth sheet → admin check | Admin: open. Others: toast `copy:admin.noAccess` → `/listings` | Excluded from Universal Links |
| `/admin/reports/[listingId]` | ADM-02 | same | same | " |
| `/admin/user-reports/[userId]` | ADM-03 | same | same | " |
| `/admin/message-reports/[reportId]` | ADM-04 | same | same | **Proposed** |
| `/login`, `/register` | AUT-01 / 02 | Auth sheet | `replace('/profile')` | Guest-only |
| `/forgot-password` | AUT-04 | Auth sheet | Auth sheet (allowed) | |
| `/reset-password?token=` | AUT-05 | Auth sheet | Allowed. Success signs out locally (server revokes all refresh tokens). | **Email link** |
| `/verify-email?token=` | AUT-06 | Auth sheet → signs in | If signed in as a different user, the new session replaces it (**assumption**) | **Email link** |
| anything else | SYS-03 | | | |

### Proposed AASA `components` (served from the web host)

| Match | Include? | Why |
|---|---|---|
| `/listings`, `/listings/*` | ✓ | Shared links (main growth path) |
| `/profile/*` | ✓ | Shared profiles |
| `/favorites`, `/messages`, `/messages/*` | ✓ | Own content; opens the app if installed |
| `/verify-email*`, `/reset-password*` | ✓ | Email links (decision 2) |
| `/faq`, `/terms`, `/privacy` | ✓ | Harmless |
| `/admin*` | ✗ | Desktop moderation stays on the web (research §7). Admins reach `/admin` in-app via Profile → Moderation. |
| `/login`, `/register`, `/forgot-password` | ✗ | Web auth pages stay on the web |

**Known iOS behaviour:** Universal Links don't fire when the user is already on the same domain in Safari. Email links in Mail work.

**Until a paid account exists:** email links open the website. The web verifies and signs the user in **on the web**; the app user then logs in manually (J6a).

---

## 5. Web preview at phone width

| Native | Web preview (Expo web, same routes) |
|---|---|
| NativeTabs (floating glass) | Bottom tab bar at ≤ 600 px. On wider screens, the app renders in a centred **480 px phone column** (**assumption**: the preview previews the app; it doesn't replace the web app). |
| Native stack + swipe-back | Browser history. The URLs equal the web routes. |
| Page sheets / form sheets | Centred modal at ≥ 600 px; bottom sheet at phone width |
| Context menus (long-press) | A visible ⋯ button on cards (also helps accessibility) |
| SF Symbols | Fallback icon set (design-system decision) |
| Haptics | No-op |
| Share sheet | Web Share API, else "Copy link" |
| Turnstile WebView | The normal Turnstile widget (decision 5) |
| Google native SDK | Google Identity Services button |
| Apple button (flag) | Hidden on web in v1 (web SIWA needs a Services ID; research §8) |
| Pull to refresh | Toolbar refresh button |
| **Blocker** | API CORS allows a single origin, so the preview origin is blocked until backend gap #1 is fixed. WS has the same Origin check (gap #2). |
