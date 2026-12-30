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
import { PaygPanel } from "@/components/dashboard/payg-panel";
import { InvoiceHistory } from "@/components/dashboard/invoice-history";
import { WhatsAppIcon } from "@/assets/icons/whatsapp";
import { useApi } from "@/lib/api/use-api";
import type { SubscriptionBundle } from "@/lib/api/types";
import { formatDateFr, formatMillimes } from "@/lib/invoices/format";
import { usdPrice } from "@/lib/dashboard/format";
import { whatsappPlanLink } from "@/lib/whatsapp";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * BillingView — one code, one month.
 *
 * The whole screen is two things: the activation code form (when no paid
 * month is running) and the plan the code opened (name, start, end, days
 * left). Everything else — the comparison table, payment history, spend
 * rail, gateways status, cancel dialogs — was removed on request.
 */
export function BillingView() {
  const t = useT();
  const locale = useLocale();
  const bundle = useApi<SubscriptionBundle>("/api/subscription", { pollMs: 30_000 });
  const [activations, setActivations] = React.useState(0);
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
  const buyName =
    b.account.kind !== "free" && plan?.name ? plan.name : t("dash.billing.buyName");

  return (
    <>
      <RefreshingBar show={bundle.refreshing} />

      <PageHeader
        size="console"
        lede={t("dash.billing.lede")}
        actions={
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={bundle.reload}
            aria-label={t("dash.billing.refresh")}
            disabled={bundle.refreshing}
          >
            <RefreshCw className={bundle.refreshing ? "animate-spin" : undefined} />
          </Button>
        }
      />

      {b.state === "pending" ? (
        <p className="rounded-xl border border-warning/40 bg-warning/5 px-5 py-4 text-sm sm:px-6">
          <span className="font-medium">{t("dash.billing.pendingStrong")}</span>{" "}
          {t("dash.billing.pendingBody", { plan: plan?.name ?? t("dash.overview.yourPlan") })}
        </p>
      ) : null}

      {activeMonth && plan ? (
        <>
          <Panel
            header={
            <span className="flex flex-wrap items-center gap-2">
              {plan.name}
              <Badge variant="secondary" className="bg-success/10 text-success">
                {t("dash.billing.active")}
              </Badge>
            </span>
          }
          description={`${t("dash.billing.unlimitedChat")}${
            b.promptLimit
              ? ` ${t("dash.billing.promptsLeft", {
                  remaining: Math.max(0, b.promptLimit - (b.promptsUsed ?? 0)).toLocaleString(),
                  limit: b.promptLimit.toLocaleString(),
                })}`
              : ""
          } ${t("dash.billing.newCodeAfter")}`}
          action={
            <span className="text-sm font-medium tabular-nums text-muted-foreground">
              {plan.priceTndMillimes
                ? formatMillimes(plan.priceTndMillimes)
                : usdPrice(plan.promo?.priceCents ?? plan.priceCents)}{" "}
              {plan.interval === "year"
                ? t("dash.billing.perYear")
                : t("dash.billing.perMonth")}
            </span>
          }
          footer={
            <Button size="sm" nativeButton={false} render={<Link href="/dashboard/keys" />}>
              {t("dash.billing.goToKeys")}
            </Button>
          }
        >
          <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            <Detail
              label={t("dash.billing.started")}
              value={sub?.currentPeriodStart ? formatDateFr(sub.currentPeriodStart) : "—"}
            />
            <Detail
              label={t("dash.billing.ends")}
              value={Number.isFinite(endMs) ? formatDateFr(sub!.currentPeriodEnd!) : "—"}
            />
            <Detail
              label={t("dash.billing.daysLeft")}
              value={t(daysLeft === 1 ? "dash.billing.dayOne" : "dash.billing.dayMany", {
                days: String(daysLeft),
              })}
            />
            <Detail
              label={t("dash.billing.promptsPerMonth")}
              value={
                plan.promptLimit
                  ? plan.promptLimit.toLocaleString()
                  : t("dash.billing.unlimited")
              }
            />
          </dl>
        </Panel>
          <PaygPanel topups={b.topups ?? []} />
        </>
      ) : (
        <Panel
          header={t("dash.billing.activateTitle")}
          description={
            b.account.kind === "free" && b.account.dailyChat
              ? t("dash.billing.freeDescription", {
                  remaining: String(
                    Math.max(0, b.account.dailyChat.limit - b.account.dailyChat.used),
                  ),
                  limit: String(b.account.dailyChat.limit),
                })
              : t("dash.billing.activateDescription")
          }
          footer={
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {t("dash.billing.needCode", { name: buyName })}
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
                {t("dash.billing.buyWhatsapp")}
              </Button>
            </div>
          }
        >
          <ActivationCodeForm
            onActivated={() => {
              bundle.reload();
              setActivations((n) => n + 1);
            }}
          />
        </Panel>
      )}

      <InvoiceHistory activations={activations} />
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
