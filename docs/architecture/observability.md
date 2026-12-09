# Observability

> What we measure in the iOS app, the web preview and the API, the targets (crash-free sessions ≥ 99.5 %), the alerts, how releases are tracked across store builds and OTA updates, and an analytics event catalogue that carries no personal data.
> Tools: Sentry (`@sentry/react-native` ~8.28.1) behind a thin monitoring interface, an analytics interface with a `none`/`console` sink for now ([ADR 0012](../adr/0012-monitoring-and-analytics-abstraction.md)), and the API access log from BC-15.

## 1. Targets

| Target | Value | Window | Source |
|---|---|---|---|
| Crash-free sessions | ≥ 99.5 % | per release, rolling 7 days | Sentry release health |
| Crash-free users | ≥ 99.0 % | per release, rolling 7 days | Sentry release health |
| App hangs (main thread blocked ≥ 2 s) | ≤ 0.5 % of sessions | per release | Sentry app hang tracking |
| API 5xx rate (warm) | < 1 % of requests | daily | BC-15 access log in Render logs |
| `ContractError` (response failed zod) | 0 expected; any spike is an incident | hourly | Sentry, tag `error.kind:contract` |
| Performance budgets | see [performance.md](performance.md) | per release | Sentry performance |

## 2. Telemetry flow

```mermaid
flowchart LR
    subgraph CLIENT["apps/mobile, iOS and web preview"]
        MON["monitoring interface<br>captureError, addBreadcrumb (no user id in v1)"]
        ANA["analytics interface<br>track event, typed props"]
        APIC["api-client<br>HTTP + WS outcomes"]
    end
    subgraph SERVICES["Services"]
        SENTRY["Sentry project<br>errors, crashes, traces, release health"]
        SINK["Analytics sink<br>none or console today"]
    end
    subgraph BACKEND["apps/api on Render"]
        ALOG["Access log BC-15<br>route template, status, duration"]
        RLOG["Render logs and metrics"]
    end
    APIC --> MON
    APIC --> ANA
    MON -- "scrubbed in beforeSend" --> SENTRY
    ANA --> SINK
    ALOG --> RLOG
    APIC -. "same route template" .-> ALOG
```

## 3. Sentry setup

| Setting | Value | Why |
|---|---|---|
| Init | only when `EXPO_PUBLIC_SENTRY_DSN` is set **and** `!__DEV__`; `Sentry.wrap` on the root layout stays unconditional (pass-through without init, **verify**) | `enabled: false` alone doesn't remove all overhead (research §11) |
| `environment` | `EXPO_PUBLIC_APP_ENV` (`demo`, `production`) | separate dashboards and alerts |
| `release` | `com.marketplacec2c.app@<version>+<buildNumber>` (the SDK's default format) | release health per store build |
| `dist` | build number | source-map matching |
| Tags | `channel`, `runtime_version`, `update_id` (from `expo-updates`), `app_env`, `platform` (`ios`/`web`) | separate OTA updates within one release |
| User | `{ id }` only | no email or name (security.md §2 PRIVACY-2) |
| PII | `sendDefaultPii: false`; "prevent storing IP addresses" on in the Sentry project | |
| Scrubbing | `beforeSend` and `beforeBreadcrumb` drop `Authorization`, `?token=` (the WS URL), request bodies, and any key matching `password`, `token`, `email`, `body` | message text and credentials never leave the device |
| Traces | `tracesSampleRate` 1.0 on demo, 0.2 on production | free-plan quota |
| Session Replay / profiling | off | Replay would record message text and photos |
| Source maps | EAS Build uploads automatically with `SENTRY_AUTH_TOKEN` (sensitive EAS env); after `eas update` run `npx @sentry/expo-upload-sourcemaps dist` (research §11) | readable stack traces for both |
| Projects | one Sentry project for iOS and the web preview; filter by `platform` | research §11 |

## 4. Key metrics

Durations come from Sentry spans. Counts come from analytics events (§8) and Sentry events; if the Sentry plan includes a metrics product, emit counters there as well, but nothing depends on it.

| Metric | Source / how | Dimensions | Threshold or use |
|---|---|---|---|
| App start, cold and warm | Sentry app-start spans | release, device class | budgets in [performance.md](performance.md) §1 |
| TTID / TTFD per screen | Sentry time-to-display spans on Browse, Listing detail, Inbox, Thread | screen | budgets |
| Slow and frozen frames | Sentry mobile vitals | screen | frozen ≤ 0.5 % |
| HTTP error rate | api-client span per request, named by **route template** (`GET /listings/:id`), never a raw URL | template, status, `code` | spike alert |
| 429 count | api-client | template | tune BC-26 limits |
| Refresh failures | api-client refresh path | reason enum (`401`, `network`, `banned`) | > 2 % of refreshes → investigate |
| Session-expired events | `sessionExpired` emitted by api-client | reason | trend |
| WebSocket health | realtime lifecycle ([realtime.md](realtime.md)) | connects, reconnect attempts, close code incl. 4401 / 4403 | reconnect storms |
| Server wake duration | time until `/health?deep=1` succeeds after launch or a long background (BC-16, [data-flow-and-caching.md](data-flow-and-caching.md) §12) | env | demo cold-start UX |
| Send-message success rate | `message_send` outcome | outcome, retried | ≥ 99 % |
| Listing create | `listing_create` outcome + duration | photo count | success ≥ 98 % |
| Upload failures | `photo_upload` outcome | reason (`too_large` 413, `storage_full` 507, `network`) | 507 → R2 cap near |
| `ContractError` | api-client zod parse failure | endpoint template | any → alert |
| Turnstile failures | Turnstile component outcome | `error`, `timeout`, `server_rejected` | > 5 % → check widget/hostname |

## 5. Alerts

| Alert | Condition | Channel | Notes |
|---|---|---|---|
| New issue in latest release | Sentry issue alert: new issue, release = latest | e-mail | per environment |
| Crash-free sessions below target | Sentry metric alert: crash-free session rate < 99.5 % over 24 h | e-mail | production only |
| `ContractError` spike | > 10 events in 1 h | e-mail | API drift or a client bug; see [api-contract.md](api-contract.md) §4 |
| Error-rate spike | errors > 3× the previous week's hourly baseline for 1 h | e-mail | |
| Render deploy failed | Render notification e-mail | e-mail | the previous deploy keeps serving ([monorepo.md](monorepo.md) §10) |
| R2 storage near cap | `photo_upload` with `storage_full` > 0 | e-mail | 507 from the API |
| Neon compute hours | usage near 100 CU-hours / month (Neon console) | manual weekly check | research §7 |
| External `/health` uptime check (optional) | 5xx or timeout | e-mail | Each ping is inbound traffic, so it **keeps the free Render instance awake** and spends the 750 instance-hour pool shared with production (README §7 Q2). Use only during demo windows |

## 6. Release health

| Practice | Detail |
|---|---|
| Sessions | automatic session tracking in the Sentry SDK |
| Store builds | one Sentry release per `version+buildNumber` |
| OTA updates | same release, filtered by `update_id` and `runtime_version` tags |
| Promotion gate | an update reaches `production` only after its commit ran on `preview` with no new issues for 24 h ([environments.md](environments.md) §8) |
| Regressions | new issue or crash-free drop after an OTA update → republish the previous update group on the branch |
| Adoption | EAS dashboard (update adoption) + Sentry release adoption |

## 7. Dashboards

| Dashboard | What to watch |
|---|---|
| Sentry: Releases | crash-free sessions/users, adoption, new issues per release |
| Sentry: mobile vitals / insights | app start, TTID/TTFD, slow and frozen frames, HTTP spans by template |
| Render: metrics and logs | CPU, memory, HTTP status counts; BC-15 access-log lines (`route`, `status`, `duration_ms`, request id) |
| Neon console | compute hours, storage, connections, suspend/resume |
| Vercel | deployments per PR, build failures |
| Cloudflare | R2 storage and operations; Turnstile widget analytics (solve and failure rates) |
| EAS | builds, update adoption per channel |

## 8. Analytics event catalogue

Rules: properties are ids, enums, booleans, counts or bucketed durations. **Never**: email, name, tokens, message text, listing titles or descriptions, raw search text, exact location. Events are typed (a zod schema per event in `apps/mobile`); unknown events don't compile. The sink is `none` or `console` (`EXPO_PUBLIC_ANALYTICS`); a future provider must not track across apps (no ATT, security.md §2 PRIVACY-2).

| Event | When | Properties |
|---|---|---|
| `app_open` | launch or foreground | `cold: boolean` |
| `server_wake` | warm-up finished | `duration_bucket`, `outcome: ok \| timeout` |
| `auth_login` | login attempt finished | `method: email \| google \| apple`, `outcome: ok \| invalid \| rate_limited \| banned \| error` |
| `auth_register` | register finished | `method`, `outcome` |
| `auth_session_expired` | refresh failed for good | `reason: refresh_401 \| banned` |
| `listing_view` | detail shown | `listing_id` |
| `feed_filter_applied` | filters changed | `has_query: boolean`, `query_length_bucket`, `category_id`, `has_city: boolean`, `sort` |
| `listing_create` | create finished | `outcome`, `photo_count`, `duration_bucket` |
| `photo_upload` | one upload finished | `outcome: ok \| too_large \| storage_full \| network`, `size_bucket` |
| `favorite_toggle` | heart tapped | `on: boolean` |
| `message_send` | send finished | `outcome`, `retried: boolean` |
| `ws_state` | socket opened or closed | `state: open \| closed`, `code`, `attempt` |
| `report_submit` | report sent | `target: listing \| user \| message`, `reason` |
| `block_user` | block changed | `action: block \| unblock` |
| `account_delete` | deletion finished | `outcome` |
| `force_update_shown` | SYS-05 Update required shown | `min_version` |
| `turnstile` | challenge finished | `outcome: ok \| error \| timeout \| skipped` |
| `contract_error` | response failed zod | `endpoint` (route template) |

## 9. API side

| Item | Detail |
|---|---|
| Access log (BC-15) | one line per request: method, **route template**, status, duration ms, request id; no query strings, bodies, `Authorization` or `?token=` |
| Error log (BC-15) | `{ name, message, code, route, status }` only |
| Deep health (BC-16) | `GET /health?deep=1` → `{ status, db }`, 503 when degraded; used by the app's warm-up, optionally by an uptime check (§5 caveat) |
| Correlation | the access log and the client's HTTP spans share the route template; if BC-15's request id is returned in a response header, the client attaches it to `ApiError.requestId` and the Sentry event ([error-handling.md](error-handling.md)) |
| Retention | Render log retention on the free plan is short (**unconfirmed**); export a sample manually when measuring API budgets ([performance.md](performance.md) §4) |
