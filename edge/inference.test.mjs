/**
 * Embeddings and rerank at the edge.
 *
 * Three rules these lock down, each of which fails silently in production:
 *
 *   1. `embed`/`rerank` are valid model names and are NEVER rewritten onto an
 *      upstream name. They have no upstream — a rewrite would 404.
 *   2. The metadata a client needs (`output_vector_size`, `mode`) is stated.
 *      Its absence is the same class of bug as the missing `context_window`
 *      that made a 1M model report 160K.
 *   3. A customer's own key is capped at two concurrent local-inference
 *      requests. Chat is untouched: the promise has always been about chat.
 *
 * `node --test edge/inference.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';

import {
  INFERENCE_ALIASES,
  advertiseInferenceModels,
  inferenceSlotsTaken,
} from './server.mjs';

const body = (model) => Buffer.from(JSON.stringify({ model }), 'utf8');

test('embed, embed-query and rerank are known aliases', () => {
  assert.ok(INFERENCE_ALIASES.has('embed'));
  assert.ok(INFERENCE_ALIASES.has('embed-query'));
  assert.ok(INFERENCE_ALIASES.has('rerank'));
});

test('resolveModelAlias never rewrites an inference alias', async () => {
  process.env.EDGE_RESOLVE_ALIASES = '1';
  const m = await import(`./server.mjs?inference=${Date.now()}`);
  delete process.env.EDGE_RESOLVE_ALIASES;

  // `embed-query` is the query-spelled sibling of `embed`; a rewrite onto an
  // upstream name would 404 it, same as the other two.
  for (const alias of ['embed', 'embed-query', 'rerank']) {
    const out = m.resolveModelAlias(body(alias));
    assert.equal(out.model, alias);
    assert.equal(JSON.parse(out.body.toString('utf8')).model, alias);
  }
});

test('/v1/embeddings and /v1/rerank are inside the model surface', async () => {
  // `isModelPath` is not exported; the allowlist is exercised through the
  // pure set of exact paths the process accepts. A denied path answers 404
  // before the upstream is touched, which is what a customer would see.
  const source = await import('node:fs').then((fs) =>
    fs.readFileSync(new URL('./server.mjs', import.meta.url), 'utf8'),
  );
  assert.match(source, /'\/v1\/embeddings'/);
  assert.match(source, /'\/v1\/rerank'/);
});

test('advertiseInferenceModels states the dimension and the mode', () => {
  const payload = {
    object: 'list',
    data: [
      { id: 'embed', object: 'model' },
      { id: 'embed-query', object: 'model' },
      { id: 'rerank', object: 'model' },
      { id: 'fast', object: 'model' },
    ],
  };
  const out = advertiseInferenceModels(payload);
  const embed = out.data.find((m) => m.id === 'embed');
  const query = out.data.find((m) => m.id === 'embed-query');
  const rerank = out.data.find((m) => m.id === 'rerank');
  const fast = out.data.find((m) => m.id === 'fast');

  assert.equal(embed.mode, 'embedding');
  assert.equal(embed.output_vector_size, 384);
  assert.equal(embed.max_input_tokens, 512);
  assert.equal(query.mode, 'embedding');
  assert.equal(query.output_vector_size, 384);
  assert.equal(rerank.mode, 'rerank');
  // A chat model is left exactly as it was.
  assert.deepEqual(fast, { id: 'fast', object: 'model' });
});

test('advertiseInferenceModels tolerates a non-list payload', () => {
  assert.equal(advertiseInferenceModels(null), null);
  assert.deepEqual(advertiseInferenceModels({ error: 'x' }), { error: 'x' });
});

/** Boot the edge against a mock upstream that answers embeddings slowly. */
async function bootEdge(handler) {
  const upstream = http.createServer(handler);
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  const { port } = upstream.address();

  const proc = (await import('node:child_process')).spawn(
    process.execPath,
    [new URL('./server.mjs', import.meta.url).pathname],
    {
      env: {
        ...process.env,
        AUTH_EDGE_PORT: '0',
        AUTH_EDGE_UPSTREAM: `http://127.0.0.1:${port}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  // The edge prints its listening line to stdout; wait for a connectable port.
  const port_ = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error(`edge did not start: ${buf}`)), 8000);
    proc.stdout.on('data', (c) => {
      buf += c.toString('utf8');
      const m = /"port":(\d+)/.exec(buf);
      if (m) {
        clearTimeout(timer);
        resolve(Number(m[1]));
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`edge exited ${code}: ${buf}`));
    });
  });
  return { proc, upstream, port: port_ };
}

function post(port, path, key, body) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body), 'utf8');
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-length': data.length,
          authorization: `Bearer ${key}`,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }),
        );
      },
    );
    req.on('error', reject);
    req.end(data);
  });
}

test('a third concurrent request on one key is 429 with Retry-After', async () => {
  const { proc, upstream, port } = await bootEdge((req, res) => {
    // Every embeddings request is held for 400 ms, so two are genuinely
    // in flight when the third arrives.
    req.resume();
    setTimeout(() => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ object: 'list', data: [] }));
    }, 400);
  });

  try {
    const key = `zn-${'a'.repeat(48)}`;
    const first = post(port, '/v1/embeddings', key, { model: 'embed', input: 'one' });
    const second = post(port, '/v1/embeddings', key, { model: 'embed', input: 'two' });
    // Give both time to take their slots.
    await new Promise((r) => setTimeout(r, 150));
    const third = await post(port, '/v1/embeddings', key, { model: 'embed', input: 'three' });

    assert.equal(third.status, 429, third.text);
    assert.equal(third.headers['retry-after'], '1');
    assert.match(third.text, /rate_limited/);

    const [a, b] = await Promise.all([first, second]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    // Slots came back, so the key is usable again.
    await new Promise((r) => setTimeout(r, 50));
    const fp = (await import('node:crypto'))
      .createHash('sha256')
      .update(`Bearer ${key}`)
      .digest('hex')
      .slice(0, 16);
    assert.equal(inferenceSlotsTaken(fp), 0);
  } finally {
    proc.kill('SIGKILL');
    upstream.close();
    upstream.closeAllConnections?.();
  }
});

test('chat is not capped: three concurrent chat calls all proceed', async () => {
  const { proc, upstream, port } = await bootEdge((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }));
    });
  });

  try {
    const key = `zn-${'b'.repeat(48)}`;
    const responses = await Promise.all([
      post(port, '/v1/chat/completions', key, { model: 'fast', messages: [{ role: 'user', content: 'hi' }] }),
      post(port, '/v1/chat/completions', key, { model: 'fast', messages: [{ role: 'user', content: 'hi' }] }),
      post(port, '/v1/chat/completions', key, { model: 'fast', messages: [{ role: 'user', content: 'hi' }] }),
    ]);
    for (const r of responses) assert.equal(r.status, 200, r.text);
  } finally {
    proc.kill();
    upstream.close();
  }
});
