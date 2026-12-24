import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHedge, hedgeDelayMs } from './server.mjs';

const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe('hedge proxy', () => {
  let upstream, proxy, base, calls, aborted, plan;

  before(async () => {
    upstream = http.createServer(async (req, res) => {
      let body = '';
      for await (const c of req) body += c;
      const n = calls.push({ url: req.url, headers: req.headers, body });
      // Bound now: a disconnect can land after the next test has reset the list.
      const dropped = aborted;
      res.on('close', () => { if (!res.writableFinished) dropped.push(n); });
      await plan(n, res);
    });
    const port = await listen(upstream);
    proxy = createHedge({
      upstream: `http://127.0.0.1:${port}/v1`,
      streamDelay: () => 80,
      jsonDelay: () => 400,
      backoffMs: 5,
      maxConcurrentHedges: 2,
      log: () => {},
    });
    base = `http://127.0.0.1:${await listen(proxy)}/v1`;
  });
  after(() => { proxy.close(); upstream.close(); upstream.closeAllConnections(); });
  beforeEach(() => { calls = []; aborted = []; });

  const post = (body, init = {}) => fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer k' },
    body: JSON.stringify(body),
    ...init,
  });
  const ok = (res, text) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end(text); };

  it('forwards path, auth and body unchanged, once, when the upstream is quick', async () => {
    plan = (n, res) => ok(res, 'one');
    const body = { stream: true, messages: [{ role: 'user', content: 'é' }] };
    const r = await post(body);
    assert.equal(await r.text(), 'one');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, '/v1/chat/completions');
    assert.equal(calls[0].headers.authorization, 'Bearer k');
    assert.equal(calls[0].body, JSON.stringify(body));
  });

  it('answers from a second attempt when a stream stalls, and drops the stalled one', async () => {
    plan = async (n, res) => { if (n === 1) await sleep(1500); if (!res.destroyed) ok(res, `from ${n}`); };
    const t = Date.now();
    const r = await post({ stream: true });
    assert.equal(await r.text(), 'from 2');
    assert.ok(Date.now() - t < 700);
    await sleep(30);
    assert.deepEqual(aborted, [1]);
  });

  it('keeps the first attempt alive: if it wins after the hedge started, it is used', async () => {
    plan = async (n, res) => { await sleep(n === 1 ? 130 : 1000); if (!res.destroyed) ok(res, `from ${n}`); };
    assert.equal(await (await post({ stream: true })).text(), 'from 1');
    assert.equal(calls.length, 2);
  });

  it('starts a third attempt when the second one stalls too', async () => {
    plan = async (n, res) => { if (n < 3) await sleep(1500); if (!res.destroyed) ok(res, `from ${n}`); };
    const t = Date.now();
    assert.equal(await (await post({ stream: true })).text(), 'from 3');
    assert.ok(Date.now() - t < 700);
    await sleep(30);
    assert.deepEqual(aborted.sort(), [1, 2]);
  });

  it('does not hedge a slow non-streaming answer at the streaming delay', async () => {
    plan = async (n, res) => { await sleep(200); ok(res, '{}'); };
    await (await post({ stream: false })).text();
    assert.equal(calls.length, 1);
  });

  it('retries 5xx and 429, then returns the last failure verbatim', async () => {
    plan = (n, res) => { res.writeHead(n === 1 ? 429 : 500); res.end(`fail ${n}`); };
    const r = await post({ stream: true });
    assert.equal(r.status, 500);
    assert.equal(await r.text(), 'fail 3');
    assert.equal(calls.length, 3);
  });

  it('returns a client error at once, without retrying', async () => {
    plan = (n, res) => { res.writeHead(400); res.end('bad'); };
    const r = await post({ stream: true });
    assert.equal(r.status, 400);
    assert.equal(calls.length, 1);
  });

  it('delivers the first chunk before the answer is finished', async () => {
    plan = async (n, res) => { res.writeHead(200); res.write('a'); await sleep(300); res.end('b'); };
    const t = Date.now();
    const reader = (await post({ stream: true })).body.getReader();
    assert.equal(Buffer.from((await reader.read()).value).toString(), 'a');
    assert.ok(Date.now() - t < 200);
    await reader.cancel();
  });

  it('cancels every upstream attempt when the client leaves', async () => {
    plan = async (n, res) => { await sleep(600); if (!res.destroyed) res.end(); };
    const ac = new AbortController();
    const p = post({ stream: true }, { signal: ac.signal }).catch(() => {});
    await sleep(120);
    ac.abort();
    await p;
    await sleep(50);
    assert.equal(calls.length, 2);
    assert.deepEqual(aborted.sort(), [1, 2]);
  });

  it('caps concurrent hedges so an outage does not double the load', async () => {
    plan = async (n, res) => { await sleep(250); ok(res, 'x'); };
    await Promise.all([1, 2, 3, 4, 5].map(async () => (await post({ stream: true })).text()));
    assert.equal(calls.length, 7);
  });

  it('answers 502 when the upstream cannot be reached', async () => {
    const dead = createHedge({ upstream: 'http://127.0.0.1:1/v1', backoffMs: 1, log: () => {} });
    const port = await listen(dead);
    const r = await fetch(`http://127.0.0.1:${port}/v1/messages`, { method: 'POST', body: '{}' });
    assert.equal(r.status, 502);
    assert.equal((await r.json()).error.type, 'api_error');
    dead.close();
  });

  it('serves /health itself', async () => {
    assert.equal((await fetch(base.replace('/v1', '/health'))).status, 200);
    assert.equal(calls.length, 0);
  });
});

it('waits longer before hedging larger prompts', () => {
  assert.ok(hedgeDelayMs(10_000) < hedgeDelayMs(1_000_000));
  assert.ok(hedgeDelayMs(1_000_000) < hedgeDelayMs(3_000_000));
});
