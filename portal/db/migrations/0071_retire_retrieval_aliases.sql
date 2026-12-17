-- ══════════════════════════════════════════════════════════════
--  0071_retire_retrieval_aliases.sql — `embed`, `embed-query` and
--  `rerank` stop being sold.
--
--  WHY. The three local-inference aliases have served 18 requests in
--  their entire life (7 embed, 5 embed-query, 6 rerank) and zero from the
--  portal: conversation search is tantivy BM25, not vector, so nothing we
--  ship depends on them. Meanwhile they cost ~465 MB of resident memory
--  for the e5 weights and ~465 MB in the engine image — the single
--  largest discretionary item on a 4 GB box that already swaps.
--
--  THIS IS THE MIRROR OF 0057. That migration added the aliases and
--  guarded with a DO block that refused to finish if a public plan lacked
--  `embed`. The correct inverse is a guard that refuses to finish if any
--  plan or trial code still carries one — a leftover alias would let a
--  key request a model the gateway no longer serves, which is a 400 the
--  customer reads as an outage.
--
--  `remove_all` rather than a filter: `models` is `text[]` and an alias
--  can appear more than once only through a bad manual edit, but the
--  retired name must be gone in ONE pass whatever the array looked like.
--
--  FORWARD-ONLY. Recovery is `make restore`, or the inverse migration.
-- ══════════════════════════════════════════════════════════════

-- ── 1. Drop the three aliases from every plan ─────────────────────────
UPDATE plans
   SET models = array_remove(
                  array_remove(
                    array_remove(models, 'embed'),
                    'embed-query'),
                  'rerank'),
       updated_at = now()
 WHERE models && ARRAY['embed', 'embed-query', 'rerank']::text[];

-- ── 2. Trial codes carry their own allowlist copy ─────────────────────
--  A campaign redeeming into the trial plan advertises the plan's models
--  (0046/0057); leaving an alias here would promise a model the key 403s.
UPDATE trial_codes
   SET models = array_remove(
                  array_remove(
                    array_remove(models, 'embed'),
                    'embed-query'),
                  'rerank')
 WHERE models && ARRAY['embed', 'embed-query', 'rerank']::text[];

-- ── 3. No plan may be left with an EMPTY allowlist ────────────────────
--  `models: []` fails OPEN in the gateway (unrestricted), which is the
--  most expensive failure in this system. A plan that sold ONLY retrieval
--  would become unrestricted here; none does today, and this refuses the
--  migration rather than letting a future one do it silently.
DO $$
DECLARE
  empty_plans text[];
  leftover_plans text[];
  leftover_trials INT;
BEGIN
  SELECT array_agg(code) INTO empty_plans
    FROM plans
   WHERE public = TRUE
     AND cardinality(models) = 0;

  IF empty_plans IS NOT NULL THEN
    RAISE EXCEPTION
      '0071: public plan(s) left with an EMPTY allowlist (fails open): %',
      array_to_string(empty_plans, ', ');
  END IF;

  SELECT array_agg(code) INTO leftover_plans
    FROM plans
   WHERE models && ARRAY['embed', 'embed-query', 'rerank']::text[];

  IF leftover_plans IS NOT NULL THEN
    RAISE EXCEPTION
      '0071: plan(s) still carry a retired alias: %',
      array_to_string(leftover_plans, ', ');
  END IF;

  SELECT count(*) INTO leftover_trials
    FROM trial_codes
   WHERE models && ARRAY['embed', 'embed-query', 'rerank']::text[];

  IF leftover_trials > 0 THEN
    RAISE EXCEPTION
      '0071: % trial code(s) still carry a retired alias', leftover_trials;
  END IF;
END $$;
