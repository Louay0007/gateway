/**
 * Shared pricing constants — kept in their own module so `facts.ts` and
 * `facts.fr.ts` can both import them without a circular dependency.
 */

/** The free tier's daily chat allowance, in messages (migration 0066). */
export const CHAT_DAILY_FREE = 30;
