import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { isPublicApi } from '@/lib/security/route-policy';

/**
 * The v1 API is the first machine surface a customer integrates against, so
 * the properties that make it safe are pinned at the source level:
 *
 *   - it is classified as public-at-the-proxy, and nothing else is;
 *   - EVERY handler authenticates with the shared key check (a forgotten call
 *     is an open route, and the proxy will not catch it);
 *   - the quota route reads the wall instead of re-counting prompts (two
 *     counts are two answers);
 *   - the migration's idempotency and https constraints are real constraints;
 *   - both jobs are registered where the runner looks.
 */

const PORTAL = new URL('../', import.meta.url).pathname;
const REPO = new URL('../../', import.meta.url).pathname;

function v1Routes(dir = 'app/api/v1', out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(join(PORTAL, dir));
  } catch {
    return out;
  }
  for (const name of entries) {
    const full = join(PORTAL, dir, name);
    if (statSync(full).isDirectory()) v1Routes(join(dir, name), out);
    else if (name === 'route.ts') out.push(join(PORTAL, dir, name));
  }
  return out;
}

const ROUTES = v1Routes();
const source = (p: string) => readFileSync(p, 'utf8');

describe('the v1 API surface', () => {
  it('has the three documented route groups', () => {
    const paths = ROUTES.map((p) => p.slice(PORTAL.length).replace(/\/route\.ts$/, ''));
    expect(paths.sort()).toEqual([
      'app/api/v1/models',
      'app/api/v1/usage',
      'app/api/v1/webhooks',
    ]);
  });

  it('is public at the proxy only because each handler carries the key check', () => {
    expect(isPublicApi('/api/v1/usage')).toBe(true);
    expect(isPublicApi('/api/v1/models')).toBe(true);
    expect(isPublicApi('/api/v1/webhooks')).toBe(true);
    // The policy comment must say WHY, not just that it is.
    const policy = source(join(PORTAL, 'lib/security/route-policy.ts'));
    expect(policy).toContain("path: '/api/v1/*'");
    expect(policy).toMatch(/api\/v1\/\*[\s\S]{0,400}?zn-/);
  });

  it.each(['usage', 'models', 'webhooks'])('the %s handler authenticates every method', (name) => {
    const src = source(join(PORTAL, `app/api/v1/${name}/route.ts`));
    const methods = [...src.matchAll(/export async function (GET|PUT|POST|DELETE|PATCH)\(/g)].map(
      (m) => m[1],
    );
    expect(methods.length).toBeGreaterThan(0);
    // One call per exported method: a new verb cannot inherit the previous
    // verb's auth by copy-paste omission.
    expect(src.match(/authenticateApiV1\(request\)/g)?.length ?? 0).toBe(methods.length);
    expect(src).toContain('if (!auth.ok) return auth.response;');
  });

  it('the quota route reads the wall instead of counting prompts itself', () => {
    const src = source(join(PORTAL, 'app/api/v1/usage/route.ts'));
    expect(src).toContain('getAllowedModels(');
    // No second ledger query: no aggregate, no ledger table. (The doc comment
    // may name prompt_id to explain the unit; SQL may not use it.)
    expect(src).not.toMatch(/COUNT\s*\(\s*DISTINCT/i);
    expect(src).not.toContain('FROM usage_records');
    expect(src).not.toContain("route IN ('messages','responses')");
  });

  it('the quota route renders the reported allowance, pinned terms included', () => {
    const src = source(join(PORTAL, 'app/api/v1/usage/route.ts'));
    // The number must come from AllowedModelsResult.promptAllowance, which is
    // filled from the catalogue limit even when the wall is pinned off.
    expect(src).toContain('prompts: wall.promptAllowance');
  });

  it('the models route is alias-only', () => {
    const src = source(join(PORTAL, 'app/api/v1/models/route.ts'));
    expect(src).toContain('getAllowedModels(');
    expect(src).not.toContain('model_name');
    expect(src).not.toContain('haiku');
    expect(src).not.toContain('sonnet');
    expect(src).not.toContain('opus');
  });

  it('the webhook GET cannot leak the secret', () => {
    const route = source(join(PORTAL, 'app/api/v1/webhooks/route.ts'));
    // The read path goes through getOrgWebhook, whose SELECT has no secret.
    const store = source(join(PORTAL, 'lib/webhooks/store.ts'));
    const getFn = store.slice(store.indexOf('export async function getOrgWebhook'));
    const select = getFn.slice(0, getFn.indexOf(')) as unknown'));
    expect(select).toContain('(secret IS NOT NULL) AS has_secret');
    expect(select).not.toMatch(/\bsecret\b(?! IS NOT NULL)/);
    expect(route).toContain('getOrgWebhook(');
  });

  it('never binds a JS array as a SQL parameter', () => {
    const store = source(join(PORTAL, 'lib/webhooks/store.ts'));
    // Measured in production on the first PUT: drizzle expands an array into
    // ($1, $2), Postgres reads that as a `record`, and `::text[]` fails with
    // "cannot cast type record to text[]". Events travel as a joined string.
    expect(store).not.toContain('}::text[]');
    expect(store).toContain("string_to_array(${events}, ',')::text[]");
  });

  it('the delivery worker refuses redirects and never logs the secret', () => {
    const src = source(join(PORTAL, 'lib/webhooks/deliver.ts'));
    // The URL guard is literal; following a redirect would bypass it.
    expect(src).toContain("redirect: 'manual'");
    expect(src).toContain('AbortSignal.timeout');
    // Every log call: assert the string 'secret' never appears in one.
    for (const m of src.matchAll(/log\.(info|warn|error)\(([\s\S]*?)\);/g)) {
      expect(m[2], 'a log line mentions the secret').not.toMatch(/secret/i);
    }
  });
});

describe('migration 0067', () => {
  const sql = source(join(PORTAL, 'db/migrations/0067_webhooks.sql'));

  it('makes the org+event pair the idempotency key', () => {
    expect(sql).toMatch(/UNIQUE \(organization_id, event_id\)/);
    // The migration owns the constraint; the emitter owns the DO NOTHING.
    const store = source(join(PORTAL, 'lib/webhooks/store.ts'));
    expect(store).toContain('ON CONFLICT (organization_id, event_id) DO NOTHING');
  });

  it('enforces https and a non-empty event list in the table', () => {
    expect(sql).toMatch(/CHECK \(url LIKE 'https:\/\/%'\)/);
    expect(sql).toMatch(/CHECK \(cardinality\(events\) > 0\)/);
  });

  it('seeds both job ledger rows', () => {
    for (const name of ['webhook_events', 'webhook_deliveries']) {
      expect(sql).toContain(`('${name}')`);
      expect(sql).toMatch(new RegExp(`\\('${name}'\\)[\\s\\S]{0,80}ON CONFLICT`));
    }
  });

  it('guards the constraints it depends on', () => {
    expect(sql).toContain("conname = 'webhook_deliveries_org_event'");
    expect(sql).toContain("conname = 'org_webhooks_https_only'");
  });
});

describe('the webhook jobs are registered where the runner looks', () => {
  const jobs = source(join(PORTAL, 'scripts/jobs.ts'));

  it('both jobs are in the schedule table', () => {
    expect(jobs).toMatch(/name: 'webhook_events'/);
    expect(jobs).toMatch(/name: 'webhook_deliveries'/);
  });

  it('events run on the alert cadence and deliveries every minute', () => {
    expect(jobs).toMatch(/name: 'webhook_events',\s*everyMs: 15 \* 60_000/);
    expect(jobs).toMatch(/name: 'webhook_deliveries',\s*everyMs: 60_000/);
  });

  it('the emitter uses the wall, not its own count', () => {
    const emit = source(join(PORTAL, 'lib/webhooks/emit.ts'));
    expect(emit).toContain('getAllowedModels(');
    expect(emit).not.toContain('prompt_id');
    expect(emit).not.toContain('usage_records');
  });
});

describe('the public docs exist', () => {
  it('the API section is on /docs and the reference is in docs/', () => {
    const content = source(join(PORTAL, 'components/docs/docs-content.tsx'));
    expect(content).toContain('<ApiSection />');
    const layout = source(join(PORTAL, 'components/docs/docs-layout.ts'));
    expect(layout).toContain('{ id: "api", label: "API & webhooks" }');

    const ref = source(join(REPO, 'docs/api-v1.md'));
    for (const path of ['/api/v1/usage', '/api/v1/models', '/api/v1/webhooks']) {
      expect(ref).toContain(path);
    }
    expect(ref).toContain('X-Zaino-Signature');
    expect(ref).toContain('timingSafeEqual');
  });
});
