# MarketPlace C2C

A consumer-to-consumer (C2C) listings platform where anyone can post ads to sell secondhand items - electronics, furniture, clothing, and more. Buyers browse listings by category, location and price, message sellers directly in real time, and manage their own account, listings and conversations.

**Live demo:** https://marketplacec2c.netlify.app/
**Test email:** test@test.com
**Test password:** 12345678

This is a pnpm + Turborepo monorepo: the frontend lives in [`apps/web/`](./apps/web), the backend lives in [`apps/api/`](./apps/api). Both were originally built against Supabase, then migrated step by step to a fully custom Node/Express/Postgres backend — nothing in the running app talks to Supabase anymore.

---

## Features

- **Authentication** - Email/password registration and login with JWT access tokens and rotating refresh tokens, logout, and a full forgot-password/reset-password flow via email. Also **Sign in with Google** (Google Identity Services), which links to an existing account when the email matches.
- **User profiles** - Public profile pages and an editable own-profile view: display name, city, avatar upload, password reset, and permanent account deletion (cascades to everything owned).
- **Browse listings** - Full-text search, filtering (category/city/price), sorting, and infinite scroll with scroll-position restoration.
- **Live new-listing notice** - A small banner appears for anyone browsing (logged in or not) the moment someone else publishes a new listing, via WebSocket.
- **Listing detail page** - Full description, price, location, image gallery and a seller card.
- **Create, edit and delete listings** - Server-side ownership enforcement (owner or admin only).
- **Image upload** - Up to 5 images per listing, client-side compression before upload to Cloudflare R2, with a server-side total-storage cap.
- **Favorites / wishlist** - Heart any listing to save it, with a dedicated page and a navbar badge.
- **Messaging** - Real-time, per-listing conversations over a custom WebSocket server, with live unread counts and live read receipts.
- **Reporting listings and users** - Duplicate reports are blocked; reports show up live in the admin panel.
- **Admin panel** - User management (search, ban/unban) and live-updating reported-listings/reported-users review.
- **Ban gate** - Banned users see a dedicated suspended-account page instead of the app.
- **Bot check** - A Cloudflare Turnstile "check you're human" gate shows once per browser session on first load, and the login and registration forms each carry their own Turnstile widget. Every token is verified server-side (the gate before the app unlocks; a fresh token on each `/auth/login` and `/auth/register` request) so it can't be bypassed by skipping the frontend. Skipped automatically when the Turnstile keys aren't configured.
- **404 page and error boundaries** - Unmatched routes get a proper not-found page instead of silently redirecting; a render error in one page shows a contained "something went wrong" card (with a retry) instead of blanking the whole app.
- **Dark / light theme toggle**, **toast notifications**, loading spinners, a password visibility toggle, and info pages (FAQ, Terms, Privacy).

## Tech stack

| Area | Frontend | Backend |
| --- | --- | --- |
| Language | TypeScript | TypeScript |
| Framework | React 19 | Express 5 |
| Build/run | Vite | tsx (dev), tsc (build) |
| Auth | Custom JWT-based context/hooks, Google Identity Services button | bcrypt password hashing, JWT + rotating refresh tokens, Google ID-token verification (`google-auth-library`) |
| Database | - | Postgres via `pg`, hosted on Neon |
| File storage | - | Cloudflare R2 (S3-compatible) |
| Email | - | Gmail API over HTTPS (OAuth2) — not SMTP, since Render's free tier blocks outbound SMTP ports |
| Realtime | Native `WebSocket` API, hand-rolled reconnect | `ws` (raw WebSocket server, no Socket.IO) |
| Testing | Vitest (unit tests for pure logic) | Vitest + Supertest (API integration tests) |
| Hosting | Netlify | Render |

## Getting started

Setup, environment variables, available scripts, testing instructions, and deployment steps live in each folder's own README, since the two halves of this project have very different setups:

- **[`apps/web/README.md`](./apps/web/README.md)** - Vite dev server, `VITE_API_URL`, frontend unit tests, Netlify deployment.
- **[`apps/api/README.md`](./apps/api/README.md)** - Neon/R2/Gmail account setup, all backend env vars, migrations, backend integration tests, Render deployment.

Tooling, workflow and the commands that run everything from the repo root (`pnpm install`, `pnpm check`, `pnpm --filter @marketplace/api test:local`) are in **[CONTRIBUTING.md](./CONTRIBUTING.md)**.

If you're setting this up from scratch, do the backend first (the frontend needs `VITE_API_URL` pointing at a running backend to do anything useful).

## Project structure

```
apps/web/          React + Vite app - see apps/web/README.md
apps/api/          Express + Postgres API, WebSocket server - see apps/api/README.md
tooling/tsconfig/  Shared TypeScript configs
tooling/scripts/   Repository scripts (TypeScript, run with tsx)
docs/              Architecture, ADRs, runbooks
```

## Deployment

- **Frontend** on Netlify - base directory unset (repo root), package directory `apps/web`, build command `pnpm --filter @marketplace/web build`, publish directory `apps/web/dist`.
- **Backend** on Render - root directory `apps/api`, build command `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @marketplace/api... build`, start command `node dist/index.js`.
- Switching the dashboards from the old `frontend`/`backend` layout: [docs/runbooks/merge-day.md](./docs/runbooks/merge-day.md).

Full details, including every environment variable each side needs, are in the respective READMEs above.

## Roadmap

- **Broader test coverage** - favorites, messages, uploads (needs R2 mocking), admin/reports routes, and the WebSocket broadcast layer.
- **CI** - no automated test run on push/PR yet; worth wiring up once test coverage is broader.
- **Frontend component tests** - current frontend tests only cover pure logic, not rendered components or user interactions.
- **Realtime coverage gaps** - ban/unban doesn't push live to the banned user's own open session (they're blocked on their next auth check, not kicked out mid-session); ordinary listing edits (price changes, etc.) aren't pushed live to anyone already viewing that listing.
