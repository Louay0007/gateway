"use client";

import * as React from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/dashboard/panel";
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
        <Panel
          className="border-success/30 bg-success/5"
          header={
            <span className="flex flex-wrap items-center gap-2">
              {plan.name}
              <Badge
                variant={sub?.status === "past_due" ? "destructive" : "secondary"}
                className={
                  sub?.status === "past_due"
                    ? undefined
                    : "bg-success/10 text-success hover:bg-success/20"
                }
              >
                {sub?.status === "past_due"
                  ? "Past due"
                  : sub?.status === "trialing"
                    ? "Trialing"
                    : "Active"}
              </Badge>
            </span>
          }
          action={
            <span className="text-sm font-medium tabular-nums text-muted-foreground">
              {plan.priceTndMillimes
                ? formatMillimes(plan.priceTndMillimes)
                : usdPrice(plan.promo?.priceCents ?? plan.priceCents)}{" "}
              / {plan.interval}
            </span>
          }
          description="One activation code = one paid month. A new code can be applied once this month ends."
          contentClassName="px-4 py-4 sm:px-6"
        >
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
        </Panel>
      ) : (
        <Panel
          header="Activate your plan"
          description="Paste the activation code you received on WhatsApp. It works once, starts your month now, and lasts one month from today. Only the account owner can apply it, and your email must be confirmed."
          contentClassName="px-4 py-4 sm:px-6"
        >
          <ActivationCodeForm onActivated={bundle.reload} />
        </Panel>
      )}

      {trialActive && sub?.currentPeriodEnd ? (
        <p className="rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm">
          <span className="font-medium">Free trial active</span> until{" "}
          {formatDateFr(sub.currentPeriodEnd)}. A paid activation code can be applied
          after that.
        </p>
      ) : null}

      {b.state === "pending" ? (
        <p className="rounded-xl border border-warning/40 bg-warning/5 px-4 py-3 text-sm">
          <span className="font-medium">Your payment is with us.</span> Your{" "}
          {plan?.name ?? "plan"} plan activates as soon as we confirm the transfer.
        </p>
      ) : null}

      {!activeMonth ? (
        <Panel contentClassName="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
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
        </Panel>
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
