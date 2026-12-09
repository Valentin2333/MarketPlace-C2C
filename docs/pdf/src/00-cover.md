---
title: "MarketPlace for iPhone: technical documentation"
chapter: 0
summary: "This document explains the plan to bring the MarketPlace C2C second-hand marketplace to the iPhone: what will be built, how, by when, what it costs and what could go wrong. It is written for clients, investors and other non-developers first, with enough detail for engineers to follow."
---

# MarketPlace for iPhone

## Technical documentation: plan, architecture, store launch and maintenance

| | |
|---|---|
| **Product** | MarketPlace: a second-hand marketplace where people sell to each other (C2C, consumer to consumer) |
| **This project** | A native iPhone app plus a web preview of the same app. Both share the existing backend with the current web app. |
| **Document date** | 2026-12-09 |
| **Project status** | Plan approved on 2026-12-09. Phase 1 (Foundation) is in progress. **No part of the iPhone app is released yet.** |
| **Technology** | Expo SDK 58, React Native 0.88, TypeScript 6, one shared Express API and Postgres database |
| **Audience** | Clients, investors and stakeholders; developers joining the project |
| **Status of visuals** | Screenshots are placeholders, to be updated with final screenshots after the design review (milestone M4) |

> **A note on tense.** This document describes a plan and a system that is being built. When it says "the app does X", read "the app is planned to do X". Anything already shipped is called out as **live** (only the existing web app and its API are live today).

## How to read this document

```mermaid
flowchart TB
    START["Who are you?"]
    BIZ["Client or investor"]
    PM["Product or design"]
    DEV["Developer"]
    OPS["Release or support owner"]
    C1["1 Timeline and summary"]
    C10["10 Costs and accounts"]
    C11["11 Risks and open questions"]
    C2["2 User flows and screens"]
    C4["4 Design system"]
    C3["3 Architecture"]
    C6["6 Testing strategy"]
    C9["9 Engineering standards"]
    C7["7 Deployment procedure"]
    C8["8 Release and maintenance"]
    C5["5 iOS vs Android"]
    START --> BIZ
    START --> PM
    START --> DEV
    START --> OPS
    BIZ --> C1
    BIZ --> C10
    BIZ --> C11
    PM --> C2
    PM --> C4
    DEV --> C3
    DEV --> C6
    DEV --> C9
    OPS --> C7
    OPS --> C8
    OPS --> C5
```

*Figure 0.1: Suggested reading paths. Every chapter starts with a short summary box, so you can skim the rest.*

## Chapter map

| # | Chapter | What you get |
|---|---|---|
| 1 | Timeline and executive summary | When things happen, what the app is, what "done" means |
| 2 | User flows and screens | Who uses the app, the journeys they take, all 42 screens, permissions |
| 3 | Architecture | How the parts fit together, security, performance, the 18 recorded decisions |
| 4 | Design system | Colours, type, spacing, components, accessibility, how Apple's design rules were applied |
| 5 | iOS vs Android | What would change for an Android version and how long it would take |
| 6 | Testing strategy | The test pyramid, devices, beta testing, release checklist |
| 7 | Deployment procedure | Step by step from Apple account to App Store release |
| 8 | Release and maintenance | Release rhythm, versioning, over-the-air fixes, the yearly maintenance calendar |
| 9 | Engineering standards | What the senior developer owns and how quality is enforced |
| 10 | Costs and accounts | Every account needed and what it costs in the launch year |
| 11 | Risks and open questions | What could go wrong and what still needs a decision |
| 90 | Glossary | Every technical term in plain language |
| 99 | Sources | The official pages behind every fact about rules and prices |

## Conventions

| Convention | Meaning |
|---|---|
| [S12](99-sources.md#s12) | A citation. The number points to a row in chapter 99 (Sources). |
| **as of 2026-12-09** | A fact that changes often (a fee, a deadline, a review time). Check it again before you act on it. |
| **unconfirmed** | No official source settled the point. It is listed as an open item. |
| **planned** / **will** | Not built yet. |
| **Indicative** | A duration or date estimated by the team, not a commitment. |
| D1–D14, R1–R14, ADR 0001–0018 | IDs for the approved decisions, the risks and the architecture decision records. They match the project's planning documents. |
