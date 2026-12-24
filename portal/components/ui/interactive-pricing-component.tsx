'use client';

import React, { useState, useCallback } from 'react';
import { Ambient } from "@/components/marketing/ambient";
import { useApi } from '@/lib/api/use-api';
import type { PlanListResponse, ProfileView } from '@/lib/api/types';
import { compact, tndPrice, usdPrice } from '@/lib/dashboard/format';
import { whatsappPlanLink } from '@/lib/whatsapp';
import { pricingFor, PLAN_CODES } from '@/lib/pricing/facts';
import { useLocale, useT } from '@/lib/i18n/client';
import { Button } from '@/components/ui/button';
import { Check, X } from 'lucide-react';

interface Feature {
  name: string;
  included: boolean;
}

interface PricingPlan {
  id: string;
  name: string;
  description: string;
  /**
   * Both rails, already formatted from the catalog ("$15 / 50 DT").
   * A STRING, not a number: the two prices are independent (0037) so
   * there is nothing to do arithmetic on — and a number here is what
   * let this card invent a 20%-off annual price that nobody sells.
   */
  priceLabel: string | null;
  /** Dinar ask, formatted ("90 DT"). Null when the plan has none. */
  priceTndLabel?: string | null;
  /** The pre-sale dinar price, formatted. Null outside a promotion. */
  priceTndWasLabel?: string | null;
  /** "−20% until 31 December". Null outside a promotion. */
  promoNote?: string | null;
  customPrice?: string;
  features: Feature[];
  popular?: boolean;
  buttonText: string;
  buttonVariant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
}

interface PricingComponentProps {
  plans?: PricingPlan[];
  onPlanSelect?: (planId: string) => void;
  className?: string;
  showComparison?: boolean;
}

/**
 * Fallback cards — used only when `/api/plans` has not answered yet (or
 * failed). Prices come from the catalog whenever it is reachable, so these
 * are a first paint, not a second source of truth.
 *
 * They still have to be RIGHT, because a visitor whose fetch fails sees
 * exactly this — including during a sale. A stale `$16 / 40 DT` fallback in
 * December quotes a price nobody is charged, which is why the promos below
 * are written here too. The three tiers are the catalogue migration 0061
 * writes.
 */
function zainoPlansFor(t: (key: string) => string): PricingPlan[] {
  return [
    {
      id: 'pro',
      name: 'Zaino Pro',
      description: t('mkt.plans.proDesc'),
      priceLabel: '$12.80',
      priceTndLabel: '32 DT',
      priceTndWasLabel: '40 DT',
      promoNote: t('mkt.plans.promoNote').replace('{percent}', '20'),
      features: [
        { name: t('mkt.plans.proFeat1'), included: true },
        { name: t('mkt.plans.proFeat2'), included: true },
        { name: t('mkt.plans.proFeat3'), included: true },
        { name: t('mkt.plans.proFeat4'), included: true },
        { name: t('mkt.plans.proFeat5'), included: true },
        { name: t('mkt.plans.proFeat6'), included: true },
      ],
      popular: true,
      buttonText: t('mkt.plans.messageWhatsapp'),
    },
    {
      id: 'max',
      name: 'Zaino Max',
      description: t('mkt.plans.maxDesc'),
      priceLabel: '$23.20',
      priceTndLabel: '56 DT',
      priceTndWasLabel: '70 DT',
      promoNote: t('mkt.plans.promoNote').replace('{percent}', '20'),
      features: [
        { name: t('mkt.plans.maxFeat1'), included: true },
        { name: t('mkt.plans.maxFeat2'), included: true },
        { name: t('mkt.plans.maxFeat3'), included: true },
        { name: t('mkt.plans.maxFeat4'), included: true },
        { name: t('mkt.plans.maxFeat5'), included: true },
        { name: t('mkt.plans.maxFeat6'), included: true },
      ],
      buttonText: t('mkt.plans.messageWhatsapp'),
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      description: t('mkt.plans.enterpriseDesc'),
      priceLabel: t('mkt.plans.letsTalk'),
      priceTndLabel: '',
      features: [
        { name: t('mkt.plans.entFeat1'), included: true },
        { name: t('mkt.plans.entFeat2'), included: true },
        { name: t('mkt.plans.entFeat3'), included: true },
        { name: t('mkt.plans.entFeat4'), included: true },
      ],
      buttonText: t('mkt.plans.talkWhatsapp'),
    },
  ];
}


/**
 * Map a backend plan onto the landing card.
 *
 * The marketing copy (description, feature bullets) stays local so the
 * section keeps its hand-written voice; the PRICE comes from the catalog so
 * the landing, /pricing, the dashboard and the checkout session can never
 * show three different numbers. `p.promo` is null outside the sale window,
 * in which case the list price is used unchanged.
 */
function fromCatalogPlan(
  p: PlanListResponse['plans'][number],
  t: (key: string, vars?: Record<string, string>) => string,
  templates: PricingPlan[],
): PricingPlan {
  const template = templates.find((x) => x.id === p.code);

  // 0039: ONE pool. The old version emitted one bullet per alias
  // ("25M Fast tokens/month", "25M Smart tokens/month"), which reads as two
  // separate allowances and hides that either can spend the whole amount.
  // State the total once, then what it may be spent on.
  const poolTotal = Object.values(p.tokenLimits ?? {}).reduce(
    (sum, n) => sum + (Number(n) > 0 ? Number(n) : 0),
    0,
  );
  const generatedFeatures: Feature[] =
    poolTotal > 0
      ? [{ name: t('mkt.plans.sharedTokens', { count: compact(poolTotal) }), included: true }]
      : [];
  if ((p.models ?? []).length > 0) {
    generatedFeatures.push({
      name: t('mkt.plans.spendableOn', { models: (p.models ?? []).join(', ') }),
      included: true,
    });
  }
  generatedFeatures.push(
    { name: t('mkt.plans.apiKeys', { count: String(p.maxKeys) }), included: true },
    { name: t('mkt.plans.tokensPerMin', { count: compact(p.tpmLimit ?? 0) }), included: true },
  );

  // A plan with no dinar ask and no dollar price is a CONVERSATION, not a
  // product: Enterprise is quoted. Rendering "$0 /month" for it invents a
  // free tier, so it gets the words instead of a number.
  const quoted = !p.priceTndMillimes && p.priceCents === 0;

  // The dinar side is what a Tunisian customer reads, so the sale must land
  // there. `p.promo.priceMillimes` comes from the server already discounted
  // and rounded to whole dinars; without it this card showed "$12.80  40 DT",
  // i.e. a dollar discount beside a full dinar price.
  const dinarNow = p.promo?.priceMillimes ?? p.priceTndMillimes ?? null;
  const dinarWas =
    p.promo && p.priceTndMillimes && p.promo.priceMillimes !== p.priceTndMillimes
      ? p.priceTndMillimes
      : null;

  return {
    id: p.code,
    name: p.name,
    description: template?.description ?? p.description ?? '',
    priceLabel: quoted ? t('mkt.plans.letsTalk') : usdPrice(p.promo?.priceCents ?? p.priceCents),
    priceTndLabel: quoted ? null : dinarNow ? tndPrice(dinarNow) : null,
    priceTndWasLabel: dinarWas ? tndPrice(dinarWas) : null,
    promoNote: p.promo
      ? t('mkt.plans.promoNote', { percent: String(p.promo.percentOff) })
      : null,
    features: template?.features ?? generatedFeatures,
    popular: p.code === 'pro',
    buttonText: quoted
      ? t('mkt.plans.talkWhatsapp')
      : template?.buttonText ?? t('mkt.plans.messageWhatsapp'),
    customPrice: quoted ? t('mkt.plans.letsTalk') : undefined,
  };
}

export default function PricingComponent({
  plans: plansProp,
  onPlanSelect,
  className = '',
  showComparison = true,
}: PricingComponentProps) {
  const t = useT();
  const locale = useLocale();
  const zainoPlans = React.useMemo(() => zainoPlansFor(t), [t]);
  const { COMPARISON } = pricingFor(locale);
  // Auth-aware CTA without next-auth's SessionProvider: the provider is
  // not mounted in the marketing tree (see app/layout.tsx), so useSession()
  // returns undefined and crashes prerender. /api/profile answers 401 when
  // signed out — same pattern as the catalog fetch below — so a successful
  // fetch means authenticated and an error means anonymous.
  const profile = useApi<ProfileView>('/api/profile');
  // Live catalog is the price source of truth. When the caller passes
  // explicit plans (a custom embed), that selection wins.
  const catalog = useApi<PlanListResponse>('/api/plans');
  const usingDefault = plansProp === undefined;
  const plans = React.useMemo(() => {
    if (!usingDefault) return plansProp;
    const rows = catalog.data?.plans ?? [];
    if (rows.length === 0) return zainoPlans;
    // No trailing card is appended: the catalog is the whole ladder now.
    return rows.map((p) => fromCatalogPlan(p, t, zainoPlans));
  }, [usingDefault, plansProp, catalog.data, t, zainoPlans]);
  const session = profile.data ? { user: profile.data } : null;
  const [activeTab, setActiveTab] = useState<'pricing' | 'comparison'>('pricing');

  const handlePlanSelect = useCallback(
    (planId: string) => {
      if (onPlanSelect) {
        onPlanSelect(planId);
        return;
      }
      const chosen = plans.find((p) => p.id === planId);
      window.open(whatsappPlanLink(chosen?.name), '_blank', 'noopener,noreferrer');
    },
    [onPlanSelect, plans]
  );

  const formatPrice = useCallback(
    (plan: PricingPlan) => plan.customPrice ?? plan.priceLabel ?? '—',
    [],
  );

  // The comparison table is the catalog's, not a union of whatever bullets
  // happened to be on the cards. The old version built rows by matching
  // feature NAMES across cards, so two tiers whose bullets were worded
  // differently produced two half-empty rows — and the marketing copy, which
  // is hand-written per card, is worded differently on purpose.
  const catalogComparison = React.useMemo(
    () => plans.every((p) => (PLAN_CODES as readonly string[]).includes(p.id)),
    [plans],
  );

  const allFeatures = React.useMemo(() => {
    const featureSet = new Set<string>();
    plans.forEach((plan) => plan.features.forEach((f) => featureSet.add(f.name)));
    return Array.from(featureSet);
  }, [plans]);

  const cell = (value: string) =>
    value === 'Yes' || value === 'Oui' ? (
      <Check className="h-5 w-5 text-mkt-accent mx-auto" aria-label={t('mkt.plans.included')} strokeWidth={2.5} />
    ) : value === '—' ? (
      <X className="h-5 w-5 text-mkt-faint mx-auto" aria-label={t('mkt.plans.notIncluded')} strokeWidth={2.5} />
    ) : (
      <span className="text-sm text-mkt-body">{value}</span>
    );

  return (
    <div className={`relative w-full py-16 px-4 sm:px-6 lg:px-8 overflow-hidden ${className}`}>
      <Ambient />
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl mb-4 text-mkt-ink">
            {t('mkt.plans.title')}
          </h2>
          <p className="text-lg text-mkt-muted max-w-2xl mx-auto mb-8">
            {t('mkt.plans.subtitle')}
          </p>

          {/* Tab Navigation */}
          {showComparison && (
            <div className="flex justify-center mb-8">
              <div className="inline-flex items-center bg-mkt-surface border border-mkt-line p-1 rounded-lg">
                <button
                  onClick={() => setActiveTab('pricing')}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${ activeTab === 'pricing' ? 'bg-mkt-bg text-mkt-ink shadow-sm ring-1 ring-mkt-line' : 'text-mkt-muted hover:text-mkt-ink' }`}
                >
                  {t('mkt.plans.tabPricing')}
                </button>
                <button
                  onClick={() => setActiveTab('comparison')}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${ activeTab === 'comparison' ? 'bg-mkt-bg text-mkt-ink shadow-sm ring-1 ring-mkt-line' : 'text-mkt-muted hover:text-mkt-ink' }`}
                >
                  {t('mkt.plans.tabCompare')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Content. Five tiers do not fit a 3-column row without one card
            orphaned on its own line, so the widest breakpoint lays all five
            out; the featured card's scale is dropped there for the same
            reason — at 1.06 it overlaps its neighbours at this width. */}
        {!showComparison || activeTab === 'pricing' ? (
          <div className="grid gap-6 lg:gap-8 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 w-full items-stretch">
            {plans.map((plan) => (
              <div key={plan.id} className={`flex flex-col ${plan.popular ? 'relative z-10' : ''}`}>
                {/* Outer wrapper for gradient border on popular card */}
                <div
                  className={`relative rounded-2xl h-full flex flex-col transition-all duration-300 ${ plan.popular ? 'p-[2px] bg-gradient-to-b from-mkt-accent-glow via-mkt-accent/70 to-mkt-accent/20 shadow-[0_0_40px_var(--mkt-glow-1)] lg:scale-[1.04] xl:scale-100' : 'border border-mkt-line shadow-md hover:shadow-lg bg-mkt-surface' }`}
                >
                  {/* Inner card */}
                  <div
                    className={`relative rounded-[14px] h-full flex flex-col bg-mkt-surface`}
                  >
                    {/* Most Popular Badge */}
                    {plan.popular && (
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20">
                        <span className="inline-flex items-center rounded-full bg-gradient-to-r from-mkt-fill-1 to-mkt-fill-2 px-4 py-1.5 text-xs font-semibold text-mkt-accent-ink shadow-lg whitespace-nowrap">
                          {t('mkt.plans.mostPopular')}
                        </span>
                      </div>
                    )}

                    {/* Card Header */}
                    <div className="px-6 pt-6 pb-4">
                      <h3 className="text-xl font-bold text-mkt-ink">{plan.name}</h3>
                      <p className="text-sm text-mkt-muted mt-1">{plan.description}</p>
                    </div>

                    {/* Card Content */}
                    <div className="px-6 pb-6 flex-1">
                      <div className="mb-6">
                        {/* Two currencies, two weights, one interval: one
                            string made "/month" hang off the dinars and the
                            two amounts read as a single figure. */}
                        <div className="flex flex-wrap items-baseline gap-x-1.5">
                          {/* text-3xl, not 4xl: at a quarter-width card the
                              dollar figure alone measured 119px, so "$12.80
                              32 DT 40 DT /month" could not sit on one line and
                              /month wrapped under a struck-through price —
                              which reads as a unit for the wrong number. */}
                          {/* DINARS LEAD, DOLLARS REFERENCE — the same order as
                              /pricing. This card used to invert it: "$12.80"
                              at text-3xl and "32 DT" at text-base, on a page
                              whose own lede says the ladder is priced in
                              dinars. Rendered side by side with /pricing that
                              is two different headline prices for the same
                              plan (measured: $12.80 here, 32 DT there).
                              The dinar figure is what is charged, so it is
                              what the eye should catch. */}
                          <span className="text-3xl font-bold tracking-tight text-mkt-ink tabular-nums">
                            {/* `||`, NOT `??`. The static fallback gives
                                Enterprise an EMPTY STRING for
                                priceTndLabel, and `??` only falls through on
                                null/undefined — so the card rendered a
                                zero-width price and a bare "/month" under it.
                                A falsy check treats "no number" the way the
                                data means it. */}
                            {plan.priceTndLabel || formatPrice(plan)}
                          </span>
                          {!plan.customPrice && plan.priceTndLabel && (
                            <span className="text-base font-medium text-mkt-muted tabular-nums">
                              {formatPrice(plan)}
                            </span>
                          )}
                          {/* The list price stays visible and struck through: a
                              sale a buyer cannot verify is one they do not
                              believe. */}
                          {plan.priceTndWasLabel && (
                            <span className="text-sm text-mkt-faint tabular-nums line-through">
                              {plan.priceTndWasLabel}
                            </span>
                          )}
                          {plan.priceTndLabel && (
                            <span className="text-mkt-faint text-sm whitespace-nowrap">
                              {t('mkt.plans.perMonth')}
                            </span>
                          )}
                        </div>
                        {plan.promoNote ? (
                          <div className="text-sm font-medium text-mkt-accent mt-1">
                            {plan.promoNote}
                          </div>
                        ) : null}
                        {plan.customPrice && (
                          <div className="text-sm text-mkt-faint mt-1">
                            {t('mkt.plans.customPrice')}
                          </div>
                        )}
                      </div>

                      <ul className="space-y-3">
                        {plan.features.map((feature, idx) => (
                          <li key={idx} className="flex items-start gap-3">
                            <div
                              className={`mt-0.5 shrink-0 ${ feature.included ? 'text-mkt-accent' : 'text-mkt-faint' }`}
                            >
                              {feature.included ? (
                                <Check className="h-5 w-5" aria-hidden="true" strokeWidth={2.5} />
                              ) : (
                                <X className="h-5 w-5" aria-hidden="true" strokeWidth={2.5} />
                              )}
                            </div>
                            <span
                              className={`text-sm ${ feature.included ? 'text-mkt-ink' : 'text-mkt-faint' }`}
                            >
                              {feature.name}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Card Footer — mt-auto pushes it to bottom for equal height */}
                    <div className="px-6 pb-6 pt-4 border-t border-mkt-line mt-auto">
                      <Button
                        onClick={() => handlePlanSelect(plan.id)}
                        variant={plan.buttonVariant || (plan.popular ? 'default' : 'outline')}
                        className="w-full transition-all duration-200 h-11 text-base font-semibold"
                      >
                        {plan.buttonText}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="max-w-7xl mx-auto">
            <div
              className="overflow-x-auto rounded-xl border border-mkt-line shadow-lg bg-mkt-surface"
            >
              <table className="w-full min-w-[860px] border-collapse">
                <thead>
                  <tr className="border-b-2 border-mkt-line">
                    <th className="sticky left-0 z-10 bg-mkt-surface text-left py-4 px-4 font-semibold text-mkt-ink">
                      {t('mkt.plans.features')}
                    </th>
                    {plans.map((plan) => (
                      <th key={plan.id} className="text-center py-4 px-4 min-w-[160px]">
                        <div className="space-y-1">
                          <div className="font-bold text-mkt-ink">{plan.name}</div>
                          <div className="text-2xl font-bold text-mkt-ink">{formatPrice(plan)}</div>
                          {!plan.customPrice && plan.priceTndLabel && (
                            <div className="text-sm font-medium text-mkt-muted tabular-nums">
                              {plan.priceTndLabel}
                            </div>
                          )}
                          {!plan.customPrice && (
                            <div className="text-xs text-mkt-faint">{t('mkt.plans.perMonth')}</div>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {catalogComparison
                    ? COMPARISON.flatMap((group) => [
                        <tr key={`group-${group.group}`}>
                          <td
                            colSpan={plans.length + 1}
                            className="pt-6 pb-2 px-4 text-xs font-semibold uppercase tracking-wider text-mkt-faint"
                          >
                            {group.group}
                          </td>
                        </tr>,
                        ...group.rows.map((row) => (
                          <tr
                            key={`${group.group}-${row.label}`}
                            className="border-b border-mkt-line hover:bg-mkt-bg transition-colors"
                          >
                            <td className="sticky left-0 z-10 bg-mkt-surface py-4 px-4 font-medium text-mkt-ink">
                              {row.label}
                            </td>
                            {plans.map((plan) => (
                              <td
                                key={`${plan.id}-${row.label}`}
                                className="text-center py-4 px-4"
                              >
                                {cell(row.values[plan.id as keyof typeof row.values])}
                              </td>
                            ))}
                          </tr>
                        )),
                      ])
                    : allFeatures.map((featureName, idx) => (
                        <tr
                          key={featureName}
                          className={`border-b border-mkt-line hover:bg-mkt-bg transition-colors ${ idx % 2 === 0 ? '' : 'bg-mkt-bg' }`}
                        >
                          <td className="py-4 px-4 font-medium text-mkt-ink">{featureName}</td>
                          {plans.map((plan) => {
                            const feature = plan.features.find((f) => f.name === featureName);
                            return (
                              <td key={`${plan.id}-${featureName}`} className="text-center py-4 px-4">
                                {feature?.included ? (
                                  <Check className="h-5 w-5 text-mkt-accent mx-auto" aria-label={t('mkt.plans.included')} strokeWidth={2.5} />
                                ) : (
                                  <X className="h-5 w-5 text-mkt-faint mx-auto" aria-label={t('mkt.plans.notIncluded')} strokeWidth={2.5} />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-12 pt-8 border-t border-mkt-line">
          <p className="text-sm text-mkt-faint">
            {t('mkt.plans.footer')}
          </p>
        </div>
      </div>
    </div>
  );
}
