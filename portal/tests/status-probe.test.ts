/**
 * Status page — the guarantees that make it a status page rather than a badge.
 *
 * THE BUG THIS PINS. `probe.ts` once issued the SAME fetch to
 * `LITELLM_BASE/health/readiness` for both the "API gateway" and "Credential
 * edge" rows, and a `SELECT 1` for "Portal". So one measurement was shown
 * twice, one label named a service it never touched, and no probe left the
 * box — the page could not answer whether a visitor could reach us. These are
 * source-level assertions (no network, no DB) because the shape is what
 * regressed: four DISTINCT probes, table-driven, at least two over the public
 * path.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SRC = readFileSync(resolve(__dirname, '..', 'lib/status/probe.ts'), 'utf8');

describe('status probes', () => {
  it('probes the public API, the edge, the portal and the database', () => {
    expect(SRC).toContain('API_ORIGIN');
    expect(SRC).toContain('PORTAL_ORIGIN');
    // The four component ids the page renders.
    for (const id of ["'api'", "'edge'", "'portal'", "'database'"]) {
      expect(SRC, `missing component ${id}`).toContain(`id: ${id}`);
    }
  });

  it('does not probe the gateway twice with one URL', () => {
    // The exact regression: `/health/readiness` used for both api and edge.
    // Strip comment lines first — the explanation above legitimately names the
    // old URL, only executable code must not.
    const code = SRC.split('\n')
      .filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l))
      .join('\n');
    const readiness = code.match(/health\/readiness/g) ?? [];
    expect(readiness.length).toBe(0);
  });

  it('leaves the box — at least one probe hits a public origin', () => {
    // `API_ORIGIN` / `PORTAL_ORIGIN` are absolute https origins, so the probe
    // crosses the network rather than a loopback. Assert both are constructed
    // from the public env, and that a public fetch exists.
    expect(SRC).toMatch(/new URL|`\$\{API_ORIGIN\}/);
    expect(SRC).toContain('`${API_ORIGIN}/v1/models`');
    expect(SRC).toContain('`${PORTAL_ORIGIN}/api/health`');
  });

  it('caches the result so a reload does not re-probe', () => {
    expect(SRC).toContain('CACHE_MS');
    expect(SRC).toContain('cached');
  });

  it('checks the credential boundary with a malformed zn- key, proving strict auth refused it', () => {
    // The old assertion pinned `auth_edge_error` from the deleted auth-edge
    // service (docs/agentgateway-migration.md). agentgateway now answers a
    // strict 401 with a plain-text body; a 200 or 404 would mean the auth
    // policy or the Caddy allowlist changed, not that the service is down.
    // Comments are stripped: the docblock explains what was removed.
    const code = SRC.split('\n')
      .filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l))
      .join('\n');
    expect(code).toContain("Bearer zn-");
    expect(code).toContain('authentication failed');
    expect(code).not.toContain('auth_edge_error');
  });
});
