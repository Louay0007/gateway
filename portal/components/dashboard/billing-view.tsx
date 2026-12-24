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

  // The trial plan is not for sale, so never offer to sell it.
  const buyName = !trialActive && plan?.name ? plan.name : "Zaino Pro or Max";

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

      {b.state === "pending" ? (
        <p className="rounded-xl border border-warning/40 bg-warning/5 px-5 py-4 text-sm sm:px-6">
          <span className="font-medium">Your payment is with us.</span> Your{" "}
          {plan?.name ?? "plan"} plan activates as soon as we confirm the transfer.
        </p>
      ) : null}

      {activeMonth && plan ? (
        <Panel
          header={
            <span className="flex flex-wrap items-center gap-2">
              {plan.name}
              <Badge variant="secondary" className="bg-success/10 text-success">
                Active
              </Badge>
            </span>
          }
          description={`Unlimited chat.${
            b.promptLimit
              ? ` ${Math.max(0, b.promptLimit - (b.promptsUsed ?? 0)).toLocaleString()} of ${b.promptLimit.toLocaleString()} API prompts left this month.`
              : ""
          } A new code can be applied once this month ends.`}
          action={
            <span className="text-sm font-medium tabular-nums text-muted-foreground">
              {plan.priceTndMillimes
                ? formatMillimes(plan.priceTndMillimes)
                : usdPrice(plan.promo?.priceCents ?? plan.priceCents)}{" "}
              / {plan.interval}
            </span>
          }
          footer={
            <Button size="sm" nativeButton={false} render={<Link href="/dashboard/keys" />}>
              Go to API keys
            </Button>
          }
        >
          <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            <Detail label="Started" value={sub?.currentPeriodStart ? formatDateFr(sub.currentPeriodStart) : "—"} />
            <Detail label="Ends" value={Number.isFinite(endMs) ? formatDateFr(sub!.currentPeriodEnd!) : "—"} />
            <Detail label="Days left" value={`${daysLeft} day${daysLeft === 1 ? "" : "s"}`} />
            <Detail
              label="Prompts / month"
              value={plan.promptLimit ? plan.promptLimit.toLocaleString() : "Unlimited"}
            />
          </dl>
        </Panel>
      ) : (
        <Panel
          header="Activate your plan"
          description={
            trialActive && sub?.currentPeriodEnd
              ? `Your free trial runs until ${formatDateFr(sub.currentPeriodEnd)}.${
                  b.promptLimit
                    ? ` ${Math.max(0, b.promptLimit - (b.promptsUsed ?? 0))} of ${b.promptLimit} prompts left, shared by chat and API.`
                    : ""
                } A paid activation code can be applied after the trial.`
              : b.account.kind === "free" && b.account.dailyChat
                ? `You are on the free plan: ${Math.max(0, b.account.dailyChat.limit - b.account.dailyChat.used)} of ${b.account.dailyChat.limit} chat messages left today. Paste an activation code for unlimited chat and API access.`
                : "Paste the code you received on WhatsApp. It works once and starts one month from today. Only the account owner can apply it, and your email must be confirmed."
          }
          footer={
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Need a code? Buy one month of {buyName} on WhatsApp.
              </p>
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={
                  <a
                    href={whatsappPlanLink(buyName)}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                <WhatsAppIcon className="size-4" />
                Buy on WhatsApp
              </Button>
            </div>
          }
        >
          <ActivationCodeForm onActivated={bundle.reload} />
        </Panel>
      )}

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
