# Wireframes (low fidelity)

> One section per screen: an ASCII sketch, the ordered component list, interactions and states. **Generic component names** (in `code`) are for the design-system and feature agents; see §1. Screen IDs and routes are from [screen-inventory.md](screen-inventory.md). Copy keys are from [copy-and-tone.md](copy-and-tone.md). HIG references are from `docs/research/apple-policy-and-hig.md` §6.
>
> Sketches show an iPhone (6.1"/6.3", compact width, portrait), dark appearance, default text size. The tab bar is drawn as `( Browse | Favorites | Sell | Inbox 3 | Profile )`.

## 0. Global layout rules

| Rule | Detail |
|---|---|
| **Liquid Glass only on the controls layer** | Glass belongs to the tab bar, nav bars and toolbars, sheets, the `Composer` bar, and floating controls (the "New listings" pill, photo-viewer buttons). **Never** on content: `ListingCard`, `ChatBubble`, rows, `EmptyState` and forms use standard surfaces and materials. Native components get glass automatically, so don't add custom bar backgrounds; content scrolls under bars with the system scroll-edge effect. |
| **Tab bar** | System NativeTabs, floating, `minimizeBehavior="onScrollDown"`. Visible on every pushed screen; hidden only under modals. Labels + SF Symbols (filled when selected). |
| **Headers** | Large titles on tab roots and lists, collapsing on scroll. Standard back (no text). At most one prominent trailing action. Titles under 15 characters. |
| **Hit targets** | **44×44 pt** for every control. A visually smaller control (e.g. a 32 pt heart on a card) still gets a 44×44 hit area. |
| **Dynamic Type** | System text styles (Large Title … Caption). Everything wraps; nothing truncates mid-word except 2-line card titles. At **accessibility sizes**, `ListingGrid` switches to **1 column** and rows stack vertically. |
| **Colour and contrast** | Semantic tokens derived from the web palette (frontend §9.2), with light, dark and **Increased Contrast** variants. Text meets 4.5:1. State is never shown by colour alone (unread = bold + dot; errors = icon + text). |
| **Reduce Motion** | Fades replace zoom and slide transitions. Skeletons don't shimmer. The pill and heart don't bounce. |
| **Reduce Transparency** | System glass becomes opaque automatically. Custom materials (the heart-button backing on photos) fall back to a solid surface. |
| **Grid** | iPhone: **2 columns**, 12 pt gutter, 16 pt side margins, 4:3 images. Regular width (iPhone Duo unfolded, landscape): 3–4 columns by size class, not device type (research §6 layout). |
| **Haptics** | Selection: heart toggle, segment and chip changes. Light impact: message sent. Success: listing published, report sent. Warning: destructive confirms. Error: validation failure on submit. The system "System Haptics" setting turns them off. |
| **Web preview at phone width** | Same layout (2 columns, bottom tab bar). Sheets become bottom sheets. Long-press menus also have a visible ⋯ button on cards. On wider screens, the app sits in a centred 480 px column (navigation-map §5). |

## 1. Component glossary

| Component | Used on | Notes for the design system |
|---|---|---|
| `ListingCard` | BRW-01, BRW-06, FAV-01, SEL-01 (variant) | 4:3 image (`expo-image`, blurhash placeholder), 2-line title, `PriceTag`, city line, heart overlay (32 pt visual / 44 pt hit, thin-material backing). Pressed state scales to 0.98 (none with Reduce Motion). Long-press → context menu. VoiceOver: "{title}, {price}, {city}". The heart is a separate element. |
| `ListingGrid` | as above | Virtualised, 2 columns, `onEndReached` paging, pull to refresh, footer `Skeleton` while loading more, inline "Couldn't load more · Retry". |
| `ListingRow` | SEL-01 | Thumbnail 64 pt, title, `PriceTag`, date, ⋯ button. |
| `ListingContextCard` | INB-02 header, ADM-02, RPT-01 | Compact: thumbnail 40 pt, title, `PriceTag`, chevron. |
| `PriceTag` | everywhere | EUR in the device locale. Sizes: card (headline, tint), detail (title1, tint). "Price on request" when null. |
| `Avatar` | profile, chat, rows | Image or up to 2 initials. Sizes 28 / 40 / 64 / 96 pt. |
| `Badge` | tabs, rows, profile | Variants: count, dot, status pill (Admin = amber, Banned = red, Reported = amber, New = tint). Always paired with text or a VoiceOver label. |
| `SearchBar` | BRW-01, ADM-01 | **Native header search bar**, with an optional scope bar (ADM-01). |
| `FilterSheet` | BRW-02 | Native form sheet, detents medium/large, grabber. Cancel leading, Apply trailing. |
| `Chip` | filters, active-filter row, categories | Pill, selectable or removable (×). Removable chips: label + "Remove {filter}" action for VoiceOver. |
| `PhotoPicker` | SEL-02, SEL-03 | Horizontal strip with 5 slots: "+ Add" slot, thumbnails with **Main** badge, × remove, per-photo status (uploading ring, failed ⚠︎ + Retry). Hint `copy:sell.photoHint`. |
| `FormField` | all forms | Label above, input, helper or counter, inline error (icon + text, linked for VoiceOver). Variants: text, email, password (show/hide), multiline, price (€ suffix, decimal pad), picker row (chevron), suggestion list (city). |
| `PrimaryButton` | CTAs | Full-width, 50 pt, tint fill, `on-primary` ink, spinner state. Secondary and destructive variants. |
| `SocialAuthButton` | AUT-01, AUT-02 | **Apple**: the system `AppleAuthenticationButton` (Continue). **Google**: branded per Google guidelines. Same height and width; Apple first. |
| `TurnstileWidget` | AUT-01, AUT-02 | WebView on native, widget on web. Reserves its height while loading. |
| `ChatBubble` | INB-02 | Mine: trailing, tinted solid. Theirs: leading, neutral solid. **No glass.** Max width 75%. Status line under the last own bubble. Failed variant with ⚠︎ + "Not sent. Tap to retry." |
| `Composer` | INB-02 | Glass bar: growing text field (1–5 lines), Send button (44 pt, disabled when the text is empty). Docked above the keyboard. |
| `ListRow` | Settings, Profile, Inbox, Moderation | Native-style grouped row: leading symbol or avatar, title, subtitle, trailing value, `Badge` or chevron. Swipe actions where noted. |
| `SegmentedControl` | ADM-01 | Native segmented control. |
| `ReasonList` | RPT-01..03 | Single-choice rows with a checkmark. |
| `EmptyState` | lists | SF Symbol (48 pt, hierarchical), title, 1–2 line body, optional `PrimaryButton`. |
| `ErrorState` | screens | SF `exclamationmark.triangle`, message, **Try again**. Cold-start variant with caption. |
| `OfflineBanner` | all network screens | Pinned under the nav bar: `wifi.slash` + `copy:offline.banner`. Announced once. |
| `Skeleton` | loading | Shapes matching the final layout. Static under Reduce Motion. |
| `Toast` | global | Bottom, above the tab bar. Symbol + text + optional action (Undo, Share, Open). 4 s. Swipe to dismiss. VoiceOver announcement. |
| `ProgressStatusRow` | SEL-02/03 | Replaces the toolbar action during publish: spinner + step label. |

---

## 2. System

### SYS-01 Splash
```
┌────────────────────────────────────┐
│                                    │
│                                    │
│             [ app mark ]           │  native splash: brand mark on the
│                                    │  background colour (light/dark)
│                                    │
└────────────────────────────────────┘
```
- **Components:** native splash only. No spinner and no text.
- **Behaviour:** max 3 s, then the app shows (SYS-01 details). The status bar matches the appearance.

### SYS-02 Account suspended
```
┌────────────────────────────────────┐
│                                    │
│          (hand.raised.fill)        │
│    Your account is suspended       │  title2
│  A moderator has banned this       │  body, secondary
│  account, so you can't access      │
│  MarketPlace right now.            │
│                                    │
│  [      Contact support       ]    │  PrimaryButton (secondary) → mailto
│  [          Log out           ]    │  PrimaryButton
└────────────────────────────────────┘
```
1. SF Symbol. 2. Title. 3. Body. 4. `PrimaryButton` (secondary variant) **Contact support** (mailto `support@marketplace.bg`, lead decision 15). 5. `PrimaryButton` **Log out**.
- No tab bar, no back, no swipe.
- **States:** logout is local and always succeeds.

### SYS-05 Update required
```
┌────────────────────────────────────┐
│                                    │
│          (arrow.down.app)          │
│         Update required            │  title2  copy:update.title
│  Please update MarketPlace to      │  body, secondary  copy:update.body
│  keep using it. This version is    │
│  no longer supported.              │
│                                    │
│  [           Update           ]    │  PrimaryButton → App Store listing
└────────────────────────────────────┘
```
1. SF Symbol. 2. Title. 3. Body. 4. `PrimaryButton` **Update** (web preview: **Reload**; preview builds: the body says to install the latest preview build).
- Shown when the native app version is below `GET /config` `minSupportedAppVersion` (SYS-05 details). Wins over SYS-02. Guests see it too.
- No tab bar, no back, no swipe, no Log out (the tokens stay; the updated app picks them up).
- **States:** `/config` failing or 404 → no gate (fail open).

### SYS-03 Not found
```
┌────────────────────────────────────┐
│ <                                  │
│              404                   │  monospaced (web's DM Mono nod)
│          (map, SF symbol)          │
│        Page not found              │
│  There's nothing at this address…  │
│  [      Browse listings       ]    │
└────────────────────────────────────┘
```
`EmptyState` variant + `PrimaryButton` → `replace('/listings')`.

---

## 3. Browse tab

### BRW-01 Browse · `/listings`
```
┌────────────────────────────────────┐
│ Browse                      [≡•]   │  large title · Filters (dot = active)
│ [ Search listings               ]  │  SearchBar (header, collapses)
│ (Electronics ×)(Sofia ×)(≤ €200 ×) │  Chip row, horizontal scroll
│                       Clear all    │
│ 128 listings                       │  footnote
│ ┌─────────────┐  ┌─────────────┐   │
│ │  [photo]  ♡ │  │  [photo]  ♥ │   │  ListingCard × 2 (ListingGrid)
│ │ Road bike,  │  │ Oak desk    │   │
│ │ 54 cm frame │  │             │   │
│ │ €120.00     │  │ €45.00      │   │  PriceTag
│ │ Sofia       │  │ Plovdiv     │   │
│ └─────────────┘  └─────────────┘   │
│        ( ↑ New listings )          │  floating pill (glass), WS-driven
│ ┌─────────────┐  ┌─────────────┐   │
│ │  [photo]  ♡ │  │ [no image]♡ │   │
│ └─────────────┘  └─────────────┘   │
│ ( Browse | Favorites | Sell | Inbox 3 | Profile )  floating tab bar
└────────────────────────────────────┘
```
**Components:**
1. Large title "Browse".
2. Toolbar **Filters** button (`line.3.horizontal.decrease.circle`, dot `Badge` when active).
3. `SearchBar`.
4. Active-filter `Chip` row + "Clear all" (filters + search).
5. Result count.
6. `ListingGrid` of `ListingCard`.
7. "New listings" pill.
8. `OfflineBanner` (when offline).

**Interactions:**
- Type to search (300 ms).
- Tap a chip's × to remove that filter.
- Tap a card → BRW-03. Tap the heart → favourite (guest → auth sheet).
- Long-press a card → menu: **Favorite / Share / Report**; own card: **Share / Edit / Delete**.
- Pull to refresh. Scrolling minimizes the tab bar.
- Tap the pill → refetch from the top.
- Re-tap the tab → scroll to the top; a second re-tap focuses search.

**States:**
- **L:** 6 `Skeleton` cards, with the cold-start caption after 4 s.
- **E:** `EmptyState` (`magnifyingglass`) `copy:browse.noResults` + **Clear filters**, or `copy:browse.empty`.
- **X:** `ErrorState`. A load-more error shows an inline row.
- **O:** `OfflineBanner` + cached pages; hearts disabled.
- **S:** grid.

### BRW-02 Filters (form sheet)
```
┌────────────────────────────────────┐
│              ───                   │  grabber
│ Cancel        Filters       Apply  │  Apply = prominent
│ CATEGORY                           │
│ (All)(Electronics)(Furniture)(…)   │  Chip (single select)
│ CITY                               │
│ (All)(Sofia)(Plovdiv)(Varna)(…)    │  Chip, or a searchable list if > 12
│ PRICE (€)                          │
│ [ Min      ]  –  [ Max      ]      │  FormField price × 2
│ ! Min price can't be higher than   │  inline error
│   max price.                       │
│ SORT                               │
│ ◉ Newest  ○ Oldest                 │  ReasonList-style single choice
│ ○ Price: low to high               │
│ ○ Price: high to low               │
│              Reset                 │  text button
└────────────────────────────────────┘
```
**Components:** grabber, header (Cancel / Filters / Apply), `Chip` sections, two price `FormField`s, sort choices, **Reset**.

**Interactions:**
- Edits a draft. **Apply** commits and dismisses.
- Swipe or Cancel discards the draft.
- **Reset** clears the draft filters but not the search.
- Medium detent by default; drag to large.

**States:**
- **L:** chip skeletons.
- **X:** "Couldn't load filters · Retry" (category and city sections only).
- **O:** cached facets.
- Apply is disabled while min > max.

### BRW-03 Listing detail · `/listings/[id]`
```
┌────────────────────────────────────┐
│ <                     [↑]  [···]   │  Share · menu (glass toolbar over photo)
│ ┌────────────────────────────────┐ │
│ │                                │ │
│ │          [photo 4:3]        ♡  │ │  carousel, swipe; tap → BRW-04
│ │             • ○ ○ ○            │ │  page dots
│ └────────────────────────────────┘ │
│ ELECTRONICS                        │  category pill (Badge)
│ Road bike, 54 cm frame             │  title1
│ €120.00                            │  PriceTag (large)
│ Sofia · July 16, 2026              │  subheadline
│ [       Message seller        ]    │  PrimaryButton
│ Description                        │  headline
│ Lightly used, new tyres. Pick up   │  body
│ in Lozenets…                       │
│ Seller                             │
│ (av) Maria Ivanova            >    │  ListRow + Avatar → BRW-05
│ See all listings by Maria     >    │
│ ( Browse | Favorites | Sell | Inbox | Profile )
└────────────────────────────────────┘
  Owner variant: [ Edit listing ] replaces Message seller;
  the menu holds Edit / Share / Delete.
```
**Components:**
1. Toolbar: back, Share, ⋯ menu.
2. Photo carousel with heart + page dots.
3. Category `Badge`.
4. Title.
5. `PriceTag`.
6. Meta line.
7. `PrimaryButton` **Message seller** (owner: **Edit listing**).
8. Description.
9. Seller `ListRow`.
10. "See all listings" row.

**Interactions:**
- Swipe photos; tap → BRW-04. Heart. Share → share sheet.
- ⋯ → Report listing · Block seller (**Proposed**) | owner: Edit · Delete (red) | admin: Delete (red).
- When the CTA scrolls off, a compact **Message** button appears in the toolbar.
- Guest actions open the auth sheet.

**States:**
- **L:** photo `Skeleton` + 3 text lines.
- **X:** 404 or a bad id → `EmptyState` `copy:gone.listing` + **Browse listings** (nav bar kept). Other errors → `ErrorState`.
- **O:** cached copy + banner, actions disabled.
- **S:** content. A blocked seller (**Proposed**) → `copy:block.youBlocked` + **Unblock**.

### BRW-04 Photo viewer (full-screen modal)
```
┌────────────────────────────────────┐
│ (✕)            2 / 5          (↑)  │  glass buttons over black
│                                    │
│                                    │
│            [photo, fit]            │  pinch / double-tap zoom
│                                    │
│                                    │
└────────────────────────────────────┘
```
- **Components:** Close, counter, Share, a zoomable pager.
- **Interactions:** swipe between photos; swipe down or ✕ to close.
- **States:** image placeholder → photo. A broken image shows a placeholder symbol.
- **Reduce Motion:** fade in and out.

### BRW-05 Public profile · `/profile/[id]`
```
┌────────────────────────────────────┐
│ <                     [↑]  [···]   │  Share · menu: Report user, Block (Proposed)
│              (avatar 96)           │  Avatar
│           Maria Ivanova            │  title2
│            Sofia                   │  subheadline
│            [Admin]                 │  Badge (Admin / Banned) when relevant
│ ┌────────────────────────────────┐ │
│ │ See all listings            >  │ │  ListRow → BRW-06
│ └────────────────────────────────┘ │
│ MODERATION (admin viewers only)    │
│ [         Ban user            ]    │  destructive button; Unban = secondary
│ ( Browse | Favorites | Sell | Inbox | Profile )
└────────────────────────────────────┘
```
**Components:** toolbar, `Avatar`, name, city, `Badge`, "See all listings" row, admin section.

**Interactions:**
- ⋯ → Report user / Block / Unblock.
- Admin: Ban or Unban → confirm Alert.
- Opening my own id → `replace('/profile')`.

**States:**
- **L:** `Skeleton` header.
- **X:** 404 → `copy:gone.profile`.
- **O:** cached copy.
- **E:** missing fields show "Unnamed user" / "No location set".

### BRW-06 User listings · `/profile/[id]/listings`
```
┌────────────────────────────────────┐
│ <  Maria's listings                │  title (owner: "My listings")
│ ┌─────────────┐  ┌─────────────┐   │
│ │ ListingCard │  │ ListingCard │   │  ListingGrid (paginated)
│ └─────────────┘  └─────────────┘   │
└────────────────────────────────────┘
```
- **States:** **L** skeleton grid · **E** `copy:userListings.empty` · **X** `ErrorState` · **O** cached.
- The owner variant has the same row actions as SEL-01.

---

## 4. Favorites tab

### FAV-01 Favorites · `/favorites`
```
┌────────────────────────────────────┐
│ Favorites                          │  large title
│ ┌─────────────┐  ┌─────────────┐   │
│ │ [photo]   ♥ │  │ [photo]   ♥ │   │  ListingGrid, favourites order
│ │ Oak desk    │  │ Lamp        │   │
│ │ €45.00      │  │ €12.00      │   │
│ └─────────────┘  └─────────────┘   │
│ [ Removed from favorites.  Undo ]  │  Toast
│ ( Browse | Favorites | Sell | Inbox | Profile )
└────────────────────────────────────┘
 Guest:  (heart) Log in to save and view your favorite
         listings.   [ Log in ]                  ← EmptyState
```
- **Components:** large title, `ListingGrid`, `Toast` with Undo, guest `EmptyState`.
- **Interactions:** un-heart animates the card out and shows the Undo toast. Long-press menu. Pull to refresh. Refetches on tab focus.
- **States:** **L** skeleton · **E** `copy:fav.empty` + **Browse listings** · **X** `ErrorState` · **O** cached, hearts disabled.

---

## 5. Sell tab

### SEL-01 Sell · `/sell`
```
┌────────────────────────────────────┐
│ Sell                         [+]   │  large title · prominent + (same as CTA)
│ ┌────────────────────────────────┐ │
│ │ (tag.fill)                     │ │  section card (content surface)
│ │ Got something to sell?         │ │
│ │ [       List an item        ]  │ │  PrimaryButton
│ └────────────────────────────────┘ │
│ YOUR LISTINGS (12)                 │  section header
│ [img] Road bike, 54 cm   €120  ··· │  ListingRow (⋯ = Edit/Share/Delete)
│       Listed Jul 16                │
│ [img] Oak desk           €45   ··· │
│ ( Browse | Favorites | Sell | Inbox | Profile )
└────────────────────────────────────┘
 Guest:  card "Sell your stuff in minutes. Log in to list an
         item." [ Log in ]  (no list)
```
- **Components:** large title, toolbar **+**, CTA card with `PrimaryButton`, section header, `ListingRow` list.
- **Interactions:**
  - **List an item** or **+** → SEL-02 (guest → auth sheet → resume).
  - Row tap → BRW-03. ⋯ / long-press → Edit, Share, Delete (confirm).
  - Pull to refresh.
- **States:** **L** row skeletons · **E** `copy:sell.empty` under the CTA · **X** `ErrorState` below the CTA · **O** cached list, CTA disabled with hint.

### SEL-02 New listing (page sheet) · `/sell/new`
```
┌────────────────────────────────────┐
│ Cancel       New listing  [Publish]│  Publish = prominent, disabled until valid
│ PHOTOS                      3/5    │
│ ┌────┐┌────┐┌────┐┌────┐           │
│ │MAIN││    ││ ⚠︎ ││ +  │           │  PhotoPicker: Main badge, × remove,
│ │ ×  ││ ×  ││Retry│Add │           │  failed photo with Retry, Add slot
│ └────┘└────┘└────┘└────┘           │
│ Tap a photo to make it the main one│  helper
│ Title                              │
│ [ Road bike, 54 cm frame        ]  │  FormField
│ Category                           │
│ [ Sports & outdoors           > ]  │  picker row → SEL-04
│ Price (€)                          │
│ [ 120,00                     € ]   │  price FormField (decimal pad)
│ City                               │
│ [ Sofia                         ]  │  FormField + suggestions
│ Description                 45/20+ │
│ [ Lightly used, new tyres…      ]  │  multiline FormField + counter
│ (info) No weapons, drugs, tobacco  │  notice + link (Proposed)
│  or counterfeit goods.             │
│  What you can't sell >             │
└────────────────────────────────────┘
 Publishing:  [spinner] Uploading photo 2 of 3…  replaces [Publish]
```
**Components:**
1. Header (Cancel / title / **Publish**).
2. `PhotoPicker`.
3. `FormField`s: title, category row, price, city, description.
4. Prohibited-items notice + link to INF-04 (**Proposed**).
5. `ProgressStatusRow` while publishing.

**Interactions:**
- Add → action sheet (Take photo / Choose from library).
- Tap a thumbnail → set Main. × → remove.
- Keyboard: Next/Done chain.
- **Publish** → flows §10.
- Cancel or swipe while dirty → `copy:sell.discard` action sheet.

**States:**
- **L:** category row shows a skeleton until `GET /categories` loads.
- **X:** field errors inline (icon + text; first one focused); upload failures per photo; publish failure banner at the top; content-filter error on its field (**Proposed**).
- **O:** `OfflineBanner` + Publish disabled.
- **S:** sheet dismisses → BRW-03 + `Toast` `copy:toast.listingCreated` (Share action) + success haptic.

### SEL-03 Edit listing (page sheet) · `/listings/[id]/edit`
Same as SEL-02 with the title "Edit listing" and the **Save** button, prefilled. The progress label is "Saving…".
- **States:**
  - **L:** form `Skeleton`; Save disabled.
  - **X:** 404 → dismiss + toast `copy:gone.listingAlready`; 403 → banner.
  - **S:** dismiss + `copy:toast.listingUpdated`.

### SEL-04 Category picker (form sheet, medium)
```
┌────────────────────────────────────┐
│              ───                   │
│ Cancel        Category             │
│ Books                              │
│ Electronics                     ✓  │  ListRow with checkmark
│ Furniture                          │
│ Sports & outdoors                  │
└────────────────────────────────────┘
```
- Tap → select and dismiss.
- **States:** **L** row skeletons · **E** `copy:categories.empty` · **X** Retry.

---

## 6. Inbox tab

### INB-01 Inbox · `/messages`
```
┌────────────────────────────────────┐
│ Inbox                              │  large title
│ [img] Georgi P.             2m  ●2 │  ListRow: listing thumb, name (bold if
│       Road bike, 54 cm             │  unread), time, unread Badge;
│       Is it still available?       │  listing title; preview
│ [img] Elena                 Yest.  │
│       Oak desk                     │
│       You: Sure, tomorrow at 6     │  "You: " prefix
│ [box] Unknown user          Jul 3  │  fallbacks
│       Listing unavailable          │
│ ( Browse | Favorites | Sell | Inbox 2 | Profile )
└────────────────────────────────────┘
 Swipe left on a row → [ Delete ] (red) → confirm Alert
```
- **Components:** large title, `ListRow` (thumbnail, `Avatar` optional, name, time, `Badge`, 2 subtitle lines), swipe action.
- **Interactions:**
  - Tap → INB-02. Swipe → Delete (confirm).
  - Long-press → Report user · Block (**Proposed**) · Delete chat (red).
  - Pull to refresh.
- **States:**
  - **L:** 6 row skeletons.
  - **E:** `copy:inbox.empty` + **Browse listings**; guest `copy:inbox.guest` + **Log in**.
  - **X:** `ErrorState`.
  - **O:** cached rows + banner; delete disabled.

### INB-02 Chat · `/messages/[listingId]/[otherId]`
```
┌────────────────────────────────────┐
│ <   (av) Maria Ivanova      [···]  │  name → BRW-05; menu
│ ┌────────────────────────────────┐ │
│ │[img] Road bike, 54 cm   €120 > │ │  ListingContextCard → BRW-03
│ └────────────────────────────────┘ │
│              Today                 │  day separator
│ ┌──────────────────────┐           │
│ │ Hi! Is it still      │           │  ChatBubble (theirs, leading)
│ │ available?           │           │
│ └──────────────────────┘ 14:02     │
│           ┌──────────────────────┐ │
│           │ Yes, pick up anytime │ │  ChatBubble (mine, trailing, tinted)
│           └──────────────────────┘ │
│                         Seen 14:05 │  status under the last own bubble
│           ┌──────────────────────┐ │
│           │ ⚠︎ Tomorrow at 6?    │ │  failed bubble
│           └──────────────────────┘ │
│              Not sent. Tap to retry│
│ ┌──────────────────────────┐ (↑)   │  Composer (glass bar): field + Send
│ │ Message…                 │       │
│ └──────────────────────────┘       │
│ ( Browse | Favorites | Sell | Inbox | Profile )  hidden under keyboard
└────────────────────────────────────┘
```
**Components:**
1. Header with `Avatar` + name, ⋯ menu.
2. `ListingContextCard`.
3. Inverted message list with `ChatBubble`s and day separators.
4. Status line.
5. `Composer`.
6. Banner slot (listing removed, blocked, offline).

**Interactions:**
- Send → optimistic bubble. Tap a failed bubble → Retry / Delete.
- Long-press a bubble → Copy · Report (**Proposed**, received only).
- ⋯ → View listing · View profile · Report user · Block (**Proposed**) · Delete chat (red).
- Tap the listing card → BRW-03.
- Scrolling up loads history (the whole thread arrives at once; the API is unpaginated).

**States:**
- **L:** bubble `Skeleton`s.
- **E:** `copy:chat.empty`.
- **X:** `ErrorState` + Try again.
- **O:** history + banner; sends become failed bubbles.
- **S:** Sent → Seen.
- Listing removed → banner `copy:chat.listingGone`, composer disabled.

**Note:** the tab bar stays visible per HIG (only modals hide it). *Verify on device*: if the floating tab bar + composer is cramped, the agreed fallback is to hide the tab bar on this screen only.

---

## 7. Profile tab

### PRO-01 Profile · `/profile`
```
┌────────────────────────────────────┐
│ Profile                            │  large title
│ ┌────────────────────────────────┐ │
│ │ (avatar 64) Maria Ivanova      │ │  header card
│ │             Sofia              │ │
│ │             maria@example.com  │ │
│ │ [Edit profile] [View public >] │ │
│ └────────────────────────────────┘ │
│ My listings                     >  │  ListRow → Sell tab
│ Moderation                  (3) >  │  admin only, Badge
│ Settings                        >  │
│ HELP                               │
│ Help & FAQ                      >  │
│ Contact support                 >  │  mailto
│ Terms · Privacy                 >  │
│ [          Log out            ]    │  secondary button
│ ( Browse | Favorites | Sell | Inbox | Profile• )  dot = admin unseen
└────────────────────────────────────┘
 Guest: header card → "Log in or create an account to sell, message
        and save favorites"  [ Log in ] [ Create account ]
        rows: Appearance, Help & FAQ, What you can't sell, Terms,
        Privacy, Contact support
```
- **Components:** large title, header card (`Avatar`, name, city, email, two buttons), `ListRow`s, Log out button.
- **Interactions:** rows push or present (info pages present as sheets). **Log out** → action sheet confirm.
- **States:**
  - **L:** header `Skeleton`.
  - **X:** `/auth/me` fails → cached user + inline retry row.
  - **O:** cached user.
  - Guest variant as sketched.

### PRO-02 Edit profile (page sheet) · `/profile/edit`
```
┌────────────────────────────────────┐
│ Cancel       Edit profile    [Save]│
│              (avatar 96)           │
│            Change photo            │  → action sheet: Take photo / Choose photo
│ Name                               │
│ [ Maria Ivanova                 ]  │  FormField (required, ≥ 2)
│ City                               │
│ [ Sofia                         ]  │  FormField + suggestions (optional)
└────────────────────────────────────┘
```
- **States:**
  - **L:** avatar upload ring.
  - **X:** inline name error; upload or save error banner.
  - **O:** Save disabled.
  - **S:** dismiss + toast.
- There's no "Remove photo": the API can't clear the avatar.

### PRO-03 Settings · `/settings`
```
┌────────────────────────────────────┐
│ <  Settings                        │
│ APPEARANCE                         │
│ Theme              System  ▾       │  native menu: System / Light / Dark
│ ACCOUNT                            │  (logged in only)
│ Email          maria@example.com   │
│ Change password                 >  │  Alert → email link
│ Blocked users                   >  │  Proposed
│ Delete account                     │  red, last in section
│ HELP & ABOUT                       │  required (1.2, 5.1.1(i))
│ Contact support                 >  │  support@marketplace.bg
│ Help & FAQ                      >  │
│ What you can't sell             >  │  Proposed
│ Terms & Conditions              >  │
│ Privacy Policy                  >  │
│ Version 1.0 (42)                   │
└────────────────────────────────────┘
```
- The Notifications row is **absent** until push ships (Roadmap; 2.5.19).
- **States:** **O** disables Change password and Delete account · **S** toast `copy:toast.resetSent`.

### PRO-04 Blocked users · `/settings/blocked` (**Proposed**)
```
┌────────────────────────────────────┐
│ <  Blocked users                   │
│ (av) Ivan P.            [Unblock]  │  ListRow + small secondary button
│ (av) Unknown user       [Unblock]  │
└────────────────────────────────────┘
```
- **States:** **L** row skeletons · **E** `copy:block.empty` · **X** `ErrorState` · **O** Unblock disabled · **S** row removed + toast.

### PRO-05 Notifications · `/settings/notifications` (**Roadmap**)
```
┌────────────────────────────────────┐
│ <  Notifications                   │
│ New messages                  [⬤ ] │  toggle
│ Notifications are off for          │  shown when the OS denied
│ MarketPlace.  Open Settings >      │
└────────────────────────────────────┘
```

### PRO-06 Delete account · `/settings/delete-account`
```
┌────────────────────────────────────┐
│ <  Delete account                  │
│        (person.crop.circle.badge.xmark)
│ Deleting your account permanently  │
│ removes your profile, listings,    │
│ photos and messages right away.    │
│ This can't be undone.              │
│ (Apple sign-in note, Proposed)     │
│ To confirm, type DELETE below.     │  copy:account.deleteConfirm
│ [ DELETE                       ]   │  FormField (text), no autocorrect
│ [       Delete account        ]    │  destructive PrimaryButton, disabled until
│                                    │  the field equals DELETE
└────────────────────────────────────┘
```
- Type-to-confirm (lead decision): the button enables only when the field matches `DELETE`. Tap → spinner in the button. No extra Alert. Re-auth before deletion is **Roadmap**.
- **States:** **X** `copy:account.deleteFailed` · **O** disabled + banner · **S** reset to Browse + toast.

### INF-01..04 Help & legal (page sheets)
```
┌────────────────────────────────────┐
│ Help & FAQ                  [Done] │
│ How do I post a listing?        +  │  accordion rows (FAQ only)
│ How do I contact a seller?      −  │
│   Open the listing and tap Message │
│   seller…                          │
│ …                                  │
│ Still stuck?  Contact support >    │
│ Last updated June 9, 2026          │  monospaced footnote
└────────────────────────────────────┘
```
- Terms, Privacy and "What you can't sell" (**Proposed**) are plain scrolling text with section headings (Dynamic Type).
- **Placeholders** in Terms and Privacy must be filled in by the owner.
- Links inside open other info sheets or `mailto:`.

---

## 8. Moderation (Profile stack, admin only)

### ADM-01 Moderation · `/admin`
```
┌────────────────────────────────────┐
│ <  Moderation                      │  large title
│ [ Listings | Users | Messages ]    │  SegmentedControl (Messages = Proposed)
│ ── Listings ──                     │
│ ● Road bike, 54 cm        3 reports│  ListRow: unseen dot, title, count,
│   scam, other · 2h                 │  reasons, last reported
│   Oak desk                1 report │
│ ── Users ──                        │
│ [ Search users by email         ]  │  SearchBar
│ ( All | Reported | Banned )        │  scope bar
│ ivan@example.com   [reported]   >  │  ListRow + Badges
│ ana@example.com    [banned]     >  │
└────────────────────────────────────┘
 Swipe a report row → [ Dismiss ] (red) → confirm Alert
```
- **Interactions:**
  - Segment switch syncs `?tab=`, scope syncs `?filter=`.
  - Search: ≥ 2 chars, 300 ms.
  - Rows → ADM-02 / ADM-03 / BRW-05.
  - Pull to refresh. Infinite scroll in All / Banned.
- **States:**
  - **L:** row skeletons.
  - **E:** `copy:admin.noReportedListings` / `copy:admin.noUsers` / `copy:admin.noBanned` / `copy:admin.noReportedUsers` / `copy:admin.noReportedMessages`.
  - **X:** `ErrorState`.
  - **O:** cached + actions disabled.
  - Search < 2 chars → `copy:admin.searchMin`.

### ADM-02 / ADM-03 / ADM-04 Report details
```
┌────────────────────────────────────┐
│ <  Reported listing      [Dismiss] │  Dismiss = destructive, with confirm
│ ┌────────────────────────────────┐ │
│ │[img] Road bike, 54 cm   €120 > │ │  ListingContextCard (ADM-02)
│ └────────────────────────────────┘ │  ADM-03: Avatar + name → profile
│ REPORTS (3)                        │  ADM-04: quoted message + sender
│ Scam or fraud                      │  ListRow: reason label,
│ Jul 16, 2026, 14:05                │  date, reporter (tap → profile)
│ Ivan P. · ivan@example.com      >  │
│ Other                              │
│ …                                  │
└────────────────────────────────────┘
```
- **States:**
  - **L:** skeleton.
  - **E:** `copy:admin.noReportsListing` (or the user/message equivalent).
  - **X:** `ErrorState`.
  - Target gone → `copy:admin.targetGone` in the card slot.
  - **S:** dismiss → pop + toast.

---

## 9. Auth sheet

### AUT-01 Log in (page sheet, own stack) · `/login`
```
┌────────────────────────────────────┐
│ (✕)                                │  Close, leading
│ Welcome back                       │  title1
│ Log in to your account.            │
│ [   Continue with Apple       ]    │  SocialAuthButton (Proposed, flag) —
│ [ G Continue with Google      ]    │  same size as Google, placed above it
│ ───────────── or ─────────────     │
│ Email                              │
│ [ you@example.com               ]  │  FormField email
│ Password                           │
│ [ ••••••••                  (eye)] │  FormField password
│ [ Turnstile widget              ]  │  TurnstileWidget (only if enabled)
│ ! Incorrect email or password.     │  error banner slot
│ [          Log in             ]    │  PrimaryButton
│         Forgot password?           │
│   New here? Create account         │
│   Terms · Privacy · Help           │  footer links → INF sheets
└────────────────────────────────────┘
```
- **Requirement:** **Apple, Google and Log in are visible without scrolling** at the default text size on a 6.1" iPhone (HIG). At large Dynamic Type, the social buttons stay first.
- **Interactions:**
  - Return on email → password. Return on password → submit.
  - `EMAIL_NOT_VERIFIED` → banner + **Resend verification email**.
  - 429 → button shows "Try again in 4:59".
- **States:**
  - **L:** button spinner.
  - **X:** banner.
  - **O:** banner + Log in disabled.
  - **S:** dismiss + resume.

### AUT-02 Create account · `/register`
Like AUT-01, with the title "Create an account" and the subtitle "Buy and sell anything, locally." Fields: Name, Email, Password, Confirm password, Turnstile. **Create account**. Agreement line `copy:auth.agree` with Terms and Privacy links (**required**). "Already have an account? Log in".

### AUT-03 Check your email · `/check-email`
```
┌────────────────────────────────────┐
│ <                                  │
│            (envelope.badge)        │
│ Check your email                   │
│ We sent a link to maria@ex.com.    │
│ Open it on this iPhone to finish.  │
│ [         Open Mail           ]    │  PrimaryButton (message://)
│ [      Resend email (0:59)    ]    │  secondary, countdown after use
│          Back to log in            │
└────────────────────────────────────┘
```

### AUT-04 Forgot password · AUT-05 Reset password · AUT-06 Verify email
```
 AUT-04                     AUT-05                       AUT-06
┌──────────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
│ < Forgot password    │   │ Set a new password   │   │   (checkmark.seal)   │
│ We'll email you a    │   │ New password         │   │ Verifying your       │
│ reset link.          │   │ [ ••••••••     (eye)]│   │ email…               │
│ Email                │   │ Confirm password     │   │ ── success ──        │
│ [ you@example.com ]  │   │ [ ••••••••     (eye)]│   │ Your email is        │
│ [  Send reset link ] │   │ [  Save password   ] │   │ verified. Taking     │
│ Remembered it?       │   │                      │   │ you in…              │
│ Log in               │   │                      │   │ ── error ──          │
│ ── sent ──           │   │ ── no/bad token ──   │   │ This verification    │
│ (envelope) If an     │   │ This reset link is   │   │ link is invalid or   │
│ account exists for … │   │ invalid or expired.  │   │ has expired.         │
│                      │   │ [Request a new link] │   │ [Send a new link]    │
└──────────────────────┘   └──────────────────────┘   └──────────────────────┘
```

---

## 10. Report sheets and permission explainers

### RPT-01 / RPT-02 / RPT-03 Report (form sheet, medium)
```
┌────────────────────────────────────┐
│              ───                   │
│ Cancel     Report listing  [Submit]│  Submit disabled until a reason is chosen
│ Why are you reporting this listing?│
│ Prohibited or illegal item         │  ReasonList (✓ on the selected row)
│ Scam or fraud                   ✓  │
│ Inappropriate or offensive         │
│ Other                              │
└────────────────────────────────────┘
 Success (same sheet):
│            (checkmark.circle)      │
│  Thanks. We'll review this listing.│
│  [      Block Maria (Proposed)  ]  │  secondary
│  [             Done             ]  │
```
- **RPT-02 reasons:** Harassment or abusive behavior · Scam or fraud · Fake profile or impersonation · Other.
- **RPT-03** (**Proposed**) adds a quoted message above the reasons.
- **States:** **L** Submit spinner · 409 → info toast + dismiss · **X** toast, selection kept · **O** Submit disabled.

### PRM-01 Camera explainer · PRM-02 Notifications explainer (Roadmap)
```
┌────────────────────────────────────┐
│              ───                   │
│            (camera.fill)           │   PRM-02: (bell.badge.fill)
│     Take photos of your item       │   "Know when they reply"
│ MarketPlace uses the camera only   │   copy:perm.pushPrimer
│ when you tap Take photo.           │
│ [          Continue           ]    │   [ Turn on notifications ]
│              Not now               │     Not now
└────────────────────────────────────┘
```
See [permissions.md](permissions.md) for when each one appears.
