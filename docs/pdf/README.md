# MarketPlace for iPhone: technical documentation PDF

This folder has the source of the technical documentation PDF for the MarketPlace iPhone app (Expo SDK 58, React Native 0.88). It is written for clients, investors and other non-developers, with enough detail for developers.

**Status (2026-12-09).** The content is written: Markdown and Mermaid only. The PDF build pipeline (`pnpm docs:pdf`) is **planned** under task T6 and does not exist yet. No `package.json`, fonts or build scripts are in this folder.

## 1. Chapters

The chapters are in `src/`. The build joins them in file-name order. There are 50 diagrams in total.

| File | Chapter | Diagrams |
|---|---|---|
| `00-cover.md` | Cover, how to read this document, chapter map | 1 |
| `01-timeline-and-summary.md` | 1. Timeline and executive summary (the document opens with the timeline) | 3 |
| `02-user-flows-and-screens.md` | 2. User flows and screens | 13 |
| `03-architecture.md` | 3. Architecture | 12 |
| `04-design-system.md` | 4. Design system | 3 |
| `05-ios-vs-android.md` | 5. iOS vs Android | 2 |
| `06-testing-strategy.md` | 6. Testing strategy | 2 |
| `07-deployment-procedure.md` | 7. Deployment procedure (App Store) | 2 |
| `08-release-and-maintenance.md` | 8. Release and maintenance | 4 |
| `09-engineering-standards.md` | 9. Senior developer responsibilities and engineering standards | 2 |
| `10-costs-and-accounts.md` | 10. Costs and accounts | 2 |
| `11-risks-and-open-questions.md` | 11. Risks and open questions | 2 |
| `90-glossary.md` | Glossary (about 168 terms) | 1 |
| `99-sources.md` | Sources S1 to S165 | 1 |

## 2. Pipeline notes

These notes are for whoever builds the PDF pipeline (T6).

### 2.1 Front matter

Every chapter starts with YAML front matter:

```yaml
---
title: "Architecture"
chapter: 3
summary: "One or two plain-language sentences."
---
```

| Field | Use |
|---|---|
| `title` | Chapter title, running header and table-of-contents entry |
| `chapter` | Sort key and chapter number. 0 is the cover, 90 is the glossary, 99 is the sources. Show numbers only for 1 to 11. |
| `summary` | Show it as a **summary box** (a shaded call-out) right under the chapter title. It is plain text, with no Markdown. |

Headings inside a chapter are already numbered (`## 3.4 Authentication`). The build must not number them again.

### 2.2 Citations

- In the text, a citation is a link to the sources chapter: `[S12](99-sources.md#s12)`.
- In `99-sources.md`, each ID cell starts with an anchor: `<a id="s12"></a>S12`.
- When the chapters are joined into one HTML file, rewrite `99-sources.md#` to `#` so the links stay inside the document. Today no chapter links to another chapter file. If one is added later, give it the same rewrite.
- Facts that can change (fees, review times, SDK rules, prices) say "as of 2026-12-09".

### 2.3 Mermaid

The diagrams were written for **mermaid-cli 12** and an **A4 portrait** page. They were checked by hand, not rendered, because installing tools was out of scope for this phase. Render every diagram once when T6 starts.

| Rule | Why |
|---|---|
| `flowchart TB` by default, about 15 to 20 nodes at most | Fits the width of an A4 page |
| Every label is quoted: `A["Label"]` | Avoids parser errors from brackets and symbols |
| `<br>` for line breaks inside labels | Mermaid's supported line break |
| No node or subgraph called `end`, `start` or `and` | Reserved or ambiguous words |
| No semicolons in labels, no commas in gantt task names | They break the parser |
| Gantt charts use `excludes weekends` | Durations are working days |

Diagram types used: `flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `gantt`, `timeline`, `quadrantChart` and `pie` (with `showData`). `timeline` and `quadrantChart` are the most fragile, so check them first.

### 2.4 Tables and page breaks

Some tables are wide, for example the screen inventory in chapter 2, the risk register in chapter 11 and the glossary. Use a small table font (about 8.5 pt) and let long tables break across pages with the header row repeated. Start every chapter on a new page.

## 3. Screenshots

Screenshots are **placeholders**: the app screens are not built yet. Each one is a Markdown image with a caption under it:

```markdown
![Browse — light](../../assets/screens/browse-light.png)

*Figure 2.10: Browse (BRW-01). Two-column grid, search at the top, the floating tab bar at the bottom.*
```

The paths are relative to `docs/pdf/src/`, so the files belong in `docs/assets/screens/`. That folder does not exist yet. Capture iPhone screenshots in portrait, with the status bar shown, using demo data only (no real users).

There are 21 files.

| File | Screen ID | Used in |
|---|---|---|
| `browse-light.png` | BRW-01 | Figure 2.10, Figure 4.3 |
| `browse-dark.png` | BRW-01 | Figure 4.4 |
| `filters-light.png` | BRW-02 | Figure 2.11 |
| `listing-detail-light.png` | BRW-03 | Figure 2.12, Figure 4.5 |
| `listing-detail-dark.png` | BRW-03 | Figure 4.6 |
| `favorites-light.png` | FAV-01 | Figure 2.13 |
| `sell-light.png` | SEL-01 | Figure 2.14 |
| `new-listing-light.png` | SEL-02 | Figure 2.15 |
| `inbox-light.png` | INB-01 | Figure 2.16 |
| `chat-light.png` | INB-02 | Figure 2.17, Figure 4.7 |
| `chat-dark.png` | INB-02 | Figure 4.8 |
| `profile-light.png` | PRO-01 | Figure 2.18 |
| `settings-light.png` | PRO-03 | Figure 2.19 |
| `delete-account-light.png` | PRO-06 | Figure 2.20 |
| `login-light.png` | AUT-01 | Figure 2.21, Figure 4.9 |
| `login-dark.png` | AUT-01 | Figure 4.10 |
| `report-light.png` | RPT-01 | Figure 2.22 |
| `camera-explainer-light.png` | PRM-01 | Figure 2.23 |
| `moderation-light.png` | ADM-01 | Figure 2.24 |
| `suspended-light.png` | SYS-02 | Figure 2.25 |
| `update-required-light.png` | SYS-05 | Figure 2.26 |

Until the screenshots exist, the build should show a grey box with the caption instead of failing.

## 4. Open "unconfirmed" items

These were researched on 2026-12-09 and no official source settled them. The text marks them **unconfirmed** and gives no citation. Chapter 11.5 has the same list for readers.

| Topic | What is unknown | Where it appears |
|---|---|---|
| iOS 27 SDK deadline | The exact day in April 2027. Apple says "Starting April 2027" (S7, S8), but it is not yet on the Upcoming Requirements page (S6). | Ch 1, 5, 7, 99 |
| Expo SDK 59 | Release date | Ch 1, 8 |
| Apple enrollment | How long Apple's own enrollment review takes (the D-U-N-S part is documented) | Ch 1, 7 |
| App name | Whether "MarketPlace" is free in App Store Connect | Ch 7 |
| App Privacy | Whether a typed city should be declared as "Coarse location" (owner's call) | Ch 7 |
| Encryption | Whether the year-end self-classification report applies (S59 says "might") | Ch 7, Q16 in ch 11 |
| Guideline 1.2 | Any number behind "timely responses" to reports | Ch 11 (Q6 proposes a 24-hour target) |
| Apple design tools | Whether SF Symbols 8 and Icon Composer 2 are out of beta | Ch 11 |
| Signing lifetimes | Exact validity of distribution certificates and App Store profiles (the technotes say "typically" one year) | Ch 7, 11 |
| Certificate limit | Apple allows one distribution certificate of each type per team, Expo's docs say up to three per account (S51 vs S80) | Ch 7, 11 (N5), 99 |
| Accessibility Nutrition Labels | When they become required (S35 gives no date) | Ch 6 |
| iPhone SE | Whether it runs iOS 27 | Ch 6 |
| Play target API | The next deadline after API 36 (none announced) | Ch 11 |
| Android 18 | Its API level | Ch 11 |
| Google OAuth | Price of Sign in with Google, whether `gmail.send` needs verification or a security assessment for this app, whether JavaScript origins accept wildcards | Ch 10, 11 |
| Google Workspace | Subscription price (not researched) | Ch 10 |
| Expo build images | How many older SDKs EAS Build still supports | Ch 8, 11 |
| Render | Whether a second workspace gets its own 750 free hours | Ch 10, 11 |
| Cloudflare R2 | Whether the free tier is per account or per bucket | Ch 11 |

## 5. Keeping it current

- Check prices, review times and Apple/Google rules again before each PDF release. Update the "as of" date and the source table.
- When a planned feature is built, change its status in chapter 1 (1.4) and in the screen inventory in chapter 2. Do not describe planned work as built.
- Add any new term to `90-glossary.md` in alphabetical order.
