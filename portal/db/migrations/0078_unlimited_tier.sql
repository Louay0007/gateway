-- ══════════════════════════════════════════════════════════════════════
--  0078_unlimited_tier.sql — Zaino Unlimited: $80–$130/month, no prompt cap.
--
--  THE LADDER, after this migration
--
--    code        DT/month      prompts  models              keys
--    pro             40    1,000    fast, smart, frontier  5
--    max             70    2,000    + fable             10
--    unlimited  200–325  unlimited  all four             25
--    enterprise       —    contract  all four             100
--
--  WHY A RANGE. The founder's charge for the unlimited service is a band,
--  $80–$130 a month (200–325 DT at the 2.5 DT/$ the Pro card already uses),
--  not one number: the entry price is what the row stores, the top of the
--  band is what the card prints beside it. `price_cents` / `price_tnd_millimes`
--  hold the ENTRY ($80 / 200 DT); the range lives in the facts module
--  (`priceUsdMaxCents` / `priceTndMaxMillimes`), which is where the card reads
--  it from. A single stored price would have forced the card to invent the
--  other end.
--
--  WHY `prompt_limits = '{}'`. An empty map is how "no prompt wall" is
--  expressed (Enterprise, 0061): the wall reads `prompt_limits->>'all'`,
--  finds nothing, and leaves the account alone. Unlimited is therefore not
--  a bigger number — it is the absence of the number, which is what the
--  customer bought. `token_limits` is empty for the same reason: no token
--  ceiling either. Chat was already unlimited on every paid plan (0066).
--
--  ECONOMICS. The supplier cost is a fixed 200 DT a month, so one Unlimited
--  account at the entry price covers it alone. At 100 accounts with 10% on
--  Unlimited (average 262.5 DT), MRR rises from 5,125 DT (the Pro/Max mix)
--  to about 7,238 DT — the tier is upside, not a replacement for the ladder.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. Zaino Unlimited ──────────────────────────────────────────────
-- DELETE-then-INSERT, as 0061 did for Max: `plans.code` has no UNIQUE
-- constraint, so ON CONFLICT has nothing to conflict on, and re-running the
-- file must replace the row rather than fail or duplicate it.
DELETE FROM plans WHERE code = 'unlimited';

INSERT INTO plans (
  code, name, description, public, sort_order,
  price_cents, price_tnd_millimes, interval,
  included_spend_cents, overage_markup_bps, hard_cap_cents,
  rpm_limit, tpm_limit, max_concurrent_requests,
  max_keys, rate_multiplier_bps,
  models, trial_days, features, token_limits, prompt_limits
) VALUES (
  'unlimited', 'Zaino Unlimited',
  'Unlimited prompts on every model — $80–$130 a month, no monthly cap.',
  TRUE, 3,
  8000, 200000, 'month',
  0, 3000, NULL,
  1200, 8000000, 80,
  25, 13000,
  ARRAY['fast','smart','frontier','fable'], 0,
  '{"history_days":365,"exports":true,"priority_support":true}'::jsonb,
  '{}'::jsonb,
  '{}'::jsonb
);

-- ── 2. Enterprise moves down one slot ────────────────────────────────
-- sort_order is what the pricing cards and the paywall follow. Unlimited
-- sits between Max and Enterprise; Enterprise keeps its place last.
UPDATE plans SET sort_order = 4, updated_at = now() WHERE code = 'enterprise';

-- ── 3. Guards ─────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM plans WHERE code = 'unlimited') THEN
    RAISE EXCEPTION '0078: Zaino Unlimited row missing';
  END IF;
  IF (SELECT price_cents FROM plans WHERE code = 'unlimited') <> 8000 THEN
    RAISE EXCEPTION '0078: Unlimited entry price must be $80';
  END IF;
  IF (SELECT price_tnd_millimes FROM plans WHERE code = 'unlimited') <> 200000 THEN
    RAISE EXCEPTION '0078: Unlimited entry price must be 200 DT';
  END IF;
  IF (SELECT max_keys FROM plans WHERE code = 'unlimited') <> 25 THEN
    RAISE EXCEPTION '0078: Unlimited must carry 25 keys';
  END IF;
  IF (SELECT sort_order FROM plans WHERE code = 'unlimited') <> 3 THEN
    RAISE EXCEPTION '0078: Unlimited must sort third';
  END IF;
  IF (SELECT sort_order FROM plans WHERE code = 'enterprise') <> 4 THEN
    RAISE EXCEPTION '0078: Enterprise must sort last';
  END IF;
  -- The whole point of the tier: no prompt wall, no token ceiling.
  IF (SELECT prompt_limits FROM plans WHERE code = 'unlimited') <> '{}'::jsonb THEN
    RAISE EXCEPTION '0078: Unlimited must carry an empty prompt_limits';
  END IF;
  IF (SELECT token_limits FROM plans WHERE code = 'unlimited') <> '{}'::jsonb THEN
    RAISE EXCEPTION '0078: Unlimited must carry an empty token_limits';
  END IF;
  IF NOT (SELECT models @> ARRAY['fast','smart','frontier','fable']
            FROM plans WHERE code = 'unlimited') THEN
    RAISE EXCEPTION '0078: Unlimited must serve all four models';
  END IF;
  -- The entry price must sit above Max, or the tier reads as a downgrade.
  IF (SELECT price_tnd_millimes FROM plans WHERE code = 'unlimited')
     <= (SELECT price_tnd_millimes FROM plans WHERE code = 'max') THEN
    RAISE EXCEPTION '0078: Unlimited must cost more than Max';
  END IF;
END $$;
