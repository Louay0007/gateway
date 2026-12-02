/**
 * The alias NAMES, with no filesystem in the import graph.
 *
 * WHY A SECOND MODULE. `alias.ts` does the real work — it reads
 * `prices/models.yaml` to resolve an upstream name to the alias that is
 * stored in `usage_records` — and that means `node:fs/promises`. Importing
 * anything from it into a `"use client"` component drags `node:fs` into the
 * browser bundle, and Turbopack refuses to emit the chunk:
 *
 *   Failed to write app endpoint /(app)/dashboard/page
 *   caused by: the chunking context does not support external modules
 *   (request: node:fs)
 *
 * That is not a warning: the production build fails. The dashboard needs only
 * the LISTS (which aliases are inference aliases, so a chat picker does not
 * offer them), so they live here, dependency-free, and `alias.ts` re-exports
 * them for the server code that already imports from it.
 *
 * Keep this file free of imports. A single `import` of a Node built-in here
 * reintroduces the exact failure it exists to prevent.
 */

/** The four chat tiers, in display order. */
export const TIER_ALIASES = ['fast', 'smart', 'frontier', 'fable'] as const;
export type TierAlias = (typeof TIER_ALIASES)[number];

/**
 * The retrieval aliases. `embed` embeds passages, `embed-query` embeds the
 * text you search with (E5 applies a different prefix), `rerank` rescores.
 */
export const INFERENCE_ALIASES = ['embed', 'embed-query', 'rerank'] as const;
export type InferenceAlias = (typeof INFERENCE_ALIASES)[number];

/** Every alias the gateway serves, chat and inference. */
export const ALL_ALIASES = [...TIER_ALIASES, ...INFERENCE_ALIASES] as const;
export type AnyAlias = (typeof ALL_ALIASES)[number];

/** True for `embed` / `embed-query` / `rerank`. Pure; safe on the client. */
export function isInferenceAlias(value: string | null | undefined): boolean {
  return (INFERENCE_ALIASES as readonly string[]).includes((value ?? '').trim());
}

/** True for any alias we sell. Pure; safe on the client. */
export function isAlias(value: string): value is AnyAlias {
  return (ALL_ALIASES as readonly string[]).includes(value);
}
