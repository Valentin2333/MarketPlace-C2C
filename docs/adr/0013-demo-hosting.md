# 0013. Demo hosting: Render + own Neon + own R2 for the API, Vercel for the web preview

| Field | Value |
|---|---|
| Status | **Accepted** (owner approved MIGRATION_PLAN D1–D14 on 2026-12-09) |
| Date | 2026-12-09 |
| Deciders | Tech lead + product owner |
| Related | [environments.md](../architecture/environments.md), [c4.md](../architecture/c4.md), [backend-changes.md](../architecture/backend-changes.md) BC-01, BC-08, BC-16, BC-18 |

## Context

- **Production today:** web on Netlify, API on **Render free**, Postgres on Neon, images on R2 ([data-and-tooling.md](../discovery/data-and-tooling.md) §10).
- **The demo** needs its own data, so production users' PII is never shown in a demo. It also needs WebSockets and a shareable web preview of the iOS app.
- **Render free** ([stack-and-hosting.md](../research/stack-and-hosting.md) §7):
  - 750 instance-hours **per workspace** per month.
  - Spins down after 15 idle minutes, and spin-up takes "about one minute".
  - "Render does not enforce a maximum duration for WebSocket connections".
- **Neon free:** separate projects are free; compute "suspends after 5 min, cannot be turned off".
- **Vercel for the API** (§6):
  - Sockets close at **300 s** on Hobby.
  - Cross-instance fan-out needs Redis pub/sub.
  - Hobby is non-commercial.
  - Exceeding provisioned memory pauses the team.
- **Vercel for the Expo web export** (§8):
  - `web.output: "single"` plus Expo's `vercel.json` recipe with an SPA rewrite.
  - Previews for every PR are behind Vercel Authentication by default.

## Options considered

| | A. Render free + own Neon + own R2 (proposed) | B. API on Vercel Functions | C. Fly.io always-on machine | D. Railway Hobby |
|---|---|---|---|---|
| API code changes | None | Reconnect + Redis pub/sub for fan-out | None | None |
| Cold start | ~1 min after 15 min idle | Per instance | None (`auto_stop_machines = "off"`) | Free plan sleeps; Hobby stays up |
| Cost | $0 | $0 Hobby (non-commercial), risk of pause | ~$2–4/mo (card required) | $5/mo |
| WS limits | None documented | 300 s cap | None (use heartbeats) | None |

Web preview: Vercel (chosen) or Netlify (would mix the preview with the production web site).

## Decision (proposed)

```mermaid
flowchart LR
    U["Reviewer<br>browser / iPhone"] --> V["Vercel<br>marketplace-mobile.vercel.app<br>expo export -p web (single)"]
    U --> IOS["iOS build<br>(EAS, later)"]
    V -- "HTTPS + WSS" --> R["Render free (demo workspace)<br>marketplace-api-demo.onrender.com"]
    IOS -- "HTTPS + WSS" --> R
    R --> N[("Neon free<br>demo project")]
    R --> B[("R2<br>demo bucket")]
    R --> G["Gmail API<br>demo sender"]
```

| Piece | Decision |
|---|---|
| Demo API | Render free web service from `apps/api`. Same code as production; demo-only env. **In a separate Render workspace**, so it doesn't draw on production's 750 h pool (that the new workspace gets its own pool is assumed, not confirmed) |
| Demo DB | Its **own Neon free project**. Seeded with `seedCategories.ts` + `seedDemo.ts`; the seed includes the App Review account `demo@example.com` and a demo admin; `resetDemo.ts` refuses unless `DEMO_MODE=true` **and** the DB host is in `DEMO_DATABASE_HOSTS` (BC-18) |
| Demo images | A **separate R2 bucket** and public URL |
| Demo email | A separate Gmail sender (recommended), so demo mail never comes from the production identity |
| Cold start | App shows a "waking the server" caption after 4 s and an ErrorState after 60 s; calls `GET /health?deep=1` (BC-16) on launch ([data-flow-and-caching.md](../architecture/data-flow-and-caching.md)) |
| Web preview | Vercel project, Root Directory `apps/mobile`, `web.output: "single"`, Expo SPA rewrite, a preview per PR. Stable alias `marketplace-mobile.vercel.app`. Desktop shows a centred phone-width column (CSS, no iframe); phones get full screen |
| Preview access | Shareable links for reviewers; `x-vercel-protection-bypass` for Playwright |
| CORS / WS origin / Turnstile | Exact origins only (BC-01, BC-03); exact-FQDN Turnstile hostname (BC-08, [0015](0015-turnstile-on-native.md)); never a bare `vercel.app` |

## Consequences

**Positive**
- Zero cost and zero API code changes.
- Demo data, images and email are isolated from production.
- Every PR gets a clickable preview.

**Negative**
- **Cold starts:** the first request after idle takes about a minute (Render) plus Neon resume time (unconfirmed). The UI must handle it.
- **Shared hour pool:** if the demo stays in the production workspace, an always-on demo can exhaust production's free hours. This is an **open owner decision**.
- **Previews and Google sign-in:** per-PR preview origins change, so Google sign-in is offered only on the stable alias (unconfirmed, [environments.md](../architecture/environments.md)).

## Links

- [stack-and-hosting.md](../research/stack-and-hosting.md) §0 C, §6, §7, §8
- https://render.com/docs/free, https://render.com/docs/websocket (checked 2026-12-09)
- https://neon.com/pricing (checked 2026-12-09)
- https://vercel.com/docs/functions/websockets, https://vercel.com/docs/plans/hobby (checked 2026-12-09)
- https://docs.expo.dev/guides/publishing-websites/ (checked 2026-12-09)
- https://vercel.com/docs/deployments/environments (checked 2026-12-09)
