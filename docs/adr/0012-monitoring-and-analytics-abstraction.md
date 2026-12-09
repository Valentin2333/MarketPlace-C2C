# 0012. Monitoring with Sentry and a vendor-neutral analytics interface

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [observability.md](../architecture/observability.md), [error-handling.md](../architecture/error-handling.md), [0016](0016-eas-update-runtime-version-policy.md) |

## Context

- **Web app today:** it has no crash reporting. Error boundaries log to `console.error` only ([frontend.md](../discovery/frontend.md) §1.2).
- **Sentry** ([stack-and-hosting.md](../research/stack-and-hosting.md) §11):
  - SDK 58 pins `@sentry/react-native ~8.28.1`.
  - Setup is the `@sentry/react-native/expo` plugin, `getSentryExpoConfig` in the Metro config, and `Sentry.wrap(RootLayout)`.
  - EAS Build uploads source maps automatically when `SENTRY_AUTH_TOKEN` is an EAS environment variable.
  - EAS Update needs `npx @sentry/expo-upload-sourcemaps dist`.
  - "To disable Sentry completely… call `Sentry.init` conditionally."
  - It supports react-native-web.
- **Apple privacy:** collected data must be declared in App Privacy details, and tracking requires ATT ([apple-policy-and-hig.md](../research/apple-policy-and-hig.md) §3.3–§3.4).
- **No analytics vendor** is chosen, and the owner hasn't asked for one.

## Options considered

**Crash and performance monitoring**

| | A. Sentry (chosen) | B. Firebase Crashlytics | C. None / console |
|---|---|---|---|
| Expo SDK 58 support | Pinned by SDK, config plugin | Needs React Native Firebase + native config | n/a |
| Web preview coverage | Yes (RNW) | No | n/a |
| Source maps for OTA updates | Documented command | Separate tooling | n/a |
| Cost | Free developer tier | Free | Free |

**Product analytics**

| | A. Interface now, no vendor (chosen) | B. Vendor SDK now (PostHog, Amplitude, …) |
|---|---|---|
| Privacy label impact | None until a vendor is added | Immediate |
| Lock-in | None; one adapter file | Vendor calls spread through screens |

## Decision

**Sentry**
- Use `@sentry/react-native ~8.28.1` with the Expo plugin and `getSentryExpoConfig`. `Sentry.wrap` is unconditional.
- Initialise **only when** `EXPO_PUBLIC_SENTRY_DSN` is set **and** `!__DEV__`.
- Use one Sentry project for iOS and the web preview.
- Init options:
  - `environment` = `EXPO_PUBLIC_APP_ENV`
  - `release` = `com.marketplacec2c.app@<version>+<buildNumber>`
  - `dist` = build number
  - `sendDefaultPii: false`
- `beforeSend` and `beforeBreadcrumb` scrub:
  - `Authorization` headers, `token` and `refreshToken` fields, and `?token=` in WS URLs
  - emails
  - message bodies
- `Sentry.setUser` is **not** called in v1. If added later, it gets the opaque user UUID only, and the App Privacy label changes to "linked to user".

**Secrets and source maps**
- `SENTRY_AUTH_TOKEN` is a **sensitive EAS environment variable** and a GitHub secret. It never goes in `EXPO_PUBLIC_*`.
- CI runs `eas update …` and then `npx @sentry/expo-upload-sourcemaps dist` ([0016](0016-eas-update-runtime-version-policy.md)).

**Analytics**
- Interface `apps/mobile/src/platform/analytics/`: `track(event, props)`, `screen(name)`, `identify(userId)`, `reset()`.
- Adapters are selected by `EXPO_PUBLIC_ANALYTICS`:
  - `none` (default): no-op
  - `console`: development only
- Event names are `snake_case` object-action (`listing_viewed`). Properties never contain PII, message text or free-text search terms.

## Consequences

**Positive**
- Crash-free sessions, release health and source-mapped stack traces from day one ([observability.md](../architecture/observability.md)).
- No dev-time overhead, and no data leaves the device in local development.
- Adding an analytics vendor later is one adapter, plus a privacy-label update.

**Negative**
- Sentry data must be declared in App Privacy details: Crash Data, Performance Data and Other Diagnostic Data, "not linked to user" while `setUser` is unused.
- `Sentry.wrap` as a pass-through without `init` is **unconfirmed** in the docs. Test it in the scaffold PR.
- No product analytics until a vendor is approved.

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §11
- [apple-policy-and-hig.md](../research/apple-policy-and-hig.md) §3.3, §3.4
- https://docs.sentry.io/platforms/react-native/manual-setup/expo/ (checked 2026-12-09)
- https://docs.sentry.io/platforms/react-native/sourcemaps/uploading/expo/ (checked 2026-12-09)
- https://docs.sentry.io/platforms/react-native/configuration/options/ (checked 2026-12-09)
- https://docs.expo.dev/guides/using-sentry/ (checked 2026-12-09)
- https://developer.apple.com/app-store/app-privacy-details/ (checked 2026-12-09)
