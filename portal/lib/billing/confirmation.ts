/**
 * F1/F6: the only condition under which the "payment received" banner may
 * render on Billing. Pure so the falsifiability is testable without a DOM.
 *
 * - `state` must be `active` — not trialing, past_due, pending or canceled.
 * - at least one payment must be `paid` — a dev/trial plan has no activation
 *   row and must never claim money arrived.
 * - while payments are still loading, return false rather than flashing a
 *   confirmation that a moment later disappears.
 *
 * A URL query param (`?state=active`) is deliberately NOT an input: a
 * bookmark cannot manufacture a payment, and a staff-approved transfer is
 * confirmed by the ledger when the customer opens billing later.
 */
export function isPaidActivePlan(
  state: string | null,
  payments: ReadonlyArray<{ status: string }>,
  paymentsLoading: boolean,
): boolean {
  if (paymentsLoading) return false;
  return state === "active" && payments.some((p) => p.status === "paid");
}
