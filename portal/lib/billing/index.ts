/**
 * Provider selection — the one place the environment picks a PSP.
 *
 * `dev`   — the simulated payment used by local verification.
 * `dodo`  — Dodo Payments, a merchant of record: cards, hosted checkout,
 *           webhooks, renewals. The only self-serve rail, charged in USD.
 *
 * The manual dinar rail (La Poste's D17 wallet) was deleted on 2026-12-13:
 * every route, page, module, asset and test is gone, and migration 0070
 * drops `payments_d17` and `payments_d17_verifications` with it. A
 * deployment still carrying `BILLING_PROVIDER=d17` fails loudly at boot
 * rather than silently taking no money — the same fail-closed posture the
 * old provider registry had for an unknown name.
 *
 * Importing this module is how every other file gets a provider; none of
 * them knows which one is live.
 */

import { devBillingProvider } from './dev';
import { dodoBillingProvider } from './dodo';
import type { BillingProvider } from './types';

const PROVIDERS = {
  dev: devBillingProvider,
  dodo: dodoBillingProvider,
} as const;

export type BillingProviderName = keyof typeof PROVIDERS;

/**
 * The DEFAULT rail. A deployment picks it once, in the environment; the
 * customer's own method choice is a card-vs-card decision now, so this is
 * the only rail selection left.
 */
function configuredName(): BillingProviderName {
  const name = (process.env.BILLING_PROVIDER ?? 'dev').toLowerCase();
  if (name in PROVIDERS) return name as BillingProviderName;
  if (name === 'd17') {
    throw new Error(
      'BILLING_PROVIDER=d17 is retired — the manual dinar rail was deleted on ' +
        '2026-12-13 and its tables dropped in migration 0070. Set ' +
        'BILLING_PROVIDER=dodo (cards) or dev (local verification).',
    );
  }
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
 * (the checkout route) validate against a closed set first — the fallback
 * here is deliberately forgiving and is not an authorization check.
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
