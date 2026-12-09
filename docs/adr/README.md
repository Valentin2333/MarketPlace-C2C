# Architecture Decision Records

> MADR-style records of the decisions behind the MarketPlace iOS (Expo SDK 58) rebuild, in the pnpm + Turborepo monorepo next to the existing web app and API.
> **Accepted** = decided by the tech lead. **Proposed — pending owner approval** = needs the product owner before work depends on it. All records are dated 2026-12-09.
> Overview: [../architecture/README.md](../architecture/README.md).

## Index

| # | Title | Status | Date | Decision in one line |
|---|---|---|---|---|
| 0001 | [Expo managed workflow with CNG](0001-expo-managed-workflow-cng.md) | Accepted | 2026-12-09 | Expo SDK 58 + CNG; `ios/`/`android/` gitignored; dev builds; iOS built only on EAS |
| 0002 | [Expo Router](0002-expo-router.md) | Accepted | 2026-12-09 | Expo Router 58: 5 NativeTabs, shared array group, URLs mirror the web, `Stack.Protected` is UX only |
| 0003 | [TanStack Query and client state](0003-tanstack-query-and-client-state.md) | Accepted | 2026-12-09 | TanStack Query 5 is the only server-state cache; Zustand only after 2+ cross-screen client stores |
| 0004 | [Styling: Uniwind vs NativeWind](0004-styling-uniwind-vs-nativewind.md) | **Proposed** | 2026-12-09 | Uniwind 1.14.1 + Tailwind 4 after a spike (Reanimated, dark mode, Metro web); NativeWind 4 is the fallback |
| 0005 | [Design tokens](0005-design-tokens.md) | Accepted | 2026-12-09 | `tokens.ts` is the source; a `tsx` script generates the theme CSS; CI fails if the generated file is stale |
| 0006 | [Auth token storage and web fallback](0006-auth-token-storage-and-web-fallback.md) | Accepted (native) / **Proposed** (web) | 2026-12-09 | Keychain `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` on iOS (lead decision); web preview keeps access in memory + refresh in `sessionStorage` + strict CSP |
| 0007 | [Monorepo: pnpm + Turborepo](0007-monorepo-pnpm-turborepo.md) | Accepted | 2026-12-09 | pnpm 12.28.0 isolated workspaces with `allowBuilds`; Turbo caches lint/typecheck/test/build/docs:pdf |
| 0008 | [Internal package build strategy](0008-internal-package-build-strategy.md) | Accepted | 2026-12-09 | Export condition `@marketplace/source` for bundlers; `tsc -b` `dist` for the API |
| 0009 | [TypeScript 6, not 7](0009-typescript-6-not-7.md) | Accepted | 2026-12-09 | `typescript ~6.0.3` everywhere; revisit at TS 7.1 + Expo adoption |
| 0010 | [Biome replaces ESLint](0010-biome-replaces-eslint.md) | Accepted | 2026-12-09 | One root `biome.json`; one formatting commit in `.git-blame-ignore-revs`; ESLint removed |
| 0011 | [Testing stack](0011-testing-stack.md) | Accepted | 2026-12-09 | Vitest 5 (packages, API); jest-expo + RNTL 14 (mobile); Playwright (web preview); Maestro on EAS later |
| 0012 | [Monitoring and analytics abstraction](0012-monitoring-and-analytics-abstraction.md) | Accepted | 2026-12-09 | Sentry only with a DSN and outside dev, no PII; analytics interface with no vendor |
| 0013 | [Demo hosting](0013-demo-hosting.md) | **Proposed** | 2026-12-09 | API on Render free (own workspace) + own Neon + own R2; Expo web preview on Vercel |
| 0014 | [Realtime on mobile](0014-realtime-on-mobile.md) | Accepted | 2026-12-09 | Foreground-only, signed-in WS; refresh before connect; backoff 1–30 s; events write to the query cache |
| 0015 | [Turnstile on native](0015-turnstile-on-native.md) | Accepted | 2026-12-09 | Hosted `turnstile.html` in a WebView (production: the production web domain; demo: the Vercel preview); exact-FQDN hostnames; dummy keys on previews; robot gate dropped |
| 0016 | [EAS Update runtime version policy](0016-eas-update-runtime-version-policy.md) | Accepted | 2026-12-09 | `fingerprint` policy set explicitly; OTA for fixes only |
| 0017 | [Sign in with Apple](0017-sign-in-with-apple.md) | **Proposed** | 2026-12-09 | Add it (Guideline 4.8): build-time flag on in every review build, hidden in the web preview until a paid account exists; BC-25 backend; store launch blocker |
| 0018 | [API evolution and versioning](0018-api-evolution-and-versioning.md) | Accepted | 2026-12-09 | Additive-only REST, `GET /config` minimum version, strip-parsing clients, strict contract tests |

## How to add or change an ADR

| Step | Rule |
|---|---|
| Number | Next free `NNNN`, file name `NNNN-kebab-title.md` |
| Sections | Metadata table (Status, Date, Deciders, Related) → Context → Options considered (≥2) → Decision → Consequences → Links |
| Evidence | Cite `docs/discovery/*` / `docs/research/*` sections; external facts need an official URL and the date checked |
| Changing a decision | Don't rewrite history: add a new ADR that supersedes the old one, and set the old one's Status to "Superseded by NNNN" |
| Proposed → Accepted | Update Status and add an "Approved by / date" row once the owner signs off |
