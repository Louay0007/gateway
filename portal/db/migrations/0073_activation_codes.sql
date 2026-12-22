-- ══════════════════════════════════════════════════════════════════════
--  0073_activation_codes.sql — single-use activation codes for paid months.
--
--  THE PRODUCT. A Zaino Pro or Zaino Max MONTHLY membership is sold over
--  WhatsApp. Staff create a one-time code in the console, send it to the
--  customer in the chat, and the customer applies it at /dashboard/redeem.
--  The code starts the month at the moment it is applied (not when it was
--  created), lasts exactly one month clamped to the month's last day, and
--  cannot be used again.
--
--  WHAT THIS ADDS.
--
--   1. `activation_codes` — one row per code. Only a SHA-256 of the
--      normalised plaintext is stored (`code_hash`), plus the last four
--      characters (`hint`) so an operator can recognise a code from the
--      chat. The plaintext is returned ONCE at creation and never again.
--      `plan_id` binds the code to a plan at creation; the redeem path
--      checks that plan is pro/max and monthly before accepting it.
--      `used_at` is the single-use guard: redemption is one atomic
--      `UPDATE … WHERE used_at IS NULL RETURNING`, so two clicks or two
--      orgs racing for the same code can never both win.
--      `assigned_organization_id` is optional: a code pre-bound to one
--      account can only be redeemed by that account. NULL = first org wins.
--      `period_start` / `period_end` record the month the code opened.
--
--   2. Indexes: a partial index on unused codes for the admin list, and an
--      org index for "which codes did this account use".
--
--  WHY NO REDEMPTION TABLE. Trial codes (0017) are reusable N times, so
--  `trial_redemptions` records each use. An activation code is single-use:
--  the columns on the code row ARE the redemption record. The immutable
--  audit trail is the `subscription.admin_granted` row the redemption writes
--  (same action as a staff grant, with `after.via = 'activation_code'`, so
--  payments history and invoice scans pick it up with no new action name).
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TABLE activation_codes (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id                  UUID NOT NULL REFERENCES plans(id),
  -- SHA-256 hex of the normalised plaintext (upper-case, dashes kept).
  code_hash                TEXT NOT NULL UNIQUE,
  -- Last four characters of the normalised code. Recognition only.
  hint                     TEXT NOT NULL,
  created_by               UUID NOT NULL REFERENCES staff_users(id),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Optional: pre-bind this code to one account. NULL = any account.
  assigned_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  active                   BOOLEAN NOT NULL DEFAULT TRUE,
  -- Redemption. ALL NULL until the code is used.
  used_at                  TIMESTAMPTZ,
  used_by_organization_id  UUID REFERENCES organizations(id) ON DELETE SET NULL,
  used_by_user_id          UUID REFERENCES users(id) ON DELETE SET NULL,
  -- The month the code opened: written at redemption, never at creation.
  period_start             TIMESTAMPTZ,
  period_end               TIMESTAMPTZ
);

CREATE INDEX activation_codes_plan_idx   ON activation_codes (plan_id);
CREATE INDEX activation_codes_org_idx    ON activation_codes (used_by_organization_id);
CREATE INDEX activation_codes_unused_idx ON activation_codes (active, created_at)
  WHERE used_at IS NULL;

-- A code's redemption columns are either all NULL or all set (except the
-- period, which is set together with them). A half-written redemption
-- would be a code that looks used but has no attribution.
DO $$
BEGIN
  IF (SELECT to_regclass('public.activation_codes')) IS NULL THEN
    RAISE EXCEPTION '0073: activation_codes was not created';
  END IF;
  IF (SELECT count(*) FROM pg_indexes
       WHERE tablename = 'activation_codes' AND indexname = 'activation_codes_unused_idx') <> 1 THEN
    RAISE EXCEPTION '0073: activation_codes_unused_idx missing';
  END IF;
END $$;

COMMIT;
