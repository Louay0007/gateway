# Zaino portal: product roadmap (24 December 2026)

Written from the code on `main`. "Checked" means confirmed in the tree today. "12 Dec" means carried over from `PRODUCT-AUDIT-2026-12-12.md` and not rechecked.

## What the portal does today

| Area | Features |
|---|---|
| Acquisition | Landing, pricing, models, playground, connect, CLI, download, docs, FAQ, changelog, status, newsletter, on-page assistant, EN/FR |
| Account | Email, Google and GitHub sign-in, email verification, password reset, device-code sign-in, account deletion |
| Chat | Streaming, attachments, search, projects, memory, custom instructions, scheduled prompts, sharing, feedback, presets |
| Developer | API keys, usage with filters and export, per-model breakdown, `/api/v1` (usage, models, webhooks) |
| Billing | Free plan, activation codes bought over WhatsApp, numbered PDF invoices, quota alerts |
| Operations | Staff console: customers, orgs, plans, grants, trials, credits, invoices, usage, audit, system |

The product surface is broad. What is missing is mostly around **money, retention and trust**.

## The three problems to solve

1. **Renewal is manual and silent.** A plan is one month from a code, and nothing tells the customer it is about to end.
2. **Buying needs a human.** Every sale goes through WhatsApp.
3. **We can't see failures.** No error tracking, no tests gating deploys.

## Now (next 2 weeks): stop losing money and trust

| # | Feature | Why | Size | Done when | Basis |
|---|---|---|---|---|---|
| 1 | Fix the failing `collect_usage` job | Usage may not be recorded, so it can't be billed or limited | S | Job succeeds; lost usage re-collected or accounted for | Seen in production logs |
| 2 | Renewal reminders: email and dashboard banner at 7, 3 and 0 days, with a prefilled WhatsApp renew link | The largest churn risk with monthly codes | S | Each active plan gets each reminder once | Checked: none exists |
| 3 | Run typecheck and tests before deploy | Every push goes straight to production | S | A red test blocks the deploy | Checked: not in `deploy.yml` |
| 4 | Error tracking plus an alert when a job fails | We found item 1 by accident | S | A failed job or 5xx reaches the team within minutes | Checked: none |
| 5 | Sales queue in the console: request a plan in-app, staff sends the code from one screen | Removes lost WhatsApp threads and gives a funnel number | M | Request, code sent and activated are all tracked | New |
| 6 | Funnel analytics, privacy-friendly: sign-up, first message, first API call, upgrade click, activation | Without it every priority below is a guess | S | Weekly conversion per step is readable | Checked: none |

## Next (1 to 2 months): convert and retain

| # | Feature | Why | Size | Done when |
|---|---|---|---|---|
| 7 | Online payment in dinars (Konnect, Flouci or ClicToPay). **Needs the company and a merchant account** | Buy at any hour, without a human | L | Payment activates the plan and issues the invoice |
| 8 | Auto-renew or one-click renew once 7 exists | Turns monthly buyers into recurring revenue | M | Renewal needs no code |
| 9 | Annual plan at about two months free | Cash up front, fewer renewal moments | S | Sold by code first, then online |
| 10 | Top-up prompt packs when the allowance runs out | Today the only options are wait or upgrade | M | Pack adds prompts to the current period |
| 11 | Per-key limits, expiry and rotation | Developers won't put an unlimited key in an app | M | A key can be capped, expired and rotated without downtime |
| 12 | Latency and error rate on usage and status pages | Answers "is it slow?" without support. 12 Dec: data collected, never shown | S | p50 and p95 per model |
| 13 | First-run checklist that ends at a successful request (CLI, VS Code, curl) | Activation decides retention | S | Time to first request is measured |
| 14 | Publish the VS Code extension to the Marketplace and Open VSX; put its source in git | Discovery and updates; the source is not in git (checked) | S | Installable from the editor |
| 15 | Referral: both sides get extra prompts | Students and dev communities spread by word of mouth | M | Referred activations are counted |
| 16 | Support inbox inside the product | Support history shouldn't live only on a phone | S | Every request has a status |

## Later (3 to 6 months): teams and international

| # | Feature | Why | Size |
|---|---|---|---|
| 17 | Team members: invite, roles, shared quota, per-member usage. Roles exist in the database but there is no invite flow (checked) | Required to sell to companies | L |
| 18 | Organisation billing: company name and tax ID on invoices, quotes, purchase orders | How companies and universities buy | M |
| 19 | Student and campus plan with verified university email | Fits the founding team's network | M |
| 20 | Fuller public API: keys CRUD, OpenAPI file, error reference | 12 Dec: only three routes | M |
| 21 | Card payment and USD/EUR prices for MENA, EU and US | Needed for the international plan | L |
| 22 | Account security: two-factor, active sessions, sign out everywhere, change email | None exists (checked) | M |
| 23 | Export my data and my chats | GDPR expects it for EU users; deletion exists, export does not | M |
| 24 | Arabic interface | Cut on 13 Dec; revisit when MENA demand shows in item 6 | L |

## Fix or remove

- The Enterprise plan lists SSO and an audit API that are not built. Remove them until they are (12 Dec).
- Recheck the other "wrong promise" items in the 12 December audit, sections W1 to W9.

## Not doing, and why

- **Our own SDK.** The OpenAI and Anthropic SDKs already work.
- **Mobile and desktop features** before signing and store accounts are paid.
- **More chat features** until items 2, 6 and 13 are live: chat is already the richest part of the product.

## How we'll know it works

| Measure | Target to set after item 6 gives a baseline |
|---|---|
| Sign-up to first request | share, and median time |
| Free to paid | monthly rate |
| Month-two renewal | the main health number |
| Activation requests answered | median time |
| Failed jobs unnoticed | zero |

Sizes: S is a few days of one person, M one to two weeks, L more.

## Open questions for the founders

1. Who is the main buyer for the next six months: individual developers or companies? It moves items 17 and 18 above or below 7 to 10.
2. When will the company and merchant account exist? Item 7 depends on it.
