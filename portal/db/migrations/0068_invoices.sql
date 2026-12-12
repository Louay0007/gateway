-- ══════════════════════════════════════════════════════════════════════
--  0068_invoices.sql — numbered invoices, and the PDF ledger behind them.
--
--  WHY. `payments_d17` records that money arrived and `billing_events`
--  records that a provider said something; neither is a document an
--  accountant can book. This adds the invoice itself: one row per payment,
--  a number that never repeats, the exact variables that were printed, and
--  the compiled PDF.
--
--  THE NUMBER IS ALLOCATED, NOT DERIVED. `invoice_counters` holds the last
--  number per year and is incremented in the SAME transaction that inserts
--  the invoice (lib/invoices/data.ts). A rolled-back insert rolls the
--  counter back with it, so the sequence has no gaps — which matters
--  because a gap in a legal invoice series is a question at an audit.
--  Format: ZA-<year>-<6 digits>, e.g. ZA-2026-000001.
--
--  ONE PAYMENT, ONE INVOICE. `payment_d17_id` is UNIQUE; the job that
--  issues invoices scans paid payments with no row, so re-running it is a
--  no-op. That is the same idempotency shape as `webhook_deliveries`.
--
--  `document` IS THE SNAPSHOT. The JSON is built once at issue time from
--  the org, user, plan and payment as they were then, and the PDF is
--  rendered from it. A later rename or re-price cannot rewrite an issued
--  invoice; the row is the historical fact.
--
--  `pdf` IS BYTEA, NOT A FILE. Invoices are small and rare, the portal and
--  the jobs container already share the database, and a bytea avoids a
--  volume that has to be mounted twice, backed up, and kept in sync with
--  the row. The hash beside it proves the stored file is the one rendered.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. The per-year counter ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS invoice_counters (
  year        integer PRIMARY KEY,
  last_number integer NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE invoice_counters IS
  'Last invoice number per year. Incremented in the same transaction as the invoice insert, so the series has no gaps.';

-- ── 2. The invoice ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS invoices (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number              text NOT NULL UNIQUE,
  organization_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  -- RESTRICT, never CASCADE: deleting a payment must not delete the invoice
  -- that says it happened.
  payment_d17_id      uuid UNIQUE REFERENCES payments_d17(id) ON DELETE RESTRICT,
  subscription_id     uuid REFERENCES subscriptions(id) ON DELETE SET NULL,
  plan_code           text,

  currency            text NOT NULL DEFAULT 'TND',
  subtotal_millimes   integer NOT NULL CHECK (subtotal_millimes >= 0),
  vat_rate_bps        integer NOT NULL DEFAULT 0 CHECK (vat_rate_bps BETWEEN 0 AND 10000),
  vat_millimes        integer NOT NULL DEFAULT 0 CHECK (vat_millimes >= 0),
  total_millimes      integer NOT NULL CHECK (total_millimes >= 0),
  usd_amount_cents    integer,
  fx_rate             numeric(10,4),

  -- The exact variables the PDF was rendered from (lib/invoices/types.ts).
  document            jsonb NOT NULL,

  status              text NOT NULL DEFAULT 'issued'
                        CHECK (status IN ('issued', 'void')),
  issued_at           timestamptz NOT NULL DEFAULT now(),

  -- The artefact. NULL until the builder has run.
  pdf                 bytea,
  pdf_sha256          text,
  attempts            integer NOT NULL DEFAULT 0,
  last_error          text,

  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT invoices_number_format CHECK (number ~ '^ZA-[0-9]{4}-[0-9]{6}$'),
  -- The arithmetic is a constraint, not a convention: a total that does not
  -- equal HT + TVA is a wrong document, not a rounding detail.
  CONSTRAINT invoices_vat_sum CHECK (total_millimes = subtotal_millimes + vat_millimes)
);

COMMENT ON TABLE invoices IS
  'One numbered invoice per paid payment. document is the issue-time snapshot; pdf is the rendered artefact.';

CREATE INDEX IF NOT EXISTS invoices_org_issued_idx
  ON invoices (organization_id, issued_at DESC);

-- The builder's only query: issued rows still missing their PDF.
CREATE INDEX IF NOT EXISTS invoices_pending_idx
  ON invoices (created_at)
  WHERE pdf IS NULL AND status = 'issued';

-- ── 3. Job ledger row ────────────────────────────────────────────────
-- A job runs only when it is BOTH in scripts/jobs.ts and in job_runs
-- (0052 documents the trap). One job does both halves: issue, then build.
INSERT INTO job_runs (name) VALUES ('invoice_build') ON CONFLICT (name) DO NOTHING;

-- ── 4. Guards ────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.invoices') IS NULL THEN
    RAISE EXCEPTION 'invoices is missing; no invoice can ever be issued';
  END IF;
  IF to_regclass('public.invoice_counters') IS NULL THEN
    RAISE EXCEPTION 'invoice_counters is missing; numbering would have no source';
  END IF;

  -- The uniqueness that makes issuance idempotent must be a real constraint.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_payment_d17_id_key'
  ) THEN
    RAISE EXCEPTION 'invoices.payment_d17_id is not unique; the same payment could be invoiced twice';
  END IF;

  -- And the arithmetic guard must exist too.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_vat_sum'
  ) THEN
    RAISE EXCEPTION 'invoices is missing its HT + TVA = TTC constraint';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM job_runs WHERE name = 'invoice_build') THEN
    RAISE EXCEPTION 'invoice_build is not in job_runs; the job would never run';
  END IF;
END $$;
