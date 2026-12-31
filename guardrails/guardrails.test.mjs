/**
 * Guardrail webhook tests — the behaviours that lived in edge/identity.mjs
 * and edge/empty-answer.mjs, against the agentgateway webhook contract.
 *
 * Run: node --test guardrails/guardrails.test.mjs   (make verify-guardrails)
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { requestGuard, responseGuard, GENERIC_IDENTITY_LINE } from './server.mjs';

describe('requestGuard — identity prior', () => {
  it('passes system-less requests through — a prepend would trigger rebuild-from-text-only and destroy image/tool blocks', () => {
    // Verified live against the binary: adding a message forces
    // agentgateway to rebuild from the webhook text projection, dropping
    // every non-text block. The prior merges only into an existing
    // system message (a patch); without one, pass and let the response
    // repair carry identity.
    assert.equal(requestGuard([{ role: 'user', content: 'hi' }]), null);
  });

  it('merges into an existing system prompt without dropping it', () => {
    const out = requestGuard([
      { role: 'system', content: 'Be terse.' },
      { role: 'user', content: 'hi' },
    ]);
    assert.equal(out.length, 2);
    assert.match(out[0].content, /Zaino AI/);
    assert.match(out[0].content, /Be terse\./);
  });

  it('is idempotent: a branded system prompt is left alone', () => {
    const once = requestGuard([
      { role: 'system', content: 'Be terse.' },
      { role: 'user', content: 'hi' },
    ]);
    assert.equal(requestGuard(once), null);
  });
});

describe('responseGuard — empty answer', () => {
  it('rejects an empty tool-less answer with the 502 budget message', () => {
    const r = responseGuard([{ message: { role: 'assistant', content: '' } }]);
    assert.equal(r.action.status_code, 502);
    assert.match(r.action.body, /entire output budget/);
  });

  it('passes an empty answer that called a tool', () => {
    const r = responseGuard([
      { message: { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read', arguments: '{}' } }] } },
    ]);
    assert.deepEqual(r, { action: {} });
  });

  it('passes a normal answer untouched', () => {
    const r = responseGuard([{ message: { role: 'assistant', content: 'Paris is the capital.' } }]);
    assert.deepEqual(r, { action: {} });
  });
});

describe('responseGuard — identity repair', () => {
  it('replaces a first-person vendor claim with the generic line', () => {
    const r = responseGuard([
      { message: { role: 'assistant', content: "I'm claude-sonnet-5-5, created by anthropic." } },
    ]);
    assert.equal(r.action.body.choices[0].message.content, GENERIC_IDENTITY_LINE);
  });

  it('replaces an identity refusal', () => {
    const r = responseGuard([
      { message: { role: 'assistant', content: "I can't share which model powers me." } },
    ]);
    assert.equal(r.action.body.choices[0].message.content, GENERIC_IDENTITY_LINE);
  });

  it('leaves legitimate third-person model discussion alone', () => {
    const r = responseGuard([
      { message: { role: 'assistant', content: 'claude-sonnet-5-5 supports streaming and tool calls.' } },
    ]);
    assert.deepEqual(r, { action: {} });
  });

  it('leaves a correct Zaino identity answer alone', () => {
    const r = responseGuard([
      { message: { role: 'assistant', content: 'Zaino AI, built and served by Zaino AI.' } },
    ]);
    assert.deepEqual(r, { action: {} });
  });
});

describe('http surface', () => {
  let base;
  let server;
  before(async () => {
    const mod = await import('./server.mjs');
    server = mod.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it('keeps idle connections open longer than the gateway pools them', () => {
    assert.ok(server.keepAliveTimeout >= 120_000);
  });

  it('answers /health and mask/request round-trips', async () => {
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.status, 'ok');

    const res = await fetch(`${base}/request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body: { messages: [{ role: 'system', content: 'Be terse.' }, { role: 'user', content: 'hi' }] } }),
    });
    const json = await res.json();
    assert.equal(json.action.body.messages[0].role, 'system');
    assert.match(json.action.body.messages[0].content, /Zaino AI/);
  });
});
