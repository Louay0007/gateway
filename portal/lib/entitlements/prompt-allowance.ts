/**
 * The prompt meter as a REPORT, separate from the prompt wall.
 *
 * WHY TWO NUMBERS. `allowed-models.ts` deliberately does not cut a pinned
 * (pre-0061) subscription by a prompt allowance it never agreed to: for those
 * rows `promptLimit` is null. But a customer asking "how many prompts have I
 * used, out of what, and how many are left" still deserves an answer, and the
 * API returning `null` for it read as "the meter is broken".
 *
 * So `promptAllowance` reports the catalogue's number and the measured usage
 * with an explicit `enforced` flag:
 *
 *   enforced: true   this is the live wall (what 403s the API)
 *   enforced: false  informational only: pinned terms ignore it
 *
 * Pure and dependency-free on purpose: the wall's file imports the database,
 * and this rule must be testable without one.
 */

export interface PromptAllowance {
  used: number;
  limit: number;
  remaining: number;
  /** True when this allowance is the live wall; false when it is only shown. */
  enforced: boolean;
}

/**
 * Build the allowance, or null when the plan publishes none (Enterprise, a
 * plan with an empty `prompt_limits`, or the free tier).
 *
 * `used` may exceed `limit` between the meter and the next enforcement pass
 * (a request that pushed the org over lands before the wall updates), so
 * `remaining` floors at 0 rather than going negative.
 */
export function promptAllowanceOf(
  limit: number | null,
  used: number,
  enforced: boolean,
): PromptAllowance | null {
  if (limit === null || !Number.isFinite(limit) || limit <= 0) return null;
  const n = Number.isFinite(used) && used > 0 ? Math.floor(used) : 0;
  return {
    used: n,
    limit,
    remaining: Math.max(0, limit - n),
    enforced,
  };
}
