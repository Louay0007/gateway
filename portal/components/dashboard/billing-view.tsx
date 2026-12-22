"use client";

import * as React from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorState, PanelSkeleton, RefreshingBar } from "@/components/dashboard/states";
import { ActivationCodeForm } from "@/components/dashboard/activation-code-form";
import { InvoiceHistory } from "@/components/dashboard/invoice-history";
import { WhatsAppIcon } from "@/assets/icons/whatsapp";
import { useApi } from "@/lib/api/use-api";
import type { SubscriptionBundle } from "@/lib/api/types";
import { formatDateFr, formatMillimes } from "@/lib/invoices/format";
import { usdPrice } from "@/lib/dashboard/format";
import { whatsappPlanLink } from "@/lib/whatsapp";

/**
 * BillingView — one code, one month.
 *
 * The whole screen is two things: the activation code form (when no paid
 * month is running) and the plan the code opened (name, start, end, days
 * left). Everything else — the comparison table, payment history, spend
 * rail, gateways status, cancel dialogs — was removed on request.
 */
export function BillingView() {
  const bundle = useApi<SubscriptionBundle>("/api/subscription");
  const b = bundle.data;

  if (bundle.loading) return <PanelSkeleton rows={3} />;
  if (bundle.error) return <ErrorState error={bundle.error} onRetry={bundle.reload} />;
  if (!b) return null;

  const plan = b.plan;
  const sub = b.subscription;
  const endMs = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : NaN;
  const activeMonth =
    sub?.status === "active" && Number.isFinite(endMs) && endMs > Date.now();
  const daysLeft = activeMonth
    ? Math.max(0, Math.ceil((endMs - Date.now()) / 86_400_000))
    : 0;
  const trialActive =
    sub?.status === "trialing" && Number.isFinite(endMs) && endMs > Date.now();

  return (
    <>
      <RefreshingBar show={bundle.refreshing} />

      <PageHeader
        size="console"
        lede="Activate a code or check when your current month ends."
        actions={
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={bundle.reload}
            aria-label="Refresh billing"
            disabled={bundle.refreshing}
          >
            <RefreshCw className={bundle.refreshing ? "animate-spin" : undefined} />
          </Button>
        }
      />

      {activeMonth && plan ? (
        <Card className="border-success/30 bg-success/5">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                {plan.name}
                <Badge variant="secondary" className="bg-success/10 text-success hover:bg-success/20">
                  Active
                </Badge>
              </CardTitle>
              {plan.priceTndMillimes ? (
                <span className="text-sm font-medium tabular-nums text-muted-foreground">
                  {formatMillimes(plan.priceTndMillimes)} / {plan.interval}
                </span>
              ) : (
                <span className="text-sm font-medium tabular-nums text-muted-foreground">
                  {usdPrice(plan.promo?.priceCents ?? plan.priceCents)} / {plan.interval}
                </span>
              )}
            </div>
            <CardDescription>
              One activation code = one paid month. A new code can be applied once this
              month ends.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Detail label="Started" value={sub?.currentPeriodStart ? formatDateFr(sub.currentPeriodStart) : "—"} />
              <Detail label="Ends" value={Number.isFinite(endMs) ? formatDateFr(sub!.currentPeriodEnd!) : "—"} />
              <Detail
                label="Days left"
                value={`${daysLeft} day${daysLeft === 1 ? "" : "s"}`}
              />
              <Detail
                label="Prompts / month"
                value={plan.promptLimit ? plan.promptLimit.toLocaleString() : "Unlimited"}
              />
            </dl>
            <div className="mt-4">
              <Button size="sm" nativeButton={false} render={<Link href="/dashboard/keys" />}>
                Go to API keys
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Activate your plan</CardTitle>
            <CardDescription>
              Paste the activation code you received on WhatsApp. It works once, starts your
              month now, and lasts one month from today. Only the account owner can apply it,
              and your email must be confirmed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActivationCodeForm onActivated={bundle.reload} />
          </CardContent>
        </Card>
      )}

      {trialActive && sub?.currentPeriodEnd ? (
        <Card className="border-success/30 bg-success/5">
          <CardContent className="flex flex-wrap items-center gap-3 py-4">
            <p className="text-sm">
              <span className="font-medium">Free trial active</span> until{" "}
              {formatDateFr(sub.currentPeriodEnd)}. A paid activation code can be applied
              after that.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {b.state === "pending" ? (
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="py-4 text-sm">
            <span className="font-medium">Your payment is with us.</span> Your{" "}
            {plan?.name ?? "plan"} plan activates as soon as we confirm the transfer.
          </CardContent>
        </Card>
      ) : null}

      {!activeMonth ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <p className="text-sm">
              <span className="font-medium">Need a code?</span> Buy one month of{" "}
              {plan?.name ?? "Zaino Pro or Max"} on WhatsApp.
            </p>
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={
                <a
                  href={whatsappPlanLink(plan?.name ?? "a Zaino plan")}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <WhatsAppIcon className="mr-2 size-4" />
              Buy on WhatsApp
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <InvoiceHistory />
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
