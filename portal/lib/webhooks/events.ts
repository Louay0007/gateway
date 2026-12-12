/**
 * Webhook event identity and policy — pure, so every boundary is a test.
 *
 * THE ID IS THE CONTRACT. `eventId` encodes the event AND its scope, and the
 * delivery ledger is UNIQUE on (organization_id, event_id). A job that runs
 * every fifteen minutes must therefore produce the SAME id for the same
 * threshold in the same period: that is what makes emission idempotent
 * without a "already sent" flag to keep in sync.
 *
 * A receiver can use the id as its own dedupe key, which is why it is also
 * the payload's `id` and is sent in `X-Zaino-Event-Id`.
 */

export const WEBHOOK_EVENTS = [
  'quota.threshold',
  'quota.exhausted',
  'period.renewed',
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export function isWebhookEvent(value: unknown): value is WebhookEvent {
  return typeof value === 'string' && (WEBHOOK_EVENTS as readonly string[]).includes(value);
}

/**
 * Attempts after the first send: 1m, 5m, 30m, 2h, 6h, then give up.
 *
 * Chosen so the first retry survives a receiver deploy (a minute), and the
 * last covers an overnight outage. The column's `status` becomes `failed`
 * after that; the payload stays readable in the ledger for support.
 */
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000, 6 * 60 * 60_000];

export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

/** Delay before the next attempt after `attempt` failures (1-based). */
export function retryDelayMs(attempt: number): number | null {
  if (!Number.isInteger(attempt) || attempt < 1) return RETRY_DELAYS_MS[0]!;
  return RETRY_DELAYS_MS[attempt - 1] ?? null;
}

/** Normalise any date input to the ISO form the ids and payloads use. */
export function isoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * The stable id for one event in one period.
 *
 * `threshold` is part of the id for quota.threshold only: 80% and 95% are
 * two events the customer subscribed to separately. Exhaustion is one event
 * per period, and renewal is keyed by the period it starts.
 */
export function eventIdFor(
  event: WebhookEvent,
  periodStart: Date | string | null | undefined,
  threshold?: number,
): string {
  const period = isoOrNull(periodStart) ?? 'no-period';
  if (event === 'quota.threshold') {
    return `${event}:${period}:${Number.isFinite(threshold) ? Math.trunc(threshold as number) : 0}`;
  }
  return `${event}:${period}`;
}

export interface WebhookPayload {
  /** The event id, stable across retries. Receivers should dedupe on it. */
  id: string;
  object: 'event';
  type: WebhookEvent;
  /** ISO-8601 instant the payload was built. */
  created: string;
  /** The API version whose shapes this payload follows. */
  api_version: 'v1';
  data: Record<string, unknown>;
}

export function buildPayload(
  event: WebhookEvent,
  eventId: string,
  data: Record<string, unknown>,
  now: Date = new Date(),
): WebhookPayload {
  return {
    id: eventId,
    object: 'event',
    type: event,
    created: now.toISOString(),
    api_version: 'v1',
    data,
  };
}

/**
 * Whether a URL is safe to sign and POST to.
 *
 * HTTPS IS REQUIRED, and the host must not be an obvious internal target.
 * This is a LITERAL check only: it stops the accidental cases (a typo, a
 * copied localhost URL, a metadata-service address) but it cannot stop DNS
 * rebinding, because the hostname is resolved later by the HTTP client. The
 * real control for that is egress policy on the box; this guard is the
 * cheap half, and docs/api-v1.md says so rather than implying more.
 */
export function isSafeWebhookUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return false;
  if (host.endsWith('.local') || host.endsWith('.internal')) return false;

  // IPv4 literals, including the shorthand forms URL() normalises.
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number) as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    return true;
  }

  // IPv6 literals.
  if (host.includes(':')) {
    if (host === '::1' || host === '::') return false;
    if (host.startsWith('fc') || host.startsWith('fd')) return false; // ULA
    if (host.startsWith('fe80')) return false; // link-local
    return true;
  }

  // A single-label host ("https://myhost") is a LAN name, not a public one.
  return host.includes('.');
}
