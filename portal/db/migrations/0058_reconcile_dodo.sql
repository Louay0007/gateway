-- reconcile_dodo — the ledger row for the webhook-miss backstop.
--
-- A job is active only when it is BOTH registered in scripts/jobs.ts AND
-- present here (see the runner's comment). This names the job so the runner
-- can claim its lease; the job itself is in lib/jobs/reconcile-dodo.ts.
INSERT INTO job_runs (name) VALUES ('reconcile_dodo') ON CONFLICT (name) DO NOTHING;
