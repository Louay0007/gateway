/**
 * The agentgateway key client against a fake config-resource API.
 *
 * Pins the shapes verified live against the v1.8.1 binary:
 *   PUT    /api/config/resources/llm.apiKey        create (keyHash, never raw)
 *   GET    /api/config/resources/llm.apiKey        list
 *   PUT    /api/config/resources/llm.apiKey/{id}   update (full replace)
 *   DELETE /api/config/resources/llm.apiKey/{id}   revoke; 404 = already gone
 *
 * The bug class these guard: sending the raw key, losing metadata on
 * update (replace-not-merge), and treating `allowedModels: []` as
 * anything other than deny-all.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

const ORIGINAL = { ...process.env };

beforeEach(() => {
  vi.resetModules();
  process.env.AGENTGATEWAY_ADMIN_BASE = 'http://agw.test';
  delete process.env.AGENTGATEWAY_ADMIN_KEY;
});

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...ORIGINAL };
});

interface RecordedCall {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

function fakeApi(resources: Array<Record<string, unknown>>) {
  const calls: RecordedCall[] = [];
  const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    calls.push({ method, url: String(url), body });
    const path = new URL(String(url)).pathname;

    if (method === 'GET' && path === '/api/config/resources/llm.apiKey') {
      return new Response(JSON.stringify({ resources }), { status: 200 });
    }
    if (method === 'PUT' && path === '/api/config/resources/llm.apiKey') {
      const value = (body as { resources: Array<{ value: Record<string, unknown> }> }).resources[0]!.value;
      return new Response(
        JSON.stringify({ resources: [{ id: 'res-1', kind: 'llm.apiKey', value, source: 'database' }] }),
        { status: 200 },
      );
    }
    if (method === 'PUT' && path.startsWith('/api/config/resources/llm.apiKey/')) {
      const id = path.split('/').pop();
      return new Response(JSON.stringify({ resources: [{ id, kind: 'llm.apiKey', value: body?.value }] }), { status: 200 });
    }
    if (method === 'DELETE' && path.startsWith('/api/config/resources/llm.apiKey/')) {
      const id = path.split('/').pop();
      const known = resources.some((r) => r.id === id);
      return new Response(JSON.stringify({}), { status: known ? 200 : 404 });
    }
    return new Response(JSON.stringify({ error: 'unexpected ' + method + ' ' + path }), { status: 500 });
  });
  vi.stubGlobal('fetch', fetchSpy);
  return { calls, fetchSpy };
}

describe('generateKey', () => {
  it('PUTs a sha256 keyHash with org/user metadata and allowedModels', async () => {
    const { calls } = fakeApi([]);
    const { generateKey } = await import('@/lib/agentgateway/client');

    const issued = await generateKey({
      key: 'zn-abc123',
      keyAlias: 'acme-laptop',
      organizationId: 'org-1',
      userId: 'user-9',
      models: ['fast', 'smart'],
    });

    expect(issued.token).toBe('res-1');
    expect(issued.key).toBe('zn-abc123');
    const put = calls.find((c) => c.method === 'PUT')!;
    const value = (put.body as { resources: Array<{ value: Record<string, unknown> }> }).resources[0]!.value;
    const expectedHash = createHash('sha256').update('zn-abc123').digest('hex');
    expect(value.keyHash).toBe(`sha256:${expectedHash}`);
    expect(value).not.toHaveProperty('key');
    // Tier pushes expand to include the claude-* picker twins: agentgateway
    // has no rewrite step, so a key without them 403s on claude-* calls.
    expect(value.allowedModels).toEqual(['fast', 'smart', 'claude-fast', 'claude-smart']);
    const metadata = value.metadata as Record<string, unknown>;
    expect(metadata.zaino_org_id).toBe('org-1');
    expect(metadata.zaino_user_id).toBe('user-9');
    expect(metadata.zaino_key_hash).toBe(expectedHash);
  });
});

describe('updateKey', () => {
  it('replays keyHash + metadata and changes only allowedModels', async () => {
    const existing = {
      id: 'res-9',
      kind: 'llm.apiKey',
      value: {
        keyHash: 'sha256:deadbeef',
        metadata: { name: 'k', zaino_org_id: 'org-1', zaino_user_id: 'user-9' },
        allowedModels: ['fast', 'smart'],
      },
    };
    const { calls } = fakeApi([existing]);
    const { updateKey } = await import('@/lib/agentgateway/client');

    await updateKey('res-9', { models: [] });

    const put = calls.find((c) => c.method === 'PUT')!;
    expect(put.url).toContain('/llm.apiKey/res-9');
    const value = put.body!.value as Record<string, unknown>;
    expect(value.keyHash).toBe('sha256:deadbeef');
    expect((value.metadata as Record<string, unknown>).zaino_org_id).toBe('org-1');
    expect(value.allowedModels).toEqual([]);
  });

  it('404s loudly for an unknown key id', async () => {
    fakeApi([]);
    const { updateKey } = await import('@/lib/agentgateway/client');
    await expect(updateKey('nope', { models: ['fast'] })).rejects.toMatchObject({ status: 404 });
  });
});

describe('deleteKey', () => {
  it('DELETEs by resource id and tolerates an already-deleted key', async () => {
    const { calls } = fakeApi([{ id: 'res-1', value: {} }]);
    const { deleteKey } = await import('@/lib/agentgateway/client');

    await deleteKey('res-1');
    await deleteKey('res-gone'); // 404 from the fake — must not throw

    const deletes = calls.filter((c) => c.method === 'DELETE');
    expect(deletes).toHaveLength(2);
    expect(deletes[0]!.url).toContain('/llm.apiKey/res-1');
  });
});

describe('createKeyByHash (migration seed path)', () => {
  it('PUTs the precomputed hash and returns the resource id', async () => {
    const { calls } = fakeApi([]);
    const { createKeyByHash } = await import('@/lib/agentgateway/client');

    const hex = 'a'.repeat(64);
    const issued = await createKeyByHash({
      keyHashHex: hex,
      name: 'seeded',
      metadata: { zaino_org_id: 'org-1' },
      models: ['fast'],
    });

    expect(issued.token).toBe('res-1');
    const put = calls.find((c) => c.method === 'PUT')!;
    const value = (put.body as { resources: Array<{ value: Record<string, unknown> }> }).resources[0]!.value;
    expect(value.keyHash).toBe(`sha256:${hex}`);
    expect(value).not.toHaveProperty('key');
    expect(value.allowedModels).toEqual(['fast', 'claude-fast']);
  });
});

describe('listKeys / getKeyInfo', () => {
  it('reads models back from the resource', async () => {
    fakeApi([
      { id: 'res-7', value: { keyHash: 'sha256:x', metadata: {}, allowedModels: ['smart'] } },
    ]);
    const { listKeys, getKeyInfo } = await import('@/lib/agentgateway/client');

    expect(await listKeys()).toHaveLength(1);
    const info = await getKeyInfo('res-7');
    expect(info.models).toEqual(['smart']);
    // Twins are a push-time expansion only; display strips them back off.
    const { withClaudeTwins } = await import('@/lib/agentgateway/client');
    expect(withClaudeTwins(['fast'])).toEqual(['fast', 'claude-fast']);
    expect(withClaudeTwins(['embed'])).toEqual(['embed']);
  });
});
