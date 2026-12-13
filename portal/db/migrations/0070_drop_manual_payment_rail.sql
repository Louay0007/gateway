-- Drop the manual payment rail's tables.
--
-- The La Poste (D17) transfer rail was deleted from the product on
-- 2026-12-13: every route, page, component, module, asset and test is gone,
-- and `BILLING_PROVIDER=d17` now refuses to boot rather than taking no money
-- quietly. This migration removes the storage that rail owned.
--
-- ORDER MATTERS, AND IT IS THE REVERSE OF HOW THEY WERE BUILT:
--
--   1. `invoices.payment_d17_id` (FK → payments_d17, ON DELETE RESTRICT) must
--      stop referencing the table BEFORE the table is dropped, or the drop
--      fails. Invoices already ISSUED keep every printed field: the document
--      is a frozen JSON snapshot (`invoices.document`), so an invoice remains
--      valid and verifiable without the payment row. New invoices are built
--      from the activation recorded in `audit_log`, keyed on a new
--      `activation_event_id`.
--   2. `payments_d17_verifications` (FK → payments_d17, ON DELETE CASCADE)
--      goes with its parent; dropping the parent would cascade it anyway, but
--      naming it keeps the intent explicit in the ledger.
--   3. `payments_d17` last — nothing else references it.
--
-- WHAT IS LOST, STATED PLAINLY: the transfer evidence itself. Amounts,
-- sender phones, authorization numbers, proof screenshots on disk and the
-- automatic verifier's verdicts. This is deliberate and was requested; a
-- pre-drop dump is the only way back, and `make backup` before applying this
-- is the operator's job, not this script's.
--
-- `audit_log` rows with `d17.*` action names are NOT touched. They are the
-- historical record of approvals a human made, and deleting history to tidy a
-- retired feature trades a real audit trail for a cosmetic one.

BEGIN;

-- 1. Re-point invoicing at the activation event, then drop the old FK.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS activation_event_id text;

UPDATE invoices i
   SET activation_event_id = p.id::text
  FROM payments_d17 p
 WHERE i.payment_d17_id = p.id
   AND i.activation_event_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS invoices_activation_event_idx
    ON invoices (activation_event_id)
 WHERE activation_event_id IS NOT NULL;

ALTER TABLE invoices DROP COLUMN IF EXISTS payment_d17_id;

-- 2/3. The rail's own storage.
DROP TABLE IF EXISTS payments_d17_verifications;
DROP TABLE IF EXISTS payments_d17;

-- The enums were used only by those tables.
DROP TYPE IF EXISTS d17_payment_status;
DROP TYPE IF EXISTS d17_verify_verdict;

COMMIT;
