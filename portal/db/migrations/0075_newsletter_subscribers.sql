-- ══════════════════════════════════════════════════════════════════════
--  0075_newsletter_subscribers.sql — the footer newsletter list.
--
--  The marketing footer has carried an email field and a "Join" button with
--  no handler since it shipped. A dead form on a site a funding committee
--  inspects is a credibility hit, so the form now POSTs to /api/newsletter
--  and lands here.
--
--  WHAT THIS ADDS.
--
--   1. `newsletter_subscribers` — one row per lower-cased email address.
--      The UNIQUE index makes a second submission a no-op (ON CONFLICT DO
--      NOTHING), not an error — the endpoint answers the same either way so
--      it cannot be used to enumerate who is on the list.
--      `source` records where the address came from (footer, future forms)
--      without a second table; `unsubscribed_at` is the opt-out stamp future
--      sends must honour.
--   2. A partial index on active subscribers for the send job's query.
--
--  NO TENANT LINK. A subscriber need not have an account, so there is no
--  user_id or organization_id here — the email IS the key.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TABLE newsletter_subscribers (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email            TEXT NOT NULL UNIQUE,
  source           TEXT NOT NULL DEFAULT 'footer',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  unsubscribed_at  TIMESTAMPTZ,
  -- The normalized address is what uniqueness is enforced on; an upper-case
  -- or blank row would defeat the dedupe this table exists for.
  CONSTRAINT newsletter_subscribers_email_normalized_ck
    CHECK (email = lower(email) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

CREATE INDEX newsletter_subscribers_active_idx
  ON newsletter_subscribers (created_at)
  WHERE unsubscribed_at IS NULL;

DO $$
BEGIN
  IF (SELECT to_regclass('public.newsletter_subscribers')) IS NULL THEN
    RAISE EXCEPTION '0075: newsletter_subscribers was not created';
  END IF;
  IF (SELECT count(*) FROM pg_indexes
       WHERE tablename = 'newsletter_subscribers'
         AND indexname = 'newsletter_subscribers_active_idx') <> 1 THEN
    RAISE EXCEPTION '0075: newsletter_subscribers_active_idx missing';
  END IF;
END $$;

COMMIT;
