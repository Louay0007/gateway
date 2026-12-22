-- ══════════════════════════════════════════════════════════════════════
--  0072_drop_dodo_rail.sql — remove the Dodo card rail's remaining state.
--
--  The Dodo Payments rail was deleted from the product on 2026-12-17: the
--  provider module, webhook verification branch, reconciliation job,
--  verification script, tests, docs and logo assets are gone, and
--  BILLING_PROVIDER=dodo now refuses to boot.
--
--  This migration clears what the database still held from that rail:
--
--   1. `plans.provider_price_id` — the test-mode Dodo product ids written by
--      0040 and 0063. With no provider registered, an id left on a plan is a
--      promise of a card checkout that no code can honour. Cleared on every
--      row; the guards in 0040/0063 are historical and stay as written.
--   2. `job_runs.reconcile_dodo` — the runner's lease row seeded by 0058.
--      The job is no longer registered in scripts/jobs.ts; deleting its row
--      keeps the ledger honest.
--
--  WHAT IS KEPT, DELIBERATELY:
--    * historical migrations 0037, 0040, 0046, 0058, 0063 — forward-only
--      ledger, same rule as 0070;
--    * `subscriptions.provider = 'dodo'` on rows sold before the deletion —
--      a fact about how that row was sold;
--    * `audit_log` activation rows and `billing_events` rows — the record of
--      what actually happened;
--    * `plans.price_cents` and `price_tnd_millimes` — independent list prices
--      used by the catalog and invoices regardless of the rail.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Clear the Dodo product mapping from every plan.
UPDATE plans
   SET provider_price_id = NULL,
       updated_at        = now()
 WHERE provider_price_id IS NOT NULL;

-- 2. Remove the reconciliation job's lease row.
DELETE FROM job_runs WHERE name = 'reconcile_dodo';

COMMIT;
