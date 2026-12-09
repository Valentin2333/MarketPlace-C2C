# Personas and roles

> **Scope:** only the roles the existing app supports (`docs/discovery/frontend.md` §1, §4.1; `docs/discovery/backend.md` §3.9). No new roles were added. The names are illustrative. The goals and pains come from real web behaviour and the bugs in frontend.md §13, not from user research. **Assumption:** there is no analytics or research data, so treat these as hypotheses to check after launch.

## Role model

| Role / state | How the app knows | Server reality | iOS treatment |
|---|---|---|---|
| **Guest** | No tokens in Keychain | Public endpoints only: `GET /listings`, `/listings/:id`, `/listings/cities`, `/categories`, `/users/:id`; no WebSocket (realtime.md §3) | Can browse everything public (decision 1). Gated actions open the auth sheet, then resume. |
| **User** (buyer and/or seller) | `AuthUser.role === "user"` | Every authed endpoint | Full app. Buyer and seller are **the same account**; there's no mode switch. |
| **Admin** | `role === "admin"` (set by hand in the DB, backend §4 seed notes) | `/admin/*`, `PATCH /users/:id/role`, delete any listing | The same app plus a **Moderation** row in Profile (decision 3). There's no extra tab. |
| **Banned** (a state, not a persona) | `role === "banned"` from `/auth/me`, login, or the access-token `role` claim after refresh | **Not enforced on the server** (backend §3.9): the API still accepts writes | Full-screen "Account suspended" with **Log out** (decision 4). The rest of the app is unreachable. |

**Age:** the web Terms require users to be **18+** (frontend.md §10, "Eligibility"). The App Store age rating is chosen at submission. Apple allows a rating higher than the questionnaire result, and research §3.6 suggests 16+ or 18+ for an app where strangers meet to trade. **Open question for the owner:** the Terms' minimum age and the App Store rating must match. There is no in-app age gate today, and none is proposed.

```mermaid
stateDiagram-v2
    [*] --> Guest
    Guest --> User: log in / create account + verify / Google / Apple (proposed)
    User --> Guest: log out / session expired / account deleted
    User --> Banned: admin sets role=banned (seen at next /auth/me or token refresh)
    Banned --> User: admin unbans (seen at next check)
    Banned --> Guest: log out
    User --> Admin: DB change only (no API)
```

---

## P1. Guest browser: "Lina, just looking"

| | |
|---|---|
| **Context** | Followed a shared listing link, or installed the app to see what's for sale nearby. No account yet. |
| **Goals** | See what's for sale in her city and price range. Judge whether an item is real and worth asking about. Save a couple of items for later. |
| **Pains on the web today** | Hitting **Message seller** or the heart sends her to `/login` and she loses her place (frontend §2.3). Login/Register pages work even when already logged in. Robot check on every new session (§1.2). |
| **Key tasks** | Browse and search → filter by category, city and price → open a listing → swipe photos → view seller → share the link. |
| **What iOS must do** | Browse-first with no account wall and no onboarding carousel. When she tries a gated action, show the **auth sheet** and then **resume the action**: the favourite is saved, or the chat opens. No permission prompts at launch. |
| **Success signal** | She makes her first gated action (favourite or message) and creates an account in the same session. |

## P2. Buyer: "Georgi, hunting a bargain"

| | |
|---|---|
| **Context** | Logged in. Checks a few times a week for second-hand electronics and furniture. Pays the seller in person (no payments, decision 9). |
| **Goals** | Find a good deal fast. Talk to the seller, agree on a price and pickup, and know when they've replied or read his message. |
| **Pains on the web today** | Infinite spinner if the inbox or favourites fail (§13.3). Chat has no optimistic send, so a failed send just shows a toast. No new-message alerts unless the tab is open. A deleted chat still reports success when the server fails. |
| **Key tasks** | Search and filter → favourite candidates → **Message seller** → follow the thread (Sent / Seen) → arrange pickup → delete old chats. Report a scam listing. Block an abusive user (proposed). |
| **What iOS must do** | Inbox tab with unread badge, realtime thread, optimistic send with retry, "Seen" receipts, swipe to delete. Long-press a card for Favorite / Share / Report. Push alerts are **roadmap** (decision 6). |
| **Success signal** | Gets a reply in the thread, and conversations reach "Seen". |

## P3. Seller: "Maria, decluttering the flat"

| | |
|---|---|
| **Context** | Same account type as Georgi. Takes photos of items on her iPhone, lists 3 to 10 of them, and answers buyers. |
| **Goals** | Post a listing in under 2 minutes with good photos. Edit the price later. Remove an item once it's gone. Know which buyers wrote. |
| **Pains on the web today** | Create isn't atomic: a photo failure leaves an orphan listing, and retrying creates a **duplicate** (§2.4). HEIC photos may fail to compress. City prefill is stale after a profile change. Edit can show an error even though it saved. There's no "mark as sold" (the API doesn't return `status`; backend §1.2). |
| **Key tasks** | Sell tab → **List an item** → take or pick up to 5 photos → title, category, price, city, description → Publish → share the link. Manage her listings: edit, delete. Reply in Inbox. |
| **What iOS must do** | Camera and PHPicker. On-device compression (1280 px, JPEG 0.72, converts HEIC). Upload photos **first**, then one `POST /listings`. Per-photo retry. The form survives errors and an expired session. The Sell tab is her "shop": the list of her listings. |
| **Success signal** | Publishes on the first attempt. No duplicate listings. Receives a message. |

> **Buyer and seller are one person.** Navigation must not force a mode. Inbox mixes both sides; each row shows the listing thumbnail so she can tell "my item" from "their item". The Sell tab holds her own listings; Browse holds everyone's.

## P4. Admin / moderator: "Niki, keeps the place clean"

| | |
|---|---|
| **Context** | A trusted user with `role === "admin"`. Also buys and sells normally. Moderates on the go. |
| **Goals** | See new reports quickly. Decide: remove the listing, dismiss the reports, or ban the user. Undo a wrong ban. |
| **Pains on the web today** | Ban/Unban has **no confirmation** (§2.11). Dismiss and mark-seen fail silently. "Reported users" is a filter inside the Users tab, which is hard to find. A ban takes effect only after up to 15 min (backend §3.1), which isn't explained. |
| **Key tasks** | Profile → **Moderation** (badge) → Reported listings → report details (marks seen) → open listing → Delete, or Dismiss reports. Users → search by email → open profile → Ban / Unban. Reported users → details → Dismiss. Reported messages → details → Dismiss or open the sender's profile (**Proposed — needs approval**, needs new endpoints). |
| **What iOS must do** | Moderation reachable only when `role === "admin"` (decision 3), with an unseen badge on the row and a dot on the Profile tab. Segmented control: Listings / Users. Confirmation alerts for ban, unban and dismiss. Honest copy about ban timing. Realtime refresh on WS `report:new`. |
| **Success signal** | Unseen report count reaches 0 in one sitting, with no accidental bans. |

## S1. Banned user (state)

| | |
|---|---|
| **Context** | An admin banned the account. The server doesn't block the API (backend §3.9, gap #13), so the **client is the only gate**. |
| **What they need** | A clear, calm explanation and a way out (Log out). Never a blank screen (the web's `BanGate` renders `null` during startup, frontend §1.2). |
| **iOS treatment** | The splash stays up while the session restores. If the role is `banned`, the root shows **Account suspended** instead of the tabs. Detected at launch, on foreground (`GET /auth/me`) and at each token refresh (role claim in the new access token). If it's detected mid-session, all sheets close and the suspended screen replaces the app. WS disconnects. |
| **Copy** | Kept from web: "Your account is suspended" / "A moderator has banned this account, so you can't access MarketPlace right now." / **Log out**. A "Contact support" link is a question for the lead (see README). |

---

## Persona × feature matrix

| Feature | Guest | User (buyer) | User (seller) | Admin | Banned |
|---|---|---|---|---|---|
| Browse, search, filter, listing detail, public profile, info pages | ✓ | ✓ | ✓ | ✓ | – |
| Share listing / profile | ✓ | ✓ | ✓ | ✓ | – |
| Favorites | auth sheet | ✓ | ✓ | ✓ | – |
| Message seller / Inbox | auth sheet | ✓ | ✓ | ✓ | – |
| Sell: create, edit, delete own listings | auth sheet | ✓ | ✓ | ✓ (+ delete any) | – |
| Report listing / user | auth sheet | ✓ | ✓ | ✓ | – |
| Report a chat message (**Proposed — needs approval**) | – | ✓ | ✓ | ✓ | – |
| Block user (**Proposed — needs approval**) | auth sheet | ✓ | ✓ | ✓ | – |
| Help, contact support, Terms, Privacy, "What you can't sell" (**required**, 1.2 / 5.1.1(i)) | ✓ | ✓ | ✓ | ✓ | Privacy, Terms and support only |
| Edit profile, avatar, change password, delete account | – | ✓ | ✓ | ✓ | – |
| Moderation | – | – | – | ✓ | – |
| Log out | – | ✓ | ✓ | ✓ | ✓ |
