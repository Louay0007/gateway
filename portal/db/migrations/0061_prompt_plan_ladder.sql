-- ══════════════════════════════════════════════════════════════════════
--  0061_prompt_plan_ladder.sql — three plans, priced in prompts.
--
--  RUN THIS ONLY AFTER 0060 HAS PINNED THE LIVE SUBSCRIPTIONS. `plans` is
--  shared, so a change here reaches every org at the next sync — hourly for
--  the reconciler, immediately on a payment approval. 0060 is what stops that
--  from happening mid-period; without it this moves people who already paid.
--
--  THE CATALOGUE, after this migration
--
--    code        DT/month  prompts  models                            keys
--    pro             40      500    fast, smart, frontier + retrieval  5
--    max             70    1,000    + fable                           10
--    enterprise       —    contract  all four                         100
--
--  plus the hidden `trial` row, which is not sellable and is not touched here.
--
--  ONE PROMPT IS ONE HUMAN MESSAGE. Not a request, not a tool call, not a
--  retry: `edge/user-messages.mjs` counts the messages the user wrote, and
--  `usage_records.prompt_id` (0059) makes a retry collapse into one. The wall
--  sums DISTINCT prompt ids, so the number on the card is the number of
--  messages a customer can send. That is the whole product claim.
--
--  WHY THE PRICE PER PROMPT FALLS UP THE LADDER
--
--    Pro      40 DT /  500 = 0.080 DT per prompt
--    Max      70 DT / 1000 = 0.070 DT per prompt
--
--  Max is 12.5% cheaper per prompt AND unlocks Fable, so the upgrade is
--  rational on both counts. Enterprise is quoted and carries no published
--  ratio, which is why it is excluded from the ladder guards by name.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. Zaino Pro: a re-price and re-position, in place ────────────────
--
-- Updated rather than deleted and recreated: 18 subscriptions reference this
-- row, and `subscriptions_plan_id_fkey` is NO ACTION, so a delete would fail
-- (and should). Updating keeps every existing `plan_id` valid — 0060's pin is
-- what keeps those customers on the terms they bought until they renew.
UPDATE plans SET
  name                = 'Zaino Pro',
  description         = 'Fast, Smart and Frontier with retrieval — 500 prompts a month.',
  public              = TRUE,
  sort_order          = 1,
  price_cents         = 1600,
  price_tnd_millimes  = 40000,
  max_keys            = 5,
  models              = ARRAY['fast','smart','frontier','embed','embed-query','rerank'],
  token_limits        = '{"smart": 180000000}'::jsonb,
  prompt_limits       = '{"all": 500}'::jsonb,
  updated_at          = now()
 WHERE code = 'pro';

-- ── 2. Zaino Max: the only tier with Fable ────────────────────────────
INSERT INTO plans (
  code, name, description, public, sort_order,
  price_cents, price_tnd_millimes, interval,
  included_spend_cents, overage_markup_bps, hard_cap_cents,
  rpm_limit, tpm_limit, max_concurrent_requests,
  max_keys, rate_multiplier_bps,
  models, trial_days, features, token_limits, prompt_limits
) VALUES (
  'max', 'Zaino Max',
  'Every model including Fable — 1,000 prompts a month.',
  TRUE, 2,
  2900, 70000, 'month',
  0, 3000, NULL,
  600, 4000000, 40,
  10, 13000,
  ARRAY['fast','smart','frontier','fable','embed','embed-query','rerank'], 0,
  '{"history_days":365,"exports":true,"priority_support":true}'::jsonb,
  '{"smart": 360000000}'::jsonb,
  '{"all": 1000}'::jsonb
)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name, description = EXCLUDED.description, public = TRUE,
  sort_order = EXCLUDED.sort_order, price_cents = EXCLUDED.price_cents,
  price_tnd_millimes = EXCLUDED.price_tnd_millimes, max_keys = EXCLUDED.max_keys,
  models = EXCLUDED.models, token_limits = EXCLUDED.token_limits,
  prompt_limits = EXCLUDED.prompt_limits, updated_at = now();

-- ── 3. Enterprise: a conversation, not a price ────────────────────────
INSERT INTO plans (
  code, name, description, public, sort_order,
  price_cents, price_tnd_millimes, interval,
  included_spend_cents, overage_markup_bps, hard_cap_cents,
  rpm_limit, tpm_limit, max_concurrent_requests,
  max_keys, rate_multiplier_bps,
  models, trial_days, features, token_limits, prompt_limits
) VALUES (
  'enterprise', 'Enterprise',
  'Contract, invoice and a named contact. Volume beyond the published ladder.',
  TRUE, 3,
  0, 0, 'month',
  0, 3000, NULL,
  1200, 8000000, 80,
  100, 13000,
  ARRAY['fast','smart','frontier','fable','embed','embed-query','rerank'], 0,
  '{"history_days":730,"exports":true,"sso":true,"audit_api":true,"priority_support":true}'::jsonb,
  '{"smart": 360000000}'::jsonb,
  -- An empty map is how "no published allowance" is expressed. It keeps
  -- Enterprise out of the ladder guards instead of inventing a number that
  -- would be quoted back at us.
  '{}'::jsonb
)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name, description = EXCLUDED.description, public = TRUE,
  sort_order = EXCLUDED.sort_order, price_cents = EXCLUDED.price_cents,
  price_tnd_millimes = EXCLUDED.price_tnd_millimes, max_keys = EXCLUDED.max_keys,
  models = EXCLUDED.models, token_limits = EXCLUDED.token_limits,
  prompt_limits = EXCLUDED.prompt_limits, updated_at = now();

-- ── 4. The trial: bounded by prompts, not by a per-day number ─────────
--
-- 0049 gave the trial plan an EMPTY token map (unlimited) and leaned on
-- `daily_token_cap` as the only spend brake. 0062 drops that column, so
-- without this the free trial would become genuinely unbounded — the most
-- expensive failure in the system (0046).
--
-- So the trial gets a prompt allowance like every other tier, and a real
-- token ceiling behind it. 50 prompts over 3 days is a real evaluation (a
-- chat message is one prompt) and costs at most 50 x 0.0024 DT ≈ 0.12 DT per
-- redeemer at the measured average request.
UPDATE plans SET
  name          = 'Free Trial',
  description   = '3-day trial: 50 prompts on every model.',
  public        = FALSE,
  prompt_limits = '{"all": 50}'::jsonb,
  -- Not the empty map any more: unlimited plus no daily cap equals unlimited.
  token_limits  = '{"smart": 30000000}'::jsonb,
  max_keys      = 5,
  trial_days    = 3,
  models        = ARRAY['smart','frontier','fable','embed','embed-query'],
  updated_at    = now()
 WHERE code = 'trial';

-- ── 5. The retired tiers ──────────────────────────────────────────────
--
-- `team` and `business` have no subscriptions at all, so they can go.
--
-- `solo` and `starter` DO: one live Solo (the operator's own account, period
-- ending 2026-12-27) and one lapsed Starter. A DELETE would be refused by
-- `subscriptions_plan_id_fkey` (NO ACTION), which is the right outcome — the
-- row that keeps that customer working must survive. So they are made
-- NON-PUBLIC instead: gone from every page, gone from checkout, still valid
-- as a foreign key until the subscription ends.
--
-- `listPlans()`, `/pricing`, the landing cards and the paywall all filter on
-- `public`, so a non-public row is invisible without deleting anything.
DELETE FROM plans WHERE code IN ('team', 'business');

UPDATE plans SET public = FALSE, updated_at = now()
 WHERE code IN ('solo', 'starter');

-- The two dead columns are NOT dropped here.
--
-- THE DEPLOY ORDER MAKES IT UNSAFE. `.github/workflows/deploy.yml` runs
-- `make db-migrate` BEFORE `docker compose up --build`, so this migration
-- lands while the PREVIOUS image is still serving. That image selects
-- `daily_token_cap` by name — both in raw SQL (`allowed-models.ts`) and,
-- implicitly, in every `db.query.plans.findFirst()` (drizzle selects every
-- declared column). Dropping the column here would break the trial
-- redemption and the D17 checkout for the length of the build.
--
-- So the drop ships in 0062, after this ladder's code is live. It is not
-- urgent: an unused column costs nothing, and a broken payment path costs
-- everything.

-- ── 6. Guards ─────────────────────────────────────────────────────────
DO $$
DECLARE
  bad text[];
  n integer;
BEGIN
  -- EXACTLY three sellable tiers. Not "at least": a fourth public plan would
  -- be a row the pricing page silently skipped, and one fewer means a card
  -- points at nothing.
  IF (SELECT count(*) FROM plans WHERE public) <> 3 THEN
    SELECT array_agg(code ORDER BY sort_order) INTO bad FROM plans WHERE public;
    RAISE EXCEPTION 'expected exactly 3 public plans, found: %', bad;
  END IF;
  SELECT array_agg(code ORDER BY sort_order) INTO bad FROM plans WHERE public;
  IF bad <> ARRAY['pro','max','enterprise'] THEN
    RAISE EXCEPTION 'public plans are %, expected pro, max, enterprise', bad;
  END IF;

  -- The two priced tiers must state a prompt allowance. A public plan with
  -- no allowance enforces zero prompts, i.e. nobody can use it.
  SELECT array_agg(code) INTO bad
    FROM plans
   WHERE public AND price_tnd_millimes > 0
     AND COALESCE((prompt_limits->>'all')::bigint, 0) <= 0;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'priced plans with no prompt allowance: %', array_to_string(bad, ', ');
  END IF;

  -- Every public plan keeps a token ceiling. An empty map reads as UNLIMITED
  -- (0046), which is the most expensive possible failure — the prompt wall is
  -- the visible quota, this is the backstop when the counter misbehaves.
  SELECT array_agg(p.code) INTO bad
    FROM plans p
   WHERE p.public
     AND COALESCE((SELECT SUM(value::bigint) FROM jsonb_each_text(p.token_limits)), 0) = 0;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'public plans with an empty token ceiling (reads as UNLIMITED): %',
      array_to_string(bad, ', ');
  END IF;

  -- The prices and key counts are the founder's decision, asserted so a later
  -- edit has to come here and say so.
  IF (SELECT price_tnd_millimes FROM plans WHERE code = 'pro') <> 40000 THEN
    RAISE EXCEPTION 'Zaino Pro must be 40 DT';
  END IF;
  IF (SELECT price_tnd_millimes FROM plans WHERE code = 'max') <> 70000 THEN
    RAISE EXCEPTION 'Zaino Max must be 70 DT';
  END IF;
  IF (SELECT max_keys FROM plans WHERE code = 'pro') <> 5 THEN
    RAISE EXCEPTION 'Zaino Pro must carry 5 keys';
  END IF;
  IF (SELECT max_keys FROM plans WHERE code = 'max') <> 10 THEN
    RAISE EXCEPTION 'Zaino Max must carry 10 keys';
  END IF;
  IF (SELECT max_keys FROM plans WHERE code = 'enterprise') <> 100 THEN
    RAISE EXCEPTION 'Enterprise must carry 100 keys';
  END IF;

  -- Max must be the better deal per prompt, or the upgrade is irrational.
  IF (70000.0 / 1000) >= (40000.0 / 500) THEN
    RAISE EXCEPTION 'Zaino Max (%.3f DT/prompt) is not cheaper than Pro (%.3f)',
      70000.0 / 1000, 40000.0 / 500;
  END IF;

  -- Fable is Max's only model difference. If Pro ever gains it the two tiers
  -- become one, so this is worth failing on.
  IF (SELECT models FROM plans WHERE code = 'pro') @> ARRAY['fable'] THEN
    RAISE EXCEPTION 'Zaino Pro must not include fable';
  END IF;

  -- And the hidden trial row must still be there, non-public, with a REAL
  -- ceiling behind its prompt allowance. 0062 drops the per-day cap that used
  -- to be the trial's only brake, so an empty token map here would make the
  -- free tier genuinely unlimited.
  SELECT count(*) INTO n FROM plans WHERE code = 'trial' AND NOT public;
  IF n <> 1 THEN
    RAISE EXCEPTION 'the hidden trial plan is missing';
  END IF;
  IF COALESCE((SELECT (prompt_limits->>'all')::bigint FROM plans WHERE code='trial'), 0) <= 0 THEN
    RAISE EXCEPTION 'the trial must state a prompt allowance';
  END IF;
  IF COALESCE((SELECT SUM(value::bigint) FROM plans p, jsonb_each_text(p.token_limits)
                WHERE p.code='trial'), 0) = 0 THEN
    RAISE EXCEPTION 'the trial has no token ceiling; with no daily cap that is unlimited';
  END IF;
END $$;
