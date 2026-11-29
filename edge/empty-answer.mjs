/**
 * An empty answer the customer paid for, turned into a readable failure.
 *
 * WHY THIS EXISTS. Even with the reasoning headroom in max-tokens.mjs, a
 * generation can still come back with no text when the upstream spends the
 * whole budget on reasoning and stops at `finish_reason: "length"` /
 * `stop_reason: "max_tokens"`. Measured symptom, reported by a customer on
 * 2026-11-28 against the live API:
 *
 *   { "content": [], "stop_reason": "max_tokens", ... }   on /v1/messages
 *   { "choices": [{ "message": { "content": "" } }] }     on /v1/chat/completions
 *
 * with the tokens billed in full. From the client's side that is
 * indistinguishable from a broken gateway: a 200, a charge, and nothing to
 * render. The customer cannot tell whether to retry, raise the cap, or give up.
 *
 * WHAT IT DOES. When — and only when — the answer is empty AND the finish
 * reason says the budget, not the model, ended the turn, the empty body is
 * replaced by a 502 naming the cause and the fix. Three conditions all have to
 * hold, and each exists to protect a case that is NOT a defect:
 *
 *   - EMPTY. A turn that emitted text is never touched, whatever the finish
 *     reason. A truncated-but-present answer is still an answer.
 *   - BUDGET TERMINATED. `length` / `max_tokens` on the whole reply. A
 *     `tool_use` stop with no text block is a normal turn (the text was never
 *     the payload), and a `stop` with no text is the model choosing silence —
 *     neither is this bug.
 *   - NO TOOL CALL. A turn that called a tool has done its job; an empty
 *     `content` beside a `tool_use` block is the expected shape.
 *
 * WHY 502 AND NOT 200 WITH A MESSAGE. The client asked for an answer and did
 * not get one. A 200 saying "the model ran out of room" would be parsed as the
 * answer by every SDK, and would be metered as a successful prompt. 502 is
 * what this edge already returns when the gateway fails to produce a response,
 * which is exactly what happened.
 */

/** Pull the answer text and the terminal reason out of one dialect. */
function readAnswer(dialect, body) {
  if (dialect === 'messages') {
    const blocks = Array.isArray(body?.content) ? body.content : [];
    const text = blocks
      .filter((b) => b && (b.type === 'text' || b.type === 'thinking') && typeof b.text === 'string')
      .map((b) => b.text)
      .join('')
      .trim();
    const usedTool = blocks.some((b) => b && b.type === 'tool_use');
    return { text, usedTool, terminator: body?.stop_reason };
  }

  const choice = body?.choices?.[0];
  const message = choice?.message;
  const text = typeof message?.content === 'string' ? message.content.trim() : '';
  const usedTool = Array.isArray(message?.tool_calls) && message.tool_calls.length > 0;
  return { text, usedTool, terminator: choice?.finish_reason };
}

/** Did the token budget, rather than the model, end this turn? */
const BUDGET_TERMINATORS = new Set(['length', 'max_tokens']);

/**
 * The customer-facing message. Says what happened, that it was billed, and the
 * two things they can do — the same shape as the other edge failures.
 */
export function budgetExhaustedMessage(alias) {
  const tier = typeof alias === 'string' && alias.length > 0 ? alias : 'this tier';
  return (
    `The model used its entire output budget on hidden reasoning and returned no ` +
    `answer. The tokens were still billed. Raise max_tokens (a value below about ` +
    `2000 cannot answer on ${tier}), or retry — reasoning depth varies per call.`
  );
}

/**
 * Should this response be replaced? Returns the message to send, or `null` when
 * the answer is fine and must pass through untouched.
 *
 * `raw` is the body as text; a body that does not parse is never touched.
 */
export function emptyAnswerFailure(dialect, raw, alias) {
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!body || typeof body !== 'object') return null;
  // An error body is the upstream's to word.
  if (body.error) return null;

  const { text, usedTool, terminator } = readAnswer(dialect, body);
  if (text.length > 0 || usedTool) return null;
  if (!BUDGET_TERMINATORS.has(terminator)) return null;

  return budgetExhaustedMessage(alias);
}
