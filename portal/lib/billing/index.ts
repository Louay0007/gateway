/**
 * Billing — the subscription lifecycle.
 *
 * Payment is arranged over WhatsApp: staff activate or renew a plan with
 * `grantPlan` after agreeing the terms in the conversation. The retired card
 * rails (Dodo, then the dev simulator) and the manual dinar rail are gone, so
 * there is no self-serve checkout or provider callback left in the portal.
 *
 * What is provider-neutral and therefore ours to own:
 *   - the subscription state machine (`lib/billing/service.ts`)
 *   - entitlement enforcement (`lib/entitlements/`)
 *   - invoice + payment history derived from recorded activations
 */

export * from './state';
export {
  changePlan,
  cancelSubscription,
  resumeSubscription,
  subscriptionBundle,
  planStateFor,
  listPlans,
  usageHistory,
  usageHistorySeries,
  usageByModel,
} from './service';
export type {
  UsageHistoryQuery,
  UsageRowView,
  UsageBucket,
  UsageSeries,
  UsageSeriesPoint,
  UsageSeriesQuery,
  UsageByModelRow,
} from './service';
