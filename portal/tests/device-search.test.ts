/**
 * The device-key web search route.
 *
 * WHAT THIS PINS. The route's whole value is that it is the SAME search the
 * web chat runs — not a second implementation that drifts. So the assertions
 * are about reuse and auth, both of which fail silently:
 *
 *   1. it imports `webSearch` from `lib/chat/web-search`, so a backend,
 *      timeout or sanitiser change lands on both surfaces at once;
 *   2. it resolves the caller from the bearer key, never from the query
 *      string, so a search cannot be made on another org's behalf;
 *   3. a deployment with no search backend answers fail-closed instead of
 *      an empty 200 the client would render as "no results".
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { isPublicApi } from '@/lib/security/route-policy';

const PORTAL = new URL('../', import.meta.url).pathname;
const src = readFileSync(join(PORTAL, 'app/api/device/search/route.ts'), 'utf8');

describe('device web search route', () => {
  it('is reachable without a session because the bearer IS the credential', () => {
    expect(isPublicApi('/api/device/search')).toBe(true);
  });

  it('reuses the web chat search implementation rather than a second one', () => {
    expect(src).toContain("from '@/lib/chat/web-search'");
    for (const fn of ['webSearch', 'webSearchConfigured', 'searchQueryFrom', 'searchResultLimit']) {
      expect(src, `route must use ${fn} from the shared module`).toContain(fn);
    }
    // The comment may name the providers; the CODE must not. A direct
    // `fetch` to one of them is the second implementation this route exists
    // to avoid.
    const code = src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');
    expect(code).not.toMatch(/searxng|brave|tavily/i);
  });

  it('resolves the scoped actor from the key, not the query string', () => {
    expect(src).toContain('bearerKey(request)');
    expect(src).toContain('deviceActorForKey(key)');
    expect(src).toContain('getAllowedModels(orgId, userId)');
    // A caller-supplied org/user id would defeat the scoping above.
    expect(src).not.toMatch(/searchParams\.get\(['"](org|user)/);
  });

  it('throttles per key digest, so the table holds no credential', () => {
    expect(src).toContain('keyDigest(key)');
    expect(src).toMatch(/rateLimit\(`device-search:/);
  });

  it('fails closed when the deployment has no search backend', () => {
    expect(src).toContain('if (!webSearchConfigured())');
  });
});
