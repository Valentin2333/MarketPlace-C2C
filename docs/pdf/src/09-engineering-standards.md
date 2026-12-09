---
title: "Senior developer responsibilities and engineering standards"
chapter: 9
summary: "One senior developer is accountable for the technical health of MarketPlace: code review, releases, security, incidents and keeping the documentation true. Work flows through short-lived branches into one main branch, and nothing merges unless automated quality gates pass and another person has reviewed it. Decisions are written down as ADRs so the next developer understands why, not just what."
---

# 9 Senior developer responsibilities and engineering standards

These standards are being put in place in Phase 1 (milestone M1 includes a pull-request template, CODEOWNERS, commit linting, git hooks and Renovate). They follow the organisation's engineering stack: TypeScript by default, Biome for lint and format, vitest, zod, `tsx` for scripts, Node 24, and no Python. The one recorded deviation is jest-expo for React Native component tests (D9).

## 9.1 The role in one paragraph

The senior developer (tech lead) owns the **technical outcome**, not every line of code. They set the standards in this chapter, review or delegate review of every change, run releases and App Review, decide when a change needs an ADR, lead incidents, keep the dependency and security posture current, and make sure a new developer can be productive in a day. They are **accountable** for the items in the RACI table in chapter 8.

## 9.2 Responsibilities

| Area | What the senior developer does | Artefact |
|---|---|---|
| **Code review** | Reviews or assigns a reviewer for every pull request; enforces the checklist in §9.3 | Approved pull requests; CODEOWNERS |
| **Branching and commits** | Keeps `main` releasable; enforces short-lived branches and Conventional Commits | Branch protection; commit lint |
| **CI/CD** | Owns the CI workflow, EAS profiles and update channels | `.github/workflows/ci.yml`, `eas.json` |
| **Quality gates** | Decides what blocks a merge or a release; keeps CI under a reasonable time | Required checks |
| **Documentation** | Keeps `docs/` and this PDF in step with the code | Docs updated in the same pull request as the change |
| **ADRs** | Writes or approves an ADR for every significant decision; supersedes, never edits, accepted ADRs | `docs/adr/` |
| **Security** | Secrets handling, dependency policy, MASVS review, account access (2FA, least privilege) | `security.md`, audit job |
| **Releases** | Runs the release train, App Review submissions and replies, phased releases | Release tags, release notes |
| **On-call and incidents** | First responder for production alerts; leads post-incident reviews | Incident notes |
| **Tech debt** | Keeps a debt register and reserves time for it in every train | Debt issues with a label |
| **Onboarding** | Keeps the setup guide working; pairs with new developers in week one | `README.md`, onboarding checklist |
| **Vendor accounts** | Holds admin access to Expo, Sentry, Render, Neon, Vercel; the owner holds the Apple Account Holder role | Access list |

## 9.3 Code review

| Rule | Detail |
|---|---|
| Every change is reviewed | No direct pushes to `main`; at least one approval from someone other than the author |
| Small pull requests | Aim for changes that can be reviewed in under 30 minutes; split refactors from behaviour changes |
| The author proves it works | Tests for new behaviour; screenshots or a preview link for UI changes (light and dark) |
| Reviewers check | Correctness; the five screen states; accessibility labels and touch targets; no secrets or personal data in logs; import rules (chapter 3); API changes are additive; docs and ADRs updated |
| Tone | Comments explain why; "nit:" marks optional suggestions |
| Turnaround | First review within one working day |

## 9.4 Branching: trunk-based development

**Trunk-based development** means everyone integrates into one main branch (`main`, the "trunk") at least daily, through short-lived feature branches. There are no long-running develop or release branches.

| Branch or tag | Lifetime | Rule |
|---|---|---|
| `main` | Permanent | Always releasable; protected; only merged pull requests with green checks |
| `feat/…`, `fix/…`, `docs/…` | Hours to a few days | Branched from `main`, merged back by squash or rebase |
| Release tag `v1.4.0` | Permanent | Cut from `main` at the release-candidate point (chapter 8) |
| `hotfix/…` | Hours | Branched from the release tag; merged back to `main` after release |

Unfinished work is hidden behind switches that are **off** and documented; App Review must see every feature that is on (Guideline 2.5.19, chapter 7).

## 9.5 Conventional Commits

Every commit message follows **Conventional Commits**: `type(scope): summary`. This makes history readable and lets tools generate the changelog.

| Type | Use for | Example |
|---|---|---|
| `feat` | A user-visible feature | `feat(mobile): add block user to chat menu` |
| `fix` | A bug fix | `fix(api): exclude deleted chats from unread count` |
| `docs` | Documentation only | `docs(adr): supersede 0004 after styling spike` |
| `test` | Tests only | `test(api-client): cover single-flight refresh` |
| `refactor` | No behaviour change | `refactor(shared): split listing schemas` |
| `chore`, `ci`, `build` | Tooling, CI, dependencies | `ci: add mobile web export job` |
| `perf` | Performance | `perf(mobile): memoize listing grid cells` |

A `BREAKING CHANGE:` footer marks changes that need a MAJOR version.

## 9.6 Quality gates

A **quality gate** is a check that must pass before work moves to the next stage.

```mermaid
flowchart TB
    G0["Developer machine<br>git hooks: Biome format<br>and commit message lint"]
    G1["Pull request opened<br>template filled in"]
    G2["CI: lint, typecheck,<br>unit and component tests"]
    G3["CI: API, contract and web tests<br>on Postgres 16"]
    G4["CI: web export, secret scan,<br>bundle size, dependency audit"]
    G5["Code review<br>CODEOWNERS approval"]
    M["Merge to main"]
    N["Nightly: Playwright journeys"]
    RC["Release candidate<br>QA checklist and TestFlight"]
    AR["App Review"]
    PH["Phased release<br>crash-free watched"]
    G0 --> G1
    G1 --> G2
    G1 --> G3
    G1 --> G4
    G2 --> G5
    G3 --> G5
    G4 --> G5
    G5 --> M
    M --> N
    N --> RC
    RC --> AR
    AR --> PH
```

*Figure 9.1: Quality gates from a developer's machine to the App Store. Every gate above "Merge" blocks the merge.*

| Gate | Blocks | Threshold |
|---|---|---|
| Biome (`biome ci`) | Merge | Zero errors |
| TypeScript | Merge | Zero errors in every package and target |
| Unit and component tests | Merge | All pass |
| API and contract tests | Merge | All pass; unknown response fields fail |
| Web app tests and build | Merge | Unchanged from today |
| Secret scan of the web bundle | Merge | No matches |
| Bundle size | Merge | Within budget; at most +5 % per pull request |
| Contrast check | Merge | Every declared colour pair passes |
| Generated theme file | Merge | Up to date with `tokens.ts` |
| Dependency audit | Merge | No high-severity issues without a documented exception |
| Code review | Merge | One approval, CODEOWNERS for shared packages |
| Release checklist | Store submission | All items in chapter 6 pass |
| Crash-free sessions | Widening a phased release | ≥ 99.5 % |

## 9.7 Documentation and ADRs

| Document | Purpose | Updated when |
|---|---|---|
| `README.md` | Setup and everyday commands | Tooling changes |
| `docs/product/` | Personas, journeys, screens, flows | Product changes |
| `docs/architecture/` | How the system works | Architecture changes |
| `docs/adr/` | Why decisions were made | A significant decision |
| This PDF (`docs/pdf/`) | Stakeholder view | Each milestone |
| `CHANGELOG.md` | What changed per release | Each release (generated) |

**When to write an ADR:** a new dependency with lasting impact, a change to data storage or authentication, anything that affects App Review or privacy, or a choice someone will later ask "why?" about.

```mermaid
stateDiagram-v2
    [*] --> Proposed: written in a pull request
    Proposed --> Accepted: owner or lead approves
    Proposed --> Rejected: not approved
    Accepted --> Superseded: a newer ADR replaces it
    Rejected --> [*]
    Superseded --> [*]
```

*Figure 9.2: ADR lifecycle. Accepted ADRs are never rewritten; a new ADR supersedes them, so the history stays honest.*

## 9.8 Security practices

| Practice | Rule |
|---|---|
| Secrets | Never in the repository or in `EXPO_PUBLIC_*` variables; stored in Render, Vercel, EAS and GitHub secret stores; rotation runbook in `environments.md` |
| Accounts | Two-factor authentication on every vendor account; least privilege (for example App Manager rather than Admin in App Store Connect) |
| Dependencies | Renovate with a 24-hour minimum release age; `pnpm audit` in CI; pnpm 12 blocks dependency build scripts unless allow-listed [S160](99-sources.md#s160) |
| Standard | Annual review against OWASP MASVS [S155](99-sources.md#s155) (chapter 3) |
| Personal data | No tokens, emails, passwords or message text in logs or crash reports |
| Production data | Never copied to local machines or the demo |

## 9.9 On-call and incidents

| Severity | Example | First response | Resolution path |
|---|---|---|---|
| SEV 1 | App crashes on launch for many users; login broken; data exposed | Within 1 hour during the on-call window | Pause phased release, OTA rollback or hotfix with expedited review (chapter 8) |
| SEV 2 | A feature broken for some users; crash-free below 99.5 % | Same working day | Fix in a hotfix or the next train |
| SEV 3 | Cosmetic issue, minor bug | Next train | Normal backlog |

After every SEV 1 or SEV 2: a short blameless post-incident review within five working days (what happened, impact, timeline, fixes, follow-up tasks). The response times are this project's proposed policy, to be agreed with the owner.

## 9.10 Technical debt

| Rule | Detail |
|---|---|
| Visible | Every known shortcut gets an issue labelled `tech-debt`, with the cost of leaving it |
| Budgeted | About 15–20 % of each release train goes to debt and upgrades (proposed) |
| Known items at the start | The web app adopting the shared API client (D7); web tests on Vitest 4 while the rest uses Vitest 5; certificate pinning revisited with a custom API domain; a recent-login check before account deletion; a Redis adapter if the API ever runs on more than one instance |

## 9.11 Onboarding a new developer

| Step | Detail |
|---|---|
| 1. Tools | Node 24.14.0 (from `.nvmrc`); pnpm 12.28.0 through Corepack; Git; an editor with Biome |
| 2. Install | `pnpm install` at the repository root |
| 3. Environment | Copy each app's `.env.example`; ask the lead for local values; never use production values |
| 4. Run | API on localhost, then the web preview with `expo start --web`; no Mac is needed for the web preview |
| 5. Read | This PDF, `docs/architecture/README.md` and the ADR index |
| 6. First task | A small, reviewed change that touches tests and docs |
| 7. Access | Expo and Sentry invitations; Apple TestFlight access when the account exists |
| 8. iPhone builds | Through EAS: development builds on a device need the paid Apple account; simulator builds do not [S82](99-sources.md#s82) |
