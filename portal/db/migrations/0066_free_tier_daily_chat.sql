-- ══════════════════════════════════════════════════════════════════════
--  0066_free_tier_daily_chat.sql — the free tier, and its daily chat meter.
--
--  THE MODEL THIS INTRODUCES
--
--    free        0 DT   30 chat messages a day, fast + smart, no API keys
--    pro        40 DT   unlimited chat, 500 API prompts a month
--    max        70 DT   unlimited chat, 1,000 API prompts a month
--    enterprise  —      unlimited chat, negotiated API prompts
--    trial       —      50 prompts across chat + API (unchanged)
--
--  WHY A DAILY TABLE. The paid meters are monthly and counted by scanning
--  `usage_records` (COUNT DISTINCT prompt_id, 0059). A per-user DAILY
--  allowance cannot be a scan: two concurrent sends must not both pass the
--  last slot, so it needs an atomic reserve-then-refund row keyed by
--  (user, day). `assistant_daily_spend` (0065) is the proven shape.
--
--  THE DAY IS TUNIS TIME. Tunis is UTC+1 year-round (no DST), so shifting
--  the clock +60 minutes and taking the date is exact — the same reasoning
--  `lib/entitlements/quota.ts` uses for the token windows. A UTC date would
--  reset a Tunis user's allowance at 01:00, which is not "midnight" to them.
--
--  THE FREE PLAN IS public = FALSE ON PURPOSE. `listPlans()` filters on
--  `public` and feeds the CHECKOUT — a free row there would render a button
--  with no `provider_price_id` that 500s. The marketing /pricing page reads
--  the free tier from `PLAN_FACTS` (`FREE_TIER`), not from the catalog. So
--  the row exists for the runtime wall, and no chooser offers to "buy" it.
--
--  `chat_daily_limit` is the published number's database twin. 0 means "no
--  daily chat cap" (every paid plan and the trial); 30 on `free`. The page
--  quotes `CHAT_DAILY_FREE` from lib/pricing/facts.ts and
--  tests/free-tier-plan.test.ts fails if this row and that constant differ.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. The daily chat meter ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chat_daily_usage (
  user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- The Tunis calendar day, written by lib/chat/daily-quota.ts as
  -- (now() AT TIME ZONE 'UTC' + interval '60 minutes')::date.
  day        date        NOT NULL,
  messages   integer     NOT NULL DEFAULT 0 CHECK (messages >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);

-- One row per user per day, so this index serves the "who is active today"
-- and retention sweeps; the PK already covers the per-user read.
CREATE INDEX IF NOT EXISTS chat_daily_usage_day_idx ON chat_daily_usage (day);

-- ── 2. The plan column ────────────────────────────────────────────────
-- ADDITIVE: the deploy runs migrations BEFORE the rebuild, so the column
-- exists before the new image queries it, and the OLD image never declares
-- it (so it never selects it). This is the safe direction; the subtractive
-- one is what migrations-pending/ exists for.
ALTER TABLE plans ADD COLUMN IF NOT EXISTS chat_daily_limit integer NOT NULL DEFAULT 0;

-- ── 3. The free plan row ──────────────────────────────────────────────
-- DELETE-then-INSERT: `plans.code` is UNIQUE (0001), so an ON CONFLICT
-- would work, but replacing the row wholesale keeps a re-run idempotent and
-- avoids a half-updated free tier. No subscription references `free` — a
-- free account is the ABSENCE of a subscription — so a delete is safe.
DELETE FROM plans WHERE code = 'free';

INSERT INTO plans (
  code, name, description, public, sort_order,
  price_cents, price_tnd_millimes, interval,
  included_spend_cents, overage_markup_bps, hard_cap_cents,
  rpm_limit, tpm_limit, max_concurrent_requests,
  max_keys, rate_multiplier_bps,
  models, trial_days, features,
  token_limits, prompt_limits, chat_daily_limit
) VALUES (
  'free', 'Free',
  'Thirty messages a day on Fast and Smart. No card, no API keys.',
  -- NOT public: this row is the runtime wall, never a thing to check out.
  FALSE, 0,
  0, 0, 'month',
  0, 3000, NULL,
  60, 200000, 4,
  -- No API keys on free (the decision): 0, not 1.
  0, 13000,
  ARRAY['fast','smart'], 0,
  '{"history_days":30,"exports":false}'::jsonb,
  -- A CEILING, not a pool the customer sees. 0061's guard reads an empty
  -- map as UNLIMITED, which for a free tier is the most expensive possible
  -- mistake, so this is deliberately non-empty. 3M weighted units is far
  -- above what 30 smart messages a day can reach, so it never fires in
  -- normal use — it is the catastrophe stop behind a misbehaving counter.
  '{"smart": 3000000}'::jsonb,
  -- No monthly prompt wall: the DAILY counter is the free tier's wall.
  '{}'::jsonb,
  30
);

-- ── 4. Guards ─────────────────────────────────────────────────────────
DO $$
DECLARE
  bad text[];
  n integer;
BEGIN
  -- The metre exists, with the columns the code reads by name.
  IF to_regclass('public.chat_daily_usage') IS NULL THEN
    RAISE EXCEPTION 'chat_daily_usage table is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'chat_daily_usage' AND column_name = 'messages'
  ) THEN
    RAISE EXCEPTION 'chat_daily_usage.messages is missing';
  END IF;

  -- The plans column exists and is NOT NULL.
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'plans' AND column_name = 'chat_daily_limit'
  ) THEN
    RAISE EXCEPTION 'plans.chat_daily_limit is missing';
  END IF;

  -- Exactly one free row, non-public.
  SELECT count(*) INTO n FROM plans WHERE code = 'free';
  IF n <> 1 THEN
    RAISE EXCEPTION 'expected exactly one free plan row, found %', n;
  END IF;
  IF (SELECT public FROM plans WHERE code = 'free') THEN
    RAISE EXCEPTION 'the free plan must be non-public (it is not purchasable)';
  END IF;

  -- Free is the ONLY plan with a daily chat cap, and it has none of the
  -- paid levers: zero price, zero keys, a real token ceiling.
  SELECT array_agg(code ORDER BY code) INTO bad
    FROM plans WHERE chat_daily_limit > 0;
  IF bad IS DISTINCT FROM ARRAY['free'] THEN
    RAISE EXCEPTION 'chat_daily_limit must be set on free and nowhere else, found %', bad;
  END IF;
  IF (SELECT chat_daily_limit FROM plans WHERE code = 'free') <> 30 THEN
    RAISE EXCEPTION 'free chat_daily_limit must be 30, found %',
      (SELECT chat_daily_limit FROM plans WHERE code = 'free');
  END IF;
  IF (SELECT max_keys FROM plans WHERE code = 'free') <> 0 THEN
    RAISE EXCEPTION 'the free plan must allow zero API keys';
  END IF;
  IF (SELECT price_tnd_millimes FROM plans WHERE code = 'free') <> 0
     OR (SELECT price_cents FROM plans WHERE code = 'free') <> 0 THEN
    RAISE EXCEPTION 'the free plan must be priced at zero';
  END IF;
  IF COALESCE((SELECT SUM(value::bigint) FROM plans p, jsonb_each_text(p.token_limits)
                WHERE p.code = 'free'), 0) = 0 THEN
    RAISE EXCEPTION 'the free plan has no token ceiling (reads as UNLIMITED)';
  END IF;

  -- Paid plans and the trial carry NO daily chat cap: their chat is
  -- unlimited, and their meter is the monthly prompt wall (or the trial's
  -- 50 prompts).
  SELECT array_agg(code ORDER BY code) INTO bad
    FROM plans
   WHERE code IN ('pro','max','enterprise','trial')
     AND chat_daily_limit <> 0;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'paid/trial plans must not have a daily chat cap: %', bad;
  END IF;

  -- The three sellables are untouched by this migration.
  IF (SELECT count(*) FROM plans WHERE public) <> 3 THEN
    RAISE EXCEPTION 'expected exactly 3 public (sellable) plans, found %',
      (SELECT count(*) FROM plans WHERE public);
  END IF;
END $$;
