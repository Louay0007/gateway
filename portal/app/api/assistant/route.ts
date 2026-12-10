/**
 * POST /api/assistant — the public marketing assistant.
 *
 * THE ONLY UNAUTHENTICATED INFERENCE PATH IN THE PRODUCT. Every other model
 * call either needs a session (`/api/chat`) or the caller's own key
 * (`/api/playground`). This one answers anonymous visitors on the marketing
 * site, so it carries the cost model that makes that safe:
 *
 *   1. a per-IP throttle FIRST, before any work — one visitor cannot open a
 *      stream flood;
 *   2. a per-UTC-day ceiling (`lib/assistant/limit.ts`) that bounds the SITE's
 *      total, which is the number that reaches an invoice;
 *   3. a system-owned key with its own monthly budget (`lib/assistant/
 *      credential.ts`), so even a bug in (1) and (2) stops at the gateway.
 *
 * NONE OF THESE IS REDUNDANT. The throttle is per client, the day cap is per
 * site, the budget is per key. A refusal at any layer is answered in words the
 * visitor can act on (the WhatsApp line), never as a silent blank.
 *
 * NO PERSISTENCE, NO MEMORY. The browser sends the whole (short) transcript on
 * every turn; there is no conversation row, no cookie, no `messages` table
 * entry. That is deliberate — an anonymous visitor has no `user_id` to own a
 * conversation, and storing a stranger's questions is a liability with no
 * product value.
 *
 * WHAT IS REUSED, not rebuilt: `streamChatCompletion` (the gateway client and
 * its Anthropic fallback), `splitFrames` (the frame parser), and the SSE
 * vocabulary `/api/playground` already speaks — `delta` / `usage` / `finish` /
 * `error`. One client parser serves both surfaces.
 */

import { z } from 'zod';

import { errorResponse, jsonError } from '@/lib/api/errors';
import { MINUTE, clientIp, rateLimit } from '@/lib/api/ratelimit';
import { buildAssistantSystemPrompt } from '@/lib/assistant/prompt';
import { ASSISTANT_CONTACT } from '@/lib/assistant/knowledge';
import { getAssistantCredential } from '@/lib/assistant/credential';
import {
  capMessage,
  recordAssistantSpend,
  refundAssistantTurn,
  reserveAssistantTurn,
} from '@/lib/assistant/limit';
import { splitFrames } from '@/lib/chat/sse';
import { GatewayError, streamChatCompletion, type WireMessage } from '@/lib/chat/gateway';
import { log } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The tier the assistant spends. Cheap, and one it is entitled to by construction. */
const ALIAS = 'fast';

/**
 * Per-IP turns per minute. A person reading a streamed answer cannot exceed
 * this; a retry burst fits. The bucket is namespaced so it cannot collide with
 * a login or playground bucket in the shared table.
 */
const MAX_PER_MINUTE = 12;

/** A short conversation. Two people trading six messages is already unusual. */
const MAX_TURNS = 12;

/** Per-message ceiling. An answer is 2–5 sentences; a question is shorter. */
const MAX_CHARS = 2_000;

const Body = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(MAX_CHARS),
      }),
    )
    .min(1)
    .max(MAX_TURNS),
});

function frame(payload: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

/** The visitor-visible refusal, streamed as one delta so the panel renders it like an answer. */
function refusalStream(message: string): Response {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(frame({ delta: message }));
        controller.enqueue(frame({ finish: 'stop' }));
        controller.close();
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
      },
    },
  );
}

export async function POST(request: Request): Promise<Response> {
  // ── 1. Throttle, before parsing or spending anything ──────────────────
  const ip = clientIp(request);
  const limit = await rateLimit(`assistant:ip:${ip}`, {
    max: MAX_PER_MINUTE,
    windowMs: MINUTE,
  });
  if (!limit.allowed) {
    return jsonError('rate_limited', 'A moment — too many messages at once.', {
      'retry-after': String(limit.retryAfterSeconds),
    });
  }

  // ── 2. Body ───────────────────────────────────────────────────────────
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return jsonError('validation', 'That message could not be read.');
  }

  // The last turn must be the visitor's; anything else is a malformed client.
  const last = body.messages[body.messages.length - 1]!;
  if (last.role !== 'user') {
    return jsonError('validation', 'The last message must be from the visitor.');
  }

  // ── 3. Daily ceiling ──────────────────────────────────────────────────
  const spend = await reserveAssistantTurn();
  if (!spend.allowed) {
    log.warn('assistant: daily cap reached', { reason: spend.reason });
    // Answered as a normal turn so the panel shows it; not a 5xx, because
    // nothing failed — the assistant simply declined for today.
    return refusalStream(capMessage(ASSISTANT_CONTACT));
  }

  // ── 4. The model ──────────────────────────────────────────────────────
  let credential;
  try {
    credential = await getAssistantCredential();
  } catch (e) {
    await refundAssistantTurn('no credential');
    log.error('assistant: could not obtain a gateway credential', {
      error: e instanceof Error ? e.message : String(e),
    });
    return refusalStream(capMessage(ASSISTANT_CONTACT));
  }

  const messages: WireMessage[] = [
    { role: 'system', content: buildAssistantSystemPrompt() },
    ...body.messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  let upstream;
  try {
    upstream = await streamChatCompletion({
      alias: ALIAS,
      messages,
      gatewayKey: credential.gatewayKey,
      // Short answers by design; the persona asks for 2–5 sentences.
      maxOutputTokens: 700,
      temperature: 0.3,
      signal: request.signal,
    });
  } catch (e) {
    await refundAssistantTurn('gateway refused');
    if (e instanceof GatewayError && e.status === 401) {
      // The cached key is no longer accepted (rotated secret, revoked key).
      // Re-mint once for the NEXT turn rather than failing this visitor twice.
      void getAssistantCredential({ force: true }).catch(() => {});
    }
    if (request.signal.aborted) return new Response(null, { status: 499 });
    log.warn('assistant: gateway rejected the turn', {
      status: e instanceof GatewayError ? e.status : 'unknown',
      detail: e instanceof Error ? e.message.slice(0, 200) : String(e),
    });
    return refusalStream(
      `I'm having trouble reaching the model right now. Message the team on ${ASSISTANT_CONTACT} and a person will help you.`,
    );
  }

  // ── 5. Stream it back ─────────────────────────────────────────────────
  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let costUsd: number | null = upstream.costUsd;
        let produced = false;

        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const { events, remainder } = splitFrames(buffer);
            buffer = remainder;

            for (const event of events) {
              if (event.error) {
                controller.enqueue(frame({ error: { message: event.error } }));
                controller.close();
                return;
              }
              if (event.delta) {
                produced = true;
                controller.enqueue(frame({ delta: event.delta }));
              }
              if (event.usage?.costUsd !== undefined && event.usage.costUsd !== null) {
                costUsd = event.usage.costUsd;
              }
            }
          }
        } catch (e) {
          if (!request.signal.aborted) {
            log.warn('assistant: stream failed', {
              error: e instanceof Error ? e.message : String(e),
            });
            controller.enqueue(
              frame({ error: { message: 'The answer stopped early. Try asking again.' } }),
            );
          }
        } finally {
          // Account for the turn: money always, the slot only when nothing came
          // back. Order matters — a refund before the spend read would let a
          // broken model loop free of the day's turn ceiling.
          await recordAssistantSpend(costUsd);
          if (!produced) await refundAssistantTurn('empty answer');
          try {
            controller.enqueue(frame({ finish: 'stop' }));
            controller.close();
          } catch {
            // Already closed by an abort; nothing to flush.
          }
        }
      },
      cancel() {
        // The visitor closed the panel mid-stream. Abort the upstream so the
        // gateway stops generating — a closed tab must not keep spending.
        void upstream.body.cancel().catch(() => {});
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        Connection: 'keep-alive',
        // Caddy must not buffer: an assistant that answers all at once is
        // indistinguishable from a broken one.
        'X-Accel-Buffering': 'no',
      },
    },
  );
}

/** Anything other than POST is a 405 with the envelope, not Next's HTML. */
export async function GET(): Promise<Response> {
  return jsonError('not_found', 'Not found.');
}
