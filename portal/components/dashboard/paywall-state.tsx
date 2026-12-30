"use client";

/**
 * PaywallState — professional plan comparison for users without an active subscription.
 *
 * Replaces the flat button list with side-by-side plan cards showing features,
 * pricing, and a recommended badge. Features are resolved from i18n keys so
 * the component works across FR/EN/AR without hardcoded strings.
 *
 * Data comes from the subscription bundle's `plans` array (sorted by sortOrder)
 * and the billing service's `listPlans()`. The parent passes the checkout handler
 * so this component stays decoupled from the API call.
 */

import { PlanCard } from './plan-card';
import { whatsappHref } from '@/lib/whatsapp';
import type { PlanSummary } from '@/lib/billing/state';
import { useLocale, useT } from '@/lib/i18n/client';
import type { Locale } from '@/lib/i18n/config';
import { translateMessage } from '@/lib/i18n/messages';
import { usdPrice, tndPrice, compact } from '@/lib/dashboard/format';

interface PaywallStateProps {
  plans: PlanSummary[];
  /** Kept for callers that still pass it; the translator reads the provider. */
  lang?: Locale;
  disabled?: boolean;
}

/**
 * Feature lists per plan code. These are i18n keys resolved at render time
 * so the same component serves both languages. Adding a new plan requires
 * adding its feature keys here and in lib/i18n/dictionaries.ts.
 */
const PLAN_FEATURES: Record<string, string[]> = {
  pro: [
    'plan.feat.pool',
    'plan.feat.keys',
    'plan.feat.support',
  ],
  // Zaino Max: Pro plus Fable and double the prompts.
  max: [
    'plan.feat.pool',
    'plan.feat.keys',
    'plan.feat.support',
  ],
  // Enterprise is quoted, not listed. It carries no per-account limits on
  // this screen because there are none until a contract sets them.
  enterprise: [],
};

/**
 * Default feature values when a plan row carries no override.
 *
 * THE MODEL IS ONE SHARED POOL PER PLAN (migration 0039): 50M per month,
 * spendable on whichever of the plan's models the customer likes. Pro is
 * the same 50M as Starter — it differs by model class and 15 keys — so
 * both must state the same number here or the paywall invents a volume
 * difference that does not exist.
 *
 * `planFeatureValues()` below reads the live `plans.token_limits` row and
 * wins whenever it has a value; this table is only the fallback for a plan
 * whose budgets are empty (one an operator created before 0023), so it has
 * to state the same truth.
 */
const DEFAULT_FEATURE_VALUES: Record<string, Record<string, string>> = {
  pro: {
    'plan.feat.pool': '1,000 prompts',
    'plan.feat.keys': '5',
  },
  max: {
    'plan.feat.pool': '2,000 prompts',
    'plan.feat.keys': '10',
  },
  enterprise: {},
};

/**
 * Live values from the plan row — the paywall must not disagree with the
 * gateway.
 *
 * 0039: the pool is the SUM of `token_limits`, not one entry per alias.
 * Rounding DOWN is deliberate and load-bearing: a paywall that promises
 * more than the wall enforces is a support ticket, and the direction of the
 * error is the whole point.
 */
function planFeatureValues(plan: PlanSummary): Record<string, string> {
  const values: Record<string, string> = {
    'plan.feat.keys': String(plan.maxKeys),
    'plan.feat.rpm': plan.rpmLimit ? String(plan.rpmLimit) : '',
    'plan.feat.tpm': plan.tpmLimit ? compact(plan.tpmLimit) : '',
  };
  const pool = Object.values(plan.tokenLimits ?? {}).reduce(
    (sum, n) => sum + (Number(n) > 0 ? Number(n) : 0),
    0,
  );
  if (pool > 0) values['plan.feat.pool'] = compact(pool);
  // The prompt allowance is what a plan is actually sold by (0061) and the
  // only number that withdraws access — lead with it, not the token pool.
  if (plan.promptLimit) values['plan.feat.pool'] = `${plan.promptLimit.toLocaleString()} prompts`;
  return values;
}

export function PaywallState({
  plans,
  disabled = false,
}: PaywallStateProps) {
  const t = useT();
  const locale = useLocale();

  return (
    <div className="grid gap-6">
      <div className="text-center">
        <h3 className="text-lg font-semibold tracking-tight">{t('shell.paywall.title')}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('shell.paywall.subtitle')}
        </p>
      </div>

      {/* `items-stretch` is the default, but it is the whole reason the two
          CTAs share a baseline: PlanCard is h-full, so the shorter feature
          list does not lift its footer. */}
      {/* Five tiers at `sm:grid-cols-2` left the last card alone on its row
          under a two-column block, which reads as a sixth plan that failed to
          load. Three columns at lg gives 3 + 2. */}
      <div className="grid items-stretch gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const isPro = plan.code === 'pro';
          const featureKeys = PLAN_FEATURES[plan.code] ?? [];
          const defaults = DEFAULT_FEATURE_VALUES[plan.code] ?? {};
          const live = planFeatureValues(plan);
          const features = featureKeys.map((key) => {
            const val = live[key] || defaults[key];
            return val ? t(key, { count: val, amount: val }) : t(key);
          });
          // Two currencies stay separate pieces of text (0037: neither
          // derives from the other), and the interval is its own unit — the
          // one-run "$15 / 50 DT/mo" read as a single figure with a stray
          // suffix on the dinars.
          const priceUsd = usdPrice(plan.promo?.priceCents ?? plan.priceCents);
          const priceTnd = plan.priceTndMillimes
            ? tndPrice(plan.priceTndMillimes)
            : null;

          // A quoted plan has no price and no product, so a checkout button
          // can only fail. Same card, same place, but the CTA opens the
          // conversation that actually sells it.
          return (
            <PlanCard
              key={plan.code}
              // The catalog name, not a two-way ternary: with five tiers
              // the old `isPro ? 'Pro' : 'Starter'` would have labelled
              // Solo, Team and Business all as "Starter". Names are brand
              // words and identical in both languages, so translating
              // them bought nothing and cost correctness.
              name={plan.name}
              priceLabel={priceUsd}
              priceTndLabel={priceTnd}
              intervalLabel={t('shell.paywall.perMonthShort')}
              originalPriceLabel={
                plan.promo ? usdPrice(plan.promo.originalPriceCents) : undefined
              }
              promoLabel={
                plan.promo
                  ? t('shell.paywall.promo', {
                      percent: String(plan.promo.percentOff),
                      label: translateMessage(plan.promo.label, locale),
                    })
                  : undefined
              }
              recommendedLabel={t('shell.paywall.recommended')}
              features={features}
              isRecommended={isPro}
              ctaLabel={t('billing.plan.talkToUs')}
              ctaHref={whatsappHref(plan)}
              ctaExternal
              onChoose={() => {}}
              disabled={disabled}
            />
          );
        })}
      </div>
    </div>
  );
}