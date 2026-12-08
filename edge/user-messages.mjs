/**
 * Count the messages a human sent — not tool traffic, not HTTP requests.
 *
 * WHY THIS EXISTS. The ledger bills one "prompt" per inference request
 * (`lib/pricing/alias.ts` `promptCountForRow`). That undercounts human
 * messages on the portal (fine, 1 request each) and vastly overcounts them on
 * every agent client: Claude Code, Claude Desktop, Codex and OpenCode issue a
 * SEPARATE request per tool round trip, so one typed message becomes 5-40
 * requests. Measured on production 2026-12-08: 6,075 prompts billed against
 * 155 messages typed.
 *
 * The inference API is STATELESS: every request re-sends the whole
 * conversation. So three naive counts all fail:
 *
 *   count(role === 'user')        → the TURN NUMBER (1,2,3...) not the new ones
 *   max(count) per session        → a replayed conversation inflates it
 *   diff vs the previous request  → needs memory, breaks on retry/restart
 *
 * THE RULE. A request adds the human messages in its TRAILING RUN: walk the
 * array backwards, stop at the first assistant turn, and count each user
 * message that is not a tool result. That run is exactly what the client just
 * sent, so the answer is stateless and idempotent — a retry or a resend with
 * no new message returns 0.
 *
 * THE TRAP THIS AVOIDS. On the Anthropic wire a TOOL RESULT is also
 * `role: 'user'`. A tool result is a user turn whose content is only
 * `tool_result` blocks. Counting user messages therefore bills every tool
 * round trip as if a human spoke — the exact error this module fixes.
 *
 *   format                 human message                    tool result
 *   /v1/messages           role:user, text (maybe + blocks) role:user, only tool_result
 *   /v1/chat/completions   role:user                        role:tool
 *   /v1/responses          {type:message, role:user}        {type:function_call_output}
 *
 * NO BUILD STEP. Plain ESM. `node:crypto` is built in, so this still adds no
 * dependency (see edge/Dockerfile).
 */

import { createHash } from 'node:crypto';

/** A message that carries a tool's output rather than a human's words. */
function isToolResult(message) {
  if (!message || typeof message !== 'object') return false;
  // OpenAI chat
  if (message.role === 'tool') return true;
  // OpenAI responses
  if (message.type === 'function_call_output') return true;
  // Anthropic: a user turn made only of tool_result blocks
  if (message.role !== 'user') return false;
  const content = message.content;
  if (!Array.isArray(content)) return false;
  return content.length > 0 && content.every((block) => block && block.type === 'tool_result');
}

/**
 * Did a human actually say anything?
 *
 * `role:'user'` with empty content is not a message — nothing was written.
 * Counted, it would bill a prompt for a turn the model cannot even see. A
 * message that carries only an image IS a message: the human sent something
 * the model reads, so it counts.
 */
function hasContent(message) {
  const content = message.content;
  if (typeof content === 'string') return content.trim().length > 0;
  if (Array.isArray(content)) return content.length > 0;
  // A message with no `content` key at all still names a human turn; only an
  // explicitly empty body is dropped (see above).
  return content === undefined || content === null;
}

/** A message authored by the assistant (any wire format). */
function isAssistant(message) {
  if (!message || typeof message !== 'object') return false;
  if (message.role === 'assistant') return true;
  // Responses models a tool call as a top-level item, not an assistant message.
  if (message.type === 'function_call') return true;
  return false;
}

/**
 * The messages array of a request, whichever wire format it uses.
 * Returns [] for anything unrecognisable — a count of 0 is never a crash.
 */
function messagesOf(body) {
  if (!body || typeof body !== 'object') return [];
  if (Array.isArray(body.messages)) return body.messages;   // chat, messages
  if (Array.isArray(body.input)) return body.input;          // responses
  return [];
}

/**
 * How many human messages this request adds.
 *
 * 0 means the client sent no new human message (a replay, a retry, or a
 * tool-result continuation). 1 is the normal case. >1 is legal — a client may
 * batch several turns into one request.
 */
export function countUserMessages(body) {
  const messages = messagesOf(body);
  let count = 0;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (isAssistant(message)) break;
    if (
      message &&
      message.role === 'user' &&
      !isToolResult(message) &&
      hasContent(message)
    ) {
      count += 1;
    }
  }
  return count;
}

/**
 * A fingerprint for THIS human turn, so a retry is not counted twice.
 *
 * WHY. The count above is correct per request, but a retry re-sends the
 * IDENTICAL body — same model, same messages — and would count again. The
 * portal does exactly this on an image 400/413 (it re-sends in the chat
 * dialect without the pictures), and every SDK retries on a dropped
 * connection. Measured on production 2026-12-08: **1,034 identical rapid
 * retries in 11,690 rows, 8.8%** — enough that "one message = one prompt"
 * would be false without this.
 *
 * The id is a hash of the request shape, so:
 *   - the same message sent three times  → one id → counted once
 *   - a genuine second message           → more history → a different id
 *   - a tool round trip                  → counted 0 anyway (no human message)
 *
 * It is stateless: the id depends only on the body, so it survives restarts
 * and needs no per-key memory. `ledger` stores it in the dedupe hash, and the
 * unique index does the rest.
 */
export function promptId(body) {
  const messages = messagesOf(body);
  // Everything that makes this the same human turn. `model` is included so a
  // retry that switches alias (the image fallback keeps the tier) is still
  // recognised as a distinct attempt rather than silently merged.
  const shape = JSON.stringify({
    model: (body && typeof body === 'object' && body.model) || null,
    messages,
  });
  return createHash('sha256').update(shape).digest('hex').slice(0, 32);
}

/**
 * The header value the ledger reads.
 *
 * `metadata.spend_logs_metadata` on the LiteLLM spend row is populated from
 * this request header (verified against 1.103.1: pre_call_utils.py:1301,
 * 1542, and request metadata overrides key metadata at :1726). Computing it
 * here means the count travels with the request that caused it.
 */
export const USER_MESSAGES_HEADER = 'x-litellm-spend-logs-metadata';

/** Build the header value for one body. */
export function userMessagesHeader(body) {
  return JSON.stringify({
    zaino_user_messages: countUserMessages(body),
    zaino_prompt_id: promptId(body),
  });
}
