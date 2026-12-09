/**
 * Provider selection — the one place the environment picks a PSP.
 *
 * `dev`   — the simulated payment used by local verification.
 * `d17`   — manual payment via La Poste Tunisienne, retired from the
 *           customer surface: no new checkout can select it, but the
 *           provider stays registered because `BILLING_PROVIDER=d17`
 *           deployments exist, staff still approve historical rows and
 *           the verify script drives the rail end to end.
 * `dodo`  — Dodo Payments, a merchant of record: cards, hosted checkout,
 *           webhooks, renewals. The only self-serve rail, charged in USD.
 *
 * Importing this module is how every other file gets a provider; none of
 * them knows which one is live — except the checkout route, which may
 * ask for a specific one by name when a customer picks a method.
 */

import { devBillingProvider } from './dev';
import { d17BillingProvider } from './d17';
import { dodoBillingProvider } from './dodo';
import type { BillingProvider } from './types';

const PROVIDERS = {
  dev: devBillingProvider,
  d17: d17BillingProvider,
  dodo: dodoBillingProvider,
} as const;

export type BillingProviderName = keyof typeof PROVIDERS;

/**
 * The DEFAULT rail. It does not disable the others: a customer's `method`
 * choice overrides it per checkout via `resolveBillingProvider`.
 */
function configuredName(): BillingProviderName {
  const name = (process.env.BILLING_PROVIDER ?? 'dev').toLowerCase();
  if (name in PROVIDERS) return name as BillingProviderName;
  throw new Error(
    `BILLING_PROVIDER must be one of ${Object.keys(PROVIDERS).join(', ')} (got '${name}').`,
  );
}

/** The configured provider. */
export const billingProvider: BillingProvider = PROVIDERS[configuredName()];

/**
 * A named provider, for the "choose your payment method" surface.
 *
 * Falls back to the configured provider for an unknown name rather than
 * throwing: a customer's method choice must not crash checkout, it
 * should just pay the configured way. Callers that need to REFUSE a name
 * (the checkout route) check `isCustomerMethod` first — the fallback here
 * is deliberately forgiving and is not an authorization check.
 */
export function resolveBillingProvider(name?: string | null): BillingProvider {
  if (name && name in PROVIDERS) {
    return PROVIDERS[name as BillingProviderName];
  }
  return billingProvider;
}

export * from './types';
export {
  planStateFromStatus,
  summarizePlan,
  BillingError,
  type PlanState,
  type PlanSummary,
  type BillingErrorCode,
} from './state';
export {
  beginCheckout,
  applyCallback,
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
