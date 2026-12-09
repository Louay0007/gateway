# Migrations that must ship ONE DEPLOY AFTER the code that survives them

Nothing here is applied by `make db-migrate`. `scripts/db-migrate.sh` globs
`portal/db/migrations/*.sql`, and a file in this directory is deliberately
outside that path.

## Why this exists

`.github/workflows/deploy.yml` runs migrations BEFORE it rebuilds the image:

```
git pull → make db-migrate → docker compose up -d --build → health
```

So every migration lands while the PREVIOUS image is still serving. That is
the right order for anything ADDITIVE — new code never sees a column that does
not exist yet — and the wrong order for anything SUBTRACTIVE, because the old
image keeps querying the thing you just dropped until the new one is up.

## The rule

A migration that DROPS or RENAMES something the running image reads goes here.
Two deploys:

1. **Deploy A** — the code that stops naming the dropped thing. Nobody notices;
   the column is simply no longer selected.
2. **Deploy B** — move the file into `db/migrations/` and commit it alone.
   Now the column is read by nobody, and the old image (deploy A's) does not
   name it either.

## What is parked here

### `0062_drop_dead_plan_columns.sql`

Drops `plans.daily_token_cap` and `plans.quota_cadence`.

**Proven, not assumed.** On production, before deploy A:

```sql
BEGIN; ALTER TABLE plans DROP COLUMN daily_token_cap;
SELECT p.daily_token_cap FROM plans p LIMIT 1;  -- ERROR 42703
ROLLBACK;
```

and `db/schema.ts` declared both columns, so every `db.query.plans.*` selected
them by name — 14 call sites, on the checkout, approval and entitlement paths.
Migrations run before the rebuild, so the drop would have turned every plan
lookup into a 42703 for the length of the image build.

**Deploy A** (the change that retires token enforcement) removed the reads:
`allowed-models.ts` no longer enforces on tokens, `service.ts` no longer
computes `poolExhausted`, and the dashboard leads with prompts. `daily_token_cap`
is still SELECTED (via `to_jsonb(p)` in `allowed-models.ts` and the plan
projection), which is deliberate — it is reported, not enforced.

**Before moving this file back**, confirm on the deployed image that nothing
selects the columns by name:

```bash
# on the box, against the running portal image
docker compose exec -T portal sh -lc \
  "grep -rl 'daily_token_cap' /app/lib /app/db 2>/dev/null"
```

`lib/entitlements/allowed-models.ts` should show only the `to_jsonb(p)->>`
reference, which yields NULL on a schema without the column. If a plain
`p.daily_token_cap` appears anywhere, deploy A is not finished.**

Also drop the two field declarations from `db/schema.ts` in the same commit —
drizzle selects every column the schema declares, so a schema that still
declares them re-creates the exact failure this directory exists to prevent.
