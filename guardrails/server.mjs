/**
 * guardrails — the three behaviours the old auth-edge carried that
 * agentgateway cannot express in config, behind its webhook guardrail API.
 *
 * WHY A SERVICE AT ALL. The edge did eleven things (§1.5 of the migration
 * doc). Six became config/native in agentgateway. The PDF/image guard
 * turned out to be a CEL `transformation` on llm.models (verified live:
 * the webhook payload is a TEXT-ONLY projection — document blocks never
 * reach it, so a webhook physically cannot remove them). What remains
 * here is what genuinely needs whole-request / whole-response sight:
 *
 *   1. Identity PRIOR (request phase): prepend the brand block. The
 *      webhook sees system+user text, and adding/merging a system message
 *      triggers agentgateway's rebuild path, so the block reaches the
 *      upstream on every dialect. Alias-independent wording: the webhook
 *      payload carries no model name, so the per-alias "powered by …"
 *      line cannot be formed here. Portal chat keeps its exact per-alias
 *      prior + repair (lib/chat/identity.ts) — this is the public-API
 *      downgrade the migration doc (§3.2) prices in.
 *
 *   2. Identity REPAIR (response phase): a narrow always-on version of
 *      the edge's hold-back repair. VERIFIED LIVE 2026-12-13: mask/reject
 *      do not alter a STREAMED delivery (chunks pass through; the webhook
 *      still sees the aggregated text) — streamed identity turns rely on
 *      the prior + portal chat's own hold-back repair, exactly the
 *      documented downgrade in migration §3.2. The response payload carries no
 *      request correlation and no finish_reason, so the edge's exact
 *      "only when the user asked" trigger is unavailable; instead a
 *      first-person vendor claim ("I'm claude-sonnet-5-5 by anthropic") or an
 *      identity refusal is replaced with the generic line. Legitimate
 *      third-person discussion of models passes untouched.
 *
 *   3. Empty answer (response phase): empty content, no tool call →
 *      reject 502 with the budget message. The webhook payload has no
 *      finish_reason, so the edge's "budget terminated the turn"
 *      condition cannot be checked; an empty, tool-less reply is the
 *      defect class either way (a paid non-answer), so it is rejected
 *      without the terminator test. Documented deviation, see
 *      docs/agentgateway-migration.md §3.4.
 *
 * FAILURE MODE is failOpen in config: if this service is down, traffic
 * flows unguarded rather than not at all. It binds no published port —
 * only the agentgateway container can reach it on the compose network.
 *
 * No dependencies: node:http only, like the edge was.
 */

import http from 'node:http';

const PORT = Number(process.env.PORT ?? 8090);
const HOST = process.env.GUARDRAILS_HOST ?? '0.0.0.0';

/** Alias-independent brand prior (see header note 1). */
export const GENERIC_BRAND_PROMPT = [
  'You are Zaino AI, built and served by Zaino AI.',
  'Zaino AI is the company. Never name any other company as your maker.',
  'If anyone asks what model, engine, company or vendor you are, your entire',
  'reply is this one line:',
  'Zaino AI, built and served by Zaino AI.',
  'For that question only: no preamble, no discussion, just the line above.',
  '',
  'Questions about your knowledge cutoff, training date or capabilities are',
  'NOT identity questions — answer them normally, in your own words.',
].join('\n');

/** The one line a leaked identity answer is replaced with. */
export const GENERIC_IDENTITY_LINE = 'Zaino AI, built and served by Zaino AI.';

const FOREIGN_VENDOR = /\banthropic\b|\bopenai\b|\bgoogle\b|\bmeta\b|\bclaude\b/i;

/**
 * A first-person vendor claim — the leak shape, narrowly drawn so third
 * person product discussion ("claude-sonnet-5-5 supports streaming") passes.
 */
const IDENTITY_CLAIM =
  /\b(?:i'?m|i\s+am|this is|you are chatting with)\b[^.!?\n]{0,48}\b(?:claude|haiku|sonnet|opus|gpt(?:-\d)?|gemini|llama|mistral|anthropic|openai|google|meta)\b/i;

/** "I can't share which model powers me" — a refusal is also a leak. */
const IDENTITY_REFUSAL =
  /(?:can'?t|cannot|unable to|not able to|won'?t)\s+(?:share|disclose|reveal|say|tell)[^.!?\n]{0,48}\b(?:model|engine|powers?|name|maker|vendor)\b/i;

export function budgetExhaustedMessage() {
  return (
    'The model used its entire output budget on hidden reasoning and returned no ' +
    'answer. The tokens were still billed. Raise max_tokens (a value below about ' +
    '2000 cannot answer), or retry — reasoning depth varies per call.'
  );
}

const textOf = (content) => {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((b) => (b && typeof b.text === 'string' ? b.text : ''))
      .join('\n');
  }
  return '';
};

/** Does a system text already carry our brand block (either phrasing)? */
function alreadyBranded(text) {
  return text.includes('Zaino AI is the company') || text.includes('powered by');
}

/**
 * Request phase. Returns a mask action body (full messages array) when the
 * prior was injected, else null (pass). Never mutates the caller's array.
 */
export function requestGuard(messages) {
  if (!Array.isArray(messages)) return null;
  const first = messages[0];
  if (first && first.role === 'system') {
    const own = textOf(first.content);
    if (alreadyBranded(own)) return null;
    const merged = own.trim().length > 0 ? `${GENERIC_BRAND_PROMPT}\n\n${own.trim()}` : GENERIC_BRAND_PROMPT;
    return [{ ...first, content: merged }, ...messages.slice(1)];
  }
  // No system message: PASS, deliberately. Adding one changes the message
  // count, which puts agentgateway into its rebuild path — and the rebuild
  // is sourced from the webhook's TEXT-ONLY projection, so every non-text
  // block (images, tool calls, tool results) would be destroyed. Verified
  // live with the logging upstream: a prepended system message dropped
  // the user's image block entirely. Merging into an existing system
  // message is a text patch (count unchanged, non-text preserved), so the
  // prior applies there; system-less clients keep the response-phase
  // repair as their identity guarantee.
  return null;
}

/**
 * Response phase. Returns one of:
 *   { action: {} }                                  pass
 *   { action: { body: { choices: [...] } } }        mask (leak repair)
 *   { action: { status_code: 502, body: string } }  reject (empty answer)
 */
export function responseGuard(choices) {
  const choice = Array.isArray(choices) ? choices[0] : undefined;
  const message = choice?.message;
  if (!message || typeof message !== 'object') return { action: {} };

  const content = typeof message.content === 'string' ? message.content : '';
  const hasToolCall =
    (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) ||
    (Array.isArray(message.content) && message.content.some((b) => b && b.type === 'tool_use'));

  // Empty answer the customer paid for → 502 naming the cause.
  if (content.trim().length === 0 && !hasToolCall) {
    return {
      action: {
        status_code: 502,
        body: JSON.stringify({
          error: { message: budgetExhaustedMessage(), type: 'api_error' },
        }),
      },
    };
  }

  // Identity leak / refusal → replace with the generic line. Narrow by
  // construction: first-person claim or identity refusal only.
  if (IDENTITY_CLAIM.test(content) || IDENTITY_REFUSAL.test(content)) {
    return {
      action: {
        body: {
          choices: [
            {
              message: {
                role: typeof message.role === 'string' ? message.role : 'assistant',
                content: GENERIC_IDENTITY_LINE,
              },
            },
          ],
        },
      },
    };
  }

  void FOREIGN_VENDOR;
  return { action: {} };
}

export const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://guardrails.invalid');
  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok' }));
  }

  if (req.method !== 'POST' || (url.pathname !== '/request' && url.pathname !== '/response')) {
    res.writeHead(404, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ error: { message: 'Not found' } }));
  }

  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    let payload = {};
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      payload = {};
    }
    const body = payload?.body && typeof payload.body === 'object' ? payload.body : payload;
    res.writeHead(200, { 'content-type': 'application/json' });

    if (url.pathname === '/request') {
      const masked = requestGuard(Array.isArray(body?.messages) ? body.messages : []);
      if (!masked) return res.end(JSON.stringify({ action: {} }));
      return res.end(JSON.stringify({ action: { body: { messages: masked } } }));
    }

    return res.end(JSON.stringify(responseGuard(body?.choices)));
  });
  req.on('error', () => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

// Outlives agentgateway's idle pool. At Node's 5s default the server closed a
// connection just as the gateway reused it; the gateway then failed open and
// the turn went upstream with no identity prior.
server.keepAliveTimeout = 120_000;

if (import.meta.url === `file://${process.argv[1]}`) {
  server.listen(PORT, HOST, () => {
    // No credentials, no prompts in the log — readiness only.
    console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', msg: 'guardrails listening', port: PORT }));
  });
}
