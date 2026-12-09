# Performance budgets

> Budgets for app start, frame rate, lists, bundle size, images, memory and the API, each with the device or condition it applies to and how it is measured. Bundle size is gated in CI; the rest is checked per release in Sentry and by hand.
> The Render free-tier cold start (about a minute, research §7) is a UX problem handled by the "waking server" state, not a performance budget.

## 1. Budgets

Reference device: **iPhone 13 class** (A15, 60 Hz display), release build, warm OS, cached data. ProMotion devices for the 120 Hz row.

| Area | Budget | Condition | Measured by | Gate |
|---|---|---|---|---|
| Cold start → interactive Browse (TTID) | p75 ≤ 2.5 s | cached session and first feed page; excludes server wake | Sentry app-start + TTID span on Browse | release review |
| Warm start | p75 ≤ 1.0 s | app in memory | Sentry warm app-start | release review |
| Screen transitions | 60 fps on 60 Hz, 120 fps on ProMotion | native stack and sheets; Reanimated animations on the UI thread | Sentry slow/frozen frames; React Native DevTools perf monitor | release review |
| Frozen frames (> 700 ms) | ≤ 0.5 % of frames | any screen | Sentry mobile vitals | alert ([observability.md](observability.md) §4) |
| Slow frames | ≤ 5 % of frames | any screen | Sentry mobile vitals | trend |
| Lists (FlashList ~2.3.2) | no blank cells on normal flings; JS ≥ 55 fps while scrolling | Browse feed, Inbox, Thread, Favorites | perf monitor + manual fling test | release review |
| iOS JS bundle (Hermes bytecode) | ≤ 5 MB | `expo export -p ios` | `check-bundle-size.ts` | CI (fails PR) |
| Web preview initial JS | ≤ 500 kB gzip | scripts referenced by `index.html`; async route chunks excluded | `check-bundle-size.ts` | CI (fails PR) |
| Bundle growth | ≤ +5 % per PR against the committed baseline | both bundles | `check-bundle-size.ts` | CI (fails PR) |
| Web preview vitals | LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 | Lighthouse mobile preset on the stable alias | Lighthouse | release review |
| Upload size | ≤ 1280 px long edge, JPEG q 0.72, target ≤ 350 kB per photo; avatars 1024 px, JPEG q 0.8 (lead decision 21) | HEIC from the camera converted to JPEG | unit test of the resize helper; `photo_upload` size bucket | test |
| Memory | ≤ 300 MB after 5 min of feed scrolling | reference device | Xcode Instruments (needs a Mac) | release review once a Mac/device exists |
| Battery | no background socket, no background polling, no location | – | review against [realtime.md](realtime.md) | by design |
| API p95, warm | `GET /listings` ≤ 300 ms; `GET /listings/:id` ≤ 200 ms; writes ≤ 400 ms; `POST /auth/refresh` ≤ 250 ms | server time, instance awake | BC-15 access-log `duration_ms` | monthly check |
| WebSocket delivery | ≤ 1 s from send to the receiver's cache update | both clients foreground | Playwright with two browser contexts against the web preview | e2e (nightly) |
| Server wake | not a budget: 4 s → "waking" caption, 60 s → error state | Render free + Neon scale-to-zero | `server_wake` event | UX ([data-flow-and-caching.md](data-flow-and-caching.md) §12, `docs/product/flows.md` §1) |

Until an Apple account and a device (or a Mac) exist, device budgets are checked in the simulator for regressions only; real numbers come from Sentry once preview builds reach testers.

## 2. Cold-start path

```mermaid
flowchart LR
    P0["Process start<br>native init, splash"]
    P1["Hermes loads bytecode"]
    P2["Root layout<br>providers mount"]
    P3["Restore session<br>Keychain snapshot"]
    P4["Restore persisted cache<br>AsyncStorage allowlist"]
    P5["First Browse frame<br>cached feed = TTID"]
    P6["Network refresh<br>config, feed, auth me"]
    P7["Fresh data rendered<br>TTFD"]
    W1["Warm-up<br>health deep=1 if needed"]
    P0 --> P1 --> P2
    P2 --> P3
    P2 --> P4
    P3 --> P5
    P4 --> P5
    P5 --> P6 --> P7
    P2 --> W1
    W1 -. "server awake" .-> P6
```

| Step | Budget share | How we keep it small |
|---|---|---|
| Native init + Hermes load | ~0.8 s | Hermes bytecode (default); no extra native SDKs beyond Sentry, Google, Apple, image picker |
| Providers mount | ~0.3 s | React Compiler on; no heavy work in the root layout; Sentry init is the only synchronous SDK init |
| Restore session + cache | ~0.3 s, in parallel | small Keychain values; persisted cache is an allowlist with a 24 h max age ([data-flow-and-caching.md](data-flow-and-caching.md) §11) |
| First Browse frame | ~0.6 s | render from cache immediately; skeletons only if nothing is cached; system font (no font loading) |
| Splash | held for at most 3 s (lead decision 4): hidden once the cached user (SecureStore snapshot) is read; `/auth/me` revalidates in the background, so a Render wake never holds it | `expo-splash-screen` |

## 3. Practices that protect the budgets

| Area | Practice |
|---|---|
| Rendering | React Compiler on (no hand-written `useMemo`/`useCallback` noise); `"use no memo"` only with a comment |
| Lists | FlashList v2 for every list that can exceed a screen; stable keys; item components free of inline data fetching |
| Images | `expo-image` with `cachePolicy: "memory-disk"`, `recyclingKey` = image URL in recycled cells, `allowDownscaling` (default) so decode size matches the view; prefetch the next feed page's first images |
| Feed thumbnails | the API serves full 1280 px images for thumbnails (no resizing, roadmap R-07); downscaling in `expo-image` limits memory, not bytes over the network |
| Uploads | resize and re-encode on device before upload (`expo-image-manipulator`, parity with `frontend.md` §7: 1280 px, q 0.72) |
| Animations | Reanimated 4 worklets on the UI thread; respect Reduce Motion ([accessibility-i18n.md](accessibility-i18n.md)) |
| Data | TanStack Query `staleTime` per key ([data-flow-and-caching.md](data-flow-and-caching.md) §4); cursor pagination with `limit=20` (BC-09) |
| Realtime | socket only in the foreground; WS events patch the cache instead of refetching lists ([realtime.md](realtime.md)) |
| Bundle | no moment-style locale bundles (use `Intl`); import icons individually; check Expo Atlas before adding a dependency over 50 kB |

## 4. Measurement and tools

| Tool | Used for | When |
|---|---|---|
| Sentry performance | app start, TTID/TTFD, frames, HTTP spans by route template | continuously on preview and production builds |
| React Native DevTools + React Profiler | slow renders, unnecessary re-renders | during development |
| Expo Atlas (`EXPO_ATLAS=true npx expo export`) | bundle composition, large dependencies | any bundle-size failure |
| Lighthouse | web preview vitals | before each demo release |
| Xcode Instruments | memory, CPU, energy | later; needs a Mac |
| Maestro on EAS (`preview-simulator`) | scroll and navigation smoke flows | later ([ADR 0011](../adr/0011-testing-stack.md)) |
| BC-15 access log | API p95: export a day of Render logs, compute p95 per route template with a small `tsx` script, exclude the first request after a wake | monthly |

## 5. CI bundle-size gate

`tooling/scripts/check-bundle-size.ts` runs with `tsx` in the `mobile-web-export` job ([monorepo.md](monorepo.md) §8).

| Step | Detail |
|---|---|
| Inputs | `apps/mobile/dist` (web export) and `dist-ios` (`expo export -p ios`, Hermes bytecode `.hbc`) |
| Web size | gzip size of the scripts referenced by `dist/index.html` (entry + synchronous chunks) |
| iOS size | size of the `.hbc` entry bundle |
| Budgets and baseline | `tooling/scripts/bundle-budgets.json` holds the absolute budgets and the last accepted sizes; a PR that legitimately grows a bundle updates the baseline in the same PR, visible in review |
| Fail when | over the absolute budget, or more than +5 % over the baseline |
| Output | a Markdown table in the job summary: bundle, size, baseline, delta |
