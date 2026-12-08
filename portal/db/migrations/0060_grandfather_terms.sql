-- ══════════════════════════════════════════════════════════════════════
--  0060_grandfather_terms.sql — let paying users finish their current month
--                                on the terms they bought.
--
--  WHY. The plan ladder is about to change (prompt allowances, no daily
--  cap). `plans` is shared by every org, so editing a plan row changes every
--  customer's wall at the next sync — which is hourly for the reconciler and
--  immediate on a payment approval. Someone who paid on 5 December for a
--  period ending 5 January would be moved to new terms mid-month.
--
--  THE RULE. A live subscription keeps the terms it started the period with
--  until that period ends. On renewal it gets the new ones. Per user, on
--  their own date — not one global cutover, because the 20 live
--  subscriptions end between 10 Dec 2026 and 7 Jan 2027.
--
--  HOW. This column is a SNAPSHOT, not an override:
--
--    • populate it from the plan row AS IT STANDS NOW;
--    • `getAllowedModels()` prefers it while `pinnedUntil > now()`;
--    • `syncOrganizationEntitlements()` clears it once the period has rolled.
--
--  It therefore cannot drift: it holds values read from the live tables at
--  pin time, and it expires on a timestamp rather than on a deploy or a flag.
--
--  WHY `pinnedUntil` AND NOT A BOOLEAN. A boolean would have to be cleared by
--  a job, and a job that stops is a customer stuck on old terms forever. A
--  timestamp is self-terminating: when it passes, the row is inert whether or
--  not anything ran.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS grandfathered_terms jsonb;

COMMENT ON COLUMN subscriptions.grandfathered_terms IS
  'Pinned plan terms for the current period (tokenLimits, dailyTokenCap, models, maxKeys, pinnedUntil). Read while pinnedUntil > now(); cleared at renewal.';

-- ── 1. Pin every live subscription to exactly what it has now ─────────
--
-- The values come from `plans` AS IT IS AT THIS MOMENT, which is the honest
-- answer to "what did this customer buy". That matters because production
-- does not match the repo: Pro currently carries 150M across three aliases
-- and NO daily cap, and Starter is split `{fast, smart, frontier}`. Pinning
-- from any hardcoded table would change people's terms at the moment we are
-- told not to.
--
-- `pinnedUntil` is the period end. A subscription with no period (incomplete,
-- or a legacy row) gets no snapshot: there is nothing bought to protect.
--
-- `daily_token_cap` is read DEFENSIVELY: 0061 drops that column, so a re-run
-- of this file afterwards would fail on a missing field. The value is looked
-- up from the catalogue instead of named directly, which makes this migration
-- re-runnable in either order — the same property 0022/0023 needed.
-- A previous run of THIS file may have written pins and then aborted at the
-- guard below, leaving rows that no longer match what it would pin now. Clear
-- them first so the file is re-runnable — the same rule every other migration
-- in this tree follows.
UPDATE subscriptions SET grandfathered_terms = NULL
 WHERE grandfathered_terms IS NOT NULL
   AND grandfathered_terms->>'source' = 'pre-0060';

UPDATE subscriptions s
   SET grandfathered_terms = jsonb_build_object(
         'source',        'pre-0060',
         'tokenLimits',   COALESCE(p.token_limits, '{}'::jsonb),
         'dailyTokenCap', (
           SELECT to_jsonb(c) FROM (
             SELECT (to_jsonb(pl)->>'daily_token_cap')::bigint AS c
               FROM plans pl WHERE pl.id = p.id
           ) x
         ),
         'models',        to_jsonb(p.models),
         'maxKeys',       p.max_keys,
         'pinnedUntil',   s.current_period_end
       )
  FROM plans p
 WHERE p.id = s.plan_id
   AND s.status IN ('trialing', 'active', 'past_due', 'paused')
   AND s.current_period_end IS NOT NULL
   -- NOT the trial plan. "Finish the month you paid for" is a promise to a
   -- paying customer; a free trial runs for days, not a month, and 0061
   -- replaces its empty token map with a real prompt allowance and pool. A
   -- trial pinned to today's unlimited map would carry unbounded spend
   -- through the very migration that bounds it.
   AND p.code <> 'trial';

-- ── 2. Guard ──────────────────────────────────────────────────────────
-- If a live, in-period subscription ends up WITHOUT a snapshot, the plan
-- change would hit it mid-month — the exact failure this migration exists to
-- prevent. Fail the deploy instead of proceeding.
DO $$
DECLARE
  unpinned text[];
BEGIN
  SELECT array_agg(s.id::text || ' (' || p.code || ')')
    INTO unpinned
    FROM subscriptions s
    JOIN plans p ON p.id = s.plan_id
   WHERE s.status IN ('trialing', 'active', 'past_due', 'paused')
     AND s.current_period_end IS NOT NULL
     AND p.code <> 'trial'
     AND s.grandfathered_terms IS NULL;

  IF unpinned IS NOT NULL THEN
    RAISE EXCEPTION
      'live subscriptions without grandfathered terms: % (they would switch mid-period)',
      array_to_string(unpinned, ', ');
  END IF;
END $$;

-- ── 3. Guard: the snapshot must be readable by the wall ───────────────
-- An empty tokenLimits map means UNLIMITED in this system (0046's warning).
-- A snapshot that pinned an empty map would hand those customers unlimited
-- access at renewal-shaped parity, which is worse than the plan they have.
DO $$
DECLARE
  bad text[];
BEGIN
  SELECT array_agg(s.id::text)
    INTO bad
    FROM subscriptions s
   WHERE s.grandfathered_terms IS NOT NULL
     AND COALESCE(
           (SELECT SUM(value::bigint)
              FROM jsonb_each_text(s.grandfathered_terms->'tokenLimits')),
           0) = 0;

  IF bad IS NOT NULL THEN
    RAISE EXCEPTION
      'grandfathered terms with an empty token pool (reads as UNLIMITED): %',
      array_to_string(bad, ', ');
  END IF;
END $$;
