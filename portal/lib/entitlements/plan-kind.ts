/**
 * Which KIND of account is this — and therefore which wall applies.
 *
 * WHY THIS IS A SEPARATE PURE MODULE. The wall used to answer one question
 * ("may this org infer?") and every surface read the same yes/no. The free
 * tier splits that into "may it CHAT" and "may it spend on the API", and the
 * two answers differ by plan. Keeping the mapping here, with no database and
 * no LiteLLM, means the rule that decides a customer's access can be
 * unit-tested without either — which is exactly when you most want to.
 *
 * THE FOUR KINDS
 *
 *   paid   an active Pro/Max/Enterprise subscription. Chat unlimited; the
 *          monthly prompt allowance meters the API only.
 *   trial  the hidden 3-day trial plan. Chat AND API share its 50-prompt
 *          allowance — it stays metered, by the decision that a trial is an
 *          evaluation, not a free month of Pro.
 *   free   no card: 30 chat messages a day on Fast+Smart, no API keys. Every
 *          account with no live paid subscription is free — a brand-new
 *          signup, AND a customer whose plan was cancelled or expired.
 *   cut    no access at all: a paused subscription, or a suspended org. A
 *          pause is a hold, not a downgrade, so resuming must not have
 *          quietly granted a free plan in between.
 */

export type PlanKind = 'paid' | 'trial' | 'free' | 'cut';

/**
 * Resolve the kind from a subscription's plan code and status.
 *
 * ORDER IS THE CORRECTNESS. The trial check must NOT come before the
 * cancellation checks: an expired trial is `plan_code='trial'` +
 * `status='canceled'` (lib/jobs/trial-expiry.ts flips it), and it must
 * graduate to the free tier — not back onto a metered trial whose 50
 * prompts were spent days ago.
 *
 * `null` code means the org has no subscription row at all, which is the
 * free tier by definition (`sync.ts` used to cut such an org; it no longer
 * does — see the free branch there).
 *
 * `past_due` is `paid` on purpose, matching STATUS_EFFECT in policy.ts: a
 * failed renewal that Stripe is still retrying must not downgrade a
 * customer to 30 messages a day on day one.
 */
export function planKindFor(
  planCode: string | null | undefined,
  status: string | null | undefined,
): PlanKind {
  // 1. A pause is a hold, not a downgrade.
  if (status === 'paused') return 'cut';

  // 2. Canceled / unpaid — BEFORE the trial check, so an expired trial
  //    graduates to free rather than to a spent metered trial.
  if (status === 'canceled' || status === 'unpaid') return 'free';

  // 3. An abandoned checkout: the account exists, nothing was paid. It can
  //    shop and it can use the free chat — it cannot spend.
  if (status === 'incomplete') return 'free';

  // 4. The trial is retired: a row still on that plan is a free account.
  if (planCode === 'trial') return 'free';

  // 5. No subscription row at all = the free tier.
  if (!planCode) return 'free';

  // 6. Anything else on a real plan is paid (active, trialing, past_due).
  return 'paid';
}

/** Convenience for the UI and the chat copy. */
export function isFreeKind(kind: PlanKind): boolean {
  return kind === 'free';
}
