/**
 * 0057 — the migration that unlocks `embed` / `rerank`.
 *
 * TWO THINGS THIS MUST PROVE, because both fail silently and expensively:
 *
 *   1. THE POOL DOES NOT MOVE. `token_limits` is summed to make the one
 *      shared allowance. If this migration added a key there, every existing
 *      subscriber would either gain or lose allowance at deploy — and the
 *      dashboard would look correct, because both sides read the same row.
 *
 *   2. THE ALLOWLIST NEVER EMPTIES. LiteLLM treats `models: []` as UNLIMITED,
 *      so an allowlist edit that ends up empty grants every model instead of
 *      none. The migration's own DO block refuses that; this is the CI-side
 *      restatement so the failure happens before a deploy.
 *
 * PURE: reads the SQL, no database.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const REPO_ROOT = new URL('../../', import.meta.url);
const migration = readFileSync(
  new URL('portal/db/migrations/0057_embedding_aliases.sql', REPO_ROOT),
  'utf8',
);
// The ladder + trial numbers the pools come from.
const ladder = readFileSync(
  new URL('portal/db/migrations/0046_plan_ladder.sql', REPO_ROOT),
  'utf8',
);

describe('0057 embedding aliases', () => {
  it('never touches token_limits — the pool is a chat allowance shape', () => {
    // Any assignment to `token_limits` here is a pool change by definition,
    // and a pool change is a different migration with its own guard.
    expect(migration).not.toMatch(/token_limits\s*=/);
    expect(migration).not.toMatch(/token_limits,?\s*\n?\s*'\{/);
  });

  it('never touches daily_token_cap', () => {
    expect(migration).not.toMatch(/daily_token_cap\s*=/);
  });

  it('adds `embed` idempotently to every plan that sells inference', () => {
    expect(migration).toMatch(/NOT \('embed' = ANY\(models\)\)/);
    for (const code of ['solo', 'starter', 'pro', 'team', 'business', 'trial']) {
      expect(migration, `${code} missing from the 0057 plan list`).toContain(`'${code}'`);
    }
  });

  it('adds `embed-query` in its OWN guarded statement', () => {
    // Re-running must be safe, and a plan that already has `embed` must still
    // receive `embed-query`. One combined `|| ARRAY['embed','embed-query']`
    // guarded on `embed` would skip that row and leave retrieval half-wired.
    const queryBlock =
      /UPDATE plans[\s\S]*?ARRAY\['embed-query'\][\s\S]*?;/i.exec(migration)?.[0] ?? '';
    expect(queryBlock, 'no embed-query UPDATE').toContain("NOT ('embed-query' = ANY(models))");
    // ...and the guard covers the half-grant as a failure, not just `embed`.
    expect(migration).toMatch(/NOT \('embed-query' = ANY\(models\)\)/);
    expect(migration).toMatch(/both `embed` and `embed-query`/);
  });

  it('gives `rerank` only to the company tiers', () => {
    // Anchor on the statement that APPENDS 'rerank', not on the first UPDATE
    // in the file — a greedy match would read the `embed` block and pass or
    // fail for the wrong reason.
    const rerankBlock = /UPDATE plans\s+SET models = array_append\(models, 'rerank'\)[\s\S]*?;/.exec(
      migration,
    );
    expect(rerankBlock, 'no rerank UPDATE found').toBeTruthy();
    expect(rerankBlock![0]).toContain("code IN ('pro', 'team', 'business')");
    for (const lower of ['solo', 'starter', 'trial', 'free']) {
      expect(rerankBlock![0], `rerank granted to ${lower}`).not.toContain(`'${lower}'`);
    }
  });

  it('keeps trial codes in step with the trial plan', () => {
    expect(migration).toMatch(/UPDATE trial_codes[\s\S]*?'embed'/);
  });

  it('carries a guard that fails the migration on an empty allowlist or pool', () => {
    expect(migration).toMatch(/RAISE EXCEPTION/);
    expect(migration).toMatch(/without `embed`/);
    expect(migration).toMatch(/lost their token pool/);
  });

  it('the ladder pools it must not disturb are the ones 0046 wrote', () => {
    // Sanity that the file this migration sits on top of still holds the
    // numbers the docs quote; if 0046 changes, this test says so.
    expect(ladder).toContain('{"smart": 150000000}');
    expect(ladder).toContain('{"smart": 400000000}');
    expect(ladder).toContain('{"fast": 1000000}');
  });
});

/**
 * A key can be scoped to the inference aliases, and a plan without `rerank`
 * cannot be tricked into granting it.
 *
 * The key service validates the requested models against `plan.models`
 * (lib/keys/policy.ts). 0057 puts the aliases in that column, so this is the
 * one place a scope decision is made — no second allowlist to keep in step.
 */
import { assertModelsAllowed } from '@/lib/keys/policy';

describe('key scoping for inference aliases', () => {
  const STARTER = ['fast', 'smart', 'embed', 'embed-query'];
  const PRO = ['smart', 'frontier', 'fable', 'embed', 'embed-query', 'rerank'];

  it('a Starter key can be scoped to embeddings, including the query form', () => {
    const r = assertModelsAllowed(['embed', 'embed-query'], STARTER);
    expect(r.ok).toBe(true);
    expect(r.models).toEqual(['embed', 'embed-query']);
  });

  it('a Starter key cannot be scoped to rerank — that is a Pro feature', () => {
    // The error must name the entitlement, not a 403 discovered at call time.
    const r = assertModelsAllowed(['rerank'], STARTER);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/not included|plan/i);
  });

  it('a Pro key can carry all three inference aliases beside chat tiers', () => {
    const r = assertModelsAllowed(['smart', 'embed', 'embed-query', 'rerank'], PRO);
    expect(r.ok).toBe(true);
    expect(r.models).toEqual(['smart', 'embed', 'embed-query', 'rerank']);
  });

  it('the two embed aliases are independent scopes, not one value', () => {
    // A corpus job that only embeds passages does not need the query alias;
    // a key scoped to `embed` alone must stay that way.
    const r = assertModelsAllowed(['embed'], STARTER);
    expect(r.ok).toBe(true);
    expect(r.models).toEqual(['embed']);
  });
});
