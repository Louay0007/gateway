/**
 * Reasoning headroom on a customer's `max_tokens`.
 *
 * WHY THIS EXISTS AT THE EDGE. Reasoning tokens are drawn from `max_tokens`
 * BEFORE any answer is written, and this upstream always reasons — there is no
 * off switch (config/litellm.yaml records reasoning_effort accepted on every
 * call, and even "say ok" spends ~120-330 tokens on it). So a small cap is not a
 * short answer, it is NO answer: a 200 with `content: []`, billed in full.
 *
 * Measured on the same design question (2026-11-16, portal commit `acaeb9b`):
 *
 *   max_tokens  2000 -> out 2000, reasoning 2000, finish=length, 0 chars
 *   max_tokens  8000 -> out 4994, reasoning 3433, finish=stop, 5754 chars
 *   max_tokens 16000 -> out 6900, reasoning 4631, finish=stop, 8251 chars
 *
 * The portal's own chat has added this headroom since that commit
 * (`REASONING_HEADROOM` in portal/lib/chat/gateway.ts). The PUBLIC API — the
 * `/v1/chat/completions` and `/v1/messages` paths every customer key actually
 * calls — did not, because the edge is a separate process that duplicates the
 * forwarding rules rather than importing them. That gap is why a customer
 * setting `max_tokens: 512` got an empty reply while the portal chat on the
 * same alias answered normally.
 *
 * WHY 4000, AND WHY IT IS A FLOOR NOT A MULTIPLIER. 4000 is the measured
 * value that turned cap 1000 and cap 2000 from `finish=length` into a complete
 * answer. A proportion would not help the small caps that fail, and a larger
 * constant would bill every customer for output they did not ask for.
 *
 * WHY RAISE AT ALL, GIVEN IT BILLS MORE. The customer is already paying for
 * those reasoning tokens inside their cap — they were being spent on silence.
 * Headroom converts a paid non-answer into the answer that was paid for, and
 * the extra tokens are only spent when the model actually uses them.
 *
 * NEVER LOWERS, NEVER INVENTS. A cap that is missing stays missing (the
 * deployment default applies), a non-numeric cap is left alone for the upstream
 * to judge, and the result is clamped to the deployment's 65536 ceiling so a
 * large cap cannot produce a request the upstream rejects.
 */

/** The deployment's max_output_tokens; above this the upstream 400s. */
export const MAX_OUTPUT_TOKENS = 65536;

/** Measured floor that restores an answer under this upstream's reasoning. */
export const REASONING_HEADROOM = 4000;

/**
 * One cap, raised. Returns the input unchanged when there is nothing to raise.
 */
export function withReasoningHeadroom(cap) {
  if (typeof cap !== 'number' || !Number.isFinite(cap)) return cap;
  const whole = Math.floor(cap);
  // 0, negative or absurd values are the upstream's to reject with its own
  // message; silently rewriting them would hide a client bug.
  if (whole <= 0) return cap;
  return Math.min(whole + REASONING_HEADROOM, MAX_OUTPUT_TOKENS);
}

/** The fields a client can use to cap output, in both dialects. */
const CAP_FIELDS = ['max_tokens', 'max_completion_tokens'];

/**
 * Raise every cap in a request body. Returns a NEW body and whether anything
 * changed, so the caller can log it once per request.
 */
export function applyReasoningHeadroom(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { body, changed: false };
  }

  let changed = false;
  let next = body;
  for (const field of CAP_FIELDS) {
    if (!(field in body)) continue;
    const raised = withReasoningHeadroom(body[field]);
    if (raised === body[field]) continue;
    if (next === body) next = { ...body };
    next[field] = raised;
    changed = true;
  }

  return changed ? { body: next, changed } : { body, changed: false };
}
