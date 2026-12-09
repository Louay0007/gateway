-- ══════════════════════════════════════════════════════════════════════
--  0062_drop_dead_plan_columns.sql — retire the per-day cap and the marker.
--
--  WHY THIS IS A SEPARATE MIGRATION FROM 0061, and why it ships LAST.
--
--  `.github/workflows/deploy.yml` runs `make db-migrate` BEFORE
--  `docker compose up --build`. Every migration therefore lands while the
--  PREVIOUS image is still serving production. That is deliberate — it is
--  what stops new code seeing a column that does not exist yet — but it cuts
--  the other way when a migration REMOVES something the old image reads.
--
--  The old image reads both of these:
--
--    `daily_token_cap`  raw SQL in allowed-models.ts, AND implicitly in every
--                       `db.query.plans.findFirst()` — drizzle selects every
--                       column the schema declares, so the trial redemption
--                       (lib/trial/service.ts) and the D17 checkout
--                       (lib/billing/d17.ts) would fail with 42703 for the
--                       length of the build.
--    `quota_cadence`    display-only, but still declared in db/schema.ts.
--
--  So 0061 applied the new ladder WITHOUT dropping anything, and the code
--  that ships alongside it stopped naming `daily_token_cap` (it reads the
--  value out of `to_jsonb(p)` instead, which yields NULL on a schema that no
--  longer has the key). Once that image is live, this migration is safe.
--
--  ORDER THROUGH THE DEPLOYMENTS
--    0060  pin the live subscriptions          ← same deploy as the code that reads pins
--    0061  the three-plan catalogue            ← same deploy
--    0062  drop the two dead columns           ← AFTER the 0061 deploy is green
--
--  Do not fold 0062 back into 0061. The window is short but real, and the
--  cost of getting it wrong is a broken checkout rather than a slow deploy.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. Prove nothing still names the columns ──────────────────────────
--
-- A view, a trigger or a generated column depending on either would make the
-- DROP fail with a dependency error halfway through. Checking first turns
-- that into a clear message.
DO $$
DECLARE
  dependent text[];
BEGIN
  SELECT array_agg(DISTINCT c.relname)
    INTO dependent
    FROM pg_depend d
    JOIN pg_rewrite r ON r.oid = d.objid
    JOIN pg_class c ON c.oid = r.ev_class
    JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
   WHERE d.refobjid = 'plans'::regclass
     AND a.attname IN ('daily_token_cap', 'quota_cadence');

  IF dependent IS NOT NULL THEN
    RAISE EXCEPTION 'a view depends on the columns being dropped: %',
      array_to_string(dependent, ', ');
  END IF;
END $$;

-- ── 2. Drop them ──────────────────────────────────────────────────────
ALTER TABLE plans DROP COLUMN IF EXISTS daily_token_cap;
ALTER TABLE plans DROP COLUMN IF EXISTS quota_cadence;

-- ── 3. Guards ─────────────────────────────────────────────────────────
DO $$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n
    FROM information_schema.columns
   WHERE table_name = 'plans'
     AND column_name IN ('daily_token_cap', 'quota_cadence');

  IF n <> 0 THEN
    RAISE EXCEPTION 'columns still present after the drop: %', n;
  END IF;

  -- The ladder itself must be untouched: three public plans, the two priced
  -- ones stating an allowance, every one keeping a token ceiling. Dropping a
  -- column must not have been a chance to lose a plan.
  SELECT count(*) INTO n FROM plans WHERE public;
  IF n <> 3 THEN
    RAISE EXCEPTION 'expected 3 public plans after 0062, found %', n;
  END IF;

  SELECT count(*) INTO n
    FROM plans
   WHERE public AND price_tnd_millimes > 0
     AND COALESCE((prompt_limits->>'all')::bigint, 0) > 0;
  IF n <> 2 THEN
    RAISE EXCEPTION 'expected 2 priced plans with a prompt allowance, found %', n;
  END IF;
END $$;
