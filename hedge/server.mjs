/**
 * Upstream hedge — sits between agentgateway and the model upstream.
 *
 * WHY. The upstream intermittently accepts a request and sends nothing: the
 * same small prompt answers in ~2s or stalls for 23s, 42s, or 61s and then a
 * 500 (measured 2026-12-24, no gateway involved). agentgateway can only retry
 * once that 500 arrives, so a retried turn took a median of 70s. Its own
 * per-attempt timeout is no substitute: it cannot tell a stalled stream from
 * a non-streaming answer, which legitimately sends no headers until done.
 *
 * WHAT. If no response headers arrive within a delay, another identical
 * attempt starts, up to three in all, and the first to succeed is used. Two
 * in a row can stall, so one spare is not enough. A slow attempt is never
 * cut short to make room, so hedging cannot fail a turn that would have
 * succeeded. Once an answer starts it is streamed through untouched.
 *
 * COST. A hedged turn may be billed up to three times by the upstream. The customer is
 * not: agentgateway sees, and logs, exactly one response.
 */
import http from 'node:http';
import https from 'node:https';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const MAX_ATTEMPTS = 3;
const MAX_BODY_BYTES = 64 * 1024 * 1024;

const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade', 'host', 'content-length', 'expect',
]);

const retryable = (status) => status === 429 || status >= 500;

/**
 * Just above the healthy p95 time-to-first-token for each prompt size
 * (request_logs, 22–24 Dec 2026), at roughly 4 bytes per token.
 */
export function hedgeDelayMs(bytes) {
  if (bytes < 400_000) return 10_000;
  if (bytes < 1_600_000) return 12_000;
  return 18_000;
}

/** Non-streaming headers arrive with the finished answer; p95 is ~45s. */
const JSON_HEDGE_DELAY_MS = 45_000;

function forwardable(headers) {
  return Object.fromEntries(Object.entries(headers).filter(([k]) => !HOP_BY_HOP.has(k)));
}

function wantsStream(body) {
  try {
    return JSON.parse(body.toString('utf8')).stream === true;
  } catch {
    return false;
  }
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function sendError(res, status, message) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: { message, type: 'api_error' } }));
}

export function createHedge({
  upstream,
  streamDelay = hedgeDelayMs,
  jsonDelay = () => JSON_HEDGE_DELAY_MS,
  backoffMs = 200,
  maxConcurrentHedges = 8,
  log = (entry) => console.log(JSON.stringify(entry)),
}) {
  const target = new URL(upstream);
  const client = target.protocol === 'https:' ? https : http;
  const agent = new client.Agent({ keepAlive: true, maxFreeSockets: 64, scheduling: 'lifo' });
  const basePath = target.pathname.replace(/\/$/, '');
  let activeHedges = 0;

  /** Resolves with the response to relay, or null when every attempt failed to connect. */
  function race({ method, path, headers, body, delay, signal, stats }) {
    return new Promise((resolve) => {
      const live = new Set();
      let settled = false;
      let hedgeTimer;
      let backoffTimer;
      let lastFailure = null;

      const finish = (response, winner) => {
        settled = true;
        clearTimeout(hedgeTimer);
        clearTimeout(backoffTimer);
        for (const other of live) if (other !== winner) other.destroy();
        if (lastFailure && lastFailure !== response) lastFailure.destroy();
        resolve(response);
      };

      const attemptFailed = (request, response) => {
        live.delete(request);
        if (settled) {
          response?.destroy();
          return;
        }
        if (response) {
          lastFailure?.destroy();
          lastFailure = response;
        }
        if (live.size > 0) return;
        clearTimeout(hedgeTimer);
        if (stats.attempts >= MAX_ATTEMPTS) finish(lastFailure);
        else backoffTimer = setTimeout(start, backoffMs);
      };

      const armHedge = () => {
        hedgeTimer = setTimeout(() => {
          if (stats.attempts >= MAX_ATTEMPTS || activeHedges >= maxConcurrentHedges) return;
          activeHedges++;
          stats.hedged = true;
          start({ hedge: true });
        }, delay);
      };

      function start({ hedge = false } = {}) {
        stats.attempts++;
        const attempt = stats.attempts;
        let failed = false;
        const request = client.request(target, { method, path, headers, agent });
        const fail = (response) => {
          if (failed) return;
          failed = true;
          attemptFailed(request, response);
        };
        live.add(request);
        request.on('response', (response) => {
          if (settled || retryable(response.statusCode)) {
            // Nothing reads a held failure until it is relayed; without a
            // listener a socket error on it would crash the process.
            response.on('error', () => {});
            fail(response);
            return;
          }
          stats.winner = attempt;
          finish(response, request);
        });
        request.on('error', () => fail());
        request.on('close', () => { if (hedge) activeHedges--; });
        request.end(body);
        clearTimeout(hedgeTimer);
        armHedge();
      }

      signal.addEventListener('abort', () => {
        if (!settled) finish(null);
      }, { once: true });
      start();
    });
  }

  const server = http.createServer(async (req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"status":"ok"}');
      return;
    }

    const startedAt = Date.now();
    const gone = new AbortController();
    res.on('close', () => gone.abort());

    let body;
    try {
      body = await readBody(req);
    } catch {
      return; // The client disconnected mid-upload; there is nobody to answer.
    }
    if (body === null) {
      sendError(res, 413, 'Request body too large.');
      return;
    }

    const headers = forwardable(req.headers);
    headers['content-length'] = body.length;
    const stats = { attempts: 0, hedged: false, winner: 0 };
    const response = await race({
      method: req.method,
      path: basePath + req.url.replace(/^\/v1(?=\/|$)/, ''),
      headers,
      body,
      delay: wantsStream(body) ? streamDelay(body.length) : jsonDelay(body.length),
      signal: gone.signal,
      stats,
    });

    if (stats.attempts > 1) {
      log({
        ts: new Date().toISOString(),
        level: 'info',
        msg: 'upstream attempt repeated',
        path: req.url.split('?')[0],
        bytes: body.length,
        ...stats,
        status: response?.statusCode ?? null,
        header_ms: Date.now() - startedAt,
      });
    }
    if (gone.signal.aborted) {
      response?.destroy();
      return;
    }
    if (!response) {
      sendError(res, 502, 'The model service could not be reached. Please retry.');
      return;
    }
    res.writeHead(response.statusCode, forwardable(response.headers));
    res.flushHeaders();
    // pipeline destroys both ends on failure, so a cut upstream stream reaches
    // the client as a cut stream rather than as a clean, truncated answer.
    pipeline(response, res, () => {});
  });

  // Outlives agentgateway's idle pool: Node's 5s default closes a connection
  // just as the gateway reuses it.
  server.keepAliveTimeout = 120_000;
  server.on('close', () => agent.destroy());
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const upstream = process.env.UPSTREAM_BASE_URL;
  if (!upstream) throw new Error('UPSTREAM_BASE_URL is required');
  const port = Number(process.env.PORT ?? 8091);
  const server = createHedge({ upstream });
  server.listen(port, '0.0.0.0', () => {
    console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', msg: 'hedge listening', port }));
  });
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
  });
}
