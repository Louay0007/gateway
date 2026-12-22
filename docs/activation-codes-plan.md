# Activation codes — implementation plan

> Status: **IMPLEMENTED — see `docs/activation-codes.md` for the as-built record.**
> After the plan was written: the decisions A–F were taken as the defaults (owner-only
> redeem; optional pre-assignment; codes managed on `/admin/subscriptions`; customer card
> on `/dashboard/redeem`; billing links to it; a code applied during a running paid month
> is refused 409 and stays unused). Two additions surfaced while testing: a pre-existing
> `text = bigint` type bug in the invoice scan (`lib/invoices/data.ts`) was fixed, and the
> redemption wraps the entitlement sync in try/catch so a gateway outage reports
> `syncOk:false` instead of a 500 after the month is already committed.
> Scope: Zaino Pro and Zaino Max **monthly** memberships activated inside the dashboard with a
> one-time code handed out by staff after a WhatsApp sale. Every detail below is grounded in code
> that exists today (file path + symbol), not assumed. Where a decision is needed, it is tagged
> **DECISION**.

---

## 1. What the product does (exact behaviour)

### 1.1 The customer path

1. Customer pays over WhatsApp (existing flow, unchanged). Staff agrees the plan (Pro or Max).
2. Staff goes to `/admin/subscriptions` (or the plan's code list) and clicks **New code** → picks
   **Zaino Pro (monthly)** or **Zaino Max (monthly)** → the server creates **one single-use code**
   and shows it once (e.g. `ZN-PRO-7K2M-9QXD`). Staff copies it into the WhatsApp chat.
3. Customer signs in, opens `/dashboard/redeem` ("Redeem a code", already in the sidebar under
   `navSecondary` in `components/dashboard/nav.ts`).
4. Customer pastes the code → **Activate this month**.
5. The server, in one transaction:
   - checks the code is valid, active, unused, and unused **at redemption time** (`UPDATE … WHERE
     used_at IS NULL` — atomic, so two clicks/concurrent requests cannot both win);
   - creates or updates the org's **one** subscription row (see §3.2) to the code's plan,
     `status = 'active'`, starting **now** (the moment of redemption — "starts when the user
     applies it"), ending after **exactly one month** clamped to the month's last day
     (`addMonthsClamped(now, 1)` — `lib/admin/grant-schema.ts`);
   - writes a `subscription.admin_granted` audit row with `via: 'activation_code'`,
     `codeId`, `codeHint` (last 4 chars), the plan, and the full period;
   - commits, then calls `syncOrganizationEntitlements(orgId, 'activation_code_redeemed')` so the
     gateway limits apply immediately.
6. Dashboard shows "Plan active — renews <date>". The code cannot be used again by anyone.

### 1.2 Hard rules (the spec the tests will pin)

| Rule | How it is enforced |
|---|---|
| Pro or Max **monthly only** | The code's plan id must be `plans.code IN ('pro','max')` **and** `plans.interval = 'month'` at creation time. A code is bound to one plan id. |
| One-time | `activation_codes.used_at IS NULL` is the single atomic `UPDATE … RETURNING`; the unique index on `used_by_organization_id` is redundant with it but documents the invariant. |
| Starts when applied | `current_period_start = now()` at redemption, never at creation. |
| Lasts one month from the start | `periodFor('month', now)` → `addMonthsClamped(now, 1)` (existing helper, already tested for 31 Jan / leap year). |
| One code = one org | After redemption `used_by_organization_id` / `used_by_user_id` are set. |
| Cannot be redeemed anonymously | Route requires `currentUser()` + `requireActiveOrg()` + `requireVerifiedEmail()` — same guards as the existing `POST /api/trial/redeem` (`app/api/trial/redeem/route.ts`). |
| Only the org owner activates | **DECISION A** — default: `roleAtLeast(ctx.role, 'owner')`, matching `POST /api/subscription/change-plan` which refuses non-owners. |
| A code never deletes | No `DELETE` route. `active = false` stops new redemptions (existing trial pattern: `setTrialCodeActive` in `lib/admin/trials.ts`). |
| No plaintext after creation | Only a SHA-256 hash is stored (§3.1); the plaintext is shown **once** in the create response and never returned again. |
| Brute-force resistance | Per-user throttle `rateLimit('activation-code:user:<id>', { max: 10, windowMs: 15 * MINUTE })`; wrong guesses clear on success (`clearLimit`) exactly as logged-in rate limiting does in `app/api/chat/route.ts`. |
| Code = money | Creating a code requires staff role `owner` (like `/api/admin/trials` and plan edits). Reads (`GET`) are `support`. |
| Optional staff claim | A code may be pre-assigned to one account at creation (`assignOrganizationId`, picked from the org picker) — then it can only be redeemed by that org. **DECISION B** — default: optional, default *unassigned*. |

### 1.3 What the admin sees

- **Create** (`POST /api/admin/activation-codes`): body `{ planCode: 'pro' | 'max', count?: 1, assignOrganizationId?: uuid | null }`.
  Default `count = 1`. Response for a fresh code is the **only** time the plaintext is returned:
  `{ codes: [{ id, code: 'ZN-PRO-7K2M-9QXD', planCode, planName, periodLabel: '1 month' }] }`.
  With `count > 1` a single response returns a list (each is one single-use code).
- **List** (`GET /api/admin/activation-codes`): every code, newest first, with
  `planCode`, `status` (`unused | redeemed | void`), `createdAt`, `createdByUsername`,
  `assignedOrgName`, `redeemedByOrgName`, `redeemedAt`, `startsAt`, `endsAt`, `hint` (last 4 of the plaintext, stored, so an operator can recognise the code from the chat: `…9QXD`).
  **Never returns the plaintext or the hash.**
- **Void** (`PATCH /api/admin/activation-codes/[id] { active: false }`): stops an unused code.
  A redeemed code cannot be voided (409: "Already redeemed — use the subscription lifecycle on the
  account instead"). There is no un-redeem; staff fix a wrong redemption with the existing
  `/admin/orgs/[id]` actions (grant / cancel / extend — `components/admin/subscription-lifecycle.tsx`).
- **Redeemers** (`GET /api/admin/activation-codes/[id]/redemptions`): for one redeemed code,
  who used it and when (mirrors `GET /api/admin/trials/[id]/redemptions`).

UI:
- `app/admin/(console)/subscriptions/page.tsx` gets a new section "Activation codes" rendered by a
  new client component `components/admin/activation-code-manager.tsx` (built the same way as
  `components/admin/trial-manager.tsx`: inline dialog, `toast`, `router.refresh()`).
- `app/admin/(console)/orgs/[id]/page.tsx` — the org's redeemed-code history already shows the
  audit row through `recentAudit`; no new query is strictly required, but a `codeHint` in the after
  JSON makes it readable ("Code …9QXD").
- Sidebar: **no new nav entry** under Subscriptions (the list lives there, and the "Trials" page
  stays for campaign trial codes which are a different product). **DECISION C** — default: embed in
  `/admin/subscriptions`; alternative: a dedicated `/admin/activation-codes`.
  If a dedicated page is chosen, add it to `NAV` in `components/admin/admin-sidebar.tsx` and to the
  page list in `tests/admin-management.test.ts` + `tests/admin-login.test.ts` (they assert every
  console page is inside `(console)` and in the nav).

### 1.4 What the customer sees

- `/dashboard/redeem` today is the **trial** page (`getTrialStatus`, `hasRedeemableTrialCode`,
  `RedeemForm` → `POST /api/trial/redeem`, `lib/trial/service.ts`). The onboarding trial
  (`startSignupTrial` in `lib/trial/auto-start.ts`) is a separate flow and has its own campaign codes.
  **DECISION D** — default: `/dashboard/redeem` gets a second card, **"Activate a paid plan"**,
  rendered only when the org has no live paid plan (state `no_subscription`, `canceled`, `unpaid`,
  `trial`/`trialing`). The trial card stays for accounts without a plan; both cards ask for a code
  and both call distinct endpoints (`/api/trial/redeem` stays untouched, new
  `/api/activation-codes/redeem`). This is additive and keeps the 0017 trial system working.
  Alternative: a new page `/dashboard/activate` + nav entry — but that breaks
  `tests/routing.test.ts`'s exact nav lists and duplicates the onboarding destination.
- The new form component `components/dashboard/activation-code-form.tsx`:
  input placeholder `ZN-PRO-XXXX-XXXX`, mono uppercase, same structure as
  `components/trial/redeem-form.tsx` (react-hook-form is not used elsewhere; plain `useState`).
  On success: toast + `router.refresh()` so the bundle reloads and the page shows the active plan.
  Inline error text comes from the API envelope (`error.message`), never a raw code or stack.
- `/dashboard/billing` (`components/dashboard/billing-view.tsx`): a new "Have an activation code?"
  link/button next to the paywall card → `/dashboard/redeem`. **DECISION E** — default: link only;
  no duplicate form on billing (one entry point for the code, matching the "one page per job" rule
  in `dashboard-layout.test.ts`).
- While an active plan exists, the redeem card explains: "Your plan is already active — a code
  activates a new month once the current one ends." A code applied during an active period is
  **DECISION F** — default: **refused with 409** (`active_plan`) so a purchased month is never
  silently swallowed (the existing `grantPlan` replaces the window; a code must not). The customer
  then keeps the code for the renewal and applies it when the period has ended. This matches the
  user's statement "the memberships of this month only".

---

## 2. Data model

### 2.1 Migration `portal/db/migrations/0073_activation_codes.sql` (forward-only)

New tables. Follow the style of `0017_trial_codes.sql` (UUID PKs, `created_at`, indexes) and the
sequence of `0072_drop_dodo_rail.sql` (transaction, header comment explaining what and why).

```sql
CREATE TABLE activation_codes (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id                    UUID NOT NULL REFERENCES plans(id),
  -- SHA-256 hex of the normalised plaintext (upper-case, dashes kept).
  code_hash                  TEXT NOT NULL UNIQUE,
  -- Last 4 chars, for staff to recognise the code in a chat. Never enough to guess.
  hint                       TEXT NOT NULL,
  created_by                 UUID NOT NULL REFERENCES staff_users(id),
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Optional: bind to one account. NULL = first org that redeems.
  assigned_organization_id   UUID REFERENCES organizations(id) ON DELETE SET NULL,
  active                     BOOLEAN NOT NULL DEFAULT TRUE,
  -- Redemption. ALL NULL until used.
  used_at                    TIMESTAMPTZ,
  used_by_organization_id    UUID REFERENCES organizations(id) ON DELETE SET NULL,
  used_by_user_id            UUID REFERENCES users(id) ON DELETE SET NULL,
  -- The period the code opened (written at redemption for easy admin reads).
  period_start               TIMESTAMPTZ,
  period_end                 TIMESTAMPTZ
);
CREATE INDEX activation_codes_plan_idx ON activation_codes(plan_id);
CREATE INDEX activation_codes_unused_idx ON activation_codes(active, used_at) WHERE used_at IS NULL;
CREATE INDEX activation_codes_org_idx ON activation_codes(used_by_organization_id);

-- Exactly one row per redemption; the atomic UPDATE + UNIQUE hash is the guard.
-- No separate redemptions table: the row IS the redemption record (trial_redemptions
-- exists chiefly because trial codes are reusable N times).
```

Rationale for no `activation_code_redemptions` table: each code is used once, so the columns on
the code row are the whole record; a 1:N table would only duplicate it. The audit row
(`subscription.admin_granted`) remains the immutable trail used by invoices and payment history.

**Checks in the migration** (same pattern as 0061 asserts):
- nothing to backfill (new tables); assert the table exists and the two indexes exist.

**No changes** to `plans`, `subscriptions`, `audit_log`, `job_runs`. No new job.

### 2.2 `portal/db/schema.ts`

Add `activationCodes` table after `trialRedemptions` (~line 830) with the same field list, and
`export type ActivationCode = typeof activationCodes.$inferSelect`.

### 2.3 What a redemption writes

In one `db.transaction` (pattern: `redeemTrialCode`, `lib/trial/service.ts` step 7):

1. `UPDATE activation_codes SET used_at = now(), used_by_organization_id = $org,
   used_by_user_id = $user, period_start = $start, period_end = $end
   WHERE code_hash = $hash AND active AND used_at IS NULL
     AND (assigned_organization_id IS NULL OR assigned_organization_id = $org)
   RETURNING id, plan_id` — zero rows → 404/409 (distinct message per reason after a `SELECT`
   on the hash: invalid / void / already used / assigned elsewhere).
2. Resolve the org's subscription row the same way `grantPlan` does
   (`RESOLVE_SUBSCRIPTION` in `lib/admin/subscriptions.ts` — live first, then most recent,
   `FOR UPDATE`). Because only `no_subscription | canceled | unpaid | trialing` is allowed in
   (§1.4 F), either insert the first row or update the existing one **in place**:
   `plan_id, status 'active', current_period_start, current_period_end, cancel_at_period_end=false,
   trial_end=null, daily_quota=false, updated_at=now`. The partial unique index
   `subscriptions_one_live_idx` (0001:141) is kept because the row stays live.
   *Row-level safety*: the transaction holds `FOR UPDATE` on the subscription row, so two
   concurrent code redemptions for the same org cannot both pass the "is there a live paid plan?"
   check.
3. `appendAudit({ actorType: 'user', actorId: userId, organizationId, action: 'subscription.admin_granted',
   targetType: 'activation_code', targetId: codeId,
   before: { planCode, status }, after: { planCode, status: 'active', interval: 'month',
   currentPeriodStart, currentPeriodEnd, via: 'activation_code', codeId, hint } })`.
   *Why `subscription.admin_granted` and not a new action name*: `lib/admin/payments.ts`,
   `lib/admin/orgs.ts`, `lib/invoices/data.ts` all scan exactly
   `('subscription.subscription.activated', 'subscription.admin_granted')`. A new action would
   silently exclude code activations from payment history and invoices. `via: 'activation_code'`
   in `after` is the discriminator; the payments table's `rail` column then reads
   `COALESCE(a.after->>'via', a.after->>'provider', 'manual')` → `activation_code` (one-line change
   in `lib/admin/payments.ts:55`). **This is a deliberate re-use and must be written down in the
   module header**, the same way 0061 documented its reuse of `subscription.admin_granted`.
4. Commit. Then `syncOrganizationEntitlements(orgId, 'activation_code_redeemed')`; a sync failure
   is logged and returned as `syncOk: false`, never rolls back the row — same contract as
   `grantPlan` (comment lines 36–42 of `lib/admin/subscriptions.ts`). The hourly
   `reconcile_entitlements` job repairs it (`lib/jobs/reconcile-entitlements.ts`).

### 2.4 Which status is accepted at redemption

- `no subscription` → insert, `active`.
- `trialing` (the sign-up trial or a campaign trial) → **replace**: the trial ended by starting
  the paid period; `trial_end = null`. The same shape `grantPlan` writes. No refund logic exists
  for a trial.
- `canceled`, `unpaid` → reactivate the same row (the row is the org's history — never deleted,
  per `lib/admin/subscriptions.ts` "removal is a status change, never a DELETE").
- `active` with a current period `>= now()` → **409 `active_plan`** (DECISION F).
- `past_due` with grace (period ended less than `RENEWAL_GRACE_DAYS = 7`, `lib/jobs/expire-subscriptions.ts`)
  → **treat as ended** and allow: `current_period_end < now()`, the customer's month is over; the
  code opens a new month. `past_due` with a future end cannot exist. So the rule is simply based on
  the date: **refuse only when `status = 'active'` and `current_period_end > now()`.**
- `paused` / `incomplete` → not a live paid month; allow like canceled.
- Any org with `organizations.status = 'deleted'` → 403 (`org_not_found`), same as `grantPlan`.

This "refuse only if a paid month is still running" rule is what makes "one code = one month,
starts when applied" true. `expire_subscriptions` flips an active row whose period ended to
`past_due` within 5 minutes (`everyMs: 5 * 60_000`), so the window where `active` has an expired
end is short and is handled by the same date check anyway.

---

## 3. Server code (file list, exact)

| File | Change |
|---|---|
| `portal/db/migrations/0073_activation_codes.sql` | **new** — §2.1 |
| `portal/db/schema.ts` | add `activationCodes` table + type |
| `portal/lib/activation-codes/policy.ts` | **new, pure, no db** — code generation shape, normalisation, hashing, eligibility (`canRedeem(plan)`, `isRedeemablePlanRow`), `periodLabel`. Mirrors `lib/billing/promo.ts` / `lib/admin/grant-schema.ts`: testable without Postgres. |
| `portal/lib/activation-codes/service.ts` | **new** — `redeemActivationCode(userId, orgId, code)`, `createActivationCodes(staffId, input)`, `listActivationCodes()`, `voidActivationCode(staffId, id)`, `codeRedemptions(id)`. Mirrors `lib/trial/service.ts` + `lib/admin/trials.ts`. Imports `addMonthsClamped` from `lib/admin/grant-schema.ts` (do not re-implement month arithmetic). |
| `portal/app/api/activation-codes/redeem/route.ts` | **new** — POST `{ code }`, guards `currentUser` → `requireActiveOrg` → `requireVerifiedEmail` → `roleAtLeast(ctx.role,'owner')` (A) → rate limit; error mapping exactly like `app/api/trial/redeem/route.ts` (`ERROR_MAP` → `jsonError`). |
| `portal/app/api/admin/activation-codes/route.ts` | **new** — GET `support`, POST `owner` (zod body regex like `lib/admin/trial-manager` code regex `/^[A-Z0-9-]{4,36}$/`, plan code `/^[a-z0-9-]+$/`). |
| `portal/app/api/admin/activation-codes/[id]/route.ts` | **new** — PATCH `{ active: boolean }`, `owner`, UUID guard, no DELETE. |
| `portal/app/api/admin/activation-codes/[id]/redemptions/route.ts` | **new** — GET `support`. |
| `portal/components/admin/activation-code-manager.tsx` | **new** — client: table (code hint, plan, status, created by, used by, when), "New code" dialog (plan select Pro/Max monthly, optional org picker), one-time reveal dialog with copy button, Void button. No `<div>`; use Astryx/`components/ui` (see `portal/AGENTS.md`). |
| `portal/app/admin/(console)/subscriptions/page.tsx` | add `<AdminSection title="Activation codes">` with the manager; pass `canOwner` already computed there. |
| `portal/components/dashboard/activation-code-form.tsx` | **new** — client form, `useApi`/`fetch` like `trial/redeem-form.tsx`. |
| `portal/app/(app)/dashboard/redeem/page.tsx` | render the paid-plan card + form when the org has no live paid month; keep the trial card; update lede to mention both. |
| `portal/components/dashboard/billing-view.tsx` | add "Have an activation code?" → `/dashboard/redeem` near the paywall (link only, E). |
| `portal/lib/admin/payments.ts` | `rail` also reads `after->>'via'` → `activation_code`. |
| `portal/lib/i18n/dictionaries.ts` | EN + FR keys in the same commit (`tests/i18n-coverage.test.ts` fails on a single missing key or placeholder drift). Namespace `activationCode.*` and `admin.activationCodes.*`. |
| `portal/lib/invoices/data.ts` | **no change needed** (scan already includes `subscription.admin_granted`; invoice line shows the plan name from `plans`, price from list — matches §5). |
| `portal/lib/security/route-policy.ts` | **no change** — `/api/activation-codes/*` is tenant data → must stay private (and the test `tests/route-auth.test.ts` checks unclassified routes; private is the default). |
| `docs/activation-codes.md` | **new** — operator how-to (create → WhatsApp → customer redeems) + the invariants in this plan. `README.md` Payments section gets a 3-line sub-bullet and a `/admin/subscriptions` row updated in the admin table. |

### 3.1 Code format and hashing (pure module)

- Body: 12 chars from an unambiguous alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no O/0,
  I/1/L — the code is read off a WhatsApp message and typed by hand): e.g. `ZN-PRO-7K2M-9QXD`
  (`ZN-PRO-` + 8 random chars in two groups of four; 32^8 ≈ 1.1e12; with one-time use and a
  10/min/user throttle, guessing is infeasible).
  For Max: `ZN-MAX-…`. The plan prefix is cosmetic; the plan **id** on the row is the authority.
- Normalisation: trim, upper-case, keep dashes. Accept either with or without dashes only if
  trivial — simplest: exact match on the normalised form, and `hint` = last 4 chars of the
  normalised string.
- Storage: `sha256(normalised)` hex, like `keyHashFor` in `lib/keys/policy.ts:141` and the
  reasoning there (we only ever need to answer "is this the code we issued?").
- Shows once: `createActivationCodes` returns `{ id, code }` only for the codes it just minted;
  `listActivationCodes` selects `hint`, never `code_hash`, never plaintext (there is no plaintext column).

### 3.2 Creating vs granting — why not reuse `grantPlan`

`grantPlan` immediately activates an org (period from now). The code flow is deliberately the
opposite: the **admin does not know the org** at sale time, and the **customer chooses when** the
month starts. So the code service has its own write path, but ends in the same non-negotiable call
`syncOrganizationEntitlements()` — the same rule written in `lib/admin/subscriptions.ts` header.
The period math and audit-row shape deliberately match `grantPlan` so `payments.ts`,
`invoices/data.ts`, the admin org detail (`recentAudit`) and the lifecycle queue read code
activations without any change.

---

## 4. API contract (customer + admin)

### 4.1 `POST /api/activation-codes/redeem`

Request `{ "code": "ZN-PRO-7K2M-9QXD" }`. Guards: 401 unauth, 403 no org / unverified email / not
owner, 429 throttle, 400 bad body, 200 success.

```json
200 { "ok": true, "planCode": "pro", "planName": "Zaino Pro",
      "periodStart": "2026-12-22T10:00:00.000Z", "periodEnd": "2027-01-22T10:00:00.000Z",
      "syncOk": true, "message": "Zaino Pro is active until 22 January 2027." }
```

Error envelope (`{ error: { code, message } }` via `jsonError`, codes from `lib/api/errors.ts`):

| Result | HTTP | code |
|---|---|---|
| `invalid_code` (unknown hash) | 404 | `not_found` |
| `code_void` (active=false) | 410 | `gone` |
| `code_used` (used_at not null) | 409 | `conflict` ("This code has already been used.") |
| `assigned_other` (assigned to another org) | 409 | `conflict` |
| `active_plan` (paid month still running) | 409 | `conflict` ("Your plan is active until <date>. Keep this code for your next month.") |
| `org_not_found` / deleted org | 403 | `forbidden` |
| sync failure only | 200 with `syncOk: false` | — |

Never leak *why* a hash is unknown beyond that message (no hint of "exists but used" from the
404 path: the used code is found by hash and answers 409, which reveals only to the holder of a
correct code — acceptable, and the trial route already does the same distinction).

### 4.2 Admin

- `POST /api/admin/activation-codes` body `{ planCode, count?, assignOrganizationId? }` → `owner` → 200 `{ codes: [...] }`.
  - `planCode` must resolve to a row with `code IN ('pro','max') AND interval = 'month'`; otherwise 400
    "Activation codes exist only for Zaino Pro and Zaino Max monthly plans."
  - `count` 1–20 per call (a sale is one code; a batch is a convenience).
  - `assignOrganizationId` optional UUID; must exist and not be deleted; 404 otherwise.
  - audit: `activation_code.created`, `actorId = staff.id`, `after: { planCode, count, ids, assignedOrganizationId }`.
- `GET /api/admin/activation-codes` → `support` → `{ rows: [...] }` (no plaintext, no hash).
- `PATCH /api/admin/activation-codes/[id]` `{ active }` → `owner` → audit `activation_code.voided` / `activation_code.reactivated`; 409 if `used_at` is set.
- `GET /api/admin/activation-codes/[id]/redemptions` → `support` → the single redemption (or empty).

All admin routes: `export const runtime='nodejs'; export const dynamic='force-dynamic';`
`requireStaff(...)` inside the handler (not only in the proxy — see `tests/admin-management.test.ts`
"the route re-checks"). Role checks are asserted in the test matrix.

---

## 5. Money, invoices, history (what the code activation means downstream)

- **Invoices**: `lib/invoices/data.ts` scans `subscription.admin_granted` — a redemption
  produces one row, so `invoice_build` issues a numbered invoice (`ZA-<year>-<n>`) at plan **list
  price** (`plans.price_tnd_millimes`: Pro 40 000, Max 70 000), using the period the redemption
  wrote (`s.current_period_start / end`), `fx_rate` null. It stays true to "invoices are built
  from plan list prices, not the figure agreed in WhatsApp" (`docs/invoices.md`, "What is
  deliberately not here"). No charged amount is stored.
- **Payments page** (`/admin/payments`, `lib/admin/payments.ts`) and the org detail's activation
  table: the row appears with rail `activation_code`.
- **Financials** (`collectedUsd` = activations at list price) counts it like any grant — no change.
- **Webhooks** (`webhook_events` job) emit on plan state change; the plan-change path already does.
- **Promo**: `DECEMBER_PROMO` is display-only; if a discounted sale is agreed in WhatsApp, the
  code still activates the **plan** (list price on the invoice) — the discount is a conversation
  matter, as it already is today.
- **Yearly / Enterprise**: not sellable via code (rule in §1.2). Enterprise is quoted; yearly
  plans don't exist publicly (`interval` month for pro/max). Enforced at creation by the check.

---

## 6. Security and threat model

| Threat | Mitigation |
|---|---|
| Guessing codes | 32^8 space, 10 attempts / 15 min / user (`rateLimit` in `lib/api/ratelimit.ts`, bucket `activation-code:user:<id>`); 401 before any code work. Codes are random `randomBytes` — not sequential. |
| Replay of a used code | Atomic `UPDATE … WHERE used_at IS NULL RETURNING` inside a transaction; second caller sees 0 rows → 409. |
| Double-use through a race | The same atomic UPDATE serialises it; Postgres row lock on `activation_codes` row. |
| Two orgs redeeming simultaneously | Each code is one row; only one UPDATE can win. |
| Code leaked in a chat/screenshot and used by someone else | If `assignOrganizationId` is set at creation, only that org can use it; the plaintext is never shown again after creation; the code shows as redeemed with the org name, so staff see who took it. After a wrong redemption: staff void is impossible (used); support cancels the subscription on the wrong org (`/admin/orgs/[id]` → cancel now) and issues a new code. |
| Staff mistake (wrong plan) | The code row binds a plan id at creation; the reveal dialog names the plan and the monthly interval; the customer sees the plan name in the success message. |
| Prompt/secret in logs | The plaintext code appears only in the create response; `log.info('activation code redeemed', { orgId, codeId })` — never the code. `code_hash` never logged. |
| Anonymous probing | The route is not in `PUBLIC_API` (`lib/security/route-policy.ts`) → proxy requires a session; handler re-checks. `tests/route-auth.test.ts` will classify it as private automatically, and the e2e `api-hardening.spec.ts` gets a block mirroring the `/api/trial/redeem` one (401 + envelope). |
| Staff below `owner` creating codes | POST/PATCH `requireStaff('owner')`; `tests/admin-management.test.ts` matrix entry. |
| Tenant isolation | `organizationId` always from `requireActiveOrg()`, never from the request body. |
| Code shown to other orgs | The redeem response has no org names; the admin list is staff-only. |

---

## 7. Edge cases and decisions to confirm

| # | Case | Default (this plan) | Alternative |
|---|---|---|---|
| A | Who in the org can redeem | **owner** only (`roleAtLeast(ctx.role,'owner')`) | any member — one-line change; new risk: a `developer` spends the owner's code |
| B | Pre-assign code to an org | optional at creation; **unassigned by default** | always required |
| C | Where admin manages codes | section on `/admin/subscriptions` | dedicated `/admin/activation-codes` page + nav entry |
| D | Customer page | `/dashboard/redeem` gains a "paid plan" card; trial card unchanged | new `/dashboard/activate` page |
| E | Redeem form on billing | link from billing to redeem only | inline form in billing dialog |
| F | Code applied while a paid month is running | **refuse 409** — keep code for next month | stack (+1 month on top of current end) — contradicts "this month only", so not default |
| G | A sign-up trial is running when the code is used | trial ends now; paid month starts | wait until trial ends — needs a deferred-activation queue; not default |
| H | Batch creation (`count`) | allowed 1–20 | single only |
| I | Void a redeemed code | impossible | — |
| J | `past_due` with past period | allowed (the month is over) | require staff grant |
| K | Same org uses a second code next month | allowed | — |
| L | Codes for Pro→Max mid-month | refused by F (first code's month runs); customer applies Max code when the Pro month ends | — |

Months are computed in UTC with the month-end clamp (`addMonthsClamped` — 31 Jan → 28/29 Feb,
31 Mar → 30 Apr, already covered by `tests/admin-grant-plan.test.ts`). The dashboard renders
dates in UTC (existing `timeZone: 'UTC'` in `billing-view.tsx`). Changing the window starts **at
the redemption instant**, not at Tunis midnight — "starts when the user applies it".

---

## 8. Testing and proof (every layer, with the real commands)

The repo's conventions are explicit: pure logic is unit-tested; SQL is proven by a `verify-*`
script against a real Postgres (see `scripts/verify-grant.ts` header for why mocks are not
enough); UI source shape is asserted by source tests; the browser is exercised with Playwright
when a stack is up.

### 8.1 Unit (vitest, no db)

New `portal/tests/activation-codes.test.ts`:
- code shape: `ZN-PRO-XXXX-XXXX`, alphabet excludes `O 0 I 1 L`; normalisation (trim/upper) and
  `hint` = last 4; two calls never collide (randomBytes).
- `isRedeemablePlanRow`: pro/month true; max/month true; enterprise false; a monthly trial plan
  false; a yearly plan false.
- `periodFor` month arithmetic is imported, not re-tested (already in `admin-grant-plan.test.ts`).
- expiry/used/assignment state machine: a pure `decideRedemption({code, now, sub, org})` returns
  one of `ok | invalid | used | void | assigned_other | active_plan` — every branch asserted with a
  table (mirrors `tests/admin-grant-plan.test.ts` style).

Source assertions (add to `portal/tests/activation-codes.test.ts` or a new file, same style as
`tests/admin-management.test.ts`):
- `app/api/activation-codes/redeem/route.ts` contains `requireVerifiedEmail`, `requireActiveOrg`,
  `roleAtLeast(ctx.role, 'owner')`, `rateLimit`.
- no route file contains `.delete(activationCodes)` / `DELETE FROM activation_codes`.
- `lib/activation-codes/service.ts` contains `syncOrganizationEntitlements` and
  `subscription.admin_granted` and `FOR UPDATE`.
- `app/api/admin/activation-codes/route.ts` contains `requireStaff('owner')` (POST) and
  `requireStaff('support')` (GET); `[id]/route.ts` contains `requireStaff('owner')`.
- `lib/admin/payments.ts` reads `after->>'via'`.

Existing tests that will need updating only if they enumerate routes/pages — they must be run to
confirm:
- `tests/route-auth.test.ts` — walks `app/**/route.ts`; the new routes are private → no list edit
  unless a public one is added (none).
- `tests/admin-management.test.ts` — add the new admin route rows to its `routes` matrix and the
  page (if C is a new page).
- `tests/i18n-coverage.test.ts` — every new `t('activationCode.*')` key in EN+FR.
- `tests/dashboard-layout.test.ts` — `app/(app)/dashboard/redeem/page.tsx` and the new form must
  follow: no `<h1>`, no `<h2 className="text-xl …">`, no title in `PageHeader`, no duplicated
  utility classes.
- `tests/routing.test.ts` — unchanged if D default (same nav hrefs).

### 8.2 Integration against a real database — `scripts/verify-activation-codes.ts` (+ `make verify-activation-codes`)

Same harness as `scripts/verify-grant.ts` (`check()`, namespaced `smoke-activation-code` orgs,
cleanup on exit; no `litellmTeamId` so sync short-circuits its HTTP and proves the DB half).
Sections:

1. create code as owner for `pro` month → row exists, `code_hash` = sha256(plaintext), `hint`
   matches, plaintext absent from the DB row (SELECT and grep).
2. redeem by a bare org (no subscription): row is `active` on pro, `current_period_start` ≈ now
   (± 2 s), `current_period_end` = `addMonthsClamped(start, 1)`, `trial_end` null,
   `daily_quota` false, `cancel_at_period_end` false, exactly one subscription row,
   entitlement row `synced` with the pro plan code, audit row `subscription.admin_granted` with
   `after.via = 'activation_code'`, code `used_at` set, `used_by_organization_id` = org.
3. same code again (second org) → 409 `code_used`; no new subscription on the second org.
4. a different unused code on an org with a running paid month → 409 `active_plan`; code still
   unused (`used_at IS NULL`) — prove the refusal does not burn the code.
5. voided code → 410; reassigned/assigned code to org A, redeemed by org B → 409.
6. invalid hash → 404.
7. `cancelSubscription(now)` on the first org, then a new code redeems → same row reactivated
   (no second row, id unchanged).
8. monthly clamp: with a fixed clock injected into the pure function (the script asserts the
   helper, the unit test covers 31 Jan/leap; here prove the written value equals
   `addMonthsClamped(start,1)`).
9. invoice: `issueInvoices(1, <audit id>)` issues a numbered invoice whose period equals the
   redemption period and total = plan list price (`40 000` millimes for pro) — reuse the invoice
   assertion style of `tests/invoice-integration.test.ts`.
10. payments history: `listCardPaymentHistory` includes the org with rail `activation_code`.
11. double redemption race: two concurrent `redeemActivationCode` on the same code → exactly one
    ok, one `code_used`; the org has one subscription row.
12. `pro` and `max` plans only: creating with `enterprise` → validation error; with `trial` →
    validation error.

Runs like:
```
$(COMPOSE) run --rm --no-deps jobs node --experimental-transform-types \
  --import ./scripts/register-ts-resolve.mjs scripts/verify-activation-codes.ts
```
This needs the Docker stack (`make up` + `make db-migrate`). **The Docker daemon is not running
on this machine right now** (checked: `docker ps` → colima socket refused), so this script is the
first thing to run after the stack is up; it is not yet executed.

### 8.3 Browser (Playwright)

- `e2e/api-hardening.spec.ts`: add a `test.describe('activation code redeem', …)` block mirroring
  the trial one: anonymous POST → 401 envelope; malformed body → 400 validation when signed in.
  (The helper `signIn(page)` returns a `request` bound to the session cookie.)
- `e2e/admin-console.spec.ts`: add `'opening the Subscriptions page shows Activation codes'` — only
  if staff credentials are set (pattern already in the file: `test.skip(!STAFF_PASSWORD)`).
- The full customer flow (create → copy → redeem → dashboard shows active, billing shows
  "Renews <date>") is covered by the `verify-activation-codes.ts` DB proof + a source-asserted
  UI test; a Playwright customer test would need two seeded accounts and a staff account — the
  existing e2e suite has no such fixture (`playwright.config.ts` comment: "Anything behind auth
  needs a seeded session, which is a fixture this project does not have yet").

### 8.4 Commands to run and report (in this order)

```
cd portal && npm run typecheck          # 0 errors
cd portal && npm test                   # all pass (expect the existing count + the new file)
cd portal && npm run build              # Next build, astryx doctor on the built dir
npx astryx doctor --built .next/standalone   # per portal/AGENTS.md (if the build emits it)
make verify-config                      # if any config touched (none planned)
make verify-grant                       # unchanged flow still green (sanity)
make verify-activation-codes            # the new proof — requires stack + migration
make e2e                                # Playwright (needs seeded accounts + stack)
```
Plus `git status` / `git diff --stat` in the handoff. **No push, no deploy, no production
migration without CEO written approval** — the migration 0073 goes live only with the deploy.

---

## 9. Implementation order (smallest correct slices)

1. **Migration + schema** (`0073_activation_codes.sql`, `db/schema.ts`) — pure DDL, no callers.
2. **Pure policy module** (`lib/activation-codes/policy.ts`) + its unit test → red/green on the
   state table without any DB.
3. **Service** (`lib/activation-codes/service.ts`) — create/list/void/redeem — plus
   `verify-activation-codes.ts` run against the local DB; iterate until every check passes.
4. **Customer API + form + redeem page card** (guards, throttle, i18n keys, `activation-code-form.tsx`,
   `redeem/page.tsx`, billing link).
5. **Admin API + manager component + `/admin/subscriptions` section**; update the existing
   route-matrix and i18n tests.
6. **Payments rail discriminator** (`after->>'via'`) + confirm invoice scan picks the row up.
7. **Docs**: `docs/activation-codes.md`, README Payments sub-bullet, admin table row.
8. **Full verification sweep** (§8.4), fix what fails, then handoff for review.

Estimated size: ~1 migration, ~2 backend modules, ~5 route files, ~3 UI files, ~1 proof script,
~1 test file, doc + i18n. No job, no cron, no plan/quota/pricing change, no secret.

---

## 10. Open questions for the CEO (must be answered before step 4 onward)

1. **A** — Can only the account owner redeem, or any member?
2. **B** — Should a code be pre-assigned to a specific account at creation (stronger, slightly
   more clicks), or free for any account (default)?
3. **C/D/E/F** — Where the admin page lives, which page the customer uses, the billing link, and
   whether a code used early stacks or is refused (default: refuse and keep it for next month).
4. **Batch** — is "one code per WhatsApp sale" enough, or do you want a batch generator now?
5. **Invoice wording** — the invoice prints the plan list price, not the amount you agreed on
   WhatsApp; keep that (current rule), or add an optional "amount agreed" field staff types in
   when creating the code (that becomes a stored charge amount — a billing-logic change that
   needs explicit approval).
