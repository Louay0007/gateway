# D17 — complete inventory, and what replacing it costs

Written 9 December 2026, verified against the tree at `main` (7975f02) and
against the live Dodo **test-mode** API. This is the decision document for
removing the D17 rail and replacing it with either (a) a WhatsApp
conversation, or (b) card payments through Dodo.

---

## 0. The short version

D17 is not one payment button. It is **~6,300 lines across 160 files**, and it
carries four separate jobs:

1. the manual transfer rail (the obvious part),
2. **the only rail that can complete a sale** — the manual one, and the only
   one configured to charge real money on any deployment whose
   `BILLING_PROVIDER` is `d17` (see §5: I could not confirm the production
   value),
3. part of the customer-facing **billing i18n** that the paywall also uses,
4. the **manual activation backstop** — the thing that lets you put someone on
   a plan without a card.

Job 2 is the finding that matters: **the card rail cannot take the sale
today.** The flagship plan (Max) has no card product at all, the one paid plan
that does charge charges nearly double its catalog price, the sale never
reaches the card, and this checkout is in test mode. Details in §3.

So "replace D17 with Dodo" is not a swap of equals — it is replacing a rail
that charges the advertised amount with one that does not, and the work has to
start by fixing Dodo, not by deleting D17.

Replacing it with WhatsApp is cheap and mostly already built.

---

## 1. What D17 actually is, end to end

```
POST /api/checkout {planCode, method:'d17'}
  └ beginCheckout()                  lib/billing/service.ts:480
      └ d17.begin()                  lib/billing/d17.ts:49
          creates/reuses a payments_d17 row (pending_payment, expires_at)
          returns OUR url: /checkout/d17/<subscriptionId>?return=…
/checkout/d17/[subscriptionId]       app/checkout/d17/[subscriptionId]/page.tsx
  instructions + proof form, FR/AR/EN + RTL
  └ POST /api/checkout/d17/proof     app/api/checkout/d17/proof/route.ts
      └ submitD17Proof()             lib/billing/d17-proof.ts:150
          window check, auth-number shape, duplicate guard, rate limit,
          screenshot (magic-byte typed, EXIF-stripped, outside web root),
          review flag, customer + ops email
  (no webhook — D17 has no API)
/admin/d17                           app/admin/(console)/d17/page.tsx
  └ approve → approveD17Payment()    lib/billing/d17-admin.ts:149
      └ applyCallback('d17:<id>:approved')   ← the same idempotent path a
                                               webhook uses
  └ reject  → rejectD17Payment()     reason required, one resubmit allowed
  └ export  → CSV + reconciliation   d17Reconciliation(), d17PaymentsCsv()
```

Optional second reader (the D17 proof agent), still wired but with no runner:

```
GET  /api/agent/d17/queue            service token D17_AGENT_TOKEN
POST /api/agent/d17/verify           └ verifyD17Proof() → scoreVerification()
```

`lib/billing/d17-verify.ts:180` is the load-bearing rule: **the model only
reads, code decides.** Amount mismatch is a hard `fail`; authorization-number
mismatch is `review`, because the reader was measured substituting `0` for `D`
in real receipts.

Automatic approval is gated on `D17_VERIFY_AUTO_APPROVE`, which is **false**
locally and must stay false until two weeks of shadow mode have passed.

---

## 2. Inventory — every file that has to change

### 2a. Delete outright (D17 exists only here)

| Path | Lines |
|---|---|
| `portal/lib/billing/d17.ts` | 269 |
| `portal/lib/billing/d17-config.ts` | 185 |
| `portal/lib/billing/d17-proof.ts` | 395 |
| `portal/lib/billing/d17-admin.ts` | 480 |
| `portal/lib/billing/d17-ratelimit.ts` | 98 |
| `portal/lib/billing/d17-verify.ts` | 339 |
| `portal/lib/billing/d17-verify-service.ts` | 352 |
| `portal/lib/billing/d17-agent-auth.ts` | 96 |
| `portal/lib/email/d17-templates.ts` | 60 |
| `portal/components/d17/` (5 components) | 973 |
| `portal/app/checkout/d17/[subscriptionId]/page.tsx` | 446 |
| `portal/app/api/checkout/d17/proof/route.ts` | 171 |
| `portal/app/api/admin/d17/**` (5 routes) | — |
| `portal/app/admin/(console)/d17/page.tsx` | 92 |
| `portal/app/api/agent/d17/**` (2 routes) | — |
| `portal/scripts/verify-d17.ts` | 758 |
| `portal/tests/d17.test.ts`, `d17-verify.test.ts`, `d17-legibility.test.ts` | 715 |
| `portal/public/images/d17-logo.{png,svg,webp}` | — |
| `data/d17-uploads/` (gitignored evidence) | — |
| `docs/d17-payments.md` | 168 |

### 2b. ⚠ Do NOT delete — but it is named `d17`

`portal/lib/i18n/d17.ts` (401 lines, 258 keys, FR/AR/EN + RTL) is imported by:

- `components/dashboard/paywall-state.tsx` — the plan feature labels, the
  `Choose` CTA, the `Recommended` badge
- `components/dashboard/billing-view.tsx` — billing labels
- `app/checkout/d17/…` — the actual checkout copy

The paywall needs only seven of its 258 keys — `d17.feat_pool_tokens`,
`d17.feat_keys`, `d17.feat_rpm`, `d17.feat_tpm`, `d17.feat_support`,
`d17.plan_choose`, `d17.plan_recommended` — but it imports the whole module.
**Deleting this file breaks the paywall.** It must be split: rename it to
`lib/i18n/billing.ts`, keep the seven plan keys, and let the ~250 checkout
keys go with the page.

### 2c. Edit — billing core

| File | What changes |
|---|---|
| `lib/billing/index.ts` | drop `d17` from `PROVIDERS`; update the file header |
| `lib/billing/types.ts` | `readonly name: 'dev' \| 'dodo'` |
| `lib/billing/service.ts` | 26 refs: the `proof_submitted` check in `planStateFor` (:112-124), `d17PaymentStatus` in `subscriptionBundle` (:247, :418), the `paidD17` orphan guard in `beginCheckout` (:538-556), comments |
| `lib/billing/state.ts` | comments referencing the D17 proof |
| `lib/billing/promo.ts` | the sale is applied **only** in `d17.ts` — must move into `dodo.ts` or it disappears with the rail (see §3d) |
| `lib/api/types.ts` | remove `d17PaymentStatus` from `SubscriptionBundle` |
| `app/api/checkout/route.ts` | `method: z.enum(['dodo'])`, or drop the field |

### 2d. Edit — customer surfaces

| File | Refs | What breaks |
|---|---|---|
| `components/dashboard/payment-method-dialog.tsx` | 18 | the whole rail chooser — with one rail it is a dialog that asks nothing |
| `components/dashboard/billing-view.tsx` | 27 | "Pay with D17 or card" hero card (:424-460), `PendingBanner` (:967+), `d17PaymentStatus` (:152, :398), "the discount is applied when you pay by D17" (:315) |
| `components/dashboard/paywall-state.tsx` | 28 | imports the i18n module (§2b) |
| `components/dashboard/nav.ts`, `app-sidebar.tsx` | 2 | nav copy |
| `app/api/billing/payments/route.ts` | 19 | **reads `payments_d17` only** — the customer's entire payment history. Repoint at `billing_events` or drop the panel |
| `lib/dashboard/format.ts` | 8 | `formatPlanPrice` takes a TND argument; `usdToTnd`/`centsToTnd` exist for D17 |

### 2e. Edit — staff console

| File | What changes |
|---|---|
| `components/admin/admin-sidebar.tsx` | "D17 queue" entry + the waiting badge (:103, :152) |
| `app/admin/(console)/layout.tsx` | `waitingCount = listD17Queue(['proof_submitted'])` (:66-73) |
| `app/admin/(console)/payments/page.tsx`, `payments/[id]/page.tsx` | the D17 ledger and the screenshot link (:107) |
| `lib/admin/payments.ts` | 14 refs — the whole D17 lane, `rail: 'd17'` |
| `lib/admin/financials.ts` | `collectedUsd` **is** D17-verified money (:91-99). With no D17 rows it reads 0 forever |
| `lib/admin/subscriptions.ts`, `customers.ts`, `orgs.ts` | 1 ref each; `grantPlan` (:91) is the manual activation path (see §4) |

### 2f. Edit — jobs

| File | What changes |
|---|---|
| `lib/jobs/expire-subscriptions.ts` | the `UPDATE payments_d17 … 'expired'` statement (:65-96) |
| `lib/jobs/anomaly-alerts.ts` | rejection-farm detection reads `payments_d17` (:77-104) |

### 2g. Edit — marketing, legal, metadata

- `lib/pricing/facts.ts:301` — the "D17 transfer (Tunisia)" comparison row, and
  **two FAQ answers** (:367 "How do I pay from Tunisia?", :371 "Can I pay by
  card on every plan?")
- `app/(marketing)/pricing/page.tsx:88` — "Pay by D17 transfer at La Poste
  anywhere in Tunisia"
- `app/(marketing)/page.tsx:21`, `sign-up/page.tsx:13`, `app/layout.tsx:65-101`,
  `app/manifest.ts:13`, `lib/seo/structured-data.ts:51`
- `components/marketing/pricing-plans.tsx:72,98`, `what-you-get.tsx:76`,
  `pricing-proof.tsx:41` ("D17 verified by a person"),
  `ui/interactive-pricing-component.tsx:263,491`, `lib/content/faq.ts:24`
- `app/(marketing)/terms/page.tsx:51`, `refund-policy/page.tsx:115` (§5 named
  "How refunds are processed, by rail" — a whole D17 paragraph),
  `privacy/page.tsx:45`
- `app/(marketing)/contact/page.tsx:104` — "Payment is D17 or card"

### 2h. Edit — infrastructure

| File | What changes |
|---|---|
| `docker-compose.yml` | 24 `D17_*` env vars across 2 services + the `./data/d17-uploads` mounts (:268-298, :360-375) |
| `.env.example` | the whole "Billing (D17 manual payments)" block (:159-237) |
| `portal/.env.example` | 4 vars |
| `config/Caddyfile` | 4 body-size carve-outs for `/api/checkout/d17/proof` (:212-224, :471-472) |
| `Makefile` | `verify-d17` target (:510), the `data/` rsync exclusion note (:271), the verify-metering messages that tell you to set the box back to `d17` (:536-568) |
| `.gitignore` | 2 blocks for proof screenshots |
| `lib/security/route-policy.ts` | `/api/agent/*` — the only service-token surface (:99-103) |
| `lib/auth/verify-email.ts`, `lib/auth/staff-roles.ts` | comments; the `support` role description says "approve D17 payments" |
| `README.md:254,302,318,347-360`, `docs/ROUTING.md:112,122`, `docs/ux-world-class-plan.md:71` | |

### 2i. Tests and fixtures that will fail

`tests/route-auth.test.ts:122,181` · `tests/routing.test.ts:217` ·
`tests/admin-management.test.ts:32,101,155` · `tests/theme-colors.test.ts:37` ·
`tests/logo-tone.test.ts:10` · `tests/pricing-facts.test.ts:197` ·
`e2e/admin-console.spec.ts:41` · `e2e/api-hardening.spec.ts:89-202` ·
`scripts/cleanup-verify-fixtures.sh` (fixture cleanup keys off `d17-buyer-*`
slugs).

### 2j. Database

`payments_d17` (~30 columns, 6 indexes, a partial unique index) ·
`payments_d17_verifications` (FK, cascade) · the `d17_payment_status` enum ·
migrations `0005, 0007, 0016, 0050, 0054, 0055`.

`subscriptions.provider` is free text, so historical `'d17'` values stay
readable. `payments_d17` is **never** deleted by any code path — the schema
comment at :290 is explicit that operator removal is a status change. Dropping
the tables is therefore a one-way loss of every payment record you have.

---

## 3. The card rail cannot carry the sale today

These are verified against the running code and the live Dodo test-mode API
(`GET /products`). They are not opinions about readiness; they are defects.

### 3a. Zaino Max has no Dodo product — card checkout fails

Migration `0061` does `DELETE FROM plans WHERE code = 'max'` and re-inserts the
row **without `provider_price_id`**; no migration after `0040` sets one. So:

```
POST /api/checkout {"planCode":"max","method":"dodo"}
→ dodo: plan max has no provider_price_id …     lib/billing/dodo.ts:205 → 500
```

Meanwhile `lib/pricing/facts.ts` sells the plan as **Card: Yes** for Max, and
`tests/pricing-facts.test.ts:197` *asserts* that lie. Max is the flagship tier
(1,000 prompts, Fable). If D17 goes, **your best plan has no way to be bought.**

### 3b. Zaino Pro charges $30 for a $16 plan

`plans.price_cents = 1600` (0061), but the mapped Dodo product
`pdt_0NrQQ1TIoKKqZi0k9OVtR` is **"Zaino AI Pro Plan … 3000 USD"** — confirmed
from the live API just now. `dodo.begin()` sends `product_cart` with no price,
so Dodo charges the product's own $30.

A card customer today pays **$30 for a plan advertised at $16** (40 DT). That
is an 87% overcharge, live, and nothing in the repo records the mismatch.

### 3c. Enterprise is a dead button on both rails

`price_cents = 0`, `price_tnd_millimes = 0`, no product id. `planByCode()`
only checks `public`, so:

- **card** → `dodo: plan enterprise has no provider_price_id` → 500
- **D17** → a payment row for **0.000 DT**
  (verified by replicating the arithmetic in `d17.ts:72-81`)

The paywall (`paywall-state.tsx:129`) and the comparison table
(`billing-view.tsx:930`) both render "Choose Enterprise" → this dead end. The
pricing page correctly says "Let's talk", but the dashboard does not.

### 3d. The December sale never reaches the card

`promoView()` is applied in exactly one place — `d17.ts:72`. `dodo.ts` does not
import it. So a card customer pays the product's list price while `/pricing`
prints the discounted dinars and "−20% until 31 December".

In other words: **today the card rail charges more than the page promises, and
the manual rail charges exactly what the page promises.**

### 3e. It is in test mode — at least locally

`DODO_PAYMENTS_ENVIRONMENT=test_mode`, the two product ids I checked are test
ones, and `0040` says in as many words that going live needs a second migration
with live-mode ids plus the environment flipped. On this checkout, the card
rail moves no money. Whether the production box has been flipped is one of the
things I could not see (§5) — but if it had, §3b would have been charging real
cards $30 for a $16 plan, so it is worth checking before anything else.

### 3f. Tunisia *is* accepted — but that is not the same as usable

Dodo's own material lists Tunisia both as a merchant country (KYC based on the
country that issued your ID) and as a payment-acceptance country, with cards,
Apple Pay and Google Pay. So the plumbing is plausible.

What that does **not** settle, and nobody in the repo can: whether a student
without a registered company can pass Dodo's live-mode KYC from Tunisia, and
what fraction of Tunisian retail cards can actually complete an international
recurring charge. The product's own pitch document
(`label-startup/lib/content.js:57-64`) answers the second one in the negative —
"carte d'un proche adossée à un compte en devises" is named as the
*workaround* D17 exists to remove.

That is the real trade: **Dodo is a real card rail for a customer population
that mostly does not have a working international card.** D17 exists precisely
because of that. Deleting it does not delete the problem.

### 3g. The checkout page labels the December sale "Halloween"

`lib/i18n/d17.ts:44,167,288` still carries
`'d17.summary_promo': '🎃 Offre Halloween : −{percent}%'` in all three
languages, and `app/checkout/d17/[subscriptionId]/page.tsx:288` renders it for
whatever the live promotion is. During the December sale a customer on the D17
page sees a Halloween banner on a 20% discount.

Small, but it is the surface a paying customer sits on — and it is a reason
not to leave this page running unchanged.

### 3h. The sale is applied at exactly one line

`promoView()` is called from `lib/billing/d17.ts:72` (the charge), and
`lib/billing/state.ts:122` (the display). No other write path applies a
discount. Delete `d17.ts` and **the December sale stops being applied to
money** — every surface would still print "−20%" while the card charged list
price.

---

## 4. The replacement paths

### Path A — WhatsApp only (cheapest, already 90% built)

The staff console already has everything needed:

- `POST /api/admin/orgs/[id]/grant-plan` → `grantPlan()` in
  `lib/admin/subscriptions.ts:91` — puts an org on any plan immediately,
  computes the period server-side, pushes entitlement to the gateway, writes an
  audit row
- `recordCreditNote()` for the invoice/accounting side
- `expire-subscriptions` lapses a granted period naturally (active → past_due →
  unpaid), and `lib/jobs/anomaly-alerts`, `send-alerts` already exist

**What you build:** a WhatsApp/`wa.me` CTA where the D17 rail chooser was
(`https://wa.me/21656794578` already exists in `zaino-footer.tsx:42` and
`contact/page.tsx:39`), plan copy that says "pay by transfer, we activate by
hand", and the deletions in §2.

**What you lose:** automatic key issuance (today a staff member must run one
admin action per sale), and the payment of record — after the table is dropped
there is no per-payment row, only the audit log and your credit notes.

**What you keep:** the ability to sell to a Tunisian customer without a card,
which is the entire point.

Two traps in this path:

- **`grantPlan()` is not idempotent the way a payment is.** It computes a
  *fresh* period from `now` every call (`lib/admin/subscriptions.ts:110`), so
  granting the same plan twice replaces the window instead of extending it —
  a customer on day 20 gets 30 more. A payment rail dedupes on an event id; a
  button does not.
- **`grantPlan()` writes no `payments_d17` row**, so after the table is gone
  `financials.collectedUsd` reads zero and no report ties revenue to a plan.
  If WhatsApp becomes the rail, the accounting trail is your credit notes or
  nothing.

**Effort:** mostly deletion. The one real piece of work is §2b (splitting the
i18n file) and repointing or removing the payment-history panel (§2d).

### Path B — Dodo only (a project, and D17 cannot be the first thing deleted)

Order matters. Doing this in the wrong order leaves a shop with no working till.

1. Create the Dodo products that match the current catalog: Max at $29,
   Pro at $16 (or keep a "list" product plus a sale and decide how the
   proration story works).
2. Paste their ids into `plans.provider_price_id` in a **new** migration, and
   extend `tests/pricing-facts.test.ts` so a plan without a product can never
   be advertised as "Card: Yes" again.
3. Decide what the sale means for cards: a Dodo discount code, or a second
   product per plan per campaign.
4. Go live: live-mode key, live-mode ids, `DODO_PAYMENTS_ENVIRONMENT=live_mode`
   — as its own deliberate migration, never as a side effect of a bug fix.
5. Only then remove the D17 rail.

**Unresolved before step 4:** Tunisian merchant KYC for an individual, and
whether the customers you actually have can pay by card. Both are questions
for Dodo and for your own invoices, not for this repo.

### Path C — keep both, hide D17 (what I would do)

Leave `payments_d17` and every module in place; remove D17 from the *customer*
surface only. Concretely: drop the `d17` tile from
`payment-method-dialog.tsx`, point the Tunisian CTA at WhatsApp, keep
`/admin/d17` for staff and `grantPlan` for delivery. Cost is a fraction of
either deletion, nothing is destroyed, and the rail can come back the day a
Tunisian customer without a card shows up — which, per §3f, is the likely case.

The table is a record of money you actually took. It is the one thing here
worth being slow about.

---

## 5. What I verified, and what I did not

**Verified by reading the code:** every file and line reference above; the
0.000 DT Enterprise arithmetic; that `promoView` is never called from
`dodo.ts`; that `0061` inserts `max` without a product id; that
`components/dashboard/paywall-state.tsx` imports `lib/i18n/d17`.

**Verified against the live Dodo test-mode API:** the two products exist and
are priced 1500 and 3000 USD; Max has no product. (Read-only `GET /products`
with the deployment's own test key — nothing was created or charged.)

**Verified locally:** `D17_RECEIVER_PHONE` in this checkout is still the
placeholder `+21600000000`, which `d17-config.ts:60` rejects outright (the
prefix rule from the production incident), so `d17.begin()` throws
`D17_RECEIVER_PHONE is not configured` and a D17 checkout **cannot start from
this environment**. `BILLING_PROVIDER=dev` here.

**Not verified — needs you or the box:**

- The production `.env`: whether `BILLING_PROVIDER` is `d17`, `dodo` or `dev`,
  and whether `D17_RECEIVER_PHONE` holds the real merchant number there.
  `Makefile:536-568` and the production memory disagree about this.
- Whether any real customer has ever completed a D17 payment. I could not
  reach the production database from here.
- Whether Dodo will onboard you individually in live mode from Tunisia.
- Any real completion rate for Tunisian cards on a Dodo checkout.
