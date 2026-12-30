-- ══════════════════════════════════════════════════════════════════════
--  0079_retire_unlimited.sql — the Unlimited tier was a supplier cost, not a plan.
--
--  THE LADDER, after this migration
--
--    code        DT/month      prompts  models              keys
--    pro             40    1,000    fast, smart, frontier  5
--    max             70    2,000    + fable             10
--    enterprise       —    contract  all four             100
--
--  WHY. 0078 added "Zaino Unlimited" at $80–$130/month as a fourth sellable
--  tier. The deck (slide 05) and the Startup Act form both say otherwise:
--  $80–$130 a month is what Zaino PAYS its supplier for unlimited upstream
--  usage — a cost line, not a price a customer pays. Selling it as a tier
--  double-counted the same number as both cost and revenue, and the card
--  printed a band the database never stored. The tier is retired; the cost
--  stays in the deck's economics (80–130 $/mo, 238–386 DT at 2.97 DT/$).
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. Drop the tier ────────────────────────────────────────────────────
DELETE FROM plans WHERE code = 'unlimited';

-- ── 2. Enterprise moves back to third ────────────────────────────────────
-- sort_order is what the pricing cards and the paywall follow. With the
-- tier gone, Enterprise is the third and last sellable plan.
UPDATE plans SET sort_order = 3, updated_at = now() WHERE code = 'enterprise';

-- ── 3. Guards ───────────────────────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM plans WHERE code = 'unlimited') THEN
    RAISE EXCEPTION '0079: Unlimited row must be gone';
  END IF;
  IF (SELECT sort_order FROM plans WHERE code = 'enterprise') <> 3 THEN
    RAISE EXCEPTION '0079: Enterprise must sort third';
  END IF;
  IF (SELECT sort_order FROM plans WHERE code = 'max') <> 2 THEN
    RAISE EXCEPTION '0079: Max must sort second';
  END IF;
  IF (SELECT sort_order FROM plans WHERE code = 'pro') <> 1 THEN
    RAISE EXCEPTION '0079: Pro must sort first';
  END IF;
END $$;
