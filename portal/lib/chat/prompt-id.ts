/**
 * Prompt identity for the portal's own chat — mirrors `edge/user-messages.mjs`.
 *
 * WHY THIS EXISTS. The portal posts straight to LiteLLM (`gateway.ts:271`),
 * bypassing the edge, so it never gets the header the edge sets. Two things
 * follow:
 *
 *   1. The COUNT is always 1. The portal chat has no tool calls (there is no
 *      `tools:` anywhere on that path), so one request really is one human
 *      message — the legacy one-per-request rule is correct here by
 *      construction.
 *   2. But the count is not always ONE REQUEST. On an image turn the portal
 *      retries in the chat dialect after an upstream 400/413
 *      (`gateway.ts:245-265`), so the same message is sent twice and would
 *      bill two prompts.
 *
 * So the portal sends the same header the edge does: a count of 1 and a
 * fingerprint of the human turn, which the ledger counts DISTINCT. The retry
 * shares the fingerprint and collapses.
 *
 * WHY A COPY AND NOT AN IMPORT. `edge/` is outside the portal's root and is
 * plain ESM with no build step; importing across that boundary would make the
 * portal's typecheck the edge's problem. This is the pattern the identity
 * layer already uses (`edge/identity.mjs` mirrors
 * `portal/lib/chat/identity.ts`), and `prompt-id.test.ts` keeps the two honest
 * by asserting they agree on the same bodies.
 */
import { createHash } from 'node:crypto';

/**
 * The header LiteLLM maps into `metadata.spend_logs_metadata`.
 * Must match `USER_MESSAGES_HEADER` in `edge/user-messages.mjs`.
 */
export const USER_MESSAGES_HEADER = 'x-litellm-spend-logs-metadata';

/**
 * A fingerprint of this human turn: same body → same id, so a retry is one
 * prompt. Identical algorithm to the edge's `promptId` — model plus messages,
 * sha256, first 32 hex characters.
 */
export function promptId(body: unknown): string {
  const b = (body ?? {}) as { model?: unknown; messages?: unknown };
  const shape = JSON.stringify({
    model: b.model || null,
    messages: Array.isArray(b.messages) ? b.messages : [],
  });
  return createHash('sha256').update(shape).digest('hex').slice(0, 32);
}

/**
 * The header value: one human message, identified by the turn it belongs to.
 *
 * `turnKey` is the preferred identity — the portal knows the `messages.id` row
 * it just wrote, so two requests for the same typed message share it even when
 * their BODIES differ. That is the image fallback: it strips the pictures and
 * re-sends, so a body hash would produce a second id and bill a second prompt.
 * When no turn key is available (playground, any caller without a row) the body
 * fingerprint is the fallback and still collapses a true retry.
 */
export function userMessagesHeader(body: unknown, turnKey?: string | null): string {
  const id = promptIdentity(body, turnKey);
  return JSON.stringify({ zaino_user_messages: 1, zaino_prompt_id: id });
}

/**
 * The prompt identity on its own, for the plain `x-zaino-prompt-id` header
 * agentgateway's access-log CEL reads (config/agentgateway/config.yaml
 * `zaino_prompt_id`). The JSON header above is kept for shape parity with
 * the retired edge; agentgateway ignores unknown headers.
 */
export function promptIdentity(body: unknown, turnKey?: string | null): string {
  return turnKey && turnKey.trim() !== '' ? turnKey : promptId(body);
}
