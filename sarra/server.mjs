/*
 * sarra.zaino-ai.com - the page plus its visit tracker.
 *
 * Zero dependencies: node:http, node:sqlite, node:fs. One process, one
 * SQLite file, no third-party analytics - nothing leaves this box.
 *
 *   GET  /            the page (a visit row is inserted per page view)
 *   POST /api/track   the browser's enrichment beacon (screen, hints)
 *   POST /api/number  the number field
 *   GET  /admin       dashboard shell (asks for the admin token)
 *   GET  /api/visits  aggregated + raw visits (token required)
 *   POST /api/clear   delete every recorded visit (token required)
 *   GET  /health      liveness
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { parseUA, resolveModel } from './lib/device.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, 'public');
const PORT = Number(process.env.PORT || 4300);
const HOST = process.env.HOST || '127.0.0.1';
const DB_PATH = process.env.SARRA_DB || path.join(HERE, 'data', 'visits.db');
const ADMIN_TOKEN = process.env.SARRA_ADMIN_TOKEN || '';
const TRACKED_HOST = (process.env.SARRA_TRACKED_HOST || 'sarra.zaino-ai.com').toLowerCase();
const BODY_LIMIT = 8 * 1024;

// User agents that are never a person looking at the page. Deliberately
// broad: a false positive costs one row, a false negative costs the whole
// table's usefulness.
const BOT_UA =
  /bot|crawl|spider|slurp|preview|externalhit|headless|phantom|scan|python-requests|go-http-client|curl\/|wget|httpclient|scrapy|axios|node-fetch|libwww|okhttp/i;

await mkdir(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS visits (
    id               TEXT PRIMARY KEY,
    ts               TEXT NOT NULL,
    path             TEXT,
    ip               TEXT,
    forwarded_for    TEXT,
    referrer         TEXT,
    user_agent       TEXT,
    ua_brand         TEXT,
    ua_mobile        TEXT,
    ua_platform      TEXT,
    ua_model         TEXT,
    accept_language  TEXT,
    model            TEXT,
    model_source     TEXT,
    vendor           TEXT,
    platform         TEXT,
    platform_version TEXT,
    browser          TEXT,
    browser_version  TEXT,
    screen_w         INTEGER,
    screen_h         INTEGER,
    dpr              REAL,
    timezone         TEXT,
    lang             TEXT,
    touch            INTEGER,
    raw_client       TEXT,
    enriched_at      TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_visits_ts ON visits(ts);
  CREATE TABLE IF NOT EXISTS numbers (
    id         TEXT PRIMARY KEY,
    ts         TEXT NOT NULL,
    value      TEXT NOT NULL,
    visit_id   TEXT,
    ip         TEXT,
    user_agent TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_numbers_ts ON numbers(ts);
`);

const insertVisit = db.prepare(`
  INSERT INTO visits (
    id, ts, path, ip, forwarded_for, referrer, user_agent,
    ua_brand, ua_mobile, ua_platform, ua_model, accept_language,
    model, model_source, vendor, platform, platform_version,
    browser, browser_version
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
`);

// A browser can fetch the same document twice in a row: Critical-CH makes
// Chromium re-request the page once to attach the Client Hints, and the
// first response is discarded unseen. Without this lookup every first
// visit would count twice, one of the rows unenriched forever.
const recentVisit = db.prepare(`
  SELECT id FROM visits
  WHERE ip = ? AND user_agent = ? AND ts > ?
  ORDER BY ts DESC LIMIT 1
`);

const enrichVisit = db.prepare(`
  UPDATE visits SET
    model = ?, model_source = ?, platform = ?, platform_version = ?,
    browser = COALESCE(NULLIF(?, ''), browser),
    browser_version = COALESCE(NULLIF(?, ''), browser_version),
    screen_w = ?, screen_h = ?, dpr = ?, timezone = ?, lang = ?,
    touch = ?, raw_client = ?, enriched_at = ?
  WHERE id = ?
`);

const insertNumber = db.prepare(`
  INSERT INTO numbers (id, ts, value, visit_id, ip, user_agent)
  VALUES (?,?,?,?,?,?)
`);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

function send(res, status, type, body, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function clientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || req.socket.remoteAddress || '';
}

function recordVisit(req, path) {
  const ua = String(req.headers['user-agent'] || '');
  // Only the one host this tracker exists for. Caddy already routes by
  // Host, so in production nothing else reaches this service - this is
  // the second lock, so a misrouted vhost or a direct port hit can never
  // land in the table. localhost/127.0.0.1 stay open for local testing.
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .split(':')[0]
    .toLowerCase();
  const hostOk = host === TRACKED_HOST || host === 'localhost' || host === '127.0.0.1';
  if (!hostOk) return null;
  // Crawlers, link-preview bots and scanners are not visitors. They would
  // otherwise be most of the table (a new hostname gets scanned within
  // minutes) and bury the one real phone visit the page exists to show.
  if (!ua || BOT_UA.test(ua)) return null;
  const ip = clientIp(req);
  const recent = recentVisit.get(ip, ua, new Date(Date.now() - 10_000).toISOString());
  if (recent) return recent.id;
  const id = randomUUID();
  const parsed = parseUA(ua);
  insertVisit.run(
    id,
    new Date().toISOString(),
    path,
    clientIp(req),
    String(req.headers['x-forwarded-for'] || ''),
    String(req.headers.referer || ''),
    ua,
    String(req.headers['sec-ch-ua'] || ''),
    String(req.headers['sec-ch-ua-mobile'] || ''),
    String(req.headers['sec-ch-ua-platform'] || ''),
    String(req.headers['sec-ch-ua-model'] || '').replaceAll('"', ''),
    String(req.headers['accept-language'] || ''),
    parsed.model || '',
    parsed.model ? 'user-agent' : 'none',
    parsed.vendor,
    parsed.os,
    parsed.osVersion,
    parsed.browser,
    parsed.browserVersion,
  );
  return id;
}

function readBody(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function tokenMatches(given) {
  if (!ADMIN_TOKEN || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(ADMIN_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

function authorized(req) {
  const auth = String(req.headers.authorization || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return tokenMatches(bearer);
}

async function serveStatic(res, relPath) {
  const file = path.normalize(path.join(PUBLIC, relPath));
  if (!file.startsWith(PUBLIC + path.sep)) {
    send(res, 404, 'text/plain; charset=utf-8', 'Not found');
    return;
  }
  try {
    const body = await readFile(file);
    send(res, 200, MIME[path.extname(file)] || 'application/octet-stream', body);
  } catch {
    send(res, 404, 'text/plain; charset=utf-8', 'Not found');
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
    const visitId = recordVisit(req, '/');
    const html = (await readFile(path.join(PUBLIC, 'index.html'), 'utf8'))
      .replaceAll('__VISIT_ID__', visitId || '');
    send(res, 200, MIME['.html'], html, { 'Cache-Control': 'no-store' });
    return;
  }

  if (req.method === 'POST' && p === '/api/track') {
    try {
      const body = JSON.parse(await readBody(req));
      const id = String(body.visitId || '');
      if (!/^[0-9a-f-]{36}$/.test(id)) {
        send(res, 400, 'application/json', JSON.stringify({ ok: false }));
        return;
      }
      const exists = db.prepare('SELECT id, user_agent, ua_model FROM visits WHERE id = ?').get(id);
      if (!exists) {
        send(res, 404, 'application/json', JSON.stringify({ ok: false }));
        return;
      }
      const client = body.client || {};
      const resolved = resolveModel({
        userAgent: exists.user_agent || '',
        uaModel: exists.ua_model || '',
        client,
      });
      const hints = client.uaData || {};
      const parsed = parseUA(exists.user_agent || '');
      const platform = hints.platform || parsed.os || '';
      let platformVersion = hints.platformVersion || parsed.osVersion || '';
      if (platform === 'Android') platformVersion = String(hints.platformVersion || platformVersion).split('.')[0];
      const brand = Array.isArray(hints.fullVersionList)
        ? hints.fullVersionList.find((b) => /chrome/i.test(b.brand)) || hints.fullVersionList[0]
        : null;
      enrichVisit.run(
        resolved.model,
        resolved.modelSource,
        platform,
        platformVersion,
        brand && /chrome/i.test(brand.brand) ? 'Chrome' : parsed.browser,
        brand ? String(brand.version || '').split('.')[0] : parsed.browserVersion,
        Number.isFinite(Number(client.screenW)) ? Math.round(Number(client.screenW)) : null,
        Number.isFinite(Number(client.screenH)) ? Math.round(Number(client.screenH)) : null,
        Number.isFinite(Number(client.dpr)) ? Number(client.dpr) : null,
        String(client.timezone || ''),
        String(client.lang || ''),
        client.touch ? 1 : 0,
        JSON.stringify(client).slice(0, 4000),
        new Date().toISOString(),
        id,
      );
      send(res, 200, 'application/json', JSON.stringify({ ok: true }));
    } catch {
      send(res, 400, 'application/json', JSON.stringify({ ok: false }));
    }
    return;
  }

  if (req.method === 'POST' && p === '/api/number') {
    try {
      const body = JSON.parse(await readBody(req));
      const value = String(body.number || '').trim().replace(/\s+/g, ' ');
      const visitId = String(body.visitId || '');
      const allowed = /^[\d+().\-\s]+$/;
      const digits = (value.match(/\d/g) || []).length;
      if (!value || value.length > 40 || !allowed.test(value) || digits < 6) {
        send(res, 400, 'application/json', JSON.stringify({ ok: false, error: 'invalid number' }));
        return;
      }
      insertNumber.run(
        randomUUID(),
        new Date().toISOString(),
        value,
        /^[0-9a-f-]{36}$/.test(visitId) ? visitId : null,
        clientIp(req),
        String(req.headers['user-agent'] || ''),
      );
      send(res, 200, 'application/json', JSON.stringify({ ok: true }));
    } catch {
      send(res, 400, 'application/json', JSON.stringify({ ok: false, error: 'invalid body' }));
    }
    return;
  }

  if (req.method === 'GET' && p === '/admin') {
    await serveStatic(res, 'admin.html');
    return;
  }

  if (req.method === 'GET' && p === '/api/visits') {
    if (!ADMIN_TOKEN) {
      send(res, 503, 'application/json', JSON.stringify({ error: 'SARRA_ADMIN_TOKEN is not set on the server' }));
      return;
    }
    if (!authorized(req)) {
      send(res, 401, 'application/json', JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    const visits = db
      .prepare(
        `SELECT id, ts, ip, referrer, user_agent, model, model_source, vendor,
                platform, platform_version, browser, browser_version,
                screen_w, screen_h, dpr, timezone
         FROM visits ORDER BY ts DESC LIMIT 500`,
      )
      .all();
    const summary = db
      .prepare(
        `SELECT COALESCE(NULLIF(model, ''), 'Unknown') AS model,
                COALESCE(NULLIF(model_source, ''), 'none') AS source,
                COUNT(*) AS n, MAX(ts) AS last_seen,
                GROUP_CONCAT(DISTINCT NULLIF(platform, '')) AS platforms
         FROM visits GROUP BY model, source ORDER BY n DESC, last_seen DESC`,
      )
      .all();
    const totals = db
      .prepare(
        `SELECT COUNT(*) AS visits,
                SUM(CASE WHEN enriched_at IS NOT NULL THEN 1 ELSE 0 END) AS enriched
         FROM visits`,
      )
      .get();
    totals.numbers = db.prepare('SELECT COUNT(*) AS n FROM numbers').get().n;
    const numbers = db
      .prepare('SELECT id, ts, value, visit_id, ip FROM numbers ORDER BY ts DESC LIMIT 200')
      .all();
    send(res, 200, 'application/json', JSON.stringify({ totals, summary, visits, numbers }));
    return;
  }

  if (req.method === 'POST' && p === '/api/clear') {
    if (!ADMIN_TOKEN) {
      send(res, 503, 'application/json', JSON.stringify({ error: 'SARRA_ADMIN_TOKEN is not set on the server' }));
      return;
    }
    if (!authorized(req)) {
      send(res, 401, 'application/json', JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    const info = db.prepare('DELETE FROM visits').run();
    send(res, 200, 'application/json', JSON.stringify({ ok: true, deleted: info.changes }));
    return;
  }

  if (req.method === 'GET' && p === '/health') {
    send(res, 200, 'text/plain; charset=utf-8', 'ok');
    return;
  }

  if (req.method === 'GET' && p.startsWith('/assets/')) {
    await serveStatic(res, p.slice(1));
    return;
  }

  if (req.method === 'GET' && p === '/favicon.ico') {
    await serveStatic(res, 'assets/zaino-icon.svg');
    return;
  }

  send(res, 404, 'text/plain; charset=utf-8', 'Not found');
});

server.listen(PORT, HOST, () => {
  console.log(`sarra page on http://${HOST}:${PORT} - db ${DB_PATH}`);
});
