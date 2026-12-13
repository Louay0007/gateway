/**
 * Generation settings — the pure half, with no database import.
 *
 * Split out so the merge can be unit-tested: a module that imports `@/db`
 * throws at import time without DATABASE_URL, which would make the one
 * piece of logic worth checking the one piece that cannot be.
 *
 * Three scopes, resolved in one order (global → model → chat):
 *
 *   chat_presets (scope='')        every chat at all
 *   chat_presets (scope=alias)     every chat on that alias
 *   conversations.settings         this chat only
 *
 * jsonb rather than columns because the parameter set belongs to the
 * provider, and a new tuning knob must not be a migration. The trade is
 * that nothing validates on write; `readSettings` validates on read and
 * drops what it cannot understand, so an older shape never 500s a chat.
 *
 * NOTHING HERE IS BILLING DATA. Tokens and cost live in typed columns.
 */
import { z } from 'zod';

import { PONYTAIL_LEVELS } from './ponytail';

/**
 * The effort levels `config/litellm.yaml` accepts, forwarded unchanged.
 *
 * `minimal`/`low` exist for interactive chat: reasoning tokens are generated
 * before the first visible token and never streamed on this upstream, so the
 * effort floor IS the chat TTFT floor (2026-12-13 audit: p50 TTFT 2.8–4.3s at
 * the deployment's pinned `medium`, against <1k-token prompts). The chat
 * route defaults `fast` to `low` when no preset sets a value
 * (`defaultReasoningEffort` below); every other alias keeps the deployment's
 * pinned effort unless the user sets one here.
 */
export const REASONING_EFFORTS = ['minimal', 'low', 'medium', 'high', 'max'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

/**
 * The effort an interactive chat turn gets when no preset layer sets one.
 *
 * Only `fast` is pinned down: it is the alias a human types at, its measured
 * TTFT floor at the deployment's `medium` was the worst of the cheap tiers,
 * and `low` was measured upstream at roughly half the reasoning tokens of
 * `medium` on trivial prompts. `smart` and above keep the deployment default
 * — a user who chose that tier chose depth; the preset dial is theirs to move.
 * The public coding API is untouched: it never passes through here.
 */
export function defaultReasoningEffort(alias: string): ReasoningEffort | undefined {
  return alias === 'fast' || alias === 'claude-fast' ? 'low' : undefined;
}

export const GenerationSettings = z.object({
  /** Prepended as a `system` message by the server, never by the client. */
  systemPrompt: z.string().max(8000).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxOutputTokens: z.number().int().min(1).max(65536).optional(),
  /**
   * Per-turn deliberation dial (audit #14). A request param, so it is free
   * to expose — but it moves cost, so the UI labels the trade rather than
   * presenting it as a free quality slider.
   */
  reasoningEffort: z.enum(REASONING_EFFORTS).optional(),
  /**
   * Whether this chat may search the web. Off unless asked, because a
   * search result is untrusted text entering the prompt.
   */
  webSearch: z.boolean().optional(),
  /**
   * The coding-style intensity (`lib/chat/ponytail.ts`), or `off`.
   *
   * NAMED FOR THE PRODUCT, NOT THE UPSTREAM RULESET. This object is what
   * `GET /api/chat/presets` returns to the browser, so every key here is
   * user-visible in network traffic. The ruleset's own name is a third
   * party's; a customer reading their own settings should see ours.
   *
   * `undefined` is not `off`: absent means "the deployment decides", which
   * today is auto by turn shape. Storing `off` explicitly is how a user
   * says "never, not even for code" — a distinction that would be lost by
   * making this a boolean.
   */
  codingStyle: z.enum(['off', ...PONYTAIL_LEVELS]).optional(),
});

export type GenerationSettings = z.infer<typeof GenerationSettings>;

/** Parse a stored jsonb value. Unknown shape = no overrides, not an error. */
export function readSettings(raw: unknown): GenerationSettings {
  const parsed = GenerationSettings.safeParse(raw ?? {});
  return parsed.success ? parsed.data : {};
}

/**
 * Merge layers, later winning. An undefined value never clears a set one:
 * spreading `{temperature: undefined}` over a preset would drop it, and
 * that failure is silent (the chat just stops honouring the prompt).
 */
export function mergeSettings(
  ...layers: (GenerationSettings | null | undefined)[]
): GenerationSettings {
  const out: GenerationSettings = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer) as [keyof GenerationSettings, unknown][]) {
      if (value !== undefined && value !== null && value !== '') out[key] = value as never;
    }
  }
  return out;
}
