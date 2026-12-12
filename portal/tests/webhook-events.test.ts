import { describe, it, expect } from 'vitest';

import {
  MAX_ATTEMPTS,
  WEBHOOK_EVENTS,
  buildPayload,
  eventIdFor,
  isSafeWebhookUrl,
  isWebhookEvent,
  retryDelayMs,
} from '@/lib/webhooks/events';

const PERIOD = '2026-12-01T00:00:00.000Z';

describe('webhook event ids', () => {
  it('are stable for the same event in the same period', () => {
    // The ledger is UNIQUE on (org, event_id): instability here is a duplicate
    // event, so it is pinned rather than left to Date round-trips.
    expect(eventIdFor('quota.threshold', new Date(PERIOD), 80)).toBe(
      eventIdFor('quota.threshold', PERIOD, 80),
    );
  });

  it('separate thresholds and periods', () => {
    expect(eventIdFor('quota.threshold', PERIOD, 80)).not.toBe(
      eventIdFor('quota.threshold', PERIOD, 95),
    );
    expect(eventIdFor('quota.threshold', PERIOD, 80)).not.toBe(
      eventIdFor('quota.threshold', '2027-01-01T00:00:00.000Z', 80),
    );
  });

  it('exhaustion and renewal are one event per period', () => {
    expect(eventIdFor('quota.exhausted', PERIOD)).toBe(`quota.exhausted:${PERIOD}`);
    expect(eventIdFor('period.renewed', PERIOD)).toBe(`period.renewed:${PERIOD}`);
    expect(eventIdFor('period.renewed', PERIOD)).not.toBe(
      eventIdFor('period.renewed', '2027-01-01T00:00:00.000Z'),
    );
  });

  it('never throws on a missing period', () => {
    expect(eventIdFor('quota.exhausted', null)).toBe('quota.exhausted:no-period');
  });
});

describe('webhook payload', () => {
  it('carries the id, type, version and data', () => {
    const now = new Date(PERIOD);
    const p = buildPayload('quota.threshold', 'evt-1', { threshold: 80 }, now);
    expect(p).toMatchObject({
      id: 'evt-1',
      object: 'event',
      type: 'quota.threshold',
      created: PERIOD,
      api_version: 'v1',
      data: { threshold: 80 },
    });
  });
});

describe('webhook retry schedule', () => {
  it('backs off from one minute to six hours', () => {
    expect([1, 2, 3, 4, 5].map(retryDelayMs)).toEqual([
      60_000,
      5 * 60_000,
      30 * 60_000,
      2 * 60 * 60_000,
      6 * 60 * 60_000,
    ]);
  });

  it('gives up after the last attempt', () => {
    expect(retryDelayMs(MAX_ATTEMPTS)).toBeNull();
    expect(MAX_ATTEMPTS).toBe(6);
  });
});

describe('webhook URL safety', () => {
  it('accepts public https URLs', () => {
    for (const url of [
      'https://example.com/hook',
      'https://api.example.co.tn:8443/zaino',
      'https://8.8.8.8/hook',
      'https://172.32.0.1/hook',
      'https://[2001:4860:4860::8888]/hook',
    ]) {
      expect(isSafeWebhookUrl(url), url).toBe(true);
    }
  });

  it('refuses plain http and non-URLs', () => {
    for (const url of ['http://example.com', 'ftp://example.com', 'not a url', '']) {
      expect(isSafeWebhookUrl(url), url).toBe(false);
    }
  });

  it('refuses loopback, private, link-local and internal hosts', () => {
    for (const url of [
      'https://localhost/hook',
      'https://app.localhost/hook',
      'https://127.0.0.1/hook',
      'https://10.1.2.3/hook',
      'https://192.168.1.1/hook',
      'https://172.16.0.1/hook',
      'https://172.31.255.255/hook',
      'https://169.254.169.254/latest/meta-data',
      'https://100.64.0.1/hook',
      'https://0.0.0.0/hook',
      'https://[::1]/hook',
      'https://[fd00::1]/hook',
      'https://[fe80::1]/hook',
      'https://printer.local/hook',
      'https://vault.internal/hook',
      'https://intranet/hook',
    ]) {
      expect(isSafeWebhookUrl(url), url).toBe(false);
    }
  });

  it('refuses credentials in the URL', () => {
    expect(isSafeWebhookUrl('https://user:pass@example.com/hook')).toBe(false);
  });
});

describe('the event vocabulary', () => {
  it('is exactly the three events the product emits', () => {
    expect([...WEBHOOK_EVENTS]).toEqual([
      'quota.threshold',
      'quota.exhausted',
      'period.renewed',
    ]);
  });

  it('rejects anything else', () => {
    expect(isWebhookEvent('quota.threshold')).toBe(true);
    expect(isWebhookEvent('quota.exhausted')).toBe(true);
    expect(isWebhookEvent('period.renewed')).toBe(true);
    expect(isWebhookEvent('invoice.paid')).toBe(false);
    expect(isWebhookEvent(null)).toBe(false);
  });
});
