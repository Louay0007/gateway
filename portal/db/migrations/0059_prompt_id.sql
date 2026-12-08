-- ══════════════════════════════════════════════════════════════════════
--  0059_prompt_id.sql — one human message = one prompt, even across retries.
--
--  WHY. `prompt_count` is written per REQUEST by the collector. The edge now
--  sends the true human-message count with each request, but a request can be
--  sent more than once for the same typed message:
--
--    • the portal's image fallback re-sends in the chat dialect after an
--      upstream 400/413 (gateway.ts:245-265);
--    • every SDK retries on a dropped connection;
--    • LiteLLM itself retries (`num_retries: 6`), though it does not log a
--      second spend row for those — verified: 11,690 rows, 11,690 distinct ids.
--
--  Measured on production 2026-12-08: **683 likely retries in 11,690 rows
--  (5.8%)** — rows with an identical prompt size AND an identical completion
--  size landing under 30 s apart. Against the 4,321 prompt-bearing rows this
--  month that is up to **15.8%** inflation. Without dedupe, "1 message = 1
--  prompt" would be false by that much.
--
--  THE FIX. The edge hashes the human turn (model + messages) into a stable
--  `zaino_prompt_id`, carried in `x-litellm-spend-logs-metadata`. A retry
--  re-sends the identical body, so it gets the identical id. This column
--  stores it, and the count is `COUNT(DISTINCT prompt_id)` rather than
--  `SUM(prompt_count)`.
--
--  WHY A SEPARATE COLUMN, not `dedupe_hash`. `dedupe_hash` is per ROW (it
--  includes `startTime` and `request_id`), so it can never collapse two
--  retries — that is its job: it stops the collector from reading the same
--  spend row twice. Collapsing retries is a different question, so it gets a
--  different key.
--
--  NULL IS MEANINGFUL. Rows written before this migration, and rows that
--  bypass the edge, have no id. `COUNT(DISTINCT ...)` ignores NULLs, so those
--  rows fall back to `SUM(prompt_count)` — see the ledger query in
--  collect-usage.ts. A prompt plan must not read zero because of a missing id.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

ALTER TABLE usage_records ADD COLUMN IF NOT EXISTS prompt_id text;

COMMENT ON COLUMN usage_records.prompt_id IS
  'Fingerprint of the human turn (edge zaino_prompt_id). Count DISTINCT, not SUM, to collapse retries. NULL on pre-0059 rows.';

-- Counting prompts for a window is a DISTINCT over one org's period, so the
-- index is on the filter an enforcement pass already uses.
CREATE INDEX IF NOT EXISTS usage_records_prompt_id_idx
  ON usage_records (organization_id, occurred_at)
  WHERE prompt_id IS NOT NULL;

-- ── Guard ─────────────────────────────────────────────────────────────
-- A prompt plan enforces against this column. If the column is missing or the
-- wrong type, every plan would read zero prompts used and grant unlimited
-- access — the same class of failure 0046 guards for a missing token pool.
DO $$
DECLARE
  coltype text;
BEGIN
  SELECT data_type INTO coltype
    FROM information_schema.columns
   WHERE table_name = 'usage_records' AND column_name = 'prompt_id';

  IF coltype IS NULL THEN
    RAISE EXCEPTION 'usage_records.prompt_id is missing; prompt plans cannot enforce';
  END IF;

  IF coltype <> 'text' THEN
    RAISE EXCEPTION 'usage_records.prompt_id is %, expected text', coltype;
  END IF;
END $$;
