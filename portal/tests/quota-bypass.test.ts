import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('quota bypasses stay closed', () => {
  it('counts a free regenerate, whose flag the client controls', () => {
    const route = readFileSync('app/api/chat/route.ts', 'utf8');
    const limit = /const freeLimit =[\s\S]*?;/.exec(route)?.[0];
    expect(limit).toContain("wall.kind === 'free'");
    expect(limit).not.toContain('regenerate');
  });

  it('strips the metering headers on every public route to the gateway', () => {
    const caddy = readFileSync('../config/Caddyfile', 'utf8');
    const proxies = caddy.match(/reverse_proxy \{\$AGW_UPSTREAM[\s\S]*?\n\t\}/g) ?? [];
    expect(proxies.length).toBeGreaterThan(0);
    for (const proxy of proxies) {
      expect(proxy).toContain('header_up -X-Zaino-User-Messages');
      expect(proxy).toContain('header_up -X-Zaino-Prompt-Id');
    }
  });

  it('resolves no key plan for a free account, for either mint path', () => {
    const store = readFileSync('lib/keys/store.ts', 'utf8');
    expect(store).toContain("planKindFor(live.code, live.status) === 'free') return null");
  });
});
