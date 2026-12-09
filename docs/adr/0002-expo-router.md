# 0002. Expo Router for navigation

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [0001](0001-expo-managed-workflow-cng.md), [navigation-map.md](../product/navigation-map.md), [c4.md](../architecture/c4.md), [mobile-layers.md](../architecture/mobile-layers.md) |

## Context

- The web app uses react-router-dom 7 with URL routes such as `/listings`, `/listings/:id`, `/messages/:listingId/:otherId`, `/profile/:id` and `/verify-email?token=` ([frontend.md](../discovery/frontend.md) §1.1). Its guards are `useEffect` redirects that push instead of replace.
- The product design specifies **5 native tabs**: Browse `/listings`, Favorites `/favorites`, Sell `/sell`, Inbox `/messages` and Profile `/profile`. It also specifies shared detail routes in every tab stack, form sheets, an `(auth)` modal group and a `Stack.Protected` moderation area ([navigation-map.md](../product/navigation-map.md) §1–§2).
- The same app must run as a web preview, and email links (verify email, reset password) must open a route by URL ([auth.md](../architecture/auth.md) §3).
- Expo Router 58 facts ([stack-and-hosting.md](../research/stack-and-hosting.md) §1):
  - NativeTabs is **stable** at `expo-router/native-tabs`.
  - Web gets an iPad-style fallback, or headless tabs from `expo-router/ui` in `_layout.web.tsx`.
  - `Stack.Protected` is "evaluated on the client side only".
  - Typed routes are "currently in beta". Known issues: expo/expo#54190 (closed 2026-11-24) and #52613 (open).

## Options considered

| | A. Expo Router ~58.0.35 (chosen) | B. React Navigation directly |
|---|---|---|
| Routing model | File-based; every screen has a URL | Imperative navigators plus a hand-written `linking` config |
| Native tabs | `NativeTabs`: system `UITabBarController`, Liquid Glass on iOS 26+ | Needs a third-party native-tabs library or JS tabs |
| Web | Same routes; `_layout.web.tsx` override | Linking config duplicates the route table |
| Deep links | Automatic from the file tree; `+native-intent.tsx` for rewrites | Manual |
| Typed routes | Generated (beta) | Typed param lists by hand |
| Risk | SDK 58 reworked the core: `withLayoutContext` became `integrateWithRouter`, and older examples break | Stable, but more code to keep in sync |

## Decision

Use **Expo Router ~58.0.35** with the file tree in [navigation-map.md](../product/navigation-map.md).

| Topic | Rule |
|---|---|
| Tabs | `NativeTabs` with exactly 5 tabs, using `minimizeBehavior="onScrollDown"`. Tabs can't change at runtime, so guests see the same tabs with sign-in prompts. No search tab: Browse uses a native header search bar |
| Stacks | One native `Stack` per tab. Sheets use `presentation: "formSheet"`. Creation and edit flows live in `app/(modals)/` |
| Shared routes | Array group `(browse,favorites,sell,inbox,profile)` holds listing detail, public profile and chat thread, so a push stays in the current tab. Verify how duplicates resolve; pin with `app/+native-intent.tsx` if needed |
| Guards | `Stack.Protected guard={isSignedIn}` / `guard={isAdmin}` is **UX only**. The API stays the security boundary |
| URLs | Mirror the web paths (`/listings/:id`, `/messages/:listingId/:otherId`, `/verify-email?token=`, `/reset-password?token=`), so one link works in the web app, the web preview and, later, iOS Universal Links (R-02) |
| Web layout | `app/(tabs)/_layout.web.tsx` renders headless tabs from `expo-router/ui` as a bottom bar inside the phone column. It does not use the iPad-style fallback |
| Typed routes | `experiments.typedRoutes: true`. Generated types are gitignored and generated in CI before `tsc` (`npx expo customize tsconfig.json`). Use an `expo-router` version that contains the #54190 fix. Keep `skipLibCheck: true` while #52613 is open |
| Liquid Glass headers | System default on iOS 26+; it can't be disabled per screen. `expo-router/js-stack` is the escape hatch only if a screen needs a non-glass header |

## Consequences

**Positive**
- Every screen has a URL, so web preview, email links, Playwright tests and future Universal Links share one route table.
- A native tab bar and native stacks give the iOS look without custom chrome.

**Negative**
- Two typed-route issues, and a header API that is partly alpha (`Stack.Title`/`Stack.Header`), need version pinning and re-checks on each router upgrade.
- NativeTabs limits: tab bar height can't be measured, and FlatList scroll-to-top and minimize-on-scroll are unreliable. FlashList scroll-to-top on tab re-tap is wired by hand.
- Web header behaviour of iOS-only header options is unconfirmed (§1). The web layout is tested with Playwright.

**Follow-ups**
- Prove the shared array group in the first scaffold PR: deep link `/listings/:id` from each tab.
- Re-check #52613 before turning on `skipLibCheck: false`.

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §1 (expo-router 58)
- [navigation-map.md](../product/navigation-map.md), [screen-inventory.md](../product/screen-inventory.md)
- https://docs.expo.dev/router/advanced/native-tabs/ (checked 2026-12-09)
- https://docs.expo.dev/router/advanced/stack/ (checked 2026-12-09)
- https://docs.expo.dev/router/advanced/protected/ (checked 2026-12-09)
- https://docs.expo.dev/router/reference/typed-routes/ (checked 2026-12-09)
- https://github.com/expo/expo/issues/54190, https://github.com/expo/expo/issues/52613 (checked 2026-12-09)
- https://expo.dev/blog/expo-router-sdk-58-even-more-native (checked 2026-12-09)
