# Stack and hosting research: Expo SDK 58 iOS rebuild

- **Checked:** 2026-12-09. Every URL below was fetched on that date.
- **Method:** Official vendor docs, changelogs, release notes, maintainers' GitHub releases and issues, and npm registry metadata (`npm view` / `npm pack` of the published packages).
- **"Unconfirmed"** means no official source settled the point on 2026-12-09. Treat it as an open question, not a fact.
- **Baseline (npm registry, 2026-12-09):** `expo@58.1.2` and `expo-template-default@58.0.38`. The template pins `react-native 0.88.2`, `react 19.3.0`, `react-native-web ~0.21.4`, `expo-router ~58.0.35`, `react-native-reanimated 4.7.1` and `react-native-worklets 0.13.0`.

---

## 0. Things that contradict or change the planned stack

| # | Planned / assumed | Finding | Recommendation |
|---|---|---|---|
| A | TypeScript 7.0.2 (npm `latest`) | TS 7.0 ships **no JS compiler API**: `require("typescript")` only exports `version`. Expo's own template pins `typescript ~6.0.3`. typescript-eslint and ts-jest reject TS 7, and Expo's `app.config.ts` loader had several TS 7 bugs in Jul–Nov 2026. | Use **TypeScript ~6.0.3** across the repo. Revisit when TS 7.1 (API restored, now at RC) is stable and Expo adopts it. |
| B | `nativewind 4.2.7` + `tailwindcss 4.3.5` + `react-native-css 3.0.7` | NativeWind 4 uses **Tailwind v3** (`react-native-css-interop` peer `tailwindcss ~3`) and does **not** use `react-native-css`. NativeWind 4.2.7 officially claims **Expo SDK 57** support only. v5 `5.0.0-rc.2` targets SDK 58 but pins `react-native-css 4.0.0-rc.1` (not 3.0.7) and is "not intended for production use". | Choose one: (1) NativeWind 4.2.7 with `tailwindcss@3.4.19` (v3-lts) and no `react-native-css`, accepting that SDK 58 is unofficial and two leak bugs are open; (2) NativeWind v5 rc.2 pinned exactly (pre-release); or (3) Uniwind (MIT, Tailwind v4). |
| C | "Vercel can't do WebSockets" | Vercel Functions **now serve WebSockets on all plans**, including an Express + `ws` server exported from `api/server.ts`. But a connection closes at max duration (**300 s on Hobby**). Each connection is pinned to one instance. State and broadcast must go through an external store such as Redis. On Hobby, instances are a fixed 2 GB, and the plan includes only 360 GB-hrs of provisioned memory. | The `ws` code is reusable, but the realtime layer needs reconnect handling and cross-instance pub/sub. Keep the demo API on a long-lived host (Render free / Fly.io / Railway) and put only the Expo web export on Vercel. |
| D | vitest as the test runner (org default) | Expo's official setup is **jest-expo + Jest 30 + RNTL 14**. Vitest has no official React Native support. | Use jest-expo for the app. Use vitest for backend and shared pure-TS packages. Record this as a deliberate deviation. |
| E | Biome only (org default) | The Expo template's `lint` script is `expo lint` (ESLint via `eslint-config-expo`, which carries the React Compiler and hooks lint rules and needs typescript-eslint, so TS 6). | Biome is fine. Note that the React Compiler lint coverage from `eslint-config-expo` is lost. |
| F | Expo web output | The SDK 58 template sets `web.output: "server"`, which needs a server runtime. Expo's Vercel recipe is for SPA output. | Set `web.output: "single"` (SPA with a rewrite) or `"static"` explicitly for Vercel. |
| G | Developing on Windows | Local iOS builds and simulators need macOS and Xcode. Installing a dev build on a physical iPhone through EAS needs a **paid Apple Developer account**. Google Sign-In needs a dev build (not Expo Go). | Budget for the Apple Developer Program, or get Mac access. Run iOS E2E on EAS macOS workers. |
| H | Google sign-in only (social) | Apple App Review Guideline 4.8 requires an equivalent privacy-focused login (in practice, Sign in with Apple) if Google Sign-In creates or authenticates the primary account. | Plan Sign in with Apple before any App Store or TestFlight external submission. |
| I | EAS build environment | EAS `sdk-58` iOS image ships **Node 22.23.x and pnpm 11.28.x**. Local is Node 24.14.0 and pnpm 12.28.0. | Pin `"node"` and `"pnpm"` per build profile in `eas.json`. |

---

## 1. Expo SDK 58

### Findings

**Release**
- The SDK 58 changelog is dated **October 15, 2026**: "SDK 58 is built for iOS 27 and includes React Native 0.88."
- On npm, `expo@58.0.0` was published 2026-09-29 and `expo@58.1.2` on 2026-12-08.
- Expo Go for SDK 58 supports only SDK 58.

**Version matrix (docs versions table)**

| SDK | React Native | React | react-native-web | Min Node | iOS | Xcode |
|---|---|---|---|---|---|---|
| 58.0.0 | 0.88 | 19.3.0 | 0.21.0 | 22.13.x | 16.4+ | 26.4+ |

- Android: 7+, compileSdk 37, targetSdk 36.

**New Architecture**
- "SDK 55 and later run entirely on the New Architecture." "The New Architecture is always enabled and cannot be disabled."
- `newArchEnabled: false` has no effect. The legacy architecture is gone for Expo apps.

**React Compiler**
- The SDK 58 default template sets `"experiments": { "typedRoutes": true, "reactCompiler": true }`.
- `babel-preset-expo@58.0.29` depends on `babel-plugin-react-compiler ^1.0.0`. React Compiler v1.0 is the stable release (react.dev, 2025-10-07: "fully production-ready"; "Expo SDK 54 and up has the compiler enabled by default").
- Expo's React Compiler guide still describes it as an app-config "experiment" toggle.
- To opt out per file or component, use the `"use no memo"` directive.

**Minimum iOS and Xcode**
- Minimum iOS is 16.4. Minimum Xcode is 26.4.
- EAS `sdk-58` / `latest` iOS image: macOS Tahoe 26.6.2 with **Xcode 27.1 RC**.
- iOS 27-specific features need Xcode 27, for example NativeTabs prominent tabs and sidebar, and App Intents on-screen identification.
- Prebuild now generates `SceneDelegate.swift` (UIKit scene life cycle). Remove `ios.enableSceneSupport` if it was carried over from SDK 57.

**Node**
- `expo@58.1.2` engines: `"node": "^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0"`. Odd-numbered majors are unsupported.
- Node 24.14.0 is fine.
- The EAS macOS image defaults to Node 22.23.x and pnpm 11.28.x. `eas.json` supports `node` and `pnpm` keys per build profile.

**TypeScript**
- No supported range is documented.
- The template pins `typescript ~6.0.3` and `@types/react ~19.3.0`, and `tsconfig.json` extends `expo/tsconfig.base` (`moduleResolution: bundler`, `module: preserve`, `customConditions: ["react-native"]`, `target: ESNext`).
- RN 0.87+ makes the **Strict TypeScript API** the default. Deep imports from `react-native/Libraries/*` are type errors. The opt-out condition `react-native-legacy-deep-imports` "is set to be removed after React Native 0.89".

**Other SDK 58 breaking changes worth knowing**
- `NODE_ENV` is forced to `development` or `production` by Expo CLI, which changes which `.env*` files load.
- `expo-file-system` `File.write()` is now async.
- `expo-notifications` shows foreground notifications by default.
- The tunnel needs `expo login`.
- `@expo/ui` and `expo-symbols` are now optional peers of expo-router.

**expo-router 58: features relevant to us**

- **NativeTabs**
  - Stable in 58. Import from `expo-router/native-tabs` (it was `expo-router/unstable-native-tabs` in SDK 54–57).
  - Uses the system tab bar: Liquid Glass on iOS 26+, with `minimizeBehavior="onScrollDown"`, a `role="search"` trigger and a bottom accessory (SDK 55+).
  - Prominent tabs and sidebar placement are SDK 58+ and need iOS 27 / Xcode 27.
  - **Web:** a basic fallback "loosely based on iPad design". For a custom web layout, use headless tabs from `expo-router/ui` in `_layout.web.tsx`.
  - Limits: Android max 5 tabs. Native tabs can't nest inside native tabs. Tabs can't be added or removed at runtime. Tab bar height can't be measured. FlatList scroll-to-top and minimize-on-scroll are unreliable.
  - Android `md` icons need `expo-symbols`.
- **Stack headers and Liquid Glass**
  - "Starting from iOS 26, navigation headers adopt the system's 'Liquid Glass' effect by default". It "cannot be disabled per screen".
  - The `UIDesignRequiresCompatibility` opt-out is removed by Apple from iOS 27. The alternative is the JS stack, `expo-router/js-stack`.
  - Options:
    - `headerLargeTitleEnabled` (iOS). The docs troubleshooting section uses `headerLargeTitle` / `<Stack.Title large>`, an inconsistency in the docs.
    - `headerBlurEffect` (requires `headerTransparent: true`; may overlap with `scrollEdgeEffects` on iOS 26+).
    - `headerUserInterfaceStyle` (iOS, SDK 58+).
  - `Stack.Toolbar` (header buttons and bottom toolbars, iOS and Android) "is stable in 58" and needs the optional `@expo/ui`.
  - The screen composition API (`Stack.Title`, `Stack.Header`) is alpha since SDK 55.
  - The docs tables list Android and iOS only. Web behaviour of these options is **unconfirmed**.
- **Link previews:** "Link preview is an iOS-only feature available in SDK 54 and later" (`Link.Trigger`, `Link.Preview`, `Link.Menu`). Not supported with `replace`. Behaviour on Android and web is not documented (**unconfirmed** whether it silently degrades to a plain link).
- **Protected routes:** `Stack.Protected` / `Tabs.Protected` with `guard`; `redirectTo` is SDK 58+. "Protected screens are evaluated on the client side only" and "are not a replacement for server-side authentication or access control."
- **Typed routes**
  - Enabled in the template, but the docs still say "currently in beta".
  - Generated types are git-ignored. Generate them in CI with `npx expo customize tsconfig.json`.
  - Known issues: expo/expo#54190 (TS2590 with shared groups, closed 2026-11-24) and #52613 (router `.d.ts` imports optional peer `expo-symbols`, so `skipLibCheck: false` fails; open).
- **Server, API routes, loaders**
  - Data loaders, SSR and middleware are stable.
  - The changelog says "Expo Router projects on SDK 58 use `web.output: "server"` when `web.output` is not set". The publishing guide says "If you omit `web.output`, the fallback remains `single`". **The docs conflict.** The template sets `"server"` explicitly in either case.
  - To keep SDK 57 static behaviour with API routes: `web.output: "static"` plus the new `apiRoutes` option of the `expo-router` config plugin.
- **Core rework:** navigation state and keys are deterministic, and much of the forked React Navigation API is removed (`withLayoutContext` → `integrateWithRouter`). Async routes are on by default on web.

**expo-glass-effect**
- `GlassView` / `GlassContainer`, in the template as `~58.0.6`.
- "`GlassView` is only available on iOS 26 and above. It will fallback to regular `View` on unsupported platforms." That implies a plain `View` on web and Android, but there is no web-specific statement.
- `isLiquidGlassAvailable()` checks the system, compiler and Info.plist. `isGlassEffectAPIAvailable()` is a runtime check, because some iOS 26 betas crash.
- Don't use `opacity < 1` on `GlassView` or its parents.
- Included in Expo Go.
- SDK 58: `isLiquidGlassAvailable` is `true` when built with the iOS 27 SDK.

**react-native-web**
- `0.21.4` is `latest` (2026-10-08). The repo is active (not archived; last push 2026-12-09).
- `0.22.0-rc.0` (2026-12-03) is breaking: React 19 required, **ESM-only** (Jest must transform it), bundled types needing RN 0.88+, and modern browsers only (Safari 15.1+).
- SDK 58 pins `~0.21.4`.

**EAS Update runtime versions**
- Policies: `appVersion`, `nativeVersion`, `fingerprint`, or a manual string. Docs: "The 'fingerprint' runtime version policy automatically calculates the runtime version for you".
- `eas update:configure` in `eas-cli@28.2.0` writes `{ policy: 'appVersion' }` (`DEFAULT_MANAGED_RUNTIME_VERSION_GTE_SDK_49`).
- SDK 58 changes the fingerprint default preset to **`balanced`**: "Bumping a version, or changing files inside node_modules, no longer means a new fingerprint". Native modules are hashed by package name and version.
- New `updates.maxUpdatesToKeep` (default 2).

### Implication / recommendation
- Treat every native library as New Architecture-only. Reanimated 4 + Worklets 0.13 are pinned by the template.
- Keep the React Compiler on, which is the template default, and avoid hand-written `useMemo` / `useCallback` noise.
- Use `NativeTabs` and the native `Stack` for the iOS look. Make the web tab layout an explicit `_layout.web.tsx` rather than relying on the iPad-style fallback.
- Gate `GlassView` usage on `isLiquidGlassAvailable()`. Style a fallback background for web and older iOS.
- Use protected routes only for UX. The API stays the security boundary.
- Recommended runtime policy: **`fingerprint`**. With SDK 58's `balanced` preset, version bumps no longer churn the runtime version, and it catches native changes that humans forget. `appVersion` is acceptable only if the team bumps `version` on every native change.
- Pin in `eas.json` build profiles: `"node": "24.14.0"` and `"pnpm": "12.28.0"`.

### Sources
- https://expo.dev/changelog/sdk-58 and https://expo.dev/changelog/sdk-58.md (checked 2026-12-09)
- https://docs.expo.dev/versions/latest/ (checked 2026-12-09)
- https://docs.expo.dev/guides/new-architecture/ (checked 2026-12-09)
- https://docs.expo.dev/guides/react-compiler/ (checked 2026-12-09)
- https://react.dev/blog/2025/10/07/react-compiler-1 (checked 2026-12-09)
- https://www.npmjs.com/package/expo-template-default/v/58.0.38 (package.json, app.json and tsconfig.json from the tarball) (checked 2026-12-09)
- https://www.npmjs.com/package/expo/v/58.1.2 (engines, bundledNativeModules.json, tsconfig.base.json) (checked 2026-12-09)
- https://www.npmjs.com/package/babel-preset-expo (checked 2026-12-09)
- https://expo.dev/blog/expo-router-sdk-58-even-more-native (dated 2026-11-30) (checked 2026-12-09)
- https://docs.expo.dev/router/advanced/native-tabs/ (checked 2026-12-09)
- https://docs.expo.dev/router/advanced/stack/ (checked 2026-12-09)
- https://docs.expo.dev/router/reference/link-preview/ (checked 2026-12-09)
- https://docs.expo.dev/router/advanced/protected/ (checked 2026-12-09)
- https://docs.expo.dev/router/reference/typed-routes/ (checked 2026-12-09)
- https://github.com/expo/expo/issues/54190 and https://github.com/expo/expo/issues/52613 (checked 2026-12-09)
- https://docs.expo.dev/guides/publishing-websites/ (checked 2026-12-09)
- https://docs.expo.dev/versions/latest/sdk/glass-effect/ (checked 2026-12-09)
- https://github.com/necolas/react-native-web/releases (0.21.4, 0.22.0-rc.0) (checked 2026-12-09)
- https://docs.expo.dev/eas-update/runtime-versions/ (checked 2026-12-09)
- https://docs.expo.dev/versions/latest/sdk/updates/ (checked 2026-12-09)
- https://www.npmjs.com/package/eas-cli/v/28.2.0 (`build/update/configure.js`) (checked 2026-12-09)
- https://docs.expo.dev/build-reference/infrastructure/ (checked 2026-12-09)
- https://docs.expo.dev/eas/json/ (checked 2026-12-09)

---

## 2. TypeScript 7 (native Go port)

### Findings

**Status**
- TS 7.0 was released 2026-07-08 (Beta 2026-04-21, RC 2026-06-18). The post is titled "Battle-Tested and Ready for Production".
- npm dist-tags on 2026-12-09: `latest 7.0.2`, `beta 7.1.0-beta`, `rc 7.1.1-rc`, `next 7.2.0-dev.20261209.1`. The last 6.x is `6.0.3`.

**No API in 7.0**
- "While TypeScript 7.0 is here, it does not ship with an API." 7.1 brings "a new (and different) API".
- Verified in the published package: `typescript@7.0.2`'s main export `"."` is `./lib/version.cjs`, which exports only `version` and `versionMajorMinor`. The other exports are `./unstable/*`.
- The TS team says tools that need the API (it names typescript-eslint) should keep using 6.0. `@typescript/typescript6` provides `tsc6` and the 6.0 API for side-by-side installs.

**Config changes**
- TS 7 hard-errors on `target: es5`, `moduleResolution: node`/`node10`/`classic`, `baseUrl`, and module `amd`/`umd`/`systemjs`/`none`.
- New defaults: `strict: true`, `module: esnext`, `types: []`, `noUncheckedSideEffectImports: true`.
- Expo's `tsconfig.base.json` uses none of the removed options.

**Ecosystem compatibility (npm metadata and issues, 2026-12-09)**

| Tool | TS 7 status |
|---|---|
| Expo template | Pins `typescript ~6.0.3` |
| Expo CLI | Only checks that `typescript/package.json` exists. Uses TS to transpile `app.config.ts` through `@expo/require-utils` (peer `^5 \|\| ^6 \|\| ^7`, optional). Several TS 7 bugs: #47627 (app.config.ts compile failure, closed 2026-07-21), #48724 (Node 26 + TS 7, closed), #49564 (default-import interop, fixed by PR #51076 on 2026-10-05, which also adds TS 7.1 transpile support), #52826 (Bun + TS 7, closed 2026-11-02). No TS 7 issue remains open in this area. |
| Metro / babel-preset-expo | Babel strips types. No dependency on the `typescript` package found (**unconfirmed** beyond the absence of a peer dependency). |
| Typed routes | Generated by Expo CLI as `.d.ts` files. Consumed by whatever `tsc` you run. |
| Biome 2.6.10 | No `typescript` peer. Biome's type-aware rules use their own inference, "without necessarily installing the typescript package". |
| Vitest 5.1.2 | No `typescript` peer. Transforms with Vite. Whether `vitest --typecheck` works with TS 7 `tsc` is **unconfirmed**. |
| Jest 30 / jest-expo 58 | Uses babel-jest, so no TS API is needed. `ts-jest@29.4.15` peer `typescript >=4.3 <7` (not usable). A `jest.config.ts` file is loaded through ts-node, which needs the TS API (**unconfirmed** for Jest 30). Use `jest.config.js`. |
| typescript-eslint 8.75.0 (used by `eslint-config-expo` / `expo lint`) | Peer `typescript >=4.8.4 <6.1.0` (not usable with TS 7) |

### Implication / recommendation
- For a new Expo project in Dec 2026: **stay on TypeScript `~6.0.3`**, matching what `npx expo install` and the template give you.
- TS 7.0's speed is real, and for pure `tsc --noEmit` it would work. But it buys little here, and it breaks any API-dependent tool. Expo only fixed its own TS 7 edge cases in Oct–Nov 2026.
- If fast type-checking is wanted, the TS team's documented pattern is side-by-side: keep `typescript` as 6.0 (or `npm:@typescript/typescript6`) and add TS 7's `tsc` under an alias for CI type-checks only. That is optional.
- Revisit when TS 7.1 is stable (it restores an API in `typescript/sync`, `typescript/async` and similar entry points) and Expo's template moves to it.

### Sources
- https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ (checked 2026-12-09)
- https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/ (search result only; not read in full) (checked 2026-12-09)
- https://www.npmjs.com/package/typescript/v/7.0.2 (tarball `package.json` exports and `lib/version.cjs`) (checked 2026-12-09)
- https://www.npmjs.com/package/typescript-eslint (peer range) (checked 2026-12-09)
- https://www.npmjs.com/package/ts-jest (checked 2026-12-09)
- https://www.npmjs.com/package/@expo/require-utils (checked 2026-12-09)
- https://github.com/expo/expo/issues/47627 (checked 2026-12-09)
- https://github.com/expo/expo/issues/48724 (checked 2026-12-09)
- https://github.com/expo/expo/issues/49564 (checked 2026-12-09)
- https://github.com/expo/expo/pull/51076 (checked 2026-12-09)
- https://github.com/expo/expo/issues/52826 (checked 2026-12-09)
- https://docs.expo.dev/guides/typescript/ (checked 2026-12-09)
- https://biomejs.dev/blog/biome-v2/ (checked 2026-12-09)

---

## 3. NativeWind

### Findings

**NativeWind v4.2.7 (npm `latest`, 2026-09-14)**
- Docs: "Nativewind 4.2.7 is the stable release and uses Tailwind CSS v3". The install command pins `tailwindcss@^3.4.17`.
- Release note: "Support the Expo SDK 57 toolchain". "Nativewind v4.2.7 adds Expo SDK 57 support". **No official SDK 58 / RN 0.88 statement.**
- Depends on `react-native-css-interop 0.2.7` (peer `tailwindcss ~3`, `react-native-reanimated >=3.6.2`). Supports Reanimated 3 and 4.
- People run it on SDK 58 / RN 0.88 / Reanimated 4.7.1. The open issues come from such setups:
  - #1875: `animate-*` Reanimated loops never cancelled on unmount.
  - #1895: memory leak in declaration guards.
  - #1881: RN 0.88 `ImageBackground` deprecation warning triggered by css-interop.
- react-native-web 0.21 compatibility is not explicitly stated (**unconfirmed**).

**NativeWind v5**
- Still pre-release: `5.0.0-rc.2` (2026-11-30) on the `rc` / `preview` tags.
- The v5 install page says: "This is a pre-release version of Nativewind. It is not intended for production use." "V4 remains the stable release." No stable date is given.
- rc.2 "pairs with react-native-css 4.0.0-rc.1 for Expo SDK 58: Expo 58.1.0, React Native 0.88.1, React 19.3.0, Reanimated 4.7.1 and Worklets 0.13.0". It requires exact pins (`nativewind@5.0.0-rc.2`, `react-native-css@4.0.0-rc.1`) and Tailwind v4 (peer `tailwindcss >4.1.11`). The docs page still shows rc.0 / Expo 57 pins (tailwind 4.1.12, lightningcss 1.30.1).
- `react-native-css@3.0.7` (npm `latest`) is **not** the pair for either v4 or v5 rc.2.

**What the docs recommend for new projects:** v4 as the stable release, with v5 offered as an RC for testing.

**Alternatives (official docs only)**
- **Uniwind** (`uniwind@1.14.1`, MIT)
  - "full Tailwind v4 support". Supports iOS, Android, Web (Vite + RNW) and Expo Go for the free version.
  - Peers: `react-native >=0.81`, `tailwindcss >=4`.
  - The paid Pro tier (C++ engine) supports "React Native 0.83 to 0.89 and Expo SDK 55 to 58" and needs a dev build.
  - An RN 0.88 `AssetRegistry` resolver bug (#737) was fixed in v1.13.0 (2026-10-19).
- **react-native-unistyles 3.9.1**
  - New Architecture only. Needs `react-native-nitro-modules`. RN 0.85+ and Expo SDK 56+.
  - "it does not support Expo Go". First-class RNW support.
  - Not Tailwind/className-based.
- **Tamagui v3 (3.3.3)**
  - React 19+, RN 0.81+ with the New Architecture. Web support. An optional compiler.
  - A different, non-Tailwind styling model.

### Implication / recommendation
- **The planned combination (`nativewind 4.2.7` + `tailwindcss 4.3.5` + `react-native-css 3.0.7`) is not valid.**
- For a course or demo project that wants className styling on SDK 58, either:
  1. **NativeWind 4.2.7 + `tailwindcss@3.4.19`** (`v3-lts` tag): the docs' "stable" choice. SDK 58 is unofficial and the open leak bugs apply, so avoid infinite `animate-*` classes on list skeletons.
  2. **NativeWind 5.0.0-rc.2 + react-native-css 4.0.0-rc.1 + Tailwind v4, pinned exactly.** This is the only NativeWind build that names SDK 58 as its target, but it is pre-release.
  3. **Uniwind (free)**: Tailwind v4, MIT, actively released, and supports RN 0.88 after 1.13.0.
- Recommendation: **(3) Uniwind or (1) NativeWind 4**. Prototype one screen with NativeWind/Uniwind + Reanimated + web before committing. Do not use `react-native-css@3.0.7` with anything.

### Sources
- https://www.nativewind.dev/docs/getting-started/installation (checked 2026-12-09)
- https://www.nativewind.dev/v5/getting-started/installation (checked 2026-12-09)
- https://github.com/nativewind/nativewind/releases (nativewind@4.2.7, 5.0.0-rc.0, rc.1, rc.2) (checked 2026-12-09)
- https://github.com/nativewind/nativewind/issues/1875 (checked 2026-12-09)
- https://github.com/nativewind/nativewind/issues/1881 (checked 2026-12-09)
- https://github.com/nativewind/nativewind/issues/1895 (checked 2026-12-09)
- npm metadata for `nativewind`, `react-native-css-interop`, `react-native-css`: https://www.npmjs.com/package/nativewind (checked 2026-12-09)
- https://docs.uniwind.dev/ and https://docs.uniwind.dev/quickstart (checked 2026-12-09)
- https://uniwind.dev/ (checked 2026-12-09)
- https://github.com/uni-stack/uniwind/issues/737 (checked 2026-12-09)
- https://github.com/uni-stack/uniwind/releases (checked 2026-12-09)
- https://www.unistyl.es/v3/start/getting-started (checked 2026-12-09)
- https://tamagui.dev/docs/intro/installation (checked 2026-12-09)

---

## 4. pnpm + Expo monorepos, Turborepo

### Findings

**Expo monorepo guide**
- Isolated installs: "From SDK 54, Expo supports isolated dependencies and isolated installations." pnpm's isolated mode "is the default installation strategy unless it's disabled".
- "Not all packages you install will work and some React Native libraries may cause build or resolution errors when used with isolated dependencies". If you hit that, switch to hoisted via **`pnpm-workspace.yaml`** with `nodeLinker: hoisted`. The guide does not use `.npmrc`.
- Autolinking: `experiments.autolinkingModuleResolution` is "enabled automatically for apps in monorepos" from SDK 55.
- Metro: "Expo configures Metro automatically for monorepos" since SDK 52. Remove legacy `watchFolders`, `nodeModulesPath(s)`, `extraNodeModules` and `disableHierarchicalLookup`, then run `npx expo start --clear` once. SDK 57+ loads `metro.config.ts` directly.
- Hard rules: no duplicate `react-native` in the monorepo, no duplicate `react` in an app, and no duplicate native or Expo modules. Check with `pnpm why --depth=10 react-native`.
- EAS Build in a monorepo: run EAS commands from the app directory. `eas.json` and credentials live there. Add a `postinstall` to build workspace packages if needed.

**pnpm 12** (12.28.0)
- A Rust rewrite that "keeps the commands, flags, settings, and lockfile format of pnpm 11". The listed differences are not Expo-specific: git dep resolution, cyclic-dep lockfile changes, `engineStrict` with optional subtrees, and `--resolution-only` / `--frozen-lockfile false` removed.
- Current pnpm settings docs:
  - `nodeLinker` default `isolated`.
  - Dependency build scripts are blocked unless listed in `allowBuilds` (`strictDepBuilds` default `true`, so install fails with `ERR_PNPM_IGNORED_BUILDS`).
  - `minimumReleaseAge` default `1440` minutes ("non-strict for backward compatibility").
  - Node-modules structure settings live in `pnpm-workspace.yaml`.
- **No Expo issue specific to pnpm 12 was found** in expo/expo search (**unconfirmed**; the search is noisy).
- EAS images ship pnpm 11.28.x by default, so pin it in `eas.json`. Vercel supports pnpm 6–12; pin via Corepack and the `packageManager` field.

**Turborepo**
- The Turborepo framework guides cover Next.js, SvelteKit, Vite and Nuxt. **There is no official Expo/React Native guide.**
- Expo's monorepo guide doesn't mention Turborepo.
- Turborepo ships a `with-react-native-web` example, but its pins are stale (Expo ~52).
- The pnpm + Turborepo Expo example `byCedric/expo-monorepo-example` is widely referenced. Its page does not state an official Expo affiliation.

### Implication / recommendation
- Start with pnpm's default **isolated** linker. Keep `nodeLinker: hoisted` in `pnpm-workspace.yaml` as the documented escape hatch if a native library fails to resolve.
- Add `allowBuilds` entries for packages with postinstall scripts that you trust, or installs will fail.
- Be aware that `minimumReleaseAge` delays brand-new patch releases by about 24 h.
- Don't hand-tune Metro.
- Turborepo is optional. Use it only to cache `lint`/`test`/`typecheck`/backend `build`, and leave native builds to EAS.
- Pin `pnpm` and `node` in `eas.json`, and `packageManager: "pnpm@12.28.0"` in the root `package.json`.

### Sources
- https://docs.expo.dev/guides/monorepos/ (checked 2026-12-09)
- https://docs.expo.dev/build-reference/build-with-monorepos/ (checked 2026-12-09)
- https://docs.expo.dev/guides/typescript/ (metro.config.ts, SDK 57+) (checked 2026-12-09)
- https://pnpm.io/blog/whats-different-in-pnpm-12 (checked 2026-12-09)
- https://pnpm.io/settings (checked 2026-12-09)
- https://pnpm.io/settings/node-modules (checked 2026-12-09)
- https://pnpm.io/settings/build (checked 2026-12-09)
- https://pnpm.io/settings/dependency-resolution (checked 2026-12-09)
- https://docs.expo.dev/build-reference/infrastructure/ (EAS image pnpm and Node versions) (checked 2026-12-09)
- https://vercel.com/docs/package-managers (checked 2026-12-09)
- https://turborepo.dev/docs/guides/frameworks (checked 2026-12-09)
- https://github.com/vercel/turborepo/tree/main/examples/with-react-native-web (checked 2026-12-09)
- https://github.com/byCedric/expo-monorepo-example (checked 2026-12-09)

---

## 5. Testing

### Findings

**Unit and component tests (official)**
- Setup: `npx expo install jest-expo jest @types/jest --dev`. "In SDK 58 and later, `jest-expo` requires Jest 30". Use `"preset": "jest-expo"` plus a pnpm-specific `transformIgnorePatterns`.
- "`@testing-library/react-native` replaces the deprecated `react-test-renderer`".
- `jest-expo@58.0.16` peers: `jest ^29 || ^30`, `@react-native/jest-preset ^0.88.1`. It bundles `test-renderer 1.3.0`.
- RNTL 14.1.1 peers: `react >=19`, `react-native >=0.78`, `test-renderer ^1.0.0`, and `jest >=29` (optional). The v14 render, rerender and unmount calls are async, so use `await render(...)`.
- Router-specific testing: https://docs.expo.dev/router/reference/testing/ (linked from the unit-testing guide, not read in full).

**Vitest for React Native components**
- Neither Expo's docs nor RNTL's quick-start mention Vitest.
- An Expo blog post (guest, 2025-03-06) says Vitest "is still not fully compatible with React Native Testing Library".
- Community plugins exist (for example `vitest-native`, which claims RNTL 12–14 support). They are not official. **No official support.**

**Maestro**
- The install docs walk through iOS via Xcode and Simulator, which is macOS-only. Physical iOS devices are not covered.
- Maestro Studio has a Windows installer (Android emulator path).
- Expo documents Maestro E2E on EAS Workflows (`type: maestro`, iOS simulator `.app` build profile with `"ios": { "simulator": true }`). EAS macOS images include `Maestro 2.12.0` and `maestro-runner`.
- Expo also documents a newer open-source **`e2e`** framework (`npx e2e init`, `@e2e-dev/eas`). Windows users run it through WSL. Its iOS CI example uses a macOS worker.

**Playwright for Expo web**
- **No official Expo guide found.** Playwright works against any URL.
- Use the exported site: `npx expo export -p web`, then serve `dist` with `npx expo serve` (an Expo CLI command) or test the Vercel preview URL.
- Vercel previews are behind Vercel Authentication by default. Use the `x-vercel-protection-bypass` header ("Protection Bypass for Automation").

### Implication / recommendation
- App: **jest-expo + Jest 30 + RNTL 14** (the official path), with `jest.config.js` (not `.ts`).
- Backend and shared TS packages: **vitest 5** (org default).
- iOS E2E from a Windows machine: run Maestro on **EAS Workflows** (macOS workers) or Maestro Cloud. Run Android flows locally.
- Web E2E: Playwright against `expo export` output or Vercel previews, using a bypass token.

### Sources
- https://docs.expo.dev/develop/unit-testing/ (checked 2026-12-09)
- https://www.npmjs.com/package/jest-expo (checked 2026-12-09)
- https://www.npmjs.com/package/@testing-library/react-native (checked 2026-12-09)
- https://oss.callstack.com/react-native-testing-library/docs/start/quick-start (checked 2026-12-09)
- https://oss.callstack.com/react-native-testing-library/14.x/docs/start/migration-v14 (search result) (checked 2026-12-09)
- https://expo.dev/blog/how-to-build-a-solid-test-harness-for-expo-apps (checked 2026-12-09)
- https://docs.maestro.dev/getting-started/installing-maestro (checked 2026-12-09)
- https://docs.expo.dev/eas/workflows/examples/e2e-tests/ (checked 2026-12-09)
- https://docs.expo.dev/build-reference/infrastructure/ (checked 2026-12-09)
- https://docs.expo.dev/guides/using-e2e/ (checked 2026-12-09)
- https://vercel.com/docs/deployments/environments (FAQ on protected previews and bypass) (checked 2026-12-09)

---

## 6. Vercel for the demo backend (Express 5 + `ws`)

### Findings

**Express on Vercel**
- "You can deploy an Express app to Vercel with zero configuration". The entry file can be `app|index|server.{js,ts,...}` at the root or in `src/`. It must either default-export the app or use a port listener (`app.listen`).
- The app "becomes a single Vercel Function and uses Fluid compute by default". `express.static()` is ignored, so serve static files from `public/**`.
- Limits: 4.5 MB request body by default, 250 MB bundle.
- An Express 5-specific note is not present. The docs say "Express" generically (**unconfirmed** for v5 nuances, though nothing suggests a problem).

**WebSockets**
- Docs: "WebSockets are available on all plans". "Vercel Functions can serve WebSocket connections". "A single WebSocket connection is pinned to one Vercel Function instance", and Fluid compute lets one instance hold many connections.
- The documented Node pattern is exactly our shape: `api/server.ts` with `createServer(app)` + `new WebSocketServer({ server })` + `export default server`. WebSockets require Fluid compute, which is the default for projects created on or after 2025-04-23.
- Caveats, quoted:
  - "WebSocket connections close when a Vercel Function reaches its maximum duration". Hobby max duration is **300 s (default and maximum)**. Pro is 800 s, or 1800 s in beta.
  - "New WebSocket connections are not guaranteed to reach the same Vercel Function instance". "Store durable state, presence, counters, rooms, and pub/sub coordination in an external data store instead of relying on in-memory variables" (Redis from the Marketplace is suggested).
  - Upgrade requests go through Firewall rules and rate limits.
  - Billing follows normal Function pricing while the connection is active, plus data transfer.

**Hobby economics**
- Hobby functions are fixed at **2 GB / 1 vCPU**. Only Pro/Enterprise can change memory.
- Hobby includes **4 CPU-hrs Active CPU, 360 GB-hrs Provisioned Memory and 1M invocations per month**.
- "Vercel bills Provisioned Memory continuously until the last in-flight request finishes". An instance holding open sockets accrues about 2 GB-hr per hour, so roughly **180 instance-hours/month** before the cap. This is an inference from the documented numbers.
- Exceeding the cap pauses the Hobby team. "All new and existing deployments will be paused", typically for 30 days, and it doesn't auto-resume.
- Terms: "You shall only use the Services under a Hobby plan for your personal or non-commercial use."

**`pg` on Fluid**
- Vercel recommends `attachDatabasePool(pool)` from `@vercel/functions` so idle pool clients are released before suspension.

### Conclusion
- **Can the Express + `ws` API be hosted on Vercel without rewriting realtime? Not fully.**
- The `ws` server code can be reused almost as-is (export the `http.Server`). Correctness depends on assumptions Vercel breaks:
  1. Sockets are force-closed at least every 300 s on Hobby, so mobile and web clients need reconnect-and-resync logic.
  2. Any in-memory map of userId to sockets used for chat fan-out or unread-count pushes is per-instance only, so it needs Redis (or similar) pub/sub to be correct.
  3. Open sockets burn the Hobby memory allowance and risk a 30-day team pause.
- **Recommendation:** keep the realtime API on a long-lived Node host (section 7). Use Vercel only for the Expo web export. If Vercel is mandated later, budget for a pub/sub layer and Pro.

### Sources
- https://vercel.com/docs/frameworks/backend/express (last_updated 2026-11-14) (checked 2026-12-09)
- https://vercel.com/docs/functions/websockets (last_updated 2026-08-10) (checked 2026-12-09)
- https://vercel.com/docs/functions/limitations (checked 2026-12-09)
- https://vercel.com/docs/functions/usage-and-pricing (checked 2026-12-09)
- https://vercel.com/docs/plans/hobby (checked 2026-12-09)
- https://vercel.com/docs/limits/fair-use-guidelines (checked 2026-12-09)
- https://vercel.com/legal/terms (Hobby non-commercial clause) (checked 2026-12-09)
- https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package (`attachDatabasePool`, `upgradeWebSocket`) (checked 2026-12-09)

---

## 7. Alternative hosts for the demo API (with WebSockets), and Neon free tier

### Findings

| Host | Free / cheapest option (2026-12-09) | Sleep behaviour | WebSockets |
|---|---|---|---|
| **Render** | **Free web service still exists**: 0.1 CPU / 512 MB, 750 free instance-hours per workspace per month, one instance (no scaling). Hobby workspace $0. Next tier "$7/month" 512 MB. Hobby includes 5 GB bandwidth and 500 build-minutes. Free Postgres expires after 30 days (we use Neon, so irrelevant). | "spins down a Free web service that goes 15 minutes without receiving any inbound traffic. This includes both HTTP requests and WebSocket messages from existing connections". It spins up on the next HTTP request or new WebSocket connection, taking "about one minute". The filesystem is ephemeral, and Render "may restart a free service at any time". | Supported. "Render does not enforce a maximum duration for WebSocket connections". Connections close on deploy or instance replacement, so plan reconnects. |
| **Fly.io** | "Your personal organization can use the Free plan, with $5 of usage every month". A credit card is required ($1 credit without a card). The smallest Machine, `shared-cpu-1x` 256 MB, is "$2.19/month". Shared IPv4 and IPv6 are free. | Optional autostop/autostart. On autostop the proxy closes sockets with code 1012. Set `auto_stop_machines = "off"` to keep it up. | Supported without config. The proxy doesn't close idle sockets. Use ping/pong heartbeats and reconnect. |
| **Railway** | Free plan: "$5 of resource usage each month", no card. "1 project with up to 3 services, each up to 1 vCPU and 0.5 GB RAM". Hobby is $5/month. | Free services "run serverless" and sleep "after 5 to 10 minutes without outbound traffic". A service that keeps sending traffic over an open WebSocket stays awake. | Supported. WebSocket connections "can stay open indefinitely, even while idle". |
| **Koyeb** | Docs: one Free Instance per organization, 512 MB / 0.1 vCPU / 2 GB SSD, Frankfurt or Washington D.C. only. The pricing page no longer lists free compute (it lists Pro $29/mo + compute; eco-nano is $1.61/mo). **Docs and pricing page disagree.** | Free instances "scale down to zero when they don't receive any traffic for 1 hour" (not configurable). | Listed as a feature. Free-tier specifics are **unconfirmed**. |

**Neon Free plan** (pricing page)
- 100 projects, 10 branches per project.
- 1 GB storage per project (20 GB total).
- 100 CU-hours per project per month, up to 2 CU (8 GB RAM).
- Scale-to-zero "suspends after 5 min, cannot be turned off".
- 5 GB egress per project.
- 6 h restore window (1 GB limit).
- No credit card.
- The paid Launch plan is usage-only: $0.106/CU-hour and $0.35/GB-month, with no minimum.

### Implication / recommendation
- **Demo API: stay on Render free** (same as today; no code changes). Accept the roughly 1-minute cold start after 15 idle minutes. Make the app show a "waking server" state, and make the client reconnect.
- If cold starts hurt the demo, use **Fly.io** with one always-on 256–512 MB Machine (about $2–4/mo, covered by the $5 free allowance; card required), or **Railway Hobby** ($5).
- **Demo DB:** a **separate Neon project** on the Free plan, which isolates it from the existing DB. Because compute suspends after 5 idle minutes, the first query after idle will be slower. The size of that delay was not checked and is **unconfirmed**.

### Sources
- https://render.com/docs/free (checked 2026-12-09)
- https://render.com/docs/websocket (checked 2026-12-09)
- https://render.com/pricing (checked 2026-12-09)
- https://docs.fly.io/about/pricing (checked 2026-12-09)
- https://docs.fly.io/networking/websockets (search summary of Fly docs) (checked 2026-12-09)
- https://docs.railway.com/reference/pricing/plans (checked 2026-12-09)
- https://docs.railway.com/pricing/free-trial (checked 2026-12-09)
- https://docs.railway.com/networking/public-networking/specs-and-limits (checked 2026-12-09)
- https://www.koyeb.com/pricing (checked 2026-12-09)
- https://www.koyeb.com/docs/reference/instances (checked 2026-12-09)
- https://neon.com/pricing (checked 2026-12-09)

---

## 8. Vercel hosting of the Expo web export

### Findings

**Output modes**

| `web.output` | What it produces |
|---|---|
| `single` | SPA, one `index.html`, no API routes |
| `static` | One HTML file per route; dynamic routes need `generateStaticParams`; API routes opt-in |
| `server` | `dist/client` + `dist/server`, per-request rendering in SDK 58, API routes on; needs a server runtime |

- "The default and tabs templates configure `web.output: "server"` in SDK 58 and later."
- "We recommend deploying to Expo Hosting for the best feature support."

**Expo's Vercel recipe (SPA)**

```json
{
  "buildCommand": "expo export -p web",
  "outputDirectory": "dist",
  "devCommand": "expo",
  "cleanUrls": true,
  "framework": null,
  "rewrites": [{ "source": "/:path*", "destination": "/" }]
}
```

- For `static` output, see the dynamic-route section of the static rendering guide.
- **Server output on Vercel** is possible only through the `expo-server/adapter/vercel` adapter (`api/index.ts` + `includeFiles: "dist/server/**"` + a catch-all rewrite). It is labelled "unofficial or experimental… Third-party adapters are subject to breaking changes. We have no continuous tests against them."

**Preview deployments**
- By default Vercel creates a preview for every push to a non-production branch and for every PR. Links are posted to PR comments, with branch-specific and commit-specific URLs.
- New projects use Standard Protection with **Vercel Authentication on previews**: visitors must log in with a Vercel account that has access. Use Shareable Links or the automation bypass header for testers and CI.

**Hobby limits relevant here**
- 100 deployments per day, 200 projects.
- Build machine: 2 vCPU / 8 GB.
- 100 GB Fast Data Transfer, 1M CDN requests.
- 1 h runtime logs, 3 WAF custom rules.
- Non-commercial use only.

**Monorepo:** Vercel supports pnpm 12. Pin via Corepack and `packageManager`.

### Implication / recommendation
- Set **`web.output: "single"`** (simplest; mirrors today's Netlify SPA) or `"static"` explicitly. Don't ship the template's `"server"` to Vercel.
- Use the Expo `vercel.json` above, with the project Root Directory set to the app folder.
- Turn off Vercel Authentication for previews, or use shareable links, if reviewers outside the team need access.
- Previews need the API's CORS allowlist to accept `*.vercel.app` preview origins. Turnstile previews are covered in section 9.

### Sources
- https://docs.expo.dev/guides/publishing-websites/ and https://docs.expo.dev/guides/publishing-websites.md (checked 2026-12-09)
- https://docs.expo.dev/router/web/static-rendering/ (checked 2026-12-09)
- https://docs.expo.dev/router/web/api-routes/ ("Hosting on third-party services" > Vercel) (checked 2026-12-09)
- https://vercel.com/docs/deployments/environments (checked 2026-12-09)
- https://vercel.com/docs/plans/hobby (checked 2026-12-09)
- https://vercel.com/docs/package-managers (checked 2026-12-09)

---

## 9. Cloudflare Turnstile in a native app

### Findings
- "Turnstile requires a browser environment… For native mobile applications, Turnstile does not run natively. Instead, you use a WebView… to load a webpage that contains the Turnstile widget." **No native iOS/Android SDK is documented.**
- The docs include a `react-native-webview` example: `source={{ uri: "https://yoursite.com/protected-form" }}` with JS and DOM storage enabled.
- WebView requirements:
  - JS and DOM storage on.
  - Access to `challenges.cloudflare.com`, `about:blank` and `about:srcdoc`.
  - A consistent User-Agent; "Changing the User Agent during a session causes Turnstile challenges to fail".
  - Cookies and storage persisted.
  - A CSP that allows `challenges.cloudflare.com`.
- Hostnames:
  - Every widget needs at least one FQDN hostname. No schemes, ports, paths or wildcards.
  - "adding a hostname automatically authorizes all of its subdomains".
  - Free plan: max 10 hostnames per widget.
- Server side:
  - Tokens are valid for 300 s and are single-use (`timeout-or-duplicate`).
  - The siteverify response includes `hostname`, which you should check.
- Testing: dummy sitekeys work on any domain including `localhost` (`1x00000000000000000000AA` always passes; secret `1x0000000000000000000000000000000AA`). Cloudflare recommends production sitekeys not allow `localhost`.
- `react-native-webview` is pinned at `14.0.1` in Expo SDK 58's `bundledNativeModules.json`.

### Implication / recommendation
- Host a tiny Turnstile page on the **production web domain**, for example `https://<app-domain>/turnstile`, already an allowed hostname for the web app's widget.
- Load it in `react-native-webview` inside the login/register screen. Post the token to RN with `window.ReactNativeWebView.postMessage(token)`, then send it with the login or register request as today.
- Don't load the page from inline HTML with an arbitrary `baseUrl`; the hostname must be an authorized FQDN. Inline HTML with `baseUrl` set to the real domain is **unconfirmed** as accepted.
- **Preview and dev builds:** use the dummy keys rather than adding `vercel.app` (which would authorize every vercel.app site).
- **Backend:** verify the `hostname` field equals the production hostname, and keep the 300 s / single-use handling.
- Fallback if the WebView UX is poor: a server-side flag to waive Turnstile for requests from the app is a policy decision, not documented by Cloudflare. Not recommended.

### Sources
- https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/ (dateModified 2026-05-05) (checked 2026-12-09)
- https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/ (checked 2026-12-09)
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ (checked 2026-12-09)
- https://developers.cloudflare.com/turnstile/troubleshooting/testing/ (checked 2026-12-09)
- https://www.npmjs.com/package/expo/v/58.1.2 (`bundledNativeModules.json`) (checked 2026-12-09)

---

## 10. Google Sign-In on iOS with Expo

### Findings

**Which library**
- Expo's AuthSession reference: "use `@react-native-google-signin/google-signin` for Google authentication". Its `Google` provider section is marked "**Deprecated**: See Google authentication".
- Expo's Google auth guide lists `@react-native-google-signin/google-signin` ("widely used") and `react-native-nitro-google-signin` (free Android Credential Manager support; the former offers Credential Manager "as part of their paid offering").
- "These libraries can't be used in Expo Go because they require custom native code", so a **development build is required**.

**Setup**
- Config plugin, without Firebase, with `iosUrlScheme`: the reversed **iOS** client ID.
- Create OAuth clients in Google Cloud: an **iOS client ID** (gives the "iOS URL scheme" / reversed client ID) and a **Web client ID** ("Required to get the `idToken`", passed as `webClientId` to `GoogleSignin.configure`). `iosClientId` is optional if a plist is used.

**Backend verification (Google iOS backend-auth doc)**
- "The value of `aud` in the ID token is equal to one of your app's client IDs".
- The Node example passes `audience: WEB_CLIENT_ID` "Or, if multiple clients access the backend: [WEB_CLIENT_ID_1, WEB_CLIENT_ID_2, WEB_CLIENT_ID_3]". `verifyIdToken` checks signature, `aud`, `exp` and `iss`.
- Which client ID ends up as `aud` when `webClientId` is set on iOS is **unconfirmed** in official docs.

**Apple Developer account**
- "All builds that run on an iPhone device require a paid Apple Developer account for build signing." `npx expo run:ios` (local, needs macOS + Xcode) is "the only way to install a development build on an iPhone without a paid Apple Developer account".
- EAS iOS Simulator builds need no device signing, by implication; the page does not state it directly. They still need a Mac to run.

**App Store Guideline 4.8**
- Apps using Google Sign-In for the primary account "must also offer as an equivalent option another login service" that limits data to name and email, allows a private email and doesn't track for ads. In practice this is Sign in with Apple.

### Implication / recommendation
- Use `@react-native-google-signin/google-signin@17.0.0`, the free "Original" API, with a dev build.
- Create an **iOS OAuth client** for the bundle ID, and keep the existing **web client** as `webClientId`.
- Backend: change `verifyIdToken({ idToken, audience: [WEB_CLIENT_ID, IOS_CLIENT_ID] })`, plus the Android client ID later if Android is added.
- From Windows, testing Google Sign-In on a real iPhone requires the **paid Apple Developer Program** and EAS internal distribution, or access to a Mac.
- Add Sign in with Apple to the plan before any App Store submission.

### Sources
- https://docs.expo.dev/versions/latest/sdk/auth-session/ (Google provider deprecation note) (checked 2026-12-09)
- https://docs.expo.dev/guides/google-authentication/ (checked 2026-12-09)
- https://react-native-google-signin.github.io/docs/setting-up/expo (checked 2026-12-09)
- https://react-native-google-signin.github.io/docs/setting-up/get-config-file (checked 2026-12-09)
- https://react-native-google-signin.github.io/docs/original (checked 2026-12-09)
- https://developers.google.com/identity/sign-in/ios/backend-auth (checked 2026-12-09)
- https://docs.expo.dev/develop/development-builds/create-a-build/ (checked 2026-12-09)
- https://developer.apple.com/app-store/review/guidelines/ (4.8 Login Services) (checked 2026-12-09)

---

## 11. Sentry for React Native (Expo SDK 58)

### Findings

**Versions:** Expo SDK 58 pins `@sentry/react-native ~8.28.1` (npm `latest` is 8.38.0; `npx expo install` keeps the pinned line). It requires Expo SDK 50+.

**Setup**
- `npx @sentry/wizard@latest -i reactNative`, or manually:
  - Add the plugin `["@sentry/react-native/expo", { "url": "https://sentry.io/", "project": "...", "organization": "..." }]`.
  - In `metro.config.js`, use `getSentryExpoConfig(__dirname)` from `@sentry/react-native/metro` (Debug IDs).
  - Wrap the root with `export default Sentry.wrap(RootLayout)`.

**Source maps**
- EAS Build: "source maps for the native builds are uploaded automatically during EAS Builds" when `SENTRY_AUTH_TOKEN` is an EAS environment variable for every environment used. Expo's guide says to give it "sensitive" visibility.
- EAS Update: run `npx @sentry/expo-upload-sourcemaps dist` after `eas update` (package available from `@sentry/react-native` 8.9.0). It reads the token from the local env or `.env`, not from EAS. Use `eas env:exec production '...'`. Org and project come from the plugin config or `SENTRY_ORG` / `SENTRY_PROJECT`.

**Web**
- Expo's Sentry guide lists platforms Android, iOS and Web.
- `@sentry/react-native` supports react-native-web directly, adding browser integrations automatically. Some features "might not work the same".
- Dev-time symbolication through Metro "currently doesn't work on web".

**Disabling in dev**
- The `enabled` option defaults to `true`. "Setting this to `enabled: false` doesn't prevent all overhead… To disable Sentry completely, depending on environment, call `Sentry.init` conditionally."

### Implication / recommendation
- Call `Sentry.init` only when `!__DEV__` and a DSN env var is present.
- Keep `Sentry.wrap` unconditional; with no init it is a pass-through. That behaviour is **unconfirmed** in docs, so test it.
- Add `SENTRY_AUTH_TOKEN` as a sensitive EAS env var.
- Chain the `eas update && npx @sentry/expo-upload-sourcemaps dist` step in CI.
- Use one Sentry project for iOS and web (web via RNW).

### Sources
- https://docs.sentry.io/platforms/react-native/manual-setup/expo/ (checked 2026-12-09)
- https://docs.sentry.io/platforms/react-native/sourcemaps/uploading/expo/ (checked 2026-12-09)
- https://docs.sentry.io/platforms/react-native/configuration/options/ (`enabled`) (checked 2026-12-09)
- https://docs.sentry.io/platforms/react-native/migration/sentry-expo/ (RNW support, via search summary) (checked 2026-12-09)
- https://docs.expo.dev/guides/using-sentry/ (checked 2026-12-09)
- https://www.npmjs.com/package/@sentry/react-native (checked 2026-12-09)

---

## 12. expo-secure-store on web

### Findings

**Behaviour**
- Docs front-matter: `platforms: ['android', 'ios', 'tvos', 'expo-go']`. Every method says "Supported platforms: Android, iOS, tvOS". **Web is not supported.**
- In `expo-secure-store@58.0.4`, `ExpoSecureStore.web.js` is `export default {}`. So `isAvailableAsync()` returns `false` on web, and `getItemAsync` / `setItemAsync` call undefined functions and **throw a TypeError**. There is no silent no-op.
- On iOS, very large values can be rejected ("historically… above roughly 2048 bytes"), so store tokens only.

**Secure web fallback (OWASP HTML5 Security Cheat Sheet)**
- "Do not store session identifiers in local storage as the data is always accessible by JavaScript. Cookies can mitigate this risk using the httpOnly flag."
- "A single Cross Site Scripting can be used to steal all the data in these objects".

### Implication / recommendation
- Create a `tokenStorage` module with platform files:
  - `tokenStorage.native.ts` uses SecureStore.
  - `tokenStorage.web.ts` keeps the **access token in memory only** and relies on the **refresh token in an `HttpOnly; Secure; SameSite` cookie** set by the API.
- This needs backend changes: the refresh endpoint must read and rotate the cookie and enable CORS `credentials`.
- Make the web app and API **same-site** so the cookie is first-party. Options: custom domains `app.example.com` + `api.example.com`, or a Vercel rewrite proxying `/api/*` to the API host.
- WebSocket proxying through a Vercel external rewrite is **unconfirmed**. Connect the socket directly to the API host with an access-token query or subprotocol, as today.
- Do **not** fall back to `localStorage` for refresh tokens. How the current Netlify web app stores tokens wasn't checked here.

### Sources
- https://docs.expo.dev/versions/latest/sdk/securestore/ (checked 2026-12-09)
- https://www.npmjs.com/package/expo-secure-store/v/58.0.4 (`build/ExpoSecureStore.web.js`, `build/SecureStore.js`) (checked 2026-12-09)
- https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html (checked 2026-12-09)

---

## Sources (all checked 2026-12-09)

### Expo
- https://expo.dev/changelog/sdk-58
- https://expo.dev/changelog/sdk-58.md
- https://expo.dev/blog/expo-router-sdk-58-even-more-native
- https://expo.dev/blog/how-to-build-a-solid-test-harness-for-expo-apps
- https://docs.expo.dev/versions/latest/
- https://docs.expo.dev/guides/new-architecture/
- https://docs.expo.dev/guides/react-compiler/
- https://docs.expo.dev/guides/typescript/
- https://docs.expo.dev/router/advanced/native-tabs/
- https://docs.expo.dev/router/advanced/stack/
- https://docs.expo.dev/router/reference/link-preview/
- https://docs.expo.dev/router/advanced/protected/
- https://docs.expo.dev/router/reference/typed-routes/
- https://docs.expo.dev/router/web/static-rendering/
- https://docs.expo.dev/router/web/api-routes/
- https://docs.expo.dev/versions/latest/sdk/glass-effect/
- https://docs.expo.dev/eas-update/runtime-versions/
- https://docs.expo.dev/eas-update/getting-started/
- https://docs.expo.dev/versions/latest/sdk/updates/
- https://docs.expo.dev/build-reference/infrastructure/
- https://docs.expo.dev/build-reference/build-with-monorepos/
- https://docs.expo.dev/eas/json/
- https://docs.expo.dev/guides/monorepos/
- https://docs.expo.dev/develop/unit-testing/
- https://docs.expo.dev/eas/workflows/examples/e2e-tests/
- https://docs.expo.dev/guides/using-e2e/
- https://docs.expo.dev/guides/publishing-websites/
- https://docs.expo.dev/develop/development-builds/create-a-build/
- https://docs.expo.dev/guides/google-authentication/
- https://docs.expo.dev/versions/latest/sdk/auth-session/
- https://docs.expo.dev/guides/using-sentry/
- https://docs.expo.dev/versions/latest/sdk/securestore/
- https://github.com/expo/expo/issues/47627
- https://github.com/expo/expo/issues/48724
- https://github.com/expo/expo/issues/49564
- https://github.com/expo/expo/pull/51076
- https://github.com/expo/expo/issues/52826
- https://github.com/expo/expo/issues/52613
- https://github.com/expo/expo/issues/54190

### npm registry (package metadata and tarballs)
- https://www.npmjs.com/package/expo/v/58.1.2
- https://www.npmjs.com/package/expo-template-default/v/58.0.38
- https://www.npmjs.com/package/babel-preset-expo
- https://www.npmjs.com/package/eas-cli/v/28.2.0
- https://www.npmjs.com/package/jest-expo
- https://www.npmjs.com/package/expo-secure-store/v/58.0.4
- https://www.npmjs.com/package/typescript/v/7.0.2
- https://www.npmjs.com/package/typescript-eslint
- https://www.npmjs.com/package/ts-jest
- https://www.npmjs.com/package/@expo/require-utils
- https://www.npmjs.com/package/nativewind
- https://www.npmjs.com/package/react-native-css-interop
- https://www.npmjs.com/package/react-native-css
- https://www.npmjs.com/package/uniwind
- https://www.npmjs.com/package/react-native-unistyles
- https://www.npmjs.com/package/tamagui
- https://www.npmjs.com/package/@testing-library/react-native
- https://www.npmjs.com/package/@sentry/react-native
- https://www.npmjs.com/package/react-native-web

### TypeScript, React, Biome
- https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
- https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/
- https://react.dev/blog/2025/10/07/react-compiler-1
- https://biomejs.dev/blog/biome-v2/

### react-native-web
- https://github.com/necolas/react-native-web/releases

### NativeWind and alternatives
- https://www.nativewind.dev/docs/getting-started/installation
- https://www.nativewind.dev/v5/getting-started/installation
- https://github.com/nativewind/nativewind/releases
- https://github.com/nativewind/nativewind/issues/1875
- https://github.com/nativewind/nativewind/issues/1881
- https://github.com/nativewind/nativewind/issues/1895
- https://docs.uniwind.dev/
- https://docs.uniwind.dev/quickstart
- https://uniwind.dev/
- https://github.com/uni-stack/uniwind/issues/737
- https://github.com/uni-stack/uniwind/releases
- https://www.unistyl.es/v3/start/getting-started
- https://tamagui.dev/docs/intro/installation

### pnpm and Turborepo
- https://pnpm.io/blog/whats-different-in-pnpm-12
- https://pnpm.io/settings
- https://pnpm.io/settings/node-modules
- https://pnpm.io/settings/build
- https://pnpm.io/settings/dependency-resolution
- https://turborepo.dev/docs/guides/frameworks
- https://github.com/vercel/turborepo/tree/main/examples/with-react-native-web
- https://github.com/byCedric/expo-monorepo-example

### Testing
- https://oss.callstack.com/react-native-testing-library/docs/start/quick-start
- https://docs.maestro.dev/getting-started/installing-maestro

### Vercel
- https://vercel.com/docs/frameworks/backend/express
- https://vercel.com/docs/functions/websockets
- https://vercel.com/docs/functions/limitations
- https://vercel.com/docs/functions/usage-and-pricing
- https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/limits/fair-use-guidelines
- https://vercel.com/legal/terms
- https://vercel.com/docs/deployments/environments
- https://vercel.com/docs/package-managers

### Other hosts and Neon
- https://render.com/docs/free
- https://render.com/docs/websocket
- https://render.com/pricing
- https://docs.fly.io/about/pricing
- https://docs.fly.io/networking/websockets
- https://docs.railway.com/reference/pricing/plans
- https://docs.railway.com/pricing/free-trial
- https://docs.railway.com/networking/public-networking/specs-and-limits
- https://www.koyeb.com/pricing
- https://www.koyeb.com/docs/reference/instances
- https://neon.com/pricing

### Cloudflare Turnstile
- https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/
- https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://developers.cloudflare.com/turnstile/troubleshooting/testing/

### Google, Apple
- https://react-native-google-signin.github.io/docs/setting-up/expo
- https://react-native-google-signin.github.io/docs/setting-up/get-config-file
- https://react-native-google-signin.github.io/docs/original
- https://developers.google.com/identity/sign-in/ios/backend-auth
- https://developer.apple.com/app-store/review/guidelines/

### Sentry
- https://docs.sentry.io/platforms/react-native/manual-setup/expo/
- https://docs.sentry.io/platforms/react-native/sourcemaps/uploading/expo/
- https://docs.sentry.io/platforms/react-native/configuration/options/
- https://docs.sentry.io/platforms/react-native/migration/sentry-expo/

### OWASP
- https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html


---

## Errata (2026-12-09, from the documentation agent's later official-source check)

| Item | Correction | Source |
|---|---|---|
| Cloudflare R2 storage price | $0.0185 per GB-month, not $0.015; a price change is announced for 15 Mar 2027 | See `docs/pdf/src/99-sources.md` (hosting and pricing range S131–S154) |
| Render plan names | Plan names have changed since this note was written; use the names in `docs/pdf/src/10-costs-and-accounts.md` | same |
