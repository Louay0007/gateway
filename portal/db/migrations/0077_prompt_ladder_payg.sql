-- ══════════════════════════════════════════════════════════════════════
--  0077_prompt_ladder_payg.sql — Pro 1,000, Max 2,000, plus pay-as-you-go.
--
--  THE LADDER, after this migration
--
--    code        DT/month  prompts  models                            keys
--    pro             40    1,000    fast, smart, frontier + retrieval  5
--    max             70    2,000    + fable                            10
--    enterprise       —    contract  all four                         100
--
--  WHY THE NUMBERS DOUBLED. 0061 sold 500 / 1,000. The founder's decision
--  (2026-12-30) is 1,000 / 2,000 at the SAME prices: the per-prompt price
--  falls, the upgrade stays rational, and the pay-as-you-go packs below
--  (all priced above the subscription rate) become the only way to buy
--  prompts at a premium — which is the point of a top-up.
--
--    Pro      40 DT / 1000 = 0.040 DT per prompt
--    Max       70 DT / 2000 = 0.035 DT per prompt
--
--  PAY-AS-YOU-GO. A customer who finishes the month's prompts can buy a
--  pack over WhatsApp; staff grant it from the console and the wall adds
--  it to the plan allowance until the period ends. Packs live in
--  `lib/payg/policy.ts` (the single source of truth for prompts and price);
--  this table only records what was granted, when, and by whom.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. Zaino Pro: 1,000 prompts a month ────────────────────────────────
UPDATE plans SET
  description         = 'Fast, Smart and Frontier with retrieval — 1,000 prompts a month.',
  prompt_limits        = '{"all": 1000}'::jsonb,
  updated_at           = now()
 WHERE code = 'pro';

-- ── 2. Zaino Max: 2,000 prompts a month ───────────────────────────────
UPDATE plans SET
  description         = 'Every model including Fable — 2,000 prompts a month.',
  prompt_limits       = '{"all": 2000}'::jsonb,
  updated_at          = now()
 WHERE code = 'max';

-- ── 3. prompt_topups — the pay-as-you-go ledger ──────────────────────
--
--  One row per granted pack. `prompts` and `price_tnd_millimes` are
--  SNAPSHOTS of the pack at grant time, so a later price change never
--  rewrites what a customer paid. `expires_at` is the period end at grant
--  time: a top-up belongs to the month it was bought in and never leaks
--  into the next one. The wall sums `prompts` over rows with
--  `status = 'active'` and `expires_at > now()`.
--
--  `granted_by` is the staff user who confirmed the WhatsApp payment.
--  `organization_id` is the account the prompts belong to.
CREATE TABLE IF NOT EXISTS prompt_topups (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  prompts            INTEGER NOT NULL CHECK (prompts > 0),
  price_tnd_millimes  INTEGER NOT NULL CHECK (price_tnd_millimes > 0),
  status             TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'void')),
  granted_by         UUID NOT NULL REFERENCES staff_users(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at         TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS prompt_topups_org_idx
  ON prompt_topups (organization_id, expires_at);

-- ── 4. Guards ─────────────────────────────────────────────────────────
DO $$
DECLARE
  n integer;
BEGIN
  IF (SELECT (prompt_limits->>'all')::bigint FROM plans WHERE code = 'pro') <> 1000 THEN
    RAISE EXCEPTION '0077: Zaino Pro must carry 1,000 prompts';
  END IF;
  IF (SELECT (prompt_limits->>'all')::bigint FROM plans WHERE code = 'max') <> 2000 THEN
    RAISE EXCEPTION '0077: Zaino Max must carry 2,000 prompts';
  END IF;
  IF (SELECT price_tnd_millimes FROM plans WHERE code = 'pro') <> 40000 THEN
    RAISE EXCEPTION '0077: Zaino Pro must be 40 DT';
  END IF;
  IF (SELECT price_tnd_millimes FROM plans WHERE code = 'max') <> 70000 THEN
    RAISE EXCEPTION '0077: Zaino Max must be 70 DT';
  END IF;
  -- Max must stay the better deal per prompt, or the upgrade is irrational.
  IF (70000.0 / 2000) >= (40000.0 / 1000) THEN
    RAISE EXCEPTION '0077: Zaino Max (%.3f DT/prompt) is not cheaper than Pro (%.3f)',
      70000.0 / 2000, 40000.0 / 1000;
  END IF;
  IF to_regclass('public.prompt_topups') IS NULL THEN
    RAISE EXCEPTION '0077: prompt_topups was not created';
  END IF;
  SELECT count(*) INTO n FROM pg_indexes
   WHERE tablename = 'prompt_topups' AND indexname = 'prompt_topups_org_idx';
  IF n <> 1 THEN
    RAISE EXCEPTION '0077: prompt_topups_org_idx missing';
  END IF;
END $$;
