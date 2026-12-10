-- ══════════════════════════════════════════════════════════════════════
--  0065_assistant.sql — the spend guard for the public marketing assistant.
--
--  WHY. /api/assistant answers anonymous visitors, so it cannot charge a
--  customer's pool. It spends a system-owned gateway key instead, which means
--  an unattended cost centre in front of every page of the marketing site —
--  the single easiest thing on this box to drain with a loop. The per-IP
--  throttle in lib/api/ratelimit.ts stops one client; this table stops the
--  SITE, by refusing new turns for the rest of the day once the day's total
--  passes the cap.
--
--  WHY BY DAY AND NOT BY IP. An IP cap is per-abuser and unbounded in
--  aggregate: a thousand visitors — or one attacker with a thousand
--  addresses — each stay under their own limit and the bill still runs. A
--  single row per calendar day is the only number that bounds the total
--  spend, and it is one upsert per turn.
--
--  UTC DAY, DELIBERATELY. The billing periods elsewhere are Tunis-anchored
--  (see lib/chat/screen.ts on the two clocks). This is not a customer-facing
--  window and nobody is quoted a reset time for it, so a fixed UTC boundary
--  is simpler and cannot be argued with. The reply when the cap is hit is
--  "talk to us on WhatsApp", never a time.
--
--  NOT A CUSTOMER LEDGER. Usage still lands in `usage_records` through the
--  gateway, exactly like every other inference; this table only counts what
--  the assistant consumed against its own ceiling.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS assistant_daily_spend (
  -- The UTC calendar day this row counts. One row per day, ever.
  day        date PRIMARY KEY DEFAULT (now() AT TIME ZONE 'utc')::date,
  -- Turns served today. Incremented BEFORE the model call and refunded when
  -- the turn never produced an answer (see lib/assistant/limit.ts).
  prompts    integer NOT NULL DEFAULT 0,
  -- The day's cost in USD as the gateway reported it. Nullable-safe: a turn
  -- whose usage block never arrived contributes 0 rather than failing to count.
  usd        numeric(12, 6) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assistant_daily_spend_prompts_nonneg CHECK (prompts >= 0),
  CONSTRAINT assistant_daily_spend_usd_nonneg CHECK (usd >= 0)
);

COMMENT ON TABLE assistant_daily_spend IS
  'Per-UTC-day spend guard for the public assistant. One row per day; the route refuses new turns past the cap.';

-- ── The assistant's own credential ────────────────────────────────────
--
-- WHY A SINGLETON TABLE AND NOT A COLUMN ON SOMETHING ELSE. The key belongs to
-- the PRODUCT, not to any organization, user or plan row — it must survive a
-- customer deleting their account and must never be readable through a tenant
-- query. One row, addressed by a constant id, is the smallest home for it.
--
-- The plaintext is SEALED (lib/crypto/sealed.ts), the same envelope customer
-- chat credentials use: it has to be presented to the gateway on every turn, so
-- it must be reversible, and a database dump alone must not yield a usable key.
CREATE TABLE IF NOT EXISTS assistant_state (
  -- Always 1. A CHECK rather than a comment, so a second row is impossible.
  id              smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  -- The LiteLLM team the key belongs to. The only place a monthly budget can
  -- hang that no route can raise.
  litellm_team_id text,
  key_ciphertext  bytea,
  key_token       text,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE assistant_state IS
  'Singleton: the public assistant''s LiteLLM team and sealed key. Never tenant-scoped.';

-- ── Guard ─────────────────────────────────────────────────────────────
-- A missing table or column makes the route's guard throw on every turn,
-- which reads as "the assistant is down". Fail the DEPLOY instead, with the
-- column named, so the operator sees it before a visitor does.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
     WHERE table_name = 'assistant_daily_spend'
  ) THEN
    RAISE EXCEPTION 'assistant_daily_spend is missing; the public assistant cannot bound its spend';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'assistant_daily_spend' AND column_name = 'prompts'
  ) THEN
    RAISE EXCEPTION 'assistant_daily_spend.prompts is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables WHERE table_name = 'assistant_state'
  ) THEN
    RAISE EXCEPTION 'assistant_state is missing; the assistant cannot hold its credential';
  END IF;
END $$;
