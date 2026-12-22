/**
 * Minimal stand-in for agentgateway's admin config-resource API, for the
 * `verify-activation-codes` proof when the real gateway is not running.
 *
 * It answers the two calls `syncOrganizationEntitlements` makes for an org
 * with no keys: `GET /api/config/resources/llm.apiKey` → an empty list, and
 * `PUT` → the submitted resource. That is enough for the DB half of the sync
 * (the entitlements row) to run for real without a gateway.
 *
 * Usage: node scripts/fake-agentgateway-admin.mjs <port>
 * (compose runs a different image for the real thing; this is a proof aid.)
 */
import http from 'node:http';

const port = Number(process.argv[2] ?? 15000);
const resources = [];

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
  if (url.pathname === '/api/config/resources/llm.apiKey') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ resources }));
      return;
    }
    if (req.method === 'PUT') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const submitted = Array.isArray(parsed.resources) ? parsed.resources : [];
          const created = [];
          for (const r of submitted) {
            const existing = resources.find(
              (x) => x.value?.keyHash && x.value.keyHash === r.value?.keyHash,
            );
            if (existing) {
              existing.value = { ...existing.value, ...r.value };
              created.push(existing);
            } else {
              const next = { id: `key_${resources.length + 1}`, value: r.value };
              resources.push(next);
              created.push(next);
            }
          }
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ resources: created }));
        } catch {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: 'bad json' }));
        }
      });
      return;
    }
    res.writeHead(405, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'method not allowed' }));
    return;
  }
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not found' }));
});

server.listen(port, '127.0.0.1', () => {
  console.log(`fake agentgateway admin on http://127.0.0.1:${port}`);
});
