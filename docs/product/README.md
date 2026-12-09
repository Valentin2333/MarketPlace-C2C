# Product docs: MarketPlace iOS (Expo SDK 58, Expo Router)

> **Status update (2026-12-09):** the owner approved every decision in `MIGRATION_PLAN.md` (D1–D14) as recommended. Items marked **Proposed** in this folder are now **approved scope**, unless they are also marked **Roadmap** or **Deferred**. Migrations still need the owner to review the SQL before they run on any shared or demo database.


> **Planning only, as of 2026-12-09.**
> - **Inputs:** `docs/discovery/frontend.md`, `docs/discovery/backend.md`, `docs/discovery/data-and-tooling.md`, `docs/research/apple-policy-and-hig.md`.
> - **Decisions followed:** the tech lead's decisions 1–9 plus the scope update (compliance items 1–8).
> - **Markers:** **Proposed** = Proposed — needs approval. **Roadmap** = post-v1. **Assumption** = product call to verify. Disagreements are raised as questions below; no decision was changed.

## Index

| Doc | What's in it |
|---|---|
| [personas.md](personas.md) | Roles the app supports (guest, buyer, seller, admin, and banned as a state), goals, pains, key tasks, feature matrix, age note |
| [journeys.md](journeys.md) | Edge-case catalogue E1–E11 + 8 journeys (find & contact, sell, manage listings, favorites, chat, account lifecycle, moderation, report & block) |
| [screen-inventory.md](screen-inventory.md) | All 42 screens and sheets (incl. SYS-05 Update required): route file, purpose, exact endpoints, actions, 5 states, auth, deep link, details |
| [navigation-map.md](navigation-map.md) | Tab decision + rationale, navigator diagram, Expo Router file tree, deep-link / Universal Link table, AASA proposal, web preview |
| [flows.md](flows.md) | 24 flow sections with 29 Mermaid diagrams (launch, auth, refresh, create/edit/delete, favorites, chat, report, block, moderation, ban, deep links, errors) + proposed API additions. All 32 diagrams in these docs parse with mermaid 11. |
| [permissions.md](permissions.md) | Photo library (PHPicker: no prompt), camera (explainer → prompt → Settings), notifications (Roadmap), what's not requested, Info.plist strings |
| [wireframes.md](wireframes.md) | Global layout rules (Liquid Glass, Dynamic Type, a11y), component glossary, ASCII wireframe + components + interactions + states for each screen |
| [web-to-ios-mapping.md](web-to-ios-mapping.md) | Every web route and feature → iOS (Kept / Merged / Split / Added / Dropped / Deferred) with reasons |
| [copy-and-tone.md](copy-and-tone.md) | Voice, US English, vocabulary, all `copy:` keys used by the other docs |

## Summary

1. **Browse-first.** Guests browse listings, profiles and info pages. Favorite, message, sell, report and block open an **auth sheet** and then **resume** the action.
2. **Tabs:** **Browse · Favorites · Sell · Inbox · Profile**, using NativeTabs (Liquid Glass, minimizes on scroll). Sell is a **section** (your listings + "List an item"), not an action tab. Moderation lives under Profile, for admins only.
3. **42 screens and sheets:** 36 core (incl. SYS-05 Update required, lead decision), 4 Proposed, 2 Roadmap. URLs **mirror the web routes**. Universal Links cover listings, profiles, chats, favorites and the two email links.
4. **Listing creation is atomic for the user:** compress → upload every photo → one `POST /listings`. Per-photo retry, duplicate guard, orphan-upload cleanup.
5. **Every screen defines** loading (skeletons), empty, error, offline and success states. Cold-start aware ("Waking up the server"). **No silent failures.**
6. **Session:** tokens in the Keychain. Single-flight refresh with retry once, then a re-auth sheet that resumes. A ban is detected at launch, on foreground and at each refresh, and leads to **Account suspended**.
7. **Chat:** optimistic send, Sent/Seen, realtime over WS with a polling fallback. Push is **Roadmap** and hidden until it ships (2.5.19).
8. **Compliance:**
   - **Required:** in-app contact info, privacy policy and account deletion.
   - **Proposed:** Block, Report message, content filter, "What you can't sell", Sign in with Apple (build-time flag).
9. **Permissions:** nothing at launch. The photo picker needs no prompt. Camera is just-in-time with an explainer. No location, contacts or ATT.
10. **Blockers:**
    - **Backend:** new endpoints for block, Apple, report message, filter, push and listing status; WS Origin allowlist; CORS for the web preview.
    - **Accounts:** a paid Apple account for Universal Links, Sign in with Apple and APNs.

## Compliance status (App Store)

| Item | Guideline | Status | Where |
|---|---|---|---|
| In-app account deletion with a clear confirm step | 5.1.1(v) | **Required**, in v1 | PRO-06, flows §19 |
| Published contact info (Settings → Help & About, auth screens) | 1.2 | **Required**, in v1 | PRO-03, PRO-01, AUT-01 |
| Privacy policy in-app + in App Store Connect | 5.1.1(i) | **Required**, in v1 (owner fills in placeholders) | INF-03, `copy:auth.agree` |
| Report listing / user | 1.2 | In v1 (web parity) | RPT-01/02 |
| Block user + Blocked users list | 1.2 (research: MUST) | **Proposed**, needs backend | flows §17, PRO-04 |
| Report a chat message + moderation queue | 1.2 | **Proposed**, needs backend | RPT-03, ADM-04 |
| Objectionable-content filter (server wordlist) | 1.2 | **Proposed**, needs backend | flows §24 |
| "What you can't sell" + Sell-form notice | 1.4.3, 1.1.3 | **Proposed** | INF-04, SEL-02 |
| Sign in with Apple (above Google, same size, revoke on delete) | 4.8 | **Proposed**, build-time flag | flows §6 |
| Push notifications (explainer + toggle) | — | **Roadmap**, hidden in v1 | permissions §4 |
| Age rating = Terms minimum age (18+) | 3.6 (research) | **Open, owner** | permissions §7 |

## What in the API blocks a flow

| Flow | Blocked by | Workaround in these docs |
|---|---|---|
| Block user (Proposed) | No block endpoints (backend gap #14). The list endpoint isn't in the gap list. | None that's acceptable. Must be server-side to work across devices. Contract in flows §25 #1. |
| Sign in with Apple (Proposed) | No `/auth/apple` (gap #8); paid account | Build-time flag. |
| Report message / content filter (Proposed) | No endpoints or error code | Contracts in flows §25 #2–3. |
| Mark as sold | `status` is never returned (gap #19) | **Deferred** (flows §13). |
| Realtime on device | WS Origin check likely rejects RN sockets (gap #2) | Polling fallback (flows §15e). |
| Web preview | Single-origin CORS (gap #1) | None. Needs the backend allowlist. |
| Email links into the app | AASA on the web host + Associated Domains (paid account) | Links open the web until then (J6a). |
| Push | No device endpoints (gap #6), APNs | **Roadmap**. |
| Ban enforcement | Not enforced on the server (gap #13) | Client gate only (flows §21). |
| Deep links with bad ids | Non-UUID → 500 (gap #15) | Client validates the UUID first. |
| Long chats / favorites | Thread and `ids=` lists are unpaginated (gap #12) | Favorites paged by id chunks. Threads load fully. |
| Avatar removal | `avatarUrl` can't be set to null | No "Remove photo". |
| Create without duplicates on timeout | No idempotency | Client duplicate check (flows §10). |

## Questions for the lead

**Disagreements and refinements of the decisions:**
1. **Tab name "Favorites", not "Saved".** One word for one concept across the web, the API, `/favorites`, the heart labels and VoiceOver. OK?
2. **Sell is a section tab, not an action tab or a "+".** HIG says tabs navigate, they don't act. NativeTabs can't easily intercept a tab press. The section also gives "manage my listings" a home. OK?
3. **No iOS 26+ search tab in v1.** The research suggests one, but Browse *is* search (same endpoint and screen as the web's `/listings`), and adding it makes 6 items on iPhone. Revisit if Browse becomes a curated Home. OK?
4. **Decision 4 refinement.** Hold the splash for **at most 3 s**. Use a cached user for an instant start and revalidate in the background, so a 30–60 s Render cold start never freezes the splash. Banned users still never see a blank screen. OK?
5. **Feature flags vs 2.5.19 ("no hidden, dormant features").**
   - Sign in with Apple's flag must be build-time and **on in every review build**.
   - Because 4.8 requires an equivalent privacy-focused login once Google is offered (Sign in with Apple is the practical way to meet it), it's effectively a **launch blocker**, not an optional extra.
   - The same applies to Block, which the research rates MUST under Apple's Oct 2026 wording.
   - Push stays **hidden** (no dead toggle) until it works.
   - Agree?

**Need a decision:**
6. Mark as sold: defer until the backend returns `status` (gap #19), or ask the backend for it now?
7. Turnstile "off" detection: build-config site key in v1 (mirrors the web). A `POST /turnstile/verify {}` probe or `GET /config` (gap #20) are the later options. Which one?
8. Create-listing duplicates after a timeout: a client-side check (`?userId={me.id}&limit=5` with the session user's UUID, since the API has no `me` alias and a non-UUID `userId` returns 500; same title and price, 10 min), or an `Idempotency-Key` on `POST /listings`?
9. Delete chat: call `PATCH …/read` before `DELETE` so the unread badge stays right (`/messages/unread` ignores deletes)? The side effect is that the other person sees "Seen".
10. Show "See all listings by {name}" on **other people's** profiles? The route is public; the web only links it for the owner, and the FAQ promises it.
11. Price format: EUR in the **device locale** ("€1,200.00" on en-US), or keep the web's forced de-DE ("1.200,00 €")?
12. Block contract (flows §25 #1): OK to add `GET /users/me/blocks` and server-side filtering? A client-only block isn't viable.
13. Content filter: who owns the wordlist? Image moderation isn't planned; is that risk accepted?
14. Support channel: is `support@marketplace.bg` (from the Privacy page) real and monitored? 1.2 needs "timely responses"; we need an internal SLA.
15. Add **Contact support** to the Account suspended screen? The web has only Log out.

**Owner / content:**
16. Fill in the Terms and Privacy placeholders, add the missing processors, and fix FAQ Q3. Choose the App Store age rating to match the Terms (18+).
17. App Review needs a demo account with seeded listings and chats (2.1). There's no seed script, and categories exist only in the production DB.

**Assumptions to confirm:**
18. iPhone-only v1. Layouts use size classes, ready for iPhone Duo (screenshots needed from April 2027).
19. Page size 20 (the web uses 10).
20. Polling fallback intervals: thread 10 s, unread 30 s.
21. Avatar compression: 1024 px, JPEG 0.8.
22. Client chat cap: 2,000 characters.
23. Help and legal content is duplicated from the web JSX for v1, and moves to a shared package later.

## Lead decisions on the questions above (2026-12-09)

Answered by the tech lead. Items marked **Owner** are escalated in `MIGRATION_PLAN.md` §1/§12.

| # | Decision |
|---|---|
| 1 | **Agreed:** the tab is called "Favorites". |
| 2 | **Agreed:** Sell is a section tab (your listings + "List an item" opening the create sheet). |
| 3 | **Agreed:** no search tab in v1. Browse is the search screen. |
| 4 | **Agreed:** the splash is held for at most 3 s; start from the cached user and revalidate in the background; show the "Waking up the server" state for cold starts. |
| 5 | **Agreed.** Sign in with Apple is a **build-time** flag and must be on in every App Review build. Together with Block it is a **launch blocker** for the store, but not for the demo: the web preview hides Apple sign-in until a paid account exists. Push stays fully hidden until it ships. |
| 6 | **Defer Mark as sold.** It isn't a web feature, and scope is web parity plus compliance. It goes on the roadmap. |
| 7 | **Use `GET /config`** (backend change B8). It returns `turnstile.required` plus the site key. The build-time site key is the fallback if `/config` fails. |
| 8 | **Client-side duplicate check in v1** (as specified in flows §10). `Idempotency-Key` goes on the roadmap. |
| 9 | **Don't send an implicit read receipt.** It's a backend bug (`listUnread` in `backend/src/db/messages.ts:142` ignores `chat_deletes`) and is fixed server-side as **B18**. The fix also corrects the web badge. After a delete, the client invalidates `unread`. |
| 10 | **Yes:** show "See all listings by {name}" on other people's profiles. The route is public and the FAQ promises it. |
| 11 | **EUR in the device locale** via `Intl.NumberFormat(locale, { style: "currency", currency: "EUR" })`. Shared in `packages/shared` and covered by unit tests. |
| 12 | **Yes:** add `GET /users/me/blocks` and server-side filtering (B14). |
| 13 | **Wordlist:** a repo-owned default list in `apps/api` that the owner can extend through config. Accepting no image moderation is an **Owner** decision. |
| 14 | **Owner:** confirm `support@marketplace.bg` is real and monitored, and set an internal response target for reports (proposed: 24 h). |
| 15 | **Yes:** add a "Contact support" (mailto) action to the Account suspended screen. |
| 16–17 | **Owner** for the legal content and age rating. Seed data comes from B10 (`demo@example.com` plus a seeded conversation and listings). |
| 18 | **Agreed:** iPhone-only v1 (`ios.supportsTablet: false`); size-class layouts ready for iPhone Duo. |
| 19 | **Agreed:** page size 20, always sent explicitly, so we never rely on the API's default `limit`. |
| 20 | **Agreed:** polling is used only while the WebSocket is down (thread 10 s, unread 30 s, paused in the background). |
| 21 | **Agreed:** avatars at 1024 px, JPEG 0.8; listing photos at 1280 px, JPEG 0.72 (matches the web). |
| 22 | **Agreed:** a 2,000-character client cap. No new server limit, because that would change web behaviour. |
| 23 | **Agreed:** legal and help content is duplicated for v1 and moves to `packages/shared` later. |
