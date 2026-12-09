# Accessibility and i18n

> Target: WCAG 2.2 AA on the web preview and Apple's accessibility guidance on iOS. That means contrast-checked tokens, Dynamic Type, VoiceOver labels and actions, 44-pt targets, Reduce Motion/Transparency, and a visible keyboard focus on the web.
> All strings go through i18next with one shipped locale (en-US), and keys match product `copy:*` ids. Prices are EUR in the device locale (lead decision 11) via shared formatters in `@marketplace/shared`.
> Status: **Accepted**, except the token fixes in §1.3, which are **Proposed** for the design-token ADR ([ADR 0005](../adr/0005-design-tokens.md)).

## 1. Colour contrast

Ratios use the WCAG 2.x relative-luminance formula and the hex values in `frontend.md` §9.2. They were computed on 2026-12-09. Thresholds: **4.5:1** for normal text; **3:1** for large text (≥ 18 pt, or ≥ 14 pt bold) and for UI component boundaries and focus indicators (WCAG 1.4.3, 1.4.11).

### 1.1 Dark theme (default)

| Foreground | Background | Ratio | Text | Large / UI | Note |
|---|---|---|---|---|---|
| primary `#38bdf8` | bg `#080c12` | 9.15 | Pass | Pass | |
| primary `#38bdf8` | surface-solid `#0f1923` | 8.28 | Pass | Pass | |
| text `#f0f6fc` | bg | 18.00 | Pass | Pass | |
| text-muted `#7a92a8` | bg | 6.07 | Pass | Pass | |
| text-muted `#7a92a8` | surface-solid | 5.50 | Pass | Pass | |
| text-faint `#374a5a` | bg | **2.14** | Fail | Fail | Decoration only |
| on-primary `#040d18` | primary `#38bdf8` | 9.11 | Pass | Pass | Button ink |
| on-primary `#040d18` | gradient stop `#0ea5e9` | 7.04 | Pass | Pass | |
| error `#f87171` | bg | 7.08 | Pass | Pass | |
| success `#34d399` | bg | 10.19 | Pass | Pass | |
| warning `#fbbf24` | bg | 11.74 | Pass | Pass | |
| white | error `#f87171` (destructive button) | **2.77** | Fail | Fail | Web destructive button |
| text `#f0f6fc` | own chat bubble (sky 20% over bg = `#122f40`) | 12.81 | Pass | Pass | |
| text-muted `#7a92a8` | own chat bubble | **4.32** | Fail | Pass | "Sent"/"Seen" and the time on own bubbles |
| border `rgba(56,189,248,.12)` | bg | **1.19** | — | Fail | Input outlines (WCAG 1.4.11) |

### 1.2 Light theme

| Foreground | Background | Ratio | Text | Large / UI | Note |
|---|---|---|---|---|---|
| primary `#0284c7` | bg `#f4f8fb` | **3.84** | Fail | Pass | Prices and links fail as body text |
| primary `#0284c7` | white | **4.10** | Fail | Pass | |
| text `#0f1923` | bg | 16.62 | Pass | Pass | |
| text-muted `#4a5b6b` | bg | 6.56 | Pass | Pass | |
| text-faint `#93a3b1` | bg | **2.42** | Fail | Fail | |
| white | primary `#0284c7` | **4.10** | Fail | Pass | Large/bold labels only |
| white | gradient stop `#0ea5e9` | **2.77** | Fail | Fail | |
| hard-coded ink `#040d18` | `#0284c7` | 4.77 | Pass | Pass | `frontend.md` §9.3 |
| error `#dc2626` | bg | 4.52 | Pass (barely) | Pass | |
| success `#059669` | bg | **3.53** | Fail | Pass | |
| warning `#d97706` | bg | **2.98** | Fail | Fail | |
| white | error `#dc2626` | 4.83 | Pass | Pass | |
| dark sky `#38bdf8` | light bg | **2.01** | Fail | Fail | Hard-coded dark-sky tints in light mode (`frontend.md` §9.3) |

### 1.3 Proposed token fixes

| Token | Theme | Value | Ratio | Use |
|---|---|---|---|---|
| `primaryText` (new) | Light | `#0369a1` (the web's light `primary-hover`) | 5.56 on bg, 5.93 on white; white on it 5.93 | Small text, links, prices, and the **primary button fill** in light mode |
| `primary` | Light | keep `#0284c7` | 3.84 | Large text, icons, decoration only |
| `success` | Light | `#047857` | 5.14 on bg, 5.48 on white | |
| `warning` | Light | `#b45309` | 4.70 on bg, 5.02 on white | |
| `textFaint` | Light | `#5d6d7b` (only if faint *text* is needed) | 4.99 | |
| `textFaint` | Dark | `#6b8296` | 4.91 on bg, 4.44 on surface-solid | Secondary/large only on surfaces |
| `bubbleMineMeta` (new) | Dark | `#9fb4c7` | 6.52 on own bubble | Time and status on own bubbles |
| `borderStrong` (new) | Dark / Light | `#52687c` / `#7d8d9b` | 3.39 on bg, 3.07 on surface-solid / 3.20 on bg, 3.41 on white | Input and selectable-chip outlines |
| Destructive button | Dark | ink `#040d18` on `#f87171` (7.06), **or** white on `#dc2626` (4.83) | | Replaces white on `#f87171` |

Rules:
- `textFaint` (as on the web) is for decoration only. Placeholders use `textMuted`.
- Never put text on the `#0ea5e9` gradient stop. Gradient buttons are judged at their lightest point.
- Composite `rgba` surfaces over their real background before checking. Example: dark surface `rgba(255,255,255,.04)` over bg gives `#12161b`, where muted is 5.63 and primary is 8.48.
- Light mode never uses dark-sky `#38bdf8` tints (`frontend.md` §9.3). Generate both themes from one token map ([ADR 0005](../adr/0005-design-tokens.md)).
- Increase Contrast: use `DynamicColorIOS({ light, dark, highContrastLight, highContrastDark })` for `textMuted`, borders and `primaryText` (§5).
- `tooling/scripts/check-contrast.ts` (tsx) reads `src/theme/tokens.ts`, composites alpha, checks every pair declared in `contrastPairs`, and fails CI below the threshold.

```mermaid
flowchart LR
    T["src/theme/tokens.ts<br>light, dark, high-contrast"] --> G["generator<br>Tailwind theme + JS constants"]
    T --> C["check-contrast.ts<br>composite alpha, WCAG ratio"]
    C -->|"below 4.5 or 3.0"| F["CI fails"]
    C -->|"all pairs pass"| OK["CI passes"]
    G --> UI["src/ui primitives"]
```

## 2. Dynamic Type

| Rule | Detail |
|---|---|
| Scaling on | `allowFontScaling` stays `true` (default) on every `Text`. The `Text` primitive maps each variant to an Apple text-style ramp with RN's iOS `dynamicTypeRamp` prop (*verify* on RN 0.88). |
| Variant → ramp | Large title → `largeTitle`; screen title → `title1`; detail price → `title1` bold; card price → `title3` bold; card title → `headline`; body and chat → `body`; labels → `subheadline`; helper/error text → `footnote`; chat time and status → `caption2` |
| Caps | `maxFontSizeMultiplier` **only** on badges and counters (tab badge, unread pill, "Main" photo badge), capped at 1.5. Nowhere else. |
| Reflow | From `fontScale ≥ 1.8` (accessibility sizes): listing grids go 2 → 1 column, chip rows wrap, inbox rows stack the time under the name, and buttons stack vertically |
| Native chrome | NativeTabs and native stack headers scale themselves; long-pressing a tab shows the Large Content Viewer |
| Test | Every screen at the default size, xxxLarge and **AX5**. On the web preview, 200% browser zoom (WCAG 1.4.4). |

## 3. VoiceOver

| Element | Role | Label (copy) | State / hint | Custom actions |
|---|---|---|---|---|
| `ListingCard` | `button` | "{title}, {price}, {city}" | Hint: "Opens the listing" | "Add to favorites" / "Remove from favorites", "Share", "Report". These mirror the context menu (`screen-inventory.md` §3); own card: "Share", "Edit", "Delete". |
| `FavoriteButton` | `button` | "Add to favorites" / "Remove from favorites" (`copy-and-tone.md` §2) | `selected` when saved (web parity with `aria-pressed`) | — |
| Photo gallery (BRW-03) | `adjustable` | "Photo 2 of 5, {title}" | Swipe up/down changes the photo | "Open full screen" |
| Chat bubble (own) | `text` | "You, 14:05: {body}, Seen" | Failed: "Not delivered" + hint "Double-tap to retry" | "Retry", "Delete", "Copy" |
| Chat bubble (received) | `text` | "{name}, 14:05: {body}" | — | "Copy", "Report" (**Proposed**) |
| Inbox row | `button` | "{name}, {listing title}, {last message}, {time}" + ", unread" | — | "Delete chat", "Report user", "Block" (**Proposed**). Swipe actions are also exposed as custom actions. |
| Tab with badge | native tab | "Inbox" + badge value | The native tab bar reads the badge | — |
| Filters button | `button` | "Filters, 2 active" (`copy-and-tone.md` §2) | — | — |
| Toast | live region | The toast text | Announced with `AccessibilityInfo.announceForAccessibility`. Toasts with an action (Undo) **stay until dismissed while VoiceOver is on**, instead of 4 s (WCAG 2.2.1). | Action button |
| Sheets and modals | — | Title gets focus on open | `accessibilityViewIsModal` on custom sheets; focus returns to the opener on close | Escape / two-finger Z-scrub closes |
| Form field | — | "{label}" + error text when invalid | The first invalid field gets focus on submit (`flows.md` §10) | — |
| Section titles | `header` | Title | Rotor navigation by headings | — |
| Skeletons | `progressbar` | "Loading" | Shimmer blocks hidden from accessibility | — |
| Decorative SF Symbols / icons | hidden | — | — | — |
| Photos, avatars, BrandMark | `image` | Meaningful label or hidden | `accessibilityIgnoresInvertColors` (§5) | — |

Every action reachable by swipe or long-press is also a visible control or menu item (HIG: menu items must also exist in the main UI; `screen-inventory.md` §3). No emoji are used as icons; the web uses unlabelled emoji (`frontend.md` §12).

## 4. Touch targets

| Rule | Value |
|---|---|
| Minimum hit area | 44 × 44 pt (HIG) |
| Minimum visual size | 28 pt. Use `hitSlop` to reach 44 pt. |
| Spacing between adjacent targets | ≥ 8 pt |
| Known small controls | Heart on cards (32 pt visual + `hitSlop` 6), photo-remove × on thumbnails (28 pt + 8), filter chips (32 pt tall + 6), password eye (28 pt + 8), gallery dots (not interactive; the gallery is `adjustable`) |
| Check | RNTL helper asserts `≥ 44` for every `Pressable` in `src/ui` (layout + `hitSlop`) |

## 5. System settings

| Setting | Detection | Behaviour |
|---|---|---|
| Reduce Motion | Reanimated `useReducedMotion()`; `ReduceMotion.System` on animations | Crossfades instead of slides and scales; static skeletons (no shimmer); heart toggles with opacity, not a bounce; no parallax |
| Reduce Transparency | `AccessibilityInfo.isReduceTransparencyEnabled()` + `reduceTransparencyChanged` | `GlassBar`, `BlurView` and glass chips → solid `surfaceSolid`. System bars (NativeTabs, headers) adapt themselves. |
| Increase Contrast | `DynamicColorIOS` high-contrast variants | Stronger borders (`borderStrong`), `textMuted` → closer to `text`, `primaryText` everywhere |
| Bold Text | `AccessibilityInfo.isBoldTextEnabled()` | System font adapts itself. If ADR 0005 keeps Inter, the `Text` primitive raises the weight one step. |
| Smart Invert | — | `accessibilityIgnoresInvertColors` on listing photos, avatars and BrandMark |
| Appearance | `useColorScheme` + the PRO-03 override (System / Light / Dark) | Tokens switch; no hard-coded colours (`frontend.md` §9.3) |
| Differentiate Without Color | — | Unread = bold + dot + "unread" in the label. Errors = icon + text, not just red. |

## 6. Web preview: keyboard and focus

| Rule | Detail |
|---|---|
| Visible focus | `:focus-visible` ring: 2 px `primaryText` (light, 5.56) / `primary` (dark, 9.15) outline + 2 px offset. This fixes the web's `button { outline: none }` (`frontend.md` §12; WCAG 2.4.7). |
| Modals and sheets | Initial focus on the title or first field; focus trapped inside; focus returned to the opener on close; **Escape closes** (web parity) |
| Tab order | Follows visual order; no positive `tabIndex`; a "Skip to content" link at the top of the phone column |
| Semantics | `expo-router` `Link` renders `<a href>` (open in new tab works); pressables get `role="button"`; headings get `role="heading"` with `aria-level` |
| Context-menu actions | A visible ⋯ button on cards and rows (`navigation-map.md` §5) |
| Language | `<html lang="en">` |

## 7. Testing

| Layer | Tool | What |
|---|---|---|
| Components | RNTL 14 (jest-expo) | Queries by role + accessible name (`getByRole("button", { name: "Add to favorites" })`), so missing labels fail tests; target-size helper (§4) |
| Contrast | `tooling/scripts/check-contrast.ts` (tsx) | Every token pair (§1.3), in CI |
| Strings | `tooling/scripts/check-i18n.ts` (tsx) | §8 |
| Web preview | Playwright + `@axe-core/playwright` | Scan of each core route with WCAG 2.2 AA tags; fails on `serious`/`critical`; keyboard-only path through login, browse, favorite and send message |
| iOS (later; needs a Mac or EAS-built device) | Xcode Accessibility Inspector audit; manual VoiceOver run of the core journeys; AX5; Reduce Motion/Transparency; Smart Invert | Release checklist. Maestro flows select elements by accessibility label. |

## 8. i18n

| Decision | Detail |
|---|---|
| Libraries | `i18next` + `react-i18next` + `expo-localization` (SDK-58 version). Versions pinned in the pnpm catalog at implementation. |
| Shipped locales | **One: `en-US`** (`src/i18n/locales/en-US.json`). `fallbackLng: "en-US"`. `expo-localization` is wired up now so adding a locale later needs no code change. |
| Spelling | US English (`copy-and-tone.md` §2). The web mixes British and US spellings (`frontend.md` §9.5); the app doesn't. |
| Keys | 1:1 with product copy ids: `copy:coldStart` → `t("coldStart")`, `copy:offline.banner` → `t("offline.banner")` |
| Type safety | i18next `CustomTypeOptions` declares the resources, so a typo in a key is a compile error |
| Plurals | i18next `_one` / `_other` suffixes with `count` (uses `Intl.PluralRules`). *Verify* that Hermes on iOS ships `Intl.PluralRules`; if not, load `@formatjs/intl-pluralrules` for `en` only. |
| Interpolation | `t("chat.bubbleLabel", { name, time, body })`. **No string concatenation**, because word order differs between languages. |
| Relative time | Inbox "Now", "5m", "Yesterday" (`copy-and-tone.md` §2) use an app helper with translated units, not `Intl.RelativeTimeFormat` (Hermes coverage unverified) |
| Raw-string check | `tooling/scripts/check-i18n.ts` (tsx, TypeScript compiler API) flags JSX text and literal `title`/`accessibilityLabel`/`placeholder` props containing letters in `src/features/**` and `src/ui/**`; unknown keys; unused keys. Biome has no such rule. Escape hatch: `// i18n-ignore` with a reason. |

```mermaid
flowchart LR
    CMP["Component"] -->|"t key, vars"| I18["i18next<br>en-US.json, keys = copy ids"]
    CMP -->|"formatPrice, formatDate"| FMT["@marketplace/shared format.ts"]
    FMT --> INTL["Intl on Hermes<br>NumberFormat device locale, EUR<br>DateTimeFormat device locale"]
    LOC["expo-localization"] -.->|"future locale choice"| I18
    LOC -->|"device locale"| FMT
    I18 --> OUT["Rendered text"]
    INTL --> OUT
    CHK["check-i18n.ts in CI"] -.-> CMP
```

## 9. Formatting (`packages/shared/src/format.ts`)

**Lead decision 11 (2026-12-09):** prices are EUR in the **device locale**. iOS intentionally drops the web's forced `de-DE`. `apps/web` keeps its own `lib/format.ts` (de-DE) untouched; when the web later adopts the shared formatter it passes `"de-DE"` explicitly, so its 7 existing tests still pass.

| Function | Output | Source |
|---|---|---|
| `formatPrice(amount, locale = deviceLocale)` | `Intl.NumberFormat(locale, { style: "currency", currency: "EUR" })` → "€1,200.00" on en-US, "1.200,00 €" on de-DE; `null` → "Price on request" | lead decision 11; replaces `lib/format.ts` on iOS |
| `formatDate(iso, locale = deviceLocale)` | `Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" })` → "July 16, 2026" on en-US, "16 July 2026" on en-GB; invalid or null → "" | **Assumption, confirm with lead:** follows decision 11's principle and `copy-and-tone.md` §2 |
| `formatChatTime(iso, locale = deviceLocale)` | short month + time, e.g. "Jul 16, 2:05 PM" on en-US | same assumption; web: `ChatThreadPage.tsx:32-42` |
| `formatDateTime(iso, locale = deviceLocale)` | e.g. "Jul 16, 2026, 2:05 PM" on en-US | same assumption; web: `ReportDetailsPage.tsx:30-41` |
| `parsePriceInput(s)` | Accepts **one** decimal separator, "," or "." ("1200,50", "1200.50"); strips spaces and "€"; at most 2 decimals; > 0. Anything else → validation error. Fixes `Number("12,5") = NaN` (`frontend.md` §12). | New |

| Rule | Detail |
|---|---|
| Device locale | `deviceLocale` = the first entry of `expo-localization` `getLocales()` (`languageTag`), read once per app start and on foreground; web preview uses `navigator.language`. UI strings stay en-US (§8); only numbers and dates follow the device. |
| Tests | vitest unit tests in `packages/shared` across several locales (`en-US`, `en-GB`, `de-DE`, `bg-BG`, `fr-FR`): null price, zero, thousands separators, 2 decimals; plus `parsePriceInput` cases. The web's 7 `format.test.ts` cases are reproduced by calling with `"de-DE"` / `"en-GB"` explicitly. |
| Hermes vs Node | vitest and Jest run on Node's ICU, not Hermes. Hermes on iOS formats through the platform's own Intl implementation, so the output (e.g. the no-break space before "€" in de-DE) must be checked once on a device or simulator build. Tests compare with normalised whitespace. Until then, a dev-only self-check screen compares output against the test strings. |
| Time zone | Device local (web parity) |
| Currency label | "Price (€)" stays in copy |
| Locale parameter | Every formatter takes an optional `locale`, so the web (and tests) can pin one explicitly |

**Resolved:** the earlier open question (web parity vs device locale) is settled by lead decision 11 for prices. Dates following the device locale is an assumption to confirm with the lead.
