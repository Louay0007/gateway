-- ══════════════════════════════════════════════════════════════════════
--  0067_webhooks.sql — signed outbound webhooks, and the delivery ledger.
--
--  WHY. Until now the API could only be PULLED: a customer polled
--  /api/v1/usage to discover they had run out of prompts, usually after a
--  request had already failed. The two events a customer actually needs to
--  hear are "you crossed a threshold" and "your period renewed", and both
--  are known here first. This adds a signed push for them.
--
--  ONE ENDPOINT PER ORGANIZATION, on purpose. The billing entity is the
--  org, the secret is the org's, and a single URL keeps rotation and
--  revocation one decision instead of a list to reconcile. If a customer
--  needs fan-out they can point the URL at their own router.
--
--  THE SECRET IS THE AUTHENTICATION of the outbound call, in the other
--  direction from the billing callback: we sign, they verify. It is
--  generated server-side (32 random bytes, hex) and returned in plaintext
--  exactly ONCE, at creation or rotation. Nothing in this table is ever
--  sent to a browser after that.
--
--  DELIVERIES ARE A LEDGER, NOT A QUEUE. The primary dedupe key is
--  (organization_id, event_id) where event_id encodes the event AND its
--  scope, e.g. `quota.threshold:2026-12-01T00:00:00Z:80`. A job that runs
--  every 15 minutes therefore inserts the same row once and the customer
--  receives one event, not four an hour. ON CONFLICT DO NOTHING is the
--  whole idempotency story, exactly as org_alert_sent does it for email.
--
--  RETRY IS A LEASE, NOT A LOOP. A delivery row is claimed by pushing
--  next_attempt_at forward (SKIP LOCKED), so a crashed runner retries at
--  the next lease expiry instead of double-sending, and a permanently
--  broken endpoint stops after the last attempt instead of hammering it.
--
--  HTTPS ONLY, enforced here as well as in the API. The signature protects
--  integrity; TLS protects the payload from everyone on the path.
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

-- ── 1. The endpoint (one per org) ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS org_webhooks (
  organization_id uuid        PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  url             text        NOT NULL,
  -- Hex of 32 random bytes. Returned once; never rendered again.
  secret          text        NOT NULL,
  -- Which events this endpoint wants. The defaults are the three the
  -- product can emit today; an unknown value is filtered at emit time.
  events          text[]      NOT NULL DEFAULT ARRAY['quota.threshold','quota.exhausted','period.renewed']::text[],
  active          boolean     NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  -- The API validates too; this is the row that cannot be wrong even if a
  -- future writer forgets. A http:// endpoint would send signed payloads
  -- in clear text, which is worse than not sending them.
  CONSTRAINT org_webhooks_https_only CHECK (url LIKE 'https://%'),
  -- A short secret is a guessable secret. 64 hex chars is the 32 bytes
  -- above; the floor leaves room for a future encoding.
  CONSTRAINT org_webhooks_secret_len CHECK (length(secret) >= 32),
  CONSTRAINT org_webhooks_events_nonempty CHECK (cardinality(events) > 0)
);

COMMENT ON TABLE org_webhooks IS
  'One signed outbound webhook per organization. secret is shown once and signs every delivery (HMAC-SHA256).';

-- ── 2. The delivery ledger ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  -- Scope-encoded idempotency key, e.g. quota.threshold:<periodStart>:80.
  event_id        text        NOT NULL,
  -- The event family: quota.threshold | quota.exhausted | period.renewed.
  event           text        NOT NULL,
  -- The exact bytes that were (or will be) signed and sent.
  payload         jsonb       NOT NULL,
  status          text        NOT NULL DEFAULT 'pending',
  attempts        integer     NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  response_status integer,
  -- Truncated response body or transport error. Never the secret.
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  delivered_at    timestamptz,

  CONSTRAINT webhook_deliveries_status
    CHECK (status IN ('pending','delivered','failed')),
  CONSTRAINT webhook_deliveries_event
    CHECK (event IN ('quota.threshold','quota.exhausted','period.renewed')),
  -- THE IDEMPOTENCY. One row per event per org, whatever the job cadence.
  CONSTRAINT webhook_deliveries_org_event UNIQUE (organization_id, event_id)
);

COMMENT ON TABLE webhook_deliveries IS
  'Outbound webhook ledger: UNIQUE (organization_id, event_id) makes emission idempotent; next_attempt_at is the retry lease.';

-- The delivery worker's only query: due pending rows, oldest first.
CREATE INDEX IF NOT EXISTS webhook_deliveries_due_idx
  ON webhook_deliveries (next_attempt_at)
  WHERE status = 'pending';

-- The customer-facing read ("what have you sent me") and retention.
CREATE INDEX IF NOT EXISTS webhook_deliveries_org_created_idx
  ON webhook_deliveries (organization_id, created_at DESC);

-- ── 3. Job ledger rows ───────────────────────────────────────────────
-- A job runs only when it is BOTH in scripts/jobs.ts JOBS and in
-- job_runs. Without these two rows the worker would log "locked
-- elsewhere" forever, which is 0052's documented trap.
INSERT INTO job_runs (name) VALUES
  ('webhook_events'),
  ('webhook_deliveries')
ON CONFLICT (name) DO NOTHING;

-- ── 4. Guards ────────────────────────────────────────────────────────
DO $$
DECLARE
  bad text;
BEGIN
  IF to_regclass('public.org_webhooks') IS NULL THEN
    RAISE EXCEPTION 'org_webhooks is missing; webhooks cannot be configured';
  END IF;
  IF to_regclass('public.webhook_deliveries') IS NULL THEN
    RAISE EXCEPTION 'webhook_deliveries is missing; events could never be delivered';
  END IF;

  -- The idempotency key must exist as a real constraint, not a convention.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'webhook_deliveries_org_event'
  ) THEN
    RAISE EXCEPTION 'webhook_deliveries has no (organization_id, event_id) unique constraint';
  END IF;

  -- https-only must be a CHECK, not a comment.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'org_webhooks_https_only'
  ) THEN
    RAISE EXCEPTION 'org_webhooks is missing its https-only constraint';
  END IF;

  SELECT name INTO bad FROM job_runs
   WHERE name IN ('webhook_events','webhook_deliveries') AND locked_at IS NOT NULL
   LIMIT 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'job % is already locked; a stale lease would silence it', bad;
  END IF;
END $$;
