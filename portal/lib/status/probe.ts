/**
 * Status probes — the public uptime surface.
 *
 * WHAT IS SAFE TO PUBLISH. A status page is unauthenticated by definition,
 * so every field here is either a boolean or a latency. No versions, no
 * hostnames, no row counts, no configuration. That is the same ceiling the
 * container healthcheck works under, and it is why this module probes
 * rather than reporting what each service knows about itself.
 *
 * WHAT THIS USED TO GET WRONG. The "API gateway" and "Credential edge" rows
 * were the SAME fetch to `LITELLM_BASE/health/readiness` (two `sample()`
 * calls, one URL), and the "Portal" row was a `SELECT 1` rather than a portal
 * request. So one measurement was displayed twice, one label named a thing it
 * never touched, and no probe ever left the box — which makes the page unable
 * to answer the only question a status page exists for: can a visitor reach
 * us from where they are?
 *
 * WHAT IT DOES NOW. Three DISTINCT probes, two of them over the public path:
 *
 *   api     GET https://$API_DOMAIN/v1/models  — anonymous request. A 401 is
 *           the healthy answer: it proves Caddy and agentgateway all
 *           answered. Any HTTP status counts; only a network failure or a
 *           timeout is "down".
 *   edge    the same host with a deliberately malformed `zn-` key. The
 *           gateway's strict apiKey policy refuses an unregistered key with
 *           401 "authentication failed". (The old auth-edge service that
 *           answered `auth_edge_error` JSON was removed in the
 *           agentgateway migration — see docs/agentgateway-migration.md.)
 *           This proves the credential boundary rejects unknown keys
 *           instead of letting them through.
 *   portal  GET https://$PORTAL_DOMAIN/api/health — a real portal request,
 *           not a database ping.
 *   database SELECT 1 — kept, and labelled as an internal dependency rather
 *           than pretending to be the portal.
 *
 * CACHED, because the page is `force-dynamic` and eight rounds x 120 ms of
 * probes is ~1 s of server work per request (one measured 1.3 s outlier was
 * exactly that). Thirty seconds is long enough to make a reload cheap and
 * short enough that a visitor who reloads after an incident sees it clear.
 */

import { sql } from 'drizzle-orm';

import { db } from '@/db';

export type ComponentState = 'operational' | 'degraded' | 'down' | 'unknown';

export interface ComponentStatus {
  id: string;
  name: string;
  what: string;
  state: ComponentState;
  /** Median of the probe rounds, or null when it never answered. */
  latencyMs: number | null;
  /** Sample of recent checks, oldest first, for the little uptime strip. */
  history: { ok: boolean; ms: number | null }[];
}

const ROUNDS = 8;
const SPACING_MS = 120;
const CACHE_MS = 30_000;

/**
 * Public origins, from the same variables the rest of the portal reads.
 *
 * `AGENT_API_ORIGIN` is the API host compose derives from `API_DOMAIN`;
 * `APP_URL` is the portal origin. The literals are the production defaults so
 * a dev checkout without either variable still probes something real instead
 * of failing at import time.
 */
const API_ORIGIN = (
  process.env.AGENT_API_ORIGIN ??
  (process.env.API_DOMAIN ? `https://${process.env.API_DOMAIN}` : 'https://api.zaino-ai.com')
).replace(/\/+$/, '');

const PORTAL_ORIGIN = (
  process.env.APP_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  'https://zaino-ai.com'
).replace(/\/+$/, '');

async function timed(fn: () => Promise<unknown>): Promise<{ ok: boolean; ms: number }> {
  const start = Date.now();
  try {
    await fn();
    return { ok: true, ms: Date.now() - start };
  } catch {
    return { ok: false, ms: Date.now() - start };
  }
}

async function sample(fn: () => Promise<unknown>): Promise<{ history: ComponentStatus['history']; medianMs: number | null }> {
  const history: ComponentStatus['history'] = [];
  for (let i = 0; i < ROUNDS; i += 1) {
    if (i > 0) await new Promise((r) => setTimeout(r, SPACING_MS));
    const r = await timed(fn);
    history.push({ ok: r.ok, ms: r.ok ? r.ms : null });
  }

  const okTimes = history.filter((h) => h.ok && h.ms != null).map((h) => h.ms!);
  if (okTimes.length === 0) return { history, medianMs: null };
  okTimes.sort((a, b) => a - b);
  const mid = Math.floor(okTimes.length / 2);
  const median =
    okTimes.length % 2 === 0
      ? Math.round((okTimes[mid - 1]! + okTimes[mid]!) / 2)
      : okTimes[mid]!;
  return { history, medianMs: median };
}

/** operational / degraded / down from the sample. */
function stateOf(history: ComponentStatus['history'], medianMs: number | null): ComponentState {
  const okCount = history.filter((h) => h.ok).length;
  if (okCount === 0) return 'down';
  if (okCount < history.length) return 'degraded';
  // A gateway answering in over a second is up but not healthy: generations
  // would queue behind it.
  if (medianMs != null && medianMs > 1000) return 'degraded';
  return 'operational';
}

/** Any HTTP answer means the whole path is up; only a transport failure is not. */
async function publicReach(url: string, init?: RequestInit): Promise<void> {
  await fetch(url, {
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(4_000),
    ...init,
  });
}

async function probeAllUncached(): Promise<ComponentStatus[]> {
  const [gateway, edge, portal, database] = await Promise.all([
    // The public API host, anonymous. A 401 is a healthy gateway answering.
    sample(() => publicReach(`${API_ORIGIN}/v1/models`)),

    // The credential boundary, proven rather than assumed: a `zn-` key that
    // is not registered must be refused by agentgateway's strict apiKey
    // policy with 401 — the path is public, the key is not. A 200 here would
    // mean the auth policy stopped enforcing, and a 404 would mean the path
    // left the Caddy allowlist.
    sample(async () => {
      const res = await fetch(`${API_ORIGIN}/v1/models`, {
        cache: 'no-store',
        redirect: 'manual',
        signal: AbortSignal.timeout(4_000),
        headers: { authorization: 'Bearer zn-short' },
      });
      if (res.status !== 401) throw new Error(`edge ${res.status}`);
      const body = await res.text().catch(() => '');
      if (!/authentication failed/i.test(body)) throw new Error('edge bypassed');
    }),

    // The portal's own liveness route — a real request, not a DB ping.
    sample(async () => {
      const res = await fetch(`${PORTAL_ORIGIN}/api/health`, {
        cache: 'no-store',
        redirect: 'manual',
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) throw new Error(String(res.status));
    }),

    sample(() => db.execute(sql`SELECT 1`)),
  ]);

  return [
    {
      id: 'api',
      name: 'API gateway',
      what: 'api.zaino-ai.com — inference, auth and metering',
      state: stateOf(gateway.history, gateway.medianMs),
      latencyMs: gateway.medianMs,
      history: gateway.history,
    },
    {
      id: 'edge',
      name: 'Key authentication',
      what: 'strict zn- key check on api.zaino-ai.com — unknown keys are refused',
      state: stateOf(edge.history, edge.medianMs),
      latencyMs: edge.medianMs,
      history: edge.history,
    },
    {
      id: 'portal',
      name: 'Portal',
      what: 'zaino-ai.com — dashboard, checkout and docs',
      state: stateOf(portal.history, portal.medianMs),
      latencyMs: portal.medianMs,
      history: portal.history,
    },
    {
      id: 'database',
      name: 'Ledger database',
      what: 'Internal — plans, keys and the usage ledger',
      state: stateOf(database.history, database.medianMs),
      latencyMs: database.medianMs,
      history: database.history,
    },
  ];
}

/**
 * Last result and when it was taken. Module scope, so every request on this
 * process shares one measurement for its TTL instead of re-probing.
 */
let cached: { at: number; components: ComponentStatus[] } | null = null;
let inFlight: Promise<ComponentStatus[]> | null = null;

export async function probeAll(): Promise<ComponentStatus[]> {
  const now = Date.now();
  if (cached && now - cached.at < CACHE_MS) return cached.components;
  // One probe at a time: a burst of reloads must not multiply the work the
  // status page does to the services it is measuring.
  if (inFlight) return inFlight;

  inFlight = probeAllUncached()
    .then((components) => {
      cached = { at: Date.now(), components };
      return components;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

/** One line for the page header: the worst state across components. */
export function overall(components: ComponentStatus[]): ComponentState {
  if (components.some((c) => c.state === 'down')) return 'down';
  if (components.some((c) => c.state === 'degraded')) return 'degraded';
  if (components.every((c) => c.state === 'unknown')) return 'unknown';
  return 'operational';
}
