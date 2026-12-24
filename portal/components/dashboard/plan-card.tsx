"use client";

/**
 * PlanCard — individual plan display for the paywall and plan comparison.
 *
 * Shows plan name, price, feature list, and CTA button. Supports a
 * "recommended" badge and "current plan" indicator. Features are passed
 * as an array of i18n-resolved strings so this component stays
 * translation-agnostic.
 */

import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/lib/i18n/client';

interface PlanCardProps {
  name: string;
  /** USD ask, already formatted ("$15"). */
  priceLabel: string;
  /** Dinar ask, already formatted ("50 DT"); null when the plan has none. */
  priceTndLabel?: string | null;
  /** Billing interval suffix, without the slash ("mo"). */
  intervalLabel?: string;
  /** Crossed-out list price, when the plan is on sale. */
  originalPriceLabel?: string;
  /** Short sale badge, e.g. "30% off". */
  promoLabel?: string;
  features: string[];
  isRecommended?: boolean;
  isCurrent?: boolean;
  ctaLabel: string;
  /** Label for the recommended badge, resolved by the caller's i18n. */
  recommendedLabel?: string;
  onChoose?: () => void;
  /**
   * The CTA is a LINK rather than a checkout action, and this is its target.
   *
   * A quoted plan has no price and no product, so pressing "Choose" could only
   * fail — Enterprise used to reach checkout and get a 500, or a payment row for
   * 0.000 DT. Rendering the same card with a link that opens the conversation
   * is the honest form of the same button.
   */
  ctaHref?: string;
  /** Opens `ctaHref` in a new tab (the WhatsApp conversation). */
  ctaExternal?: boolean;
  disabled?: boolean;
}

export function PlanCard({
  name,
  priceLabel,
  priceTndLabel = null,
  intervalLabel = 'mo',
  originalPriceLabel,
  promoLabel,
  features,
  isRecommended = false,
  isCurrent = false,
  ctaLabel,
  recommendedLabel,
  onChoose,
  ctaHref,
  ctaExternal = false,
  disabled = false,
}: PlanCardProps) {
  const t = useT();
  const recommended = recommendedLabel ?? t('shell.paywall.recommended');
  return (
    // The badge sits OUTSIDE the top edge, so the card must not clip it.
    // `Card` carries `overflow-hidden` for its own rounded corners, and
    // overriding it on one axis would un-clip the header and footer too.
    // Anonymous block instead: one grid whose rows are the badge strip and
    // the card (1fr), so the badge gets real space above the edge while the
    // card still stretches to the tallest sibling.
    <div className={`grid h-full ${isRecommended ? 'grid-rows-[auto_1fr]' : 'grid-rows-[1fr]'}`}>
      {isRecommended && (
        <div className="relative z-10 flex justify-center">
          <Badge className="translate-y-2 bg-success text-white hover:bg-success/90">{recommended}</Badge>
        </div>
      )}
      <Card
        className={`relative flex h-full flex-col ${ isRecommended ? 'border-success/30 shadow-md ring-1 ring-success/30' : '' } ${isCurrent ? 'border-primary ring-1 ring-primary/20' : '' }`}
      >
        <CardHeader className="text-center">
          <CardTitle className="text-lg">{name}</CardTitle>
          {/* Two currencies, two weights, one interval: read as one price
              at a glance instead of "$15 / 50 DT/mo" running together. */}
          <p className="mt-2 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1">
            <span className="text-3xl font-bold tracking-tight tabular-nums">{priceLabel}</span>
            {priceTndLabel ? (
              <span className="text-base font-medium text-muted-foreground tabular-nums">
                {priceTndLabel}
              </span>
            ) : null}
            <span className="text-sm font-normal text-muted-foreground">/{intervalLabel}</span>
          </p>
          {originalPriceLabel ? (
            <p className="mt-1 text-sm text-muted-foreground line-through tabular-nums">
              {originalPriceLabel}
            </p>
          ) : null}
          {promoLabel ? (
            <Badge className="mt-2 bg-warning/15 text-warning hover:bg-warning/20">
              {promoLabel}
            </Badge>
          ) : null}
        </CardHeader>
        <CardContent className="flex-1">
          <ul className="grid gap-2">
            {features.map((feat, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </CardContent>
        <CardFooter>
          {isCurrent ? (
            <Button variant="outline" className="w-full" disabled>
              {t('shell.paywall.current')}
            </Button>
          ) : ctaHref ? (
            <Button
              variant={isRecommended ? 'default' : 'outline'}
              className="w-full"
              nativeButton={false}
              render={
                <a
                  href={ctaHref}
                  {...(ctaExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                />
              }
            >
              {ctaLabel}
            </Button>
          ) : (
            <Button
              variant={isRecommended ? 'default' : 'outline'}
              className="w-full"
              onClick={onChoose ?? (() => {})}
              disabled={disabled}
            >
              {ctaLabel}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
