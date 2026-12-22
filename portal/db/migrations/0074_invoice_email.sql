-- ══════════════════════════════════════════════════════════════════════
--  0074_invoice_email.sql — deliver the invoice by email.
--
--  An activation code is redeemed at /dashboard/redeem; the jobs runner
--  issues the invoice, compiles its PDF and mails the PDF to the account
--  owner. Sending must happen once per invoice even though the job runs
--  every minute, so the row itself carries the delivery ledger:
--
--    emailed_at       when the invoice email was accepted for delivery
--                     (NULL = still owed to the customer)
--    email_message_id provider message id from the SMTP/Resend transport
--    email_attempts   claims taken; the job stops retrying at 3 so a dead
--                     mailbox fails loudly instead of looping forever
--    email_last_error last transport error (or no_owner_email), cleared on
--                     a successful send
--
--  The invoice row is the right ledger: there is one row per paid
--  activation, `emailed_at IS NULL` is the whole queue, and a restart
--  mid-run costs nothing — the PDF is already stored beside it.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

BEGIN;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS emailed_at       timestamptz;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS email_message_id text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS email_attempts  integer NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS email_last_error text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'invoices' AND column_name = 'emailed_at'
  ) THEN
    RAISE EXCEPTION '0074: invoices.emailed_at was not added';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_email_attempts_ck'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_email_attempts_ck CHECK (email_attempts >= 0);
  END IF;
END $$;

-- The sender's only query: issued rows with a PDF and no email yet.
CREATE INDEX IF NOT EXISTS invoices_pending_email_idx
  ON invoices (issued_at)
  WHERE emailed_at IS NULL AND pdf IS NOT NULL AND status = 'issued';

COMMIT;
