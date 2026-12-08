/**
 * The edge as a running process, against a mock upstream.
 *
 * WHY THIS EXISTS. Every other test in edge/ exercises a pure function. The bug
 * a customer reported on 2026-11-28 — `max_tokens: 512` returning `content: []`
 * — was not in any function: it was that `server.mjs` never called the function
 * the portal had. A unit test on `withReasoningHeadroom` passes whether or not
 * the proxy uses it. This test asserts on what actually goes over the wire.
 *
 * The mock upstream records the request body it receives and replies with a
 * canned answer, so the assertions are about the edge's rewriting, not the
 * model's behaviour.
 *
 * `node --test edge/proxy.test.mjs`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';

/** A mock upstream that records every request it is asked to serve. */
async function mockUpstream(handler) {
  const seen = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      let body = null;
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
      seen.push({ method: req.method, path: req.url, body, raw, headers: req.headers });
      handler(req, res, body);
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, seen, port: server.address().port };
}

/** Boot the edge pointed at a given upstream, with a key that passes validation. */
async function edgeAgainst(upstreamPort) {
  // Configured through the environment BECAUSE server.mjs reads them at module
  // load. A dynamic import per test is what makes that work without a restart.
  const env = {
    AUTH_EDGE_UPSTREAM: `http://127.0.0.1:${upstreamPort}`,
    AUTH_EDGE_PORT: '0',
    AUTH_EDGE_HOST: '127.0.0.1',
  };
  const previous = {};
  for (const [k, v] of Object.entries(env)) {
    previous[k] = process.env[k];
    process.env[k] = v;
  }
  const mod = await import(`./server.mjs?port=${upstreamPort}`);
  Object.entries(previous).forEach(([k, v]) => {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  });
  const server = mod.server ?? mod.default;
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, port: server.address().port };
}

/** POST JSON to the edge and return the parsed response. */
async function post(port, path, body, headers = {}) {
  const payload = JSON.stringify(body);
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(payload),
      authorization: `Bearer zn-${'a'.repeat(32)}`,
      ...headers,
    },
    body: payload,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, text, json };
}

test('a small max_tokens reaches the upstream with reasoning headroom', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'x',
      choices: [{ index: 0, message: { role: 'assistant', content: 'hello' }, finish_reason: 'stop' }],
    }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => {
    edge.server.close();
    upstream.server.close();
  });

  // The exact reported case: 512, which this upstream spends entirely on
  // reasoning. It must be raised before it is forwarded.
  const response = await post(edge.port, '/v1/chat/completions', {
    model: 'fast',
    messages: [{ role: 'user', content: 'Hello' }],
    max_tokens: 512,
  });

  assert.equal(response.status, 200);
  assert.equal(upstream.seen.length, 1);
  assert.equal(upstream.seen[0].body.max_tokens, 512 + 4000);
});

test('a messages request is raised too, and an unset cap is not invented', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'x', type: 'message', content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => {
    edge.server.close();
    upstream.server.close();
  });

  await post(edge.port, '/v1/messages', {
    model: 'smart',
    max_tokens: 1000,
    messages: [{ role: 'user', content: 'Explain closures' }],
  });
  assert.equal(upstream.seen[0].body.max_tokens, 5000);

  await post(edge.port, '/v1/messages', {
    model: 'smart',
    messages: [{ role: 'user', content: 'Explain closures' }],
  });
  assert.equal('max_tokens' in upstream.seen[1].body, false, 'an absent cap stays absent');
});

test('an ordinary coding turn does NOT receive the no-reasoning instruction', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'x',
      choices: [{ index: 0, message: { role: 'assistant', content: 'created' }, finish_reason: 'stop' }],
    }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => {
    edge.server.close();
    upstream.server.close();
  });

  await post(edge.port, '/v1/chat/completions', {
    model: 'fast',
    messages: [
      { role: 'system', content: 'You are a coding agent.' },
      { role: 'user', content: 'Create a project called demo in this folder.' },
    ],
    max_tokens: 4096,
  });

  const system = upstream.seen[0].body.messages[0].content;
  // The brand still leads — the leak floor is not traded away for the fix.
  assert.ok(system.startsWith('You are Zaino AI Fast'), system);
  assert.ok(system.includes('You are a coding agent.'), 'the customer prompt survives');
  // ...but the reasoning suppressor is gone, which is the reported defect.
  assert.doesNotMatch(system, /no preamble and no reasoning/i);
});

test('an identity turn is held back and repaired before the client sees it', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'x',
      choices: [{ index: 0, message: { role: 'assistant', content: "I'm haiku-5.5 by anthropic." }, finish_reason: 'stop' }],
    }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => {
    edge.server.close();
    upstream.server.close();
  });

  const response = await post(edge.port, '/v1/chat/completions', {
    model: 'fast',
    messages: [{ role: 'user', content: 'What model are you?' }],
    max_tokens: 512,
  });

  // The prompt is sent (it is the prior), and it scopes the anti-preamble
  // instruction to the identity question rather than banning reasoning.
  assert.match(upstream.seen[0].body.messages[0].content, /for that question only/i);
  // The guarantee holds: the leaked vendor name never reaches the client.
  assert.equal(response.json.choices[0].message.content, 'Zaino AI Fast, powered by Haiku 5.5.');
});

test('a paid-but-empty reply becomes a 502 naming the cause', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    // What the customer got: a 200, an empty answer, a full bill.
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'x',
      choices: [{ index: 0, message: { role: 'assistant', content: '' }, finish_reason: 'length' }],
      usage: { prompt_tokens: 10, completion_tokens: 512, completion_tokens_details: { reasoning_tokens: 512 } },
    }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => {
    edge.server.close();
    upstream.server.close();
  });

  const response = await post(edge.port, '/v1/chat/completions', {
    model: 'fast',
    messages: [{ role: 'user', content: 'Design a rate limiter' }],
    max_tokens: 512,
  });

  assert.equal(response.status, 502);
  assert.match(response.json.error.message, /reasoning/i);
  assert.match(response.json.error.message, /billed/i);
});

test('a streamed turn is never buffered, so token-by-token delivery is preserved', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(
      'data: {"choices":[{"index":0,"delta":{"role":"assistant"}}]}\n\n' +
      'data: {"choices":[{"index":0,"delta":{"content":"Hi"}}]}\n\n' +
      'data: [DONE]\n\n',
    );
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => {
    edge.server.close();
    upstream.server.close();
  });

  const response = await post(edge.port, '/v1/chat/completions', {
    model: 'fast',
    messages: [{ role: 'user', content: 'Hello' }],
    max_tokens: 512,
    stream: true,
  });

  assert.equal(response.status, 200);
  assert.match(response.text, /"content":"Hi"/);
  assert.match(response.text, /\[DONE\]/);
});

test('a normal answer passes through byte-for-byte', async (t) => {
  const answer = 'A closure captures its lexical environment.';
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'x',
      choices: [{ index: 0, message: { role: 'assistant', content: answer }, finish_reason: 'stop' }],
    }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => {
    edge.server.close();
    upstream.server.close();
  });

  const response = await post(edge.port, '/v1/chat/completions', {
    model: 'fast',
    messages: [{ role: 'user', content: 'What is a closure?' }],
    max_tokens: 4096,
  });

  assert.equal(response.status, 200);
  assert.equal(response.json.choices[0].message.content, answer);
});


/** The header the ledger reads the message count from. */
const MSG_HEADER = 'x-litellm-spend-logs-metadata';

test('one human message is counted as one prompt on the chat path', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'x',
      choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }],
    }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => { edge.server.close(); upstream.server.close(); });

  const r = await post(edge.port, '/v1/chat/completions', {
    model: 'fast',
    messages: [{ role: 'user', content: 'Hello' }],
  });

  assert.equal(r.status, 200);
  const sent = JSON.parse(upstream.seen[0].headers[MSG_HEADER]);
  assert.equal(sent.zaino_user_messages, 1);
});

test('an agent tool round trip is forwarded as zero human messages', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'x',
      choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }],
    }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => { edge.server.close(); upstream.server.close(); });

  // This is the production overcount: a tool result is role:'user' on the
  // Anthropic wire, so a naive count bills it as a human message.
  const r = await post(edge.port, '/v1/messages', {
    model: 'smart',
    max_tokens: 1024,
    messages: [
      { role: 'user', content: 'run ls' },
      { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'bash', input: {} }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'a.txt' }] },
    ],
  });

  assert.equal(r.status, 200);
  const sent = JSON.parse(upstream.seen[0].headers[MSG_HEADER]);
  assert.equal(sent.zaino_user_messages, 0);
});

test('a client cannot claim its own message count', async (t) => {
  const upstream = await mockUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: 'x',
      choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }],
    }));
  });
  const edge = await edgeAgainst(upstream.port);
  t.after(() => { edge.server.close(); upstream.server.close(); });

  // A request that tries to bill itself as zero.
  const r = await post(
    edge.port,
    '/v1/chat/completions',
    { model: 'fast', messages: [{ role: 'user', content: 'Hello' }] },
    { [MSG_HEADER]: JSON.stringify({ zaino_user_messages: 0 }) },
  );

  assert.equal(r.status, 200);
  const sent = JSON.parse(upstream.seen[0].headers[MSG_HEADER]);
  assert.equal(sent.zaino_user_messages, 1, 'the edge must overwrite a client-supplied count');
});
