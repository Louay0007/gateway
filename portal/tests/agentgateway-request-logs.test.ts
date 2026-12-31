/**
 * request_logs mapping — the collector's pure half.
 *
 * Token semantics verified against the v1.8.1 binary (smoke, 2026-12-13):
 * `input_tokens` is cache-INCLUSIVE on both wire formats (messages row:
 * 16 = 10 fresh + 4 cache_read + 2 cache_creation), the merged cache
 * write carries no TTL split, and `cost` is NULL when the catalog does
 * not price the model (the collector recomputes from prices/ instead).
 */
import { describe, expect, it } from 'vitest';
import {
  mapRequestLogRow,
  freshInputOf,
  routeForPath,
  type RequestLogRow,
} from '@/lib/agentgateway/request-logs';

function row(over: Partial<RequestLogRow> = {}): RequestLogRow {
  return {
    id: '01test',
    started_at: '2026-12-13T10:00:00.000Z',
    duration_ms: 2500,
    http_status: 200,
    gen_ai_request_model: 'claude-opus-5-6',
    gen_ai_response_model: 'claude-opus-5-6',
    input_tokens: 16,
    output_tokens: 3,
    total_tokens: 19,
    cost: null,
    cache_read_input_tokens: 4,
    cache_creation_input_tokens: 2,
    reasoning_tokens: null,
    time_to_first_token_ms: 900,
    attributes_json: JSON.stringify({
      zaino_alias: 'smart',
      'http.path': '/v1/messages',
      zaino_org_id: 'org-uuid',
      zaino_prompt_id: 'prompt-1',
    }),
    ...over,
  };
}

describe('mapRequestLogRow', () => {
  it('fresh input excludes BOTH cache classes', () => {
    const n = mapRequestLogRow(row());
    expect(freshInputOf(n)).toBe(10);
    expect(n.inputTokens).toBe(16);
    expect(n.cacheReadTokens).toBe(4);
    expect(n.cacheWriteTokens).toBe(2);
  });

  it('flags the missing TTL split only when writes exist', () => {
    expect(mapRequestLogRow(row()).ttlBreakdownMissing).toBe(true);
    expect(
      mapRequestLogRow(row({ cache_creation_input_tokens: 0 })).ttlBreakdownMissing,
    ).toBe(false);
  });

  it('reads alias/path from attributes, latency from duration_ms', () => {
    const n = mapRequestLogRow(row());
    expect(n.requestedModel).toBe('smart');
    expect(n.path).toBe('/v1/messages');
    expect(routeForPath(n.path)).toBe('messages');
    expect(n.latencyMs).toBe(2500);
    expect(n.ttftMs).toBe(900);
    expect(n.statusCode).toBe(200);
  });

  it('nulls are nulls, never zero-as-measurement', () => {
    const n = mapRequestLogRow(row({ duration_ms: null, time_to_first_token_ms: null }));
    expect(n.latencyMs).toBeNull();
    expect(n.ttftMs).toBeNull();
  });

  it('never goes negative on a provider that reports exclusive input', () => {
    const n = mapRequestLogRow(row({ input_tokens: 3 }));
    expect(freshInputOf(n)).toBe(0);
  });
});

describe('routeForPath', () => {
  it('maps wire paths to ledger routes', () => {
    expect(routeForPath('/v1/chat/completions')).toBe('chat');
    expect(routeForPath('/v1/messages')).toBe('messages');
    // `count_tokens` is an Anthropic token-counting call, not inference:
    // its own label keeps it out of every prompt count.
    expect(routeForPath('/v1/messages/count_tokens')).toBe('count_tokens');
    expect(routeForPath('/v1/responses')).toBe('responses');
    expect(routeForPath('/v1/embeddings')).toBe('embed');
    expect(routeForPath('/v1/rerank')).toBe('rerank');
    expect(routeForPath('/v1/models')).toBe('models');
    expect(routeForPath(null)).toBe('unknown');
  });

  it('strips a query string before matching', () => {
    // Claude Code calls `/v1/messages?beta=true`; without stripping, every
    // such row landed as `unknown` (production 2026-12-24: 1,070 rows) and
    // was excluded from the prompt meter.
    expect(routeForPath('/v1/messages?beta=true')).toBe('messages');
    expect(routeForPath('/v1/chat/completions?key=zn-x')).toBe('chat');
    expect(routeForPath('/v1/models?limit=1000')).toBe('models');
    expect(routeForPath('/v1/messages#frag')).toBe('messages');
  });
});
