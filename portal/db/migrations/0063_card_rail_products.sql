-- ══════════════════════════════════════════════════════════════════════
--  0063_card_rail_products.sql — give every sellable plan a card product.
--
--  THE BUG. 0061 rebuilt the three-plan ladder and re-created `max` with
--  `DELETE` + `INSERT`, which dropped whatever `provider_price_id` it had.
--  The surviving `pro` row still pointed at the product 0040 mapped for the
--  OLD Pro — "Zaino AI Pro Plan  3000 USD" — while 0061 repriced the plan to
--  $16. A card customer was therefore charged $30 for a $16 plan, and a
--  customer who chose Max got a 500:
--
--    dodo: plan max has no provider_price_id — create the product in
--    Dodo and paste its id into plans.provider_price_id.
--
--  Meanwhile `lib/pricing/facts.ts` advertised Card: Yes on BOTH plans, so
--  the comparison table promised a button the processor rejected, and the
--  one plan that did work charged nearly double the printed price.
--
--  WHAT THIS DOES. Points each plan at a product whose price IS the catalog
--  price, read back from the Dodo API after creation:
--
--    pdt_0NtiHstqK2n0cFBfg5b8c  Zaino Pro   1600 USD, recurring monthly
--    pdt_0NtiHszBxvKjBZHOeTu3H  Zaino Max   2900 USD, recurring monthly
--
--  Both are subscription products with a 20-year period and a monthly
--  frequency, the same shape 0040 established: a period equal to the
--  payment frequency expires after one charge.
--
--  DISCOUNTS are NOT product-level. `discount_bps` on the product would be
--  permanent, which is the opposite of a December sale. Promotions ride on
--  a Dodo discount code applied to the checkout session
--  (`promo.ts` → `dodo.ts`), with its own `expires_at`, so a forgotten
--  deletion cannot leave a sale running.
--
--  ⚠ A DODO PERCENTAGE DISCOUNT'S `amount` IS IN BASIS POINTS, NOT PERCENT.
--  `{"type":"percentage","amount":20}` is 0.2% — it took $0.03 off a $16
--  plan and looked like a working sale on the checkout page. 20% is
--  `amount: 2000`. The product-side field is different again and is called
--  `discount_bps`, which is where the confusion starts. Verified by reading
--  the hosted page, not the API response — the API echoes back whatever
--  number you sent, so it cannot catch this.
--
--  ⚠ TEST MODE. These products live in Dodo's test environment and
--  `DODO_PAYMENTS_ENVIRONMENT` is `test_mode`, so a checkout started now
--  moves no money. Going live needs its own migration with live-mode ids
--  AND the environment flipped — deliberately not bundled here, because
--  silently switching a deployment to charging real cards is not something
--  a price fix should do.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. Point each plan at its real product ────────────────────────────
--
-- By code, not by id: `plans.code` has no UNIQUE constraint (0061 explains
-- this), so an upsert would have nothing to conflict on. Every guard below
-- reads the rows back by code.

UPDATE plans
   SET provider_price_id = 'pdt_0NtiHstqK2n0cFBfg5b8c',
       updated_at        = now()
 WHERE code = 'pro';

UPDATE plans
   SET provider_price_id = 'pdt_0NtiHszBxvKjBZHOeTu3H',
       updated_at        = now()
 WHERE code = 'max';

-- Enterprise is quoted, never charged: no product, and `dodo.begin()`
-- throws a readable error if anyone ever routes it to the card rail.
UPDATE plans
   SET provider_price_id = NULL,
       updated_at        = now()
 WHERE code = 'enterprise';

-- The hidden trial plan is never sold. A stray id would make it purchasable.
UPDATE plans
   SET provider_price_id = NULL,
       updated_at        = now()
 WHERE code = 'trial';

-- ── 2. Guards ─────────────────────────────────────────────────────────
DO $$
DECLARE
  bad   text[];
  dup   text[];
  n     int;
BEGIN
  -- Every PAID public plan must have a product. A paid plan without one is
  -- a 500 for every card customer, which is the outage this file exists to
  -- end.
  SELECT array_agg(code) INTO bad
    FROM plans
   WHERE public = TRUE
     AND price_cents > 0
     AND (provider_price_id IS NULL OR provider_price_id = '');

  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'paid public plans with no Dodo product id: %',
      array_to_string(bad, ', ');
  END IF;

  -- A quoted plan must NOT have one: a product on Enterprise would let it
  -- be bought at whatever price that product carries.
  SELECT count(*) INTO n
    FROM plans
   WHERE code = 'enterprise'
     AND provider_price_id IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'enterprise must carry no card product';
  END IF;

  -- Two plans sharing one product means one of them charges the other's
  -- price — exactly the $30-for-a-$16-plan defect this migration repairs.
  SELECT array_agg(provider_price_id) INTO dup
    FROM plans
   WHERE provider_price_id IS NOT NULL
   GROUP BY provider_price_id
  HAVING count(*) > 1;

  IF dup IS NOT NULL THEN
    RAISE EXCEPTION 'one product mapped to more than one plan: %',
      array_to_string(dup, ', ');
  END IF;

  -- The mapping must be the one this file wrote, not a leftover.
  SELECT count(*) INTO n
    FROM plans
   WHERE (code = 'pro' AND provider_price_id = 'pdt_0NtiHstqK2n0cFBfg5b8c')
      OR (code = 'max' AND provider_price_id = 'pdt_0NtiHszBxvKjBZHOeTu3H');
  IF n <> 2 THEN
    RAISE EXCEPTION 'expected 2 plans on the new products, found %', n;
  END IF;
END $$;
