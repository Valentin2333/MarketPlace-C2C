# 0016. EAS Update: `fingerprint` runtime version, fixes-only OTA

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [0001](0001-expo-managed-workflow-cng.md), [0012](0012-monitoring-and-analytics-abstraction.md), [0018](0018-api-evolution-and-versioning.md), [environments.md](../architecture/environments.md) |

## Context

**Expo** ([stack-and-hosting.md](../research/stack-and-hosting.md) §1):
- Runtime-version policies are `appVersion`, `nativeVersion`, `fingerprint` or a manual string.
- `eas update:configure` in **eas-cli 28.2.0 writes `{ policy: "appVersion" }`** by default.
- SDK 58 switches the fingerprint preset to **`balanced`**: "Bumping a version, or changing files inside node_modules, no longer means a new fingerprint". Native modules are hashed by name and version.
- New option `updates.maxUpdatesToKeep` (default 2).

**Apple** ([apple-policy-and-hig.md](../research/apple-policy-and-hig.md) §1e):
- Guideline **2.5.2**: no downloaded code that "introduces or changes features or functionality".
- Guideline **2.5.19** (16 Oct 2026): no "hidden, dormant, or undocumented features".
- DPLA **§3.3.1(B)**: interpreted code may not change the app's primary purpose.
- Expo: OTA covers "JS, styling, and images". It does not cover native code, permissions or an SDK upgrade.

**Account:** there is no Apple Developer account yet, so store channels are prepared but unused.

## Options considered

| Policy | Catches forgotten native changes | Churn | Manual discipline |
|---|---|---|---|
| `appVersion` (eas-cli default) | No: an update can reach a binary with different native code if `version` wasn't bumped | Low | High (bump `version` on every native change) |
| `nativeVersion` | No (version + build number) | Medium | High |
| **`fingerprint` (chosen)** | **Yes**: hash of native inputs | Low with SDK 58 `balanced` | Low |
| Manual string | No | Whatever we choose | Highest |

## Decision

1. **`runtimeVersion: { policy: "fingerprint" }`** is set **explicitly** in `apps/mobile/app.config.ts`, so `eas update:configure` can't leave `appVersion` in place.
2. **Channels:**

| EAS build profile | Channel | Branch | Who gets it |
|---|---|---|---|
| `development` | `development` | `development` | Dev builds (simulator) |
| `preview` (+ `preview-simulator`) | `preview` | `preview` | Internal testers; EAS Workflows Maestro runs |
| `production` | `production` | `production` | Store builds (after enrolment) |

3. **OTA policy:**

| Allowed over the air | Store build required |
|---|---|
| Bug fixes, crash fixes, copy, styling and layout tweaks, small improvements within the reviewed purpose | New features or screens; native dependency, permission, entitlement, Info.plist or SDK changes; turning on a feature flag for UI App Review never saw (2.5.19) |

4. **Release procedure:**
   - Run `eas update --channel <c> --message "<summary>"`.
   - Then `npx @sentry/expo-upload-sourcemaps dist` with `SENTRY_AUTH_TOKEN` taken from EAS env ([0012](0012-monitoring-and-analytics-abstraction.md)).
   - Roll back by republishing the previous update group, or by rolling back to the embedded bundle. Verify the exact eas-cli 28 commands at setup.
5. **Client behaviour:**
   - Check on launch and apply on the next launch.
   - Keep `updates.maxUpdatesToKeep` at its default of 2.
   - Never force a reload mid-session except for a crash fix flagged critical.
6. **Coordination with `/config`:** OTA updates never raise `minSupportedAppVersion` ([0018](0018-api-evolution-and-versioning.md)). Only a store release does.

## Consequences

**Positive**
- An update can't reach a binary with incompatible native code. The fingerprint changes and EAS routes it away.
- A clear, review-safe line between OTA fixes and store releases.

**Negative**
- Any native dependency change requires new builds for every channel. Dev builds must be rebuilt too.
- Under CNG the fingerprint depends on config plugins and `app.config.ts` inputs. A dynamic value in `app.config.ts`, such as a timestamp, would churn it, so such values are banned.

**Follow-ups**
- Add a PR check that prints the fingerprint and flags "native change: new build needed" (command verified at setup).

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §1 (EAS Update runtime versions)
- [apple-policy-and-hig.md](../research/apple-policy-and-hig.md) §1e
- https://docs.expo.dev/eas-update/runtime-versions/ (checked 2026-12-09)
- https://docs.expo.dev/versions/latest/sdk/updates/ (checked 2026-12-09)
- https://docs.expo.dev/eas-update/introduction/ (checked 2026-12-09)
- https://developer.apple.com/app-store/review/guidelines/#software-requirements (checked 2026-12-09)
- https://developer.apple.com/support/terms/apple-developer-program-license-agreement/ (checked 2026-12-09)
