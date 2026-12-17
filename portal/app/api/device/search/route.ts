/**
 * GET /api/device/search?q=…&deep=0 — the same web search the web chat runs,
 * for a device that holds a `zn-` key.
 *
 * WHY THIS ROUTE EXISTS. The browser chat never calls a search provider from
 * the client: `POST /api/chat` runs `webSearch()` server-side, wraps the
 * results as untrusted text, and puts them in the model's prompt. The mobile
 * app has no session — it calls the gateway's OpenAI-compatible
 * `/v1/chat/completions` directly — so it cannot reuse that pipeline. Before
 * this route it searched on the device (DuckDuckGo/Brave/Bing scrapes from
 * the phone), which is a different backend, a different ranking, a different
 * snippet budget, and the query leaves the user's device to a third party.
 *
 * This exposes exactly one function — `lib/chat/web-search.ts` `webSearch()` —
 * so the phone and the web chat get the same SearXNG instance, the same
 * timeout, the same deep-read budgets, and the same sanitising. It is NOT a
 * second search implementation; a second one is how the two surfaces drift.
 *
 * WHAT IT DOES NOT DO. It does not compose a prompt, call a model, or persist
 * anything. The client owns injecting the returned results into its turn, in
 * the same `<web_result>` shape `lib/chat/prompt.ts` produces. Keeping this
 * route read-only means a search costs a search and nothing else.
 *
 * AUTH. The bearer `zn-` key IS the credential (lib/device/auth): it resolves
 * to one org+user scope, which is what the entitlement check reads. Requests
 * are bucketed by the key's digest, so the throttle table holds no credential.
 *
 * ENTITLEMENT. Search is offered only to an org whose plan allows it, and a
 * cut account is refused here rather than searched and then 403'd later. The
 * check uses the same wall the chat route uses, so "web search is on" and
 * "web search will answer" cannot disagree.
 *
 * FAIL-CLOSED. `searchProvider() === 'none'` (no SEARXNG_URL/Brave/Tavily)
 * answers 503 `not_configured`; the client then hides the toggle. That is the
 * same posture as `webSearchConfigured()` driving the web UI's button.
 */

import { errorResponse, jsonError } from '@/lib/api/errors';
import { MINUTE, rateLimit } from '@/lib/api/ratelimit';
import { bearerKey, deviceActorForKey, keyDigest } from '@/lib/device/auth';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';
import {
  searchQueryFrom,
  searchResultLimit,
  webSearch,
  webSearchConfigured,
} from '@/lib/chat/web-search';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * A person sends a search per turn at most, and the client may prefetch on
 * a send; 30/min is far above real use and still bounds a leaked key. A deep
 * search fetches up to ten pages, so it is the expensive one — the separate
 * budget below keeps a loop of them from saturating the portal's outbound
 * fetch pool.
 */
const SEARCH_MAX_PER_MINUTE = 30;
const DEEP_SEARCH_MAX_PER_MINUTE = 6;

/** Matches `webSearch()`'s own 400-character trim; kept here for the URL. */
const MAX_QUERY = 400;

export async function GET(request: Request): Promise<Response> {
  const key = bearerKey(request);
  if (!key) {
    return jsonError('unauthorized', 'Missing or malformed authorization header.');
  }

  try {
    // The actor the key speaks for: its org, and the user who minted it.
    // Reading the actor rather than a user id in the query string is what
    // keeps tenant scoping server-side.
    const actor = await deviceActorForKey(key);
    if (!actor) {
      return jsonError('unauthorized', 'Key not found or organization inactive.');
    }
    const { organizationId: orgId, userId } = actor;

    const url = new URL(request.url);
    const raw = (url.searchParams.get('q') ?? '').trim().slice(0, MAX_QUERY);
    const deep = url.searchParams.get('deep') === '1' || url.searchParams.get('deep') === 'true';

    // An empty query is an empty result, not an error: the client may call
    // this before the user has typed anything it wants searched.
    if (!raw) {
      return Response.json({ ok: true, results: [], provider: 'none' });
    }

    if (!webSearchConfigured()) {
      return jsonError('upstream', 'Web search is not configured on this deployment.');
    }

    const digest = keyDigest(key).slice(0, 32);
    const limit = await rateLimit(`device-search:${digest}`, {
      max: SEARCH_MAX_PER_MINUTE,
      windowMs: MINUTE,
    });
    if (!limit.allowed) {
      return jsonError('rate_limited', 'Too many searches. Retry in a moment.', {
        'retry-after': String(limit.retryAfterSeconds),
      });
    }
    if (deep) {
      const deepLimit = await rateLimit(`device-search-deep:${digest}`, {
        max: DEEP_SEARCH_MAX_PER_MINUTE,
        windowMs: MINUTE,
      });
      if (!deepLimit.allowed) {
        return jsonError('rate_limited', 'Too many deep searches. Retry in a moment.', {
          'retry-after': String(deepLimit.retryAfterSeconds),
        });
      }
    }

    // The same wall the chat route checks, so an account that cannot chat is
    // not handed a search that will be billed against a plan it has spent.
    // `cut` is a plan whose entitlement was removed: the chat wall refuses it
    // with 402, and search must not spend a backend call for a turn the model
    // call cannot answer.
    const wall = await getAllowedModels(orgId, userId);
    if (wall.kind === 'cut') {
      return jsonError('payment_required', 'This account has no active plan.');
    }

    const outcome = await webSearch(searchQueryFrom(raw), searchResultLimit(deep), deep);
    if (!outcome.ok) {
      // `timeout`/`upstream`/`blocked` degrade to "no results" on the chat
      // side; here they are a 502 so the client can fall back or say so,
      // rather than render an empty Sources list as a successful search.
      return jsonError(
        'upstream',
        outcome.reason === 'timeout'
          ? 'The search backend timed out.'
          : 'The search backend did not answer.',
      );
    }

    return Response.json(
      {
        ok: true,
        provider: outcome.provider,
        deep,
        results: outcome.results.map((r) => ({
          title: r.title,
          url: r.url,
          snippet: r.snippet,
          ...(r.text ? { text: r.text } : {}),
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
