---
title: "Design system"
chapter: 4
summary: "The app keeps the web brand (sky blue on deep navy) but follows Apple's current design language: system tab bar and headers in Liquid Glass, large titles, sheets, SF Symbols and haptics. All colours, sizes and timings come from one token file that produces both light and dark themes, and CI checks every text colour for contrast. Visuals in this chapter will be updated with final screenshots."
---

# 4 Design system

A **design system** is the shared set of rules and building blocks (colours, type, spacing, components) that makes every screen look and behave consistently. This chapter summarises ADR 0005 (design tokens), ADR 0004 (styling library), `accessibility-i18n.md` and the wireframes. Everything here is **planned**; visuals are placeholders to be updated with final screenshots.

## 4.1 Principles

| Principle | What it means in practice |
|---|---|
| **Native first** | Use Apple's own components (tab bar, navigation bar, sheets, menus) wherever possible, so the app feels like an iPhone app, not a website |
| **Brand in the content, not the chrome** | The sky-blue brand appears in buttons, prices and accents; system bars stay neutral glass |
| **Tokens, not hard-coded values** | Every colour, size and duration comes from one file (`tokens.ts`). Nothing is typed in by hand in a component. |
| **Accessible by default** | Contrast checked in CI; Dynamic Type at every size; VoiceOver labels on every control; 44-point touch targets |
| **Same look on the web preview** | The same tokens generate the web styles, so the preview matches the phone |

## 4.2 How tokens flow

A **design token** is a named value, such as `primary` or `spacing.4`, used instead of a raw number or colour.

```mermaid
flowchart TB
    T["src/theme/tokens.ts<br>light, dark, high contrast"]
    B["build-tokens.ts<br>run with tsx"]
    CSS["theme.generated.css<br>Tailwind 4 theme"]
    JS["Typed JS constants<br>for native-only APIs"]
    CC["check-contrast.ts<br>WCAG ratio for every pair"]
    UI["src/ui components"]
    CI1{"Generated file<br>up to date?"}
    CI2{"All pairs<br>pass?"}
    FAIL["CI fails"]
    PASS["CI passes"]
    T --> B
    B --> CSS
    B --> JS
    T --> CC
    CSS --> UI
    JS --> UI
    B --> CI1
    CC --> CI2
    CI1 -- "no" --> FAIL
    CI2 -- "no" --> FAIL
    CI1 -- "yes" --> PASS
    CI2 -- "yes" --> PASS
```

*Figure 4.1: One source file, two generated outputs, two CI checks (ADR 0005).*

## 4.3 Colour

The brand colour is **sky blue**: `#38bdf8` on the dark theme and `#0284c7` on the light theme, on a deep navy background. Dark is the default look of the web app; the iPhone app follows the system setting, with an override in Settings (System, Light, Dark).

| Token | Dark | Light | Used for |
|---|---|---|---|
| `bg` | `#080c12` | `#f4f8fb` | Screen background |
| `surfaceSolid` | `#0f1923` | `#ffffff` | Cards and sheets; fallback when glass is off |
| `surface` | `rgba(255,255,255,0.04)` | `rgba(15,25,35,0.03)` | Subtle raised areas |
| `primary` | `#38bdf8` | `#0284c7` | Brand accents, icons, large text |
| `primaryText` | `#38bdf8` | `#0369a1` | Links, prices and button fill in light mode |
| `onPrimary` | `#040d18` | `#ffffff` | Text on primary buttons |
| `text` | `#f0f6fc` | `#0f1923` | Body text |
| `textMuted` | `#7a92a8` | `#4a5b6b` | Secondary text, placeholders |
| `textFaint` | `#374a5a` (decoration only; `#6b8296` if used for text) | `#93a3b1` (decoration only; `#5d6d7b` if used for text) | Dividers, decoration |
| `success` | `#34d399` | `#047857` | Success states |
| `warning` | `#fbbf24` | `#b45309` | Warnings |
| `error` | `#f87171` | `#dc2626` | Errors, destructive actions |
| `bubbleMineMeta` | `#9fb4c7` | — | Time and "Seen" on your own chat bubbles |
| `borderStrong` | `#52687c` | `#7d8d9b` | Input and chip outlines |

*In dark mode `primaryText` is the same as `primary`; the separate token exists for the light-theme contrast fix.*

### Contrast fixes found during planning

Contrast is measured with the WCAG 2.x formula: **4.5 : 1** for normal text, **3 : 1** for large text and for control outlines. Apple's accessibility guidance uses the same thresholds [S46](99-sources.md#s46).

| Pair | Ratio before | Problem | Fix | Ratio after |
|---|---|---|---|---|
| Dark: `primary` on `bg` | 9.15 | — | Keep | 9.15 |
| Light: `primary` `#0284c7` on `bg` | 3.84 | Fails for prices and links | New `primaryText` `#0369a1` | 5.56 |
| Dark: white on `#f87171` (destructive button) | 2.77 | Fails | Dark ink `#040d18` on `#f87171`, or white on `#dc2626` | 7.06 / 4.83 |
| Dark: `textMuted` on own chat bubble | 4.32 | Fails for small text | New `bubbleMineMeta` `#9fb4c7` | 6.52 |
| Dark: input border on `bg` | 1.19 | Outline invisible | New `borderStrong` `#52687c` | 3.39 |
| Light: `success` `#059669` | 3.53 | Fails | `#047857` | 5.14 |
| Light: `warning` `#d97706` | 2.98 | Fails | `#b45309` | 4.70 |

## 4.4 Type

The app uses Apple's system font (**SF Pro**) and Apple's built-in text styles, so text grows and shrinks with the user's Dynamic Type setting [S41](99-sources.md#s41).

| Style | Default size (pt) | Used for |
|---|---|---|
| Large title | 34 | Tab root titles (collapses on scroll) |
| Title 1 | 28 | Screen titles, price on listing detail (bold) |
| Title 2 | 22 | Section titles |
| Title 3 | 20 | Price on cards (bold) |
| Headline | 17, semibold | Card titles |
| Body | 17 | Body text, chat |
| Callout | 16 | Callouts |
| Subheadline | 15 | Labels |
| Footnote | 13 | Helper and error text |
| Caption 1 | 12 | Metadata |
| Caption 2 | 11 | Chat time and status |

Apple's minimum readable size is 11 pt, which is the smallest style used [S41](99-sources.md#s41).

## 4.5 Spacing, radii, elevation and motion

| Group | Values | Notes |
|---|---|---|
| Spacing (4/8-point grid) | 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 | Screen margins 16 pt; grid gutter 12 pt |
| Radii | 4, 10, 16, 20, 28, full | Cards 16, sheets 28, chips and avatars full |
| Elevation | `sm`, `md`, `lg` | Taken from the web's shadows; used sparingly on solid surfaces |
| Motion | `fast` 150 ms, `base` 220 ms, `slow` 400 ms, plus spring presets | Every animation has a Reduce Motion fallback (cross-fade or none) |
| Layout | Two-column grid, 4 : 3 images | One column at accessibility text sizes |

## 4.6 Core components

| Component | What it is | Notes |
|---|---|---|
| `ListingCard`, `ListingGrid`, `ListingRow` | A listing as a tile, a grid of tiles, or a row | Context menu: Favourite, Share, Report |
| `ListingContextCard` | The listing shown at the top of a chat | — |
| `PriceTag` | Formatted price | Device locale; `primaryText` colour |
| `Avatar`, `Badge`, `Chip` | Small identity and status elements | Badges capped at 1.5× text size |
| `SearchBar`, `FilterSheet` | Search and filters | Filters as a medium-height sheet |
| `PhotoPicker` | Pick, take, reorder and remove photos | Library without a prompt; camera just in time |
| `FormField`, `PrimaryButton`, `SocialAuthButton` | Forms and buttons | Apple and Google buttons the same size [S48](99-sources.md#s48) |
| `TurnstileWidget` | The bot-check WebView | Login and sign-up only |
| `ChatBubble`, `Composer` | Chat | Bubbles are content (no glass); the composer is a control (glass) |
| `ListRow`, `SegmentedControl`, `ReasonList` | Settings, moderation and report lists | — |
| `EmptyState`, `ErrorState`, `OfflineBanner`, `Skeleton`, `Toast` | The five screen states | Never a blank screen or an endless spinner |
| `ProgressStatusRow` | Upload progress per photo | — |

```mermaid
flowchart TB
    subgraph NAVL["Navigation and controls layer (Liquid Glass)"]
        TAB["Tab bar<br>NativeTabs"]
        HDR["Navigation bar<br>large title"]
        CMP["Chat composer"]
        FAB["Floating controls"]
    end
    subgraph CONT["Content layer (solid, no glass)"]
        CARD["Listing cards and grid"]
        PHOTO["Photos"]
        BUB["Chat bubbles"]
        FORM["Forms and lists"]
    end
    NAVL -- "floats above" --> CONT
```

*Figure 4.2: Apple's rule applied: Liquid Glass only on the navigation and controls layer, never on content [S37](99-sources.md#s37).*

## 4.7 Light and dark

Visuals to be updated with final screenshots after the design review (milestone M4).

![Browse — light](../../assets/screens/browse-light.png)

*Figure 4.3: Browse, light.*

![Browse — dark](../../assets/screens/browse-dark.png)

*Figure 4.4: Browse, dark.*

![Listing detail — light](../../assets/screens/listing-detail-light.png)

*Figure 4.5: Listing detail, light.*

![Listing detail — dark](../../assets/screens/listing-detail-dark.png)

*Figure 4.6: Listing detail, dark.*

![Chat — light](../../assets/screens/chat-light.png)

*Figure 4.7: Chat thread, light.*

![Chat — dark](../../assets/screens/chat-dark.png)

*Figure 4.8: Chat thread, dark.*

![Log in — light](../../assets/screens/login-light.png)

*Figure 4.9: Log in, light.*

![Log in — dark](../../assets/screens/login-dark.png)

*Figure 4.10: Log in, dark.*

## 4.8 Accessibility

| Area | Rule | How it is checked |
|---|---|---|
| **Contrast** | 4.5 : 1 for text, 3 : 1 for large text and outlines; fixes in §4.3 | `check-contrast.ts` in CI |
| **Dynamic Type** | Text scales at every size, including the largest accessibility sizes; from a 1.8× text scale, grids become one column and buttons stack. Size caps only on badges (max 1.5×). | Every screen tested at default, xxxLarge and AX5; 200 % zoom on the web preview |
| **VoiceOver** | Every control has a label, role and state; cards read "title, price, city"; swipe and long-press actions also exist as custom actions; sheets move focus to their title | Manual VoiceOver pass per screen |
| **Touch targets** | At least 44 × 44 pt (visual minimum 28 pt, enlarged with `hitSlop`); 8 pt between targets. Apple's default control size is 44 × 44 pt and the minimum 28 × 28 pt [S46](99-sources.md#s46). | A component test asserts ≥ 44 pt for every pressable in `src/ui` |
| **Reduce Motion** | Cross-fades instead of slides; no shimmer; heart toggles with opacity, not a bounce [S44](99-sources.md#s44) | Manual pass with the setting on |
| **Reduce Transparency** | Glass bars and blurred chips become solid `surfaceSolid` | Manual pass |
| **Increase Contrast** | High-contrast colour variants for muted text, borders and links | Manual pass |
| **Colour alone** | Unread is bold text plus a dot plus the word "unread"; errors have an icon and text | Review |

## 4.9 How Apple's design guidelines were applied

The **Human Interface Guidelines (HIG)** are Apple's design rules. Their current visual language, **Liquid Glass**, was introduced with iOS 26 and refined at WWDC26; no new design language was announced for iOS 27 [S36](99-sources.md#s36), **as of 2026-12-09**.

| HIG guidance | How the app applies it | Source |
|---|---|---|
| Liquid Glass is for navigation and controls only, "Don't use Liquid Glass in the content layer" | Glass on the tab bar, navigation bar, composer and floating controls; cards, photos and bubbles stay solid | [S37](99-sources.md#s37) |
| Tab bars are for navigation, not actions; they float and can minimize on scroll | Five NativeTabs that minimize on scroll; Sell is a section, not an action tab | [S38](99-sources.md#s38) [S70](99-sources.md#s70) |
| Large titles help people stay oriented and collapse on scroll | Large titles on tab roots | [S39](99-sources.md#s39) |
| Sheets with detents and a grabber; Cancel leading, Done trailing; confirm before discarding changes | Filters, report and explainers as medium sheets; New listing as a full-height sheet that asks before discarding | [S40](99-sources.md#s40) |
| Context menu items must also exist in the main interface | Every long-press action is also in a visible ⋯ menu | [S50](99-sources.md#s50) |
| SF Symbols for icons; custom symbols need labels | All icons are SF Symbols (web fallbacks on the preview) | [S47](99-sources.md#s47) |
| Use system haptic patterns by meaning, not excessively | Selection on the heart; light impact on send; success on publish and report; warning before destructive confirms; error on validation | [S45](99-sources.md#s45) |
| Colours must work in light, dark and increased contrast | Both themes from one token map; high-contrast variants | [S42](99-sources.md#s42) |
| Respect safe areas; adapt by size class, not device | Layouts follow size classes, which also prepares for iPhone Duo | [S43](99-sources.md#s43) |
| Make motion optional | Reduce Motion fallbacks for every animation | [S44](99-sources.md#s44) |
| Sign in with Apple button no smaller than other sign-in buttons | Apple and Google buttons share one size | [S48](99-sources.md#s48) |
| Layered app icon (Icon Composer) for Liquid Glass effects | Icon to be designed in Icon Composer (needs a Mac) | [S49](99-sources.md#s49) |

## 4.10 Styling stack: Uniwind and Tailwind 4 (ADR 0004)

Components are styled with **Tailwind** class names (for example `bg-surface p-4 rounded-2xl`), the same approach the organisation uses on the web. On React Native a library has to translate those classes into native styles.

| Option | Status on 2026-12-09 | Verdict |
|---|---|---|
| **Uniwind 1.14.1 + Tailwind 4.3.5** | Stable, MIT-licensed, works with Tailwind 4 [S162](99-sources.md#s162) | **Chosen (D1)**, after a Phase 1 spike |
| NativeWind 4.2.7 + Tailwind 3.4.19 | Stable, but needs Tailwind v3 [S163](99-sources.md#s163) and officially targets Expo SDK 57, with open memory-leak issues on SDK 58 | Fallback |
| NativeWind 5 release candidate | Marked by its authors as not for production use | Rejected |

```mermaid
flowchart TB
    S["Phase 1 spike"]
    T1["Themed component on iOS<br>type-check and snapshot test"]
    T2["Same component in<br>the web export"]
    T3["Dark mode and<br>Reanimated work"]
    Q{"All three pass?"}
    U["Use Uniwind 1.14.1<br>with Tailwind 4"]
    N["Fall back to NativeWind 4.2.7<br>with Tailwind 3.4.19"]
    L["Swap stays local:<br>components wrap the library,<br>tokens stay the same"]
    S --> T1
    S --> T2
    S --> T3
    T1 --> Q
    T2 --> Q
    T3 --> Q
    Q -- "yes" --> U
    Q -- "no" --> N
    N --> L
```

*Figure 4.11: The styling decision has an exit test (risk R3). Because components wrap the library and tokens are library-independent, switching later is a local change.*
