# Activation codes — as built

Single-use codes that start **one month** of Zaino Pro or Zaino Max (monthly),
sold over WhatsApp and applied by the customer at `/dashboard/redeem`.

The design rationale lives in `docs/activation-codes-plan.md`. This file is the
operator's record of what shipped and how to verify it.

## The flow

1. Staff sells a plan over WhatsApp.
2. `/admin/subscriptions` → **Activation codes** → **New code** → pick **Zaino
   Pro** or **Zaino Max (monthly)**, optionally *Reserved for* one account →
   the server creates the code and shows it **once** (e.g. `ZN-PRO-7K2M-9QXD`).
3. Staff copies the code into the chat.
4. The customer (account **owner**, verified email) signs in, opens
   `/dashboard/redeem` and pastes the code → **Activate this month**.
5. The server, in one transaction: locks the code row and the org's
   subscription row, checks the pure verdict (`lib/activation-codes/policy.ts`),
   claims the code with `UPDATE activation_codes SET used_at = now() … WHERE
   used_at IS NULL` (single use, race-safe), writes the org's **one**
   subscription row `active` on the plan for `[now, addMonthsClamped(now, 1)]`,
   commits. Then syncs entitlements (`syncOrganizationEntitlements`) and writes
   one audit row.

## The rules

| Rule | Where it lives |
|---|---|
| Zaino Pro / Zaino Max, **monthly** only | `isRedeemablePlan()` in `policy.ts` — checked at creation and again at redemption |
| Single use | atomic `UPDATE … WHERE used_at IS NULL RETURNING` in `service.ts` redemption transaction |
| Starts when applied | `current_period_start = now()` at redemption (never at creation) |
| One month, clamped | `periodFor('month', now)` → `addMonthsClamped` (`lib/admin/grant-schema.ts`) |
| Stored as hash only | `code_hash = SHA-256(normalised)`; `hint` = last 4 chars; plaintext returned once |
| Reserved org / void / active plan | `decideRedemption()` in `policy.ts`; a paid month still running → 409 `active_plan`, code stays unused |
| One row per org | mutate the org's subscription row in place (`grantPlan` pattern), never a second live row |
| Owner only, verified email, 10/min | `app/api/activation-codes/redeem/route.ts` |
| Money / invoice record | audit `subscription.admin_granted` with `after.via='activation_code'`, `after.codeId`, `after.hint` |
| Never delete | void = `active=false`; a redeemed code cannot be voided |

## Where everything is

| File | Purpose |
|---|---|
| `portal/db/migrations/0073_activation_codes.sql` | `activation_codes` table + indexes (applied) |
| `portal/db/schema.ts` | `activationCodes` table, `ActivationCode` type |
| `portal/lib/activation-codes/policy.ts` | pure: format, hashing, eligibility, state machine, month window |
| `portal/lib/activation-codes/service.ts` | create / list / void / redeem / redemptions / `livePaidMonthEnd` |
| `portal/app/api/activation-codes/redeem/route.ts` | customer redeem (`POST`) |
| `portal/app/api/admin/activation-codes/route.ts` | `GET` (support) list, `POST` (owner) create 1–20 codes |
| `portal/app/api/admin/activation-codes/[id]/route.ts` | `PATCH` (owner) void / reactivate; no DELETE |
| `portal/app/api/admin/activation-codes/[id]/redemptions/route.ts` | `GET` (support) who redeemed |
| `portal/components/admin/activation-code-manager.tsx` | admin table + create dialog + one-time reveal |
| `portal/app/admin/(console)/subscriptions/page.tsx` | hosts the manager under **Activation codes** |
| `portal/components/dashboard/activation-code-form.tsx` | customer form |
| `portal/app/(app)/dashboard/redeem/page.tsx` | activation card + existing trial card; paid-month copy |
| `portal/components/dashboard/billing-view.tsx` | "Paid on WhatsApp? → Redeem a code" link when no plan |
| `portal/lib/admin/payments.ts` | `rail` reads `after->>'via'` → `activation_code` |
| `portal/lib/invoices/data.ts` | invoice scan includes the redemption (and `a.id::text` fix) |
| `portal/lib/invoices/email.ts` | mails the activation-code invoice PDF once (`emailed_at`, attempts cap 3; migration 0074) |
| `portal/lib/invoices/email-message.ts` | pure email wording: number, plan, period, total, code method/reference, billing link |
| `portal/tests/activation-codes.test.ts` | 21 pure + source-guard tests |
| `portal/tests/invoice-email.test.ts` | email content + pipeline wiring tests |
| `portal/scripts/verify-activation-codes.ts` | live-DB proof (66 checks); `make verify-activation-codes` |
| `portal/scripts/fake-agentgateway-admin.mjs` | only used by the proof when no gateway admin API is up |
| `portal/e2e/api-hardening.spec.ts` | anonymous 401 / bad-body 400 for `/api/activation-codes/redeem` |

## Verify

```bash
cd portal && npm run typecheck && npm test && npm run build
npx astryx doctor --built .next/standalone     # pass: 24, warn: 3, fail: 0
make verify-config
make db-migrate                                 # applies 0073, 0074
make verify-activation-codes                    # 66 checks against Postgres
```

## Deliberately not done

- No `DELETE` route: a code row is history once used; unused codes are voided.
- No amount stored (invoices use plan list price — same rule as every grant).
- No automatic refund / un-redeem: fix a wrong redemption with the existing
  subscription lifecycle on `/admin/orgs/[id]` (cancel / extend) and issue a
  new code.
- Not in `PUBLIC_API` (`lib/security/route-policy.ts`): the redeem route is
  tenant data → session required.
