-- ══════════════════════════════════════════════════════════════
--  0057_embedding_aliases.sql — embeddings and rerank become plan features.
--
--  Two new aliases, `embed` and `rerank`, are added to `plans.models`.
--  That column is the ENTITLEMENT list — what a key may call — not the
--  pool shape. This migration deliberately does NOT touch `token_limits`.
--
--  WHY THE POOL IS UNTOUCHED. `token_limits` is summed to produce the one
--  shared pool (0039/0046), and its shape is a claim about where the
--  allowance goes. Adding an alias to that map would either inflate the
--  pool (if the value were new) or steal from a chat tier (if it were
--  moved). Neither is intended: embedding tokens spend the SAME pool at a
--  fraction of the weight (quota.ts MODEL_WEIGHT_SQL), so 50M units buys
--  1.5B embed tokens, not 50M plus something.
--
--  ACCESS. `embed` is on every plan including the trial: retrieval without
--  embeddings is not a retrieval product, and a customer evaluating us must
--  be able to test the thing they came for. `rerank` is Pro and up — the
--  cross-encoder is the CPU-heavy one, and it is the part a paying
--  customer's quality depends on.
--
--  WHY THE GUARD IS IN THE DATA. A plan row with an empty allowlist fails
--  OPEN in LiteLLM (`models: []` means unrestricted), so a bad edit here
--  would not show up as "no access" but as "everything". The DO block below
--  refuses the migration if any public plan ends up without `embed`, which
--  is the one outcome this change must never produce.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════

-- ── 1. `embed` and `embed-query` on every plan that sells inference ──
--
--  ONE UPDATE PER ALIAS, EACH GUARDED ON ITS OWN ABSENCE. A single statement
--  that appends both would skip a plan that already carries `embed` (say, from
--  a partial earlier run) and leave it without `embed-query` — half a
--  retrieval product, with no error. `models` is `text[]`, so the guard is a
--  containment check on each value.
--
--  `embed-query` is the same model and the same rate, only the E5 `query: `
--  prefix differs. Granting one without the other wires retrieval halfway: a
--  corpus could be embedded and the search text could not.
UPDATE plans
   SET models = models || ARRAY['embed']::text[],
       updated_at = now()
 WHERE code IN ('solo', 'starter', 'pro', 'team', 'business', 'trial', 'free')
   AND NOT ('embed' = ANY(models));

UPDATE plans
   SET models = models || ARRAY['embed-query']::text[],
       updated_at = now()
 WHERE code IN ('solo', 'starter', 'pro', 'team', 'business', 'trial', 'free')
   AND ('embed' = ANY(models))
   AND NOT ('embed-query' = ANY(models));

-- ── 2. `rerank` on the company tiers ──────────────────────────────────
UPDATE plans
   SET models = array_append(models, 'rerank'),
       updated_at = now()
 WHERE code IN ('pro', 'team', 'business')
   AND NOT ('rerank' = ANY(models));

-- ── 3. Trial codes carry their own allowlist copy ─────────────────────
-- 0046's header explains why: a campaign that redeems into the trial plan
-- must advertise what the plan actually serves, or the page promises a
-- model the key then 403s.
UPDATE trial_codes
   SET models = models || ARRAY['embed']::text[]
 WHERE NOT ('embed' = ANY(models));

UPDATE trial_codes
   SET models = models || ARRAY['embed-query']::text[]
 WHERE ('embed' = ANY(models))
   AND NOT ('embed-query' = ANY(models));

-- ── 4. The guard ──────────────────────────────────────────────────────
DO $$
DECLARE
  bad text[];
  pool_changed text[];
BEGIN
  SELECT array_agg(code) INTO bad
    FROM plans
   WHERE public = TRUE
     AND (
       NOT ('embed' = ANY(models))
       OR NOT ('embed-query' = ANY(models))
     );

  IF bad IS NOT NULL THEN
    RAISE EXCEPTION
      '0057: public plan(s) without both `embed` and `embed-query`: %',
      array_to_string(bad, ', ');
  END IF;

  -- A zero or missing pool is enforced as UNLIMITED (quota.ts), the most
  -- expensive failure in the system. This restates 0046's check because a
  -- migration that edits the allowlist is exactly when someone is tempted
  -- to "tidy" the pool too.
  SELECT array_agg(code) INTO pool_changed
    FROM plans p
   WHERE p.public = TRUE
     AND p.code <> 'trial'
     AND COALESCE((SELECT SUM(value::bigint) FROM jsonb_each_text(p.token_limits)), 0) = 0;

  IF pool_changed IS NOT NULL THEN
    RAISE EXCEPTION
      '0057: public plan(s) lost their token pool: %', array_to_string(pool_changed, ', ');
  END IF;
END $$;
