# Mobile app layers (`apps/mobile`)

> `apps/mobile` has five layers: routes → feature modules → design system → data → platform services. Imports only flow downwards. Two Biome rules enforce this in the editor, and `tooling/scripts/check-boundaries.ts` (tsx) enforces it in CI.
> One codebase serves iOS and the web preview. Platform files (`.ios.tsx`, `.native.ts`, `.web.tsx`) separate the code that has to differ.
> Status: **Accepted** for the structure. Enforcement details that depend on unverified Biome behaviour are marked *verify*.

## 1. Layers

```mermaid
flowchart TB
    R["app/<br>routes and layouts, thin"]
    F["src/features/*<br>session · auth · listings · selling · favorites<br>messages · profile · moderation · info"]
    UI["src/ui<br>design-system primitives"]
    TH["src/theme<br>tokens.ts · generated CSS · useTheme"]
    D["src/data<br>client instance · QueryClient · persister<br>realtime lifecycle · session snapshot"]
    AC["@marketplace/api-client<br>and @marketplace/api-client/query"]
    P["src/platform/*<br>storage · secure-store · haptics · images · network<br>app-state · analytics · monitoring · linking · share"]
    SH["@marketplace/shared<br>zod schemas · types · format"]
    I18N["src/i18n"]
    LIB["src/lib<br>pure utils"]
    R --> F
    R --> UI
    F --> UI
    F --> D
    F --> P
    UI --> TH
    UI --> P
    D --> AC
    D --> P
    AC --> SH
    P --> SH
    F --> I18N
    UI --> I18N
    F --> LIB
    D --> LIB
```

| Layer | Folder | Owns | Must stay |
|---|---|---|---|
| Routes | `app/` (tree in `navigation-map.md` §3) | File-based routes, layouts, `Stack.Protected` guards, presentation options (sheet, modal, detents), `ErrorBoundary` exports. Parses route params with zod, then renders one feature screen. | Thin: no fetching, no business rules, no styling beyond layout options |
| Feature modules | `src/features/<name>/` | Screens, feature components, feature hooks, view-models, form schemas, analytics events | Self-contained. The public API is `index.ts` only. |
| Design system | `src/ui/`, `src/theme/` | Primitives and tokens ([ADR 0005](../adr/0005-design-tokens.md)), light/dark, Dynamic Type, motion settings | Presentational. Data arrives through props. |
| Data | `src/data/` + `@marketplace/api-client(/query)` | API client instance, query keys and hooks, cache policy ([data-flow-and-caching.md](data-flow-and-caching.md)), realtime ([realtime.md](realtime.md)), warm-up, session snapshot | UI-free. No React components except providers. |
| Platform services | `src/platform/*` | Every Expo and React Native native-module call, behind small typed interfaces | Free of app knowledge. Swappable per platform. |
| Cross-cutting | `src/i18n/`, `src/lib/` | Strings ([accessibility-i18n.md](accessibility-i18n.md) §8); pure helpers (`log`, `assertNever`, id utils) | `lib` has no imports outside itself and `@marketplace/shared` |

### 1.1 Feature modules

| Feature | Screens / surfaces | Notes |
|---|---|---|
| `session` | SYS-01 restore, SYS-02 suspended (ban gate), SYS-05 Update required (update gate, `/config.minSupportedAppVersion`), auth-intent replay (`flows.md` §3), `useSession`, `requireAuth(intent)` | The base feature. Every other feature may import it. It imports no other feature. |
| `auth` | AUT-01…06, `TurnstileChallenge` ([ADR 0015](../adr/0015-turnstile-on-native.md)), Google button, Apple button (**Proposed**, BC-25) | Opening the auth sheet is a router navigation to `/login`. Callers never import `auth`. |
| `listings` | BRW-01…06 (browse, filters, detail, photo viewer, public profile, user listings) | Uses the `ListingCard`/`ListingGrid` primitives from `src/ui` |
| `selling` | SEL-01…04, photo pick/compress/upload pipeline, orphan cleanup, client duplicate check (`flows.md` §10) | Sell is a **section tab** (SEL-01: your listings + "List an item", which opens the SEL-02 create sheet), not an action tab |
| `favorites` | FAV-01, `FavoriteButton`, `useIsFavorite` | |
| `messages` | INB-01, INB-02, unread badge, polling fallback while the WS is down | Composer has a 2,000-character client cap (lead decision 22; no new server limit) |
| `profile` | PRO-01…04, PRO-06 | PRO-05 Notifications is **not registered** until push ships (push stays fully hidden, Guideline 2.5.19) |
| `moderation` | RPT-01…03, block/unblock (BC-22 = plan B14; lead-agreed, owner approval D3 pending), ADM-01…04, admin ban control, report badges | Admin screens live in the **Profile** tab stack (`(tabs)/(profile)/admin/*`); there is no Moderation tab |
| `info` | INF-01…04 (bundled static content) | |

Internal layout of each feature: `index.ts` (public API), `screens/`, `components/`, `hooks/`, `model/` (zod param and form schemas, mappers), `analytics.ts`.

### 1.2 Route files stay thin

```tsx
// app/(tabs)/(browse,favorites,sell,inbox,profile)/listings/[id].tsx (illustrative)
import { useLocalSearchParams } from "expo-router";
import { ListingDetailScreen, listingRouteParams } from "@/features/listings";
export { RouteErrorBoundary as ErrorBoundary } from "@/ui";

export default function ListingDetailRoute() {
  const params = listingRouteParams.safeParse(useLocalSearchParams());
  // A non-UUID id opens the gone state with no API call (flows.md §22)
  return <ListingDetailScreen id={params.success ? params.data.id : null} />;
}
```

## 2. Import rules

| From | May import | Must not import |
|---|---|---|
| `app/**` | `@/features/<name>` (index only), `@/ui`, `@/theme`, `@/i18n`, `expo-router`. **Root `app/_layout.tsx` only:** `@/data/providers`, `@/platform/monitoring` (bootstrap). | Feature internals, `@/data/*` (outside the root layout), `@/platform/*` (outside the root layout), `@marketplace/api-client*` |
| `src/features/<a>/**` | Its own files; `@/features/<b>` **index only, for the allowed pairs in §2.1**; `@/ui`, `@/theme`, `@/data`, `@/platform/*`, `@/i18n`, `@/lib`, `@marketplace/api-client/query`, `@marketplace/shared` | `app/`; another feature's internals; native modules directly (§2.2) |
| `src/ui/**` | `@/theme`, `@/i18n` (default labels such as "Try again"), `@/lib`, `@/platform/haptics`, `@/platform/a11y`, RN, Reanimated, expo-image, expo-symbols, expo-glass-effect, expo-blur | `@/features/*`, `@/data/*`, `@marketplace/api-client*`, `@tanstack/*` |
| `src/theme/**` | `@/lib`, `@/platform/storage` (stored appearance preference), RN `useColorScheme` | Everything else |
| `src/data/**` | `@marketplace/api-client`, `@marketplace/api-client/query`, `@marketplace/shared`, `@tanstack/*`, `@/platform/*`, `@/lib` | `@/features/*`, `@/ui`, `@/theme`, `app/` |
| `src/platform/**` | Expo and RN libraries, `@marketplace/shared`, `@/lib` | `@/features/*`, `@/data/*`, `@/ui`, `@/theme`, `app/` |
| `src/i18n/**`, `src/lib/**` | `@marketplace/shared`, i18next (i18n only) | Any other app layer |
| Anyone | — | `app/**` (nothing imports routes; navigation goes through typed `href`s) |

### 2.1 Allowed feature → feature pairs

The pairs are directed and the graph must stay acyclic.

| From | May import (index only) | Why |
|---|---|---|
| every feature | `session` | Current user, `isAdmin`, `requireAuth(intent)` |
| `listings` | `favorites`, `moderation` | Heart on cards and detail; Report and Block items on BRW-03 and BRW-05; admin ban control on BRW-05 |
| `messages` | `moderation` | Report message (RPT-03), Report user, Block, blocked-state banner |
| `profile` | `moderation` | PRO-04 blocked users list, Moderation entry and badge counts on PRO-01 |
| `selling`, `favorites`, `auth`, `moderation`, `info` | (only `session`) | |
| `session` | none | It's the base |

`ListingCard` and `ListingGrid` are presentational and live in `src/ui`. They take an `accessory` slot for the heart. This lets FAV-01 (favorites) and BRW-01 (listings) share them without a `favorites ↔ listings` cycle.

### 2.2 Native modules only inside `src/platform/*`

| Module | Wrapper |
|---|---|
| `expo-secure-store` | `src/platform/secure-store/` (`tokenStore`, session snapshot) |
| `@react-native-async-storage/async-storage` | `src/platform/storage/` |
| `expo-haptics` | `src/platform/haptics/` |
| `@react-native-community/netinfo` | `src/platform/network/` |
| `AppState` (RN) | `src/platform/app-state/` |
| `expo-image-picker`, `expo-image-manipulator` | `src/platform/images/` (pick; listing photos 1280 px longest edge, JPEG 0.72; avatars 1024 px, JPEG 0.8; HEIC → JPEG; `flows.md` §10, lead decision 21) |
| Camera/photos permission status | `src/platform/permissions/` |
| `Share` (RN) / Web Share API | `src/platform/share/` |
| `expo-linking`, `Linking` | `src/platform/linking/` |
| `@sentry/react-native` | `src/platform/monitoring/` ([observability.md](observability.md)) |
| Analytics adapter | `src/platform/analytics/` (`track` / `screen` / `identify`; no-op by default, console in dev; [ADR 0012](../adr/0012-monitoring-and-analytics-abstraction.md)) |
| `react-native-webview` | `src/platform/*` **plus one exception:** `src/features/auth/turnstile/` (the WebView is the feature) |

## 3. Enforcement

| Mechanism | Covers | Status |
|---|---|---|
| Biome `style/noRestrictedImports` inside root `biome.json` `overrides`, one override per layer folder (`includes`) | Forbidden layers (`patterns` → `group`) and forbidden native modules (`paths`) per folder | `patterns` with gitignore-style `group` since Biome v2.2.0 (https://biomejs.dev/linter/rules/no-restricted-imports/, checked 2026-12-09). *Verify:* whether `@/` alias specifiers are matched literally, and how options merge when two overrides match one file. |
| Biome `correctness/noPrivateImports` | Feature internals. Files inside a feature mark their exports `/** @package */` and `index.ts` re-exports the public ones. | Since v2.0.0, recommended. `@package` means "importable from the same folder or its subfolders" (https://biomejs.dev/linter/rules/no-private-imports/, checked 2026-12-09). |
| `tooling/scripts/check-boundaries.ts` (tsx, run as `pnpm --filter @marketplace/mobile check:boundaries` in the Turbo `lint` task) | The full layer matrix (§2), the feature pair list (§2.1), "cross-feature imports resolve to `index.ts`", an acyclic feature graph, and relative imports that escape a layer (`../../data/…`), which Biome's specifier patterns can't see | Authoritative in CI. It uses the TypeScript compiler API (`ts.preProcessFile` + `ts.resolveModuleName` with `apps/mobile/tsconfig.json`), so `@/` aliases and platform suffixes resolve exactly as `tsc` resolves them. |
| `@/*` alias convention | Cross-layer imports must use `@/…`; relative imports stay inside one layer | The boundary script enforces it |

Biome override shape (illustrative; key names follow the docs above):

```jsonc
// biome.json (root), excerpt
{
  "overrides": [
    {
      "includes": ["apps/mobile/src/ui/**", "apps/mobile/src/theme/**"],
      "linter": { "rules": { "style": { "noRestrictedImports": { "level": "error", "options": {
        "patterns": [{ "group": ["@/features/**", "@/data/**", "@marketplace/api-client*", "@tanstack/*"],
                       "message": "ui/theme are presentational: pass data in via props." }],
        "paths": { "expo-secure-store": "Use @/platform/secure-store." }
      } } } } }
    }
    // …one override per layer. Each override carries the full option set for its folder.
  ]
}
```

## 4. Platform-specific files

| Suffix | Picked by Metro for | Example |
|---|---|---|
| `.ios.tsx` / `.ios.ts` | iOS only | `src/ui/GlassBar.ios.tsx` (`GlassView` from expo-glass-effect, `BlurView` fallback; solid when Reduce Transparency is on) |
| `.native.ts(x)` | iOS + Android | `src/platform/secure-store/tokenStore.native.ts` (expo-secure-store, Keychain `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; [auth.md](auth.md)) |
| `.web.ts(x)` | Web preview | `tokenStore.web.ts` (access token in memory, refresh token in `sessionStorage`: **Proposed**, [ADR 0006](../adr/0006-auth-token-storage-and-web-fallback.md)); `src/features/auth/turnstile/TurnstileChallenge.web.tsx` (normal widget); `app/(tabs)/_layout.web.tsx` (JS bottom tabs at ≤ 600 px, 480 px phone column on wide screens, `navigation-map.md` §5) |
| none | Fallback and shared code | `src/ui/GlassBar.tsx` (solid surface), `src/platform/haptics/haptics.ts` (no-op on web) |

| Rule | Detail |
|---|---|
| Resolution order | iOS: `.ios` → `.native` → no suffix. Web: `.web` → no suffix. |
| Shared interface | Each split module has `<name>.types.ts` with the interface. Every variant ends with `satisfies TokenStore` (etc.), so the variants can't drift. |
| Route files | Expo Router needs a non-suffixed sibling for any platform-specific route file (`_layout.tsx` next to `_layout.web.tsx`). *Verify* on SDK 58. |
| Type-checking both platforms | `tsconfig.json`: `"moduleSuffixes": [".ios", ".native", ""]`, excludes `**/*.web.ts(x)`. `tsconfig.web.json`: `"moduleSuffixes": [".web", ""]`, adds `"lib": ["dom"]`, excludes `**/*.ios.*` and `**/*.native.*`. CI runs `tsc --noEmit -p` on both. |
| Small differences | `Platform.select` / `Platform.OS` inline. Make a separate file only when imports differ (a native module, or DOM APIs). |
| Tests | jest-expo's iOS preset resolves `.ios`/`.native`. Web variants are tested via Playwright against the preview ([ADR 0011](../adr/0011-testing-stack.md)). |

## 5. Dependency direction at runtime (providers)

```mermaid
flowchart LR
    ROOT["app/_layout.tsx"] --> MON["platform/monitoring<br>Sentry init when DSN set"]
    ROOT --> QP["data/providers<br>PersistQueryClientProvider"]
    QP --> SESS["features/session<br>SessionProvider, BanGate, UpdateGate"]
    SESS --> RT["data/realtime<br>start/stop on auth, AppState, NetInfo"]
    SESS --> THEME["theme/ThemeProvider"]
    THEME --> TOAST["ui/ToastHost"]
    TOAST --> NAV["Stack: (tabs), (auth), (modals), (info)"]
```

The splash (SYS-01) is held for **at most 3 s** (lead decision 4). `SessionProvider` starts from the cached user (SecureStore session snapshot) and revalidates `/auth/me` in the background, so a Render cold start never freezes the splash; slow requests show "Waking up the server" ([data-flow-and-caching.md](data-flow-and-caching.md) §12). `BanGate` renders SYS-02 (Contact support + Log out) instead of the navigator when the role is `banned`.

Tabs (NativeTabs, `navigation-map.md` §1): **Browse · Favorites · Sell · Inbox · Profile**. No search tab in v1 (Browse is the search screen).
