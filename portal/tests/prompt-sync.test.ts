/**
 * Prompt counter sync — the dashboard number and the gateway wall must
 * never disagree, and an open page must pick up a new prompt without a
 * manual refresh.
 *
 * The chain is: agentgateway request_logs → collect_usage (1-minute tick,
 * 15-minute lookback, dedupe_hash) → usage_records → getAllowedModels
 * (COUNT DISTINCT prompt_id, 2xx inference routes only) → /api/subscription
 * → every dashboard counter. The two timing links are pinned here because
 * both were once slower than the page: a 5-minute collector and a
 * fetch-once hook made the meter lag the API by up to five minutes.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { promptCountForSpendRow } from '@/lib/pricing/alias';
import { routeForPath } from '@/lib/agentgateway/request-logs';

const jobs = readFileSync('scripts/jobs.ts', 'utf8');
const useApi = readFileSync('lib/api/use-api.ts', 'utf8');

describe('collector ticks fast enough for the meter', () => {
  it('collect_usage runs every minute, not every five', () => {
    expect(jobs).toMatch(/name: 'collect_usage',[\s\S]*?everyMs: 60_000/);
  });

  it('the collector caches the per-org multiplier instead of querying per row', () => {
    const collect = readFileSync('lib/jobs/collect-usage.ts', 'utf8');
    expect(collect).toContain('multiplierCache');
  });
});

describe('the bundle polls so an open page stays current', () => {
  it('useApi re-reads on a timer and skips hidden tabs', () => {
    expect(useApi).toContain('setInterval');
    expect(useApi).toContain('document.visibilityState');
  });

  it('every /api/subscription caller polls every 30s', () => {
    for (const file of [
      'components/dashboard/shell-identity.tsx',
      'components/dashboard/billing-view.tsx',
      'components/dashboard/usage-view.tsx',
      'components/dashboard/keys-view.tsx',
    ]) {
      expect(readFileSync(file, 'utf8'), file).toContain(
        'useApi<SubscriptionBundle>("/api/subscription", { pollMs: 30_000 })',
      );
    }
  });
});

describe('1 message = 1 prompt in all three API formats', () => {
  it('routes each wire format to its inference route', () => {
    expect(routeForPath('/v1/chat/completions')).toBe('chat');
    expect(routeForPath('/v1/messages')).toBe('messages');
    expect(routeForPath('/v1/messages?beta=true')).toBe('messages');
    expect(routeForPath('/v1/responses')).toBe('responses');
    expect(routeForPath('/v1/responses?stream=true')).toBe('responses');
    expect(routeForPath('/v1/messages/count_tokens')).toBe('count_tokens');
  });

  it('the CEL default "1" counts one prompt per successful call, any format', () => {
    // API clients send no x-zaino-user-messages header; the gateway CEL
    // stamps "1", and the collector must read that string as one prompt.
    for (const route of ['chat', 'messages', 'responses'] as const) {
      expect(promptCountForSpendRow(route, 200, { zaino_user_messages: '1' })).toBe(1);
      expect(promptCountForSpendRow(route, 200, { zaino_user_messages: 1 })).toBe(1);
    }
  });

  it('failures and count_tokens never spend a prompt, any format', () => {
    for (const route of ['chat', 'messages', 'responses'] as const) {
      expect(promptCountForSpendRow(route, 429, { zaino_user_messages: '1' })).toBe(0);
      expect(promptCountForSpendRow(route, 500, { zaino_user_messages: '1' })).toBe(0);
    }
    expect(promptCountForSpendRow('count_tokens', 200, { zaino_user_messages: '1' })).toBe(0);
  });

  it('a measured 0 (tool continuation) is honoured in every format', () => {
    for (const route of ['chat', 'messages', 'responses'] as const) {
      expect(promptCountForSpendRow(route, 200, { zaino_user_messages: 0 })).toBe(0);
    }
  });
});
